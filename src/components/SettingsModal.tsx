import React, { useState } from 'react';
import { audioEngine } from '../game/audio';
import { DEFAULT_SETTINGS, ENEMY_HIGHLIGHT_OPTIONS } from '../game/constants';
import { GRAPHICS_QUALITY_LABELS_JA } from '../game/webglUtils';
import {
  BotDifficulty,
  CrosshairSettings,
  GameSettings,
  GraphicsPresetId,
  GraphicsQuality,
  PerfMonitorMode,
  ResolvedGraphicsQuality,
  SavedCrosshairProfile,
} from '../game/types';
import { KeybindsEditor } from './KeybindsEditor';
import { ValorantCrosshairRenderer } from './ValorantCrosshair';
export { ValorantCrosshairRenderer };

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  accountDisplayTag?: string;
  effectiveGraphicsQuality?: ResolvedGraphicsQuality;
  currentFps?: number;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onOpenSoundManager: () => void;
  onOpenMainMenu: () => void;
  onClose: () => void;
}

type SettingsTab =
  | 'general'
  | 'keybinds'
  | 'crosshair'
  | 'video'
  | 'audio'
  | 'network'
  | 'minimap_hud'
  | 'accessibility';

const CROSSHAIR_COLOR_PRESETS = [
  { name: 'シアン', hex: '#00F5D4' },
  { name: 'ホワイト', hex: '#ECE8E1' },
  { name: 'グリーン', hex: '#22C55E' },
  { name: 'イエロー', hex: '#FACC15' },
  { name: 'レッド', hex: '#FF4655' },
  { name: 'ピンク', hex: '#F472B6' },
];

const PRO_CROSSHAIR_PRESETS: Array<{
  name: string;
  desc: string;
  config: Partial<CrosshairSettings>;
}> = [
  {
    name: 'TENZ CYAN',
    desc: '1-4-2-2 シアン定番',
    config: {
      color: '#00F5D4',
      size: 4,
      thickness: 2,
      gap: 2,
      innerOpacity: 1,
      centerDot: false,
      outlines: false,
      outerLines: false,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    name: 'VAL DEFAULT',
    desc: 'ストッピング連動クロス',
    config: {
      color: '#00F5D4',
      size: 5,
      thickness: 2,
      gap: 3,
      innerOpacity: 0.95,
      centerDot: false,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.75,
      outerLines: true,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.45,
      movementError: true,
      firingError: true,
      dynamic: true,
    },
  },
  {
    name: 'SCREAM DOT',
    desc: 'ワンタップ精密ドット',
    config: {
      color: '#ECE8E1',
      size: 0,
      thickness: 2,
      gap: 2,
      innerOpacity: 0,
      centerDot: true,
      centerDotSize: 3,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.9,
      outerLines: false,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    name: 'CLASSIC GREEN',
    desc: '視認性重視グリーン',
    config: {
      color: '#22C55E',
      size: 6,
      thickness: 2,
      gap: 3,
      innerOpacity: 1,
      centerDot: false,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.85,
      outerLines: false,
      movementError: true,
      firingError: false,
      dynamic: true,
    },
  },
];

/**
 * Encodes a CrosshairSettings object into a shareable deterministic VALORANT-style code string.
 */
export function encodeCrosshairCode(ch: CrosshairSettings): string {
  const hex = (ch.color || '#00F5D4').replace('#', '').toUpperCase();
  const parts = [
    'RP-CH1',
    hex,
    Math.round(ch.size ?? 5),
    Math.round(ch.thickness ?? 2),
    Math.round(ch.gap ?? 3),
    Math.round((ch.innerOpacity ?? 1) * 100),
    ch.centerDot ? 1 : 0,
    Math.round(ch.centerDotSize ?? 2),
    Math.round((ch.centerDotOpacity ?? 1) * 100),
    ch.outlines !== false ? 1 : 0,
    Math.round(ch.outlineThickness ?? 1),
    Math.round((ch.outlineOpacity ?? 0.75) * 100),
    ch.outerLines ? 1 : 0,
    Math.round(ch.outerLength ?? 2),
    Math.round(ch.outerThickness ?? 2),
    Math.round(ch.outerOffset ?? 10),
    Math.round((ch.outerOpacity ?? 0.35) * 100),
    (ch.movementError ?? ch.dynamic) ? 1 : 0,
    (ch.firingError ?? ch.dynamic) ? 1 : 0,
  ];
  return parts.join(';');
}

/**
 * Strictly validates and decodes a crosshair code string. Returns null on invalid input.
 */
export function decodeCrosshairCode(raw: string): CrosshairSettings | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const tokens = trimmed.split(';');
  if (tokens.length !== 19 || tokens[0] !== 'RP-CH1') return null;
  const hex = tokens[1];
  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return null;

  const nums = tokens.slice(2).map((t) => Number(t));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const moveErr = nums[15] === 1;
  const fireErr = nums[16] === 1;

  return {
    color: `#${hex.toUpperCase()}`,
    size: clamp(Math.round(nums[0]), 0, 20),
    thickness: clamp(Math.round(nums[1]), 1, 10),
    gap: clamp(Math.round(nums[2]), 0, 20),
    innerOpacity: clamp(nums[3], 0, 100) / 100,
    centerDot: nums[4] === 1,
    centerDotSize: clamp(Math.round(nums[5]), 1, 8),
    centerDotOpacity: clamp(nums[6], 0, 100) / 100,
    outlines: nums[7] === 1,
    outlineThickness: clamp(Math.round(nums[8]), 1, 4),
    outlineOpacity: clamp(nums[9], 0, 100) / 100,
    outerLines: nums[10] === 1,
    outerLength: clamp(Math.round(nums[11]), 0, 16),
    outerThickness: clamp(Math.round(nums[12]), 1, 8),
    outerOffset: clamp(Math.round(nums[13]), 0, 30),
    outerOpacity: clamp(nums[14], 0, 100) / 100,
    movementError: moveErr,
    firingError: fireErr,
    dynamic: Boolean(moveErr || fireErr),
  };
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  accountDisplayTag,
  effectiveGraphicsQuality,
  currentFps,
  onUpdateSettings,
  onOpenSoundManager,
  onOpenMainMenu,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [previewBg, setPreviewBg] = useState<'sand' | 'dark' | 'sky'>('sand');
  const [crosshairScopeTab, setCrosshairScopeTab] = useState<'primary' | 'ads' | 'sniper'>('primary');
  const [simMoving, setSimMoving] = useState(false);
  const [simFiring, setSimFiring] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeStatus, setCodeStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [micPermissionState, setMicPermissionState] = useState<
    'idle' | 'granted' | 'denied' | 'unsupported'
  >('idle');
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  if (!open) return null;

  const ch = settings.crosshair;
  const sensVal = settings.sensitivity < 0.02 ? 0.3 : settings.sensitivity;
  const adsMultVal = settings.adsSensitivityMultiplier ?? 1.0;
  const scopeMultVal = settings.scopeSensitivityMultiplier ?? 1.0;
  const profiles: SavedCrosshairProfile[] = settings.savedCrosshairProfiles ?? [];

  const updateCrosshair = (partial: Partial<CrosshairSettings>) => {
    const merged: CrosshairSettings = { ...ch, ...partial };
    const moveErr = merged.movementError ?? merged.dynamic;
    const fireErr = merged.firingError ?? merged.dynamic;
    merged.dynamic = Boolean(moveErr || fireErr);
    onUpdateSettings({ crosshair: merged });
  };

  const handleExportCrosshairCode = () => {
    const code = encodeCrosshairCode(ch);
    setCodeInput(code);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCodeStatus({ ok: true, msg: 'クロスヘアコードを生成しクリップボードにコピーしました' });
  };

  const handleImportCrosshairCode = () => {
    const decoded = decodeCrosshairCode(codeInput);
    if (!decoded) {
      setCodeStatus({
        ok: false,
        msg: '無効なクロスヘアコードです（RP-CH1;... 形式を確認してください）',
      });
      return;
    }
    onUpdateSettings({ crosshair: decoded });
    setCodeStatus({ ok: true, msg: 'クロスヘアコードを適用しました' });
  };

  const handleSaveProfile = () => {
    const name = (newProfileName.trim() || `PROFILE ${profiles.length + 1}`).slice(0, 24);
    const nextProfile: SavedCrosshairProfile = {
      id: `ch-${Date.now()}`,
      name,
      code: encodeCrosshairCode(ch),
      config: { ...ch },
    };
    onUpdateSettings({
      savedCrosshairProfiles: [...profiles, nextProfile],
    });
    setNewProfileName('');
  };

  const handleDuplicateProfile = (prof: SavedCrosshairProfile) => {
    const dup: SavedCrosshairProfile = {
      id: `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${prof.name} (COPY)`.slice(0, 24),
      code: prof.code || encodeCrosshairCode(prof.config),
      config: { ...prof.config },
    };
    onUpdateSettings({
      savedCrosshairProfiles: [...profiles, dup],
    });
  };

  const handleDeleteProfile = (id: string) => {
    onUpdateSettings({
      savedCrosshairProfiles: profiles.filter((p) => p.id !== id),
    });
  };

  const applyGraphicsPreset = (presetId: GraphicsPresetId) => {
    if (presetId === 'ultra') {
      onUpdateSettings({
        graphicsPreset: 'ultra',
        graphicsQuality: 'ultra',
        resolutionScale: 1.0,
        shadowQuality: 'high',
        bloomEnabled: true,
        antialiasEnabled: true,
        particleQuality: 'high',
        drawDistance: 'far',
      });
    } else if (presetId === 'high') {
      onUpdateSettings({
        graphicsPreset: 'high',
        graphicsQuality: 'high',
        resolutionScale: 1.0,
        shadowQuality: 'high',
        bloomEnabled: true,
        antialiasEnabled: true,
        particleQuality: 'high',
        drawDistance: 'far',
      });
    } else if (presetId === 'medium') {
      onUpdateSettings({
        graphicsPreset: 'medium',
        graphicsQuality: 'medium',
        resolutionScale: 0.9,
        shadowQuality: 'medium',
        bloomEnabled: true,
        antialiasEnabled: true,
        particleQuality: 'medium',
        drawDistance: 'medium',
      });
    } else if (presetId === 'low') {
      onUpdateSettings({
        graphicsPreset: 'low',
        graphicsQuality: 'low',
        resolutionScale: 0.85,
        shadowQuality: 'low',
        bloomEnabled: false,
        antialiasEnabled: false,
        particleQuality: 'low',
        drawDistance: 'medium',
      });
    } else if (presetId === 'competitive') {
      // competitive: Reduces non-essential post-FX/shadows for maximum framerate & clarity without hiding geometry
      onUpdateSettings({
        graphicsPreset: 'competitive',
        graphicsQuality: 'very_low',
        resolutionScale: 0.9,
        shadowQuality: 'off',
        bloomEnabled: false,
        antialiasEnabled: true,
        particleQuality: 'low',
        drawDistance: 'far',
      });
    } else {
      onUpdateSettings({ graphicsPreset: 'custom' });
    }
  };

  const handleRequestMicPermission = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicPermissionState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
      setMicPermissionState('granted');
    } catch {
      setMicPermissionState('denied');
    }
  };

  const handleToggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const screenW = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const screenH = typeof window !== 'undefined' ? window.innerHeight : 1080;
  const resScale = settings.resolutionScale ?? 1.0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none"
      style={{ backgroundColor: 'rgba(8, 14, 21, 0.90)' }}
    >
      <div className="val-hud-panel flex h-[min(720px,93vh)] w-full max-w-[1060px] flex-col overflow-hidden text-[#ECE8E1] shadow-2xl">
        {/* Top VALORANT 8-Category Settings Tab Bar */}
        <div className="flex flex-wrap items-center justify-between border-b border-[#ECE8E1]/20 bg-[#0b131c]/95 px-4">
          <div className="flex items-stretch gap-0.5 overflow-x-auto">
            <div className="flex flex-col justify-center pr-3">
              <span className="font-valorant text-2xl font-bold leading-none tracking-[0.16em] text-[#FF4655]">
                SETTINGS
              </span>
              {accountDisplayTag && (
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[#00F5D4]/85">
                  {accountDisplayTag}
                </span>
              )}
            </div>
            {(
              [
                { id: 'general', label: '一般', sub: 'GENERAL' },
                { id: 'keybinds', label: '操作', sub: 'CONTROLS' },
                { id: 'crosshair', label: 'クロスヘア', sub: 'CROSSHAIR' },
                { id: 'video', label: 'グラフィック', sub: 'VIDEO' },
                { id: 'audio', label: 'オーディオ', sub: 'AUDIO' },
                { id: 'network', label: '通信', sub: 'NETWORK' },
                { id: 'minimap_hud', label: 'HUD', sub: 'HUD / MAP' },
                { id: 'accessibility', label: 'アクセシビリティ', sub: 'ACCESS' },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`cursor-pointer border-b-2 px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#FF4655] bg-white/[0.07] text-[#ECE8E1]'
                      : 'border-transparent text-[#ECE8E1]/55 hover:text-[#ECE8E1]'
                  }`}
                >
                  <div className="text-[11px] font-bold tracking-wider whitespace-nowrap">
                    {t.label}
                  </div>
                  <div className="font-valorant text-[10px] tracking-[0.14em] text-[#00F5D4]/80 leading-none">
                    {t.sub}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 py-1.5">
            <button
              type="button"
              onClick={onOpenMainMenu}
              className="cursor-pointer border border-[#ECE8E1]/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#ECE8E1]/85 hover:border-[#FF4655] hover:text-[#FF4655]"
            >
              ロビーへ戻る
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer bg-[#FF4655] px-4 py-1.5 text-[11px] font-bold tracking-wider text-white hover:bg-[#e53a49]"
            >
              閉じる [ESC]
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* === 1. GENERAL TAB (一般・マウス感度) === */}
          {tab === 'general' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                  <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    MOUSE &amp; AIM SENSITIVITY
                  </div>
                  <div className="text-[11px] text-[#ECE8E1]/60">
                    VALORANT準拠の照準回転係数 (移動px × 感度 × 0.07) · 即時反映・自動保存
                  </div>
                </div>

                {/* Aim Sensitivity */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">
                        マウス感度 (AIM SENSITIVITY)
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        小数点第3位まで精密指定可能（標準: 0.300）
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0.01}
                      max={5.0}
                      step={0.005}
                      value={Number(sensVal.toFixed(3))}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) {
                          onUpdateSettings({ sensitivity: Math.min(5, Math.max(0.01, v)) });
                        }
                      }}
                      className="w-24 border border-[#00F5D4]/50 bg-[#081018] px-2 py-1 text-right font-mono text-sm font-bold text-[#00F5D4] focus:border-[#FF4655] focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={2.0}
                    step={0.005}
                    value={Math.min(2.0, Math.max(0.05, sensVal))}
                    onChange={(e) => onUpdateSettings({ sensitivity: parseFloat(e.target.value) })}
                    className="mt-2.5 w-full accent-[#FF4655]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-[#ECE8E1]/45">
                    <span>0.050 (ローセンシ)</span>
                    <span>eDPI (800DPI換算): {Math.round(sensVal * 800)}</span>
                    <span>2.000 (ハイセンシ)</span>
                  </div>
                </div>

                {/* ADS Sensitivity Multiplier */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">
                        ADS感度倍率 (ADS SENSITIVITY MULTIPLIER)
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        ライフル・SMG等の右クリック覗き込み時の感度倍率
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0.1}
                      max={3.0}
                      step={0.005}
                      value={Number(adsMultVal.toFixed(3))}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) {
                          onUpdateSettings({
                            adsSensitivityMultiplier: Math.min(3, Math.max(0.1, v)),
                          });
                        }
                      }}
                      className="w-24 border border-[#00F5D4]/50 bg-[#081018] px-2 py-1 text-right font-mono text-sm font-bold text-[#00F5D4]"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.005}
                    value={Math.min(2.0, Math.max(0.2, adsMultVal))}
                    onChange={(e) =>
                      onUpdateSettings({ adsSensitivityMultiplier: parseFloat(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#00F5D4]"
                  />
                </div>

                {/* Scope Sensitivity Multiplier */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">
                        スナイパースコープ感度倍率 (SCOPE MULTIPLIER)
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        オペレーター・マーシャル・アウトローのスコープ時感度倍率
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0.1}
                      max={3.0}
                      step={0.005}
                      value={Number(scopeMultVal.toFixed(3))}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) {
                          onUpdateSettings({
                            scopeSensitivityMultiplier: Math.min(3, Math.max(0.1, v)),
                          });
                        }
                      }}
                      className="w-24 border border-[#00F5D4]/50 bg-[#081018] px-2 py-1 text-right font-mono text-sm font-bold text-[#00F5D4]"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.005}
                    value={Math.min(2.0, Math.max(0.2, scopeMultVal))}
                    onChange={(e) =>
                      onUpdateSettings({ scopeSensitivityMultiplier: parseFloat(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#00F5D4]"
                  />
                </div>

                {/* Invert Y-Axis & Raw Input Buffer */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">上下視点反転 (INVERT Y)</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">マウス上下移動のピッチ反転</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.invertY)}
                      onChange={(e) => onUpdateSettings({ invertY: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">RAW INPUT BUFFER</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        unadjustedMovement要求（※OS/ブラウザ制限あり）
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.rawInput !== false}
                      onChange={(e) => onUpdateSettings({ rawInput: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                </div>
              </div>

              {/* Right Column: Language, Gameplay Preferences, Bot Difficulty & Reset */}
              <div className="space-y-4">
                <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                  <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    GAMEPLAY &amp; SYSTEM PREFERENCES
                  </div>
                  <div className="text-[11px] text-[#ECE8E1]/60">
                    言語・通知・BOT難易度・初期化
                  </div>
                </div>

                {/* Language Selection */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span>表示言語 (LANGUAGE)</span>
                    <span className="font-mono text-[10px] text-[#00F5D4]">
                      {(settings.language ?? 'ja') === 'ja' ? '日本語 (JA)' : 'ENGLISH (EN)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ language: 'ja' })}
                      className={`cursor-pointer border py-2 text-xs font-bold ${
                        (settings.language ?? 'ja') === 'ja'
                          ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                          : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                      }`}
                    >
                      日本語 (JAPANESE)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ language: 'en' })}
                      className={`cursor-pointer border py-2 text-xs font-bold ${
                        settings.language === 'en'
                          ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                          : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                      }`}
                    >
                      ENGLISH (UI LABELS)
                    </button>
                  </div>
                </div>

                {/* AI Bot Tactical Difficulty */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span>試合AI BOT難易度 (BOT DIFFICULTY)</span>
                    <span className="font-mono text-[10px] text-[#00F5D4]">
                      {(settings.botDifficulty ?? 'normal').toUpperCase()}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'easy', label: 'EASY' },
                        { id: 'normal', label: 'NORMAL' },
                        { id: 'hard', label: 'HARD' },
                        { id: 'radiant', label: 'RADIANT' },
                      ] as Array<{ id: BotDifficulty; label: string }>
                    ).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onUpdateSettings({ botDifficulty: b.id })}
                        className={`cursor-pointer border py-2 text-[11px] font-bold ${
                          (settings.botDifficulty ?? 'normal') === b.id
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1.5 text-[10px] text-[#ECE8E1]/55">
                    ※BOTは壁越し透視を行わず、視線判定・足音・反応遅延に基づいて公平に交戦します。
                  </div>
                </div>

                {/* Hints, Notifications, Mouse Wheel */}
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold">マウスホイールで武器・ナイフ切替</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        スクロール上下でメイン・サブ・近接武器を循環切替
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.mouseWheelWeaponSwitch !== false}
                      onChange={(e) =>
                        onUpdateSettings({ mouseWheelWeaponSwitch: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold">チュートリアルヒント表示</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        購入フェーズやスパイク設置・解除時の操作ガイドを表示
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showTutorialHints !== false}
                      onChange={(e) => onUpdateSettings({ showTutorialHints: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold">システム・パーティー通知表示</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        フレンド招待やマッチ成立バナー通知を表示
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showNotifications !== false}
                      onChange={(e) => onUpdateSettings({ showNotifications: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                </div>

                {/* Reset All Settings to Default */}
                <div className="border border-[#FF4655]/35 bg-[#FF4655]/10 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-white">全設定を初期状態に戻す</div>
                      <div className="text-[10px] text-[#ECE8E1]/65">
                        感度・キー設定・クロスヘア・オーディオ・HUDを初期値へリセットします
                      </div>
                    </div>
                    {!confirmResetAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(true)}
                        className="cursor-pointer border border-[#FF4655] bg-[#FF4655]/20 px-3 py-1.5 text-[11px] font-bold text-[#FF4655] hover:bg-[#FF4655] hover:text-white whitespace-nowrap"
                      >
                        初期値に戻す
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ ...DEFAULT_SETTINGS });
                            setConfirmResetAll(false);
                          }}
                          className="cursor-pointer bg-[#FF4655] px-3 py-1.5 text-[11px] font-black text-white"
                        >
                          確定リセット
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(false)}
                          className="cursor-pointer border border-white/25 px-2.5 py-1.5 text-[11px] text-white/80"
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* === 2. KEYBINDS TAB (キーバインド設定) === */}
          {tab === 'keybinds' && (
            <KeybindsEditor
              keybinds={settings.keybinds}
              onChangeKeybinds={(next) => onUpdateSettings({ keybinds: next })}
            />
          )}

          {/* === 3. CROSSHAIR TAB (クロスヘア設定) === */}
          {tab === 'crosshair' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Live Preview, Scope Mode Tabs, Profiles & Code Import/Export */}
              <div className="flex flex-col gap-3 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    LIVE PREVIEW
                  </span>
                  <div className="flex gap-1">
                    {(
                      [
                        { id: 'sand', label: '明背景' },
                        { id: 'dark', label: '暗背景' },
                        { id: 'sky', label: '青空' },
                      ] as const
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setPreviewBg(bg.id)}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold ${
                          previewBg === bg.id
                            ? 'border-[#00F5D4] bg-[#00F5D4]/20 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/20 text-[#ECE8E1]/65'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary / ADS / Sniper Crosshair Sub-tab */}
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'primary', label: 'メイン (PRIMARY)' },
                      { id: 'ads', label: 'ADS照準' },
                      { id: 'sniper', label: 'スナイパースコープ' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCrosshairScopeTab(st.id)}
                      className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                        crosshairScopeTab === st.id
                          ? 'border-[#FF4655] bg-[#FF4655]/25 text-white'
                          : 'border-white/15 bg-[#0b131c] text-white/60'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {/* Preview Viewport */}
                <div
                  className="relative flex h-52 w-full items-center justify-center border border-[#ECE8E1]/25"
                  style={{
                    background:
                      previewBg === 'sand'
                        ? 'linear-gradient(180deg, #b8c8d8 0%, #c8b89d 58%, #8f7e67 100%)'
                        : previewBg === 'sky'
                        ? 'linear-gradient(180deg, #3b82f6 0%, #93c5fd 65%, #475569 100%)'
                        : 'linear-gradient(180deg, #16212e 0%, #0d151f 100%)',
                  }}
                >
                  <div className="pointer-events-none h-10 w-10 rounded-full border border-white/25 bg-black/20" />
                  {crosshairScopeTab === 'sniper' ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-[1px] w-full bg-black/70" />
                      <div className="absolute h-full w-[1px] bg-black/70" />
                      <div
                        className="absolute rounded-full"
                        style={{
                          width: Math.max(4, (ch.centerDotSize ?? 2) * 2),
                          height: Math.max(4, (ch.centerDotSize ?? 2) * 2),
                          backgroundColor: '#FF4655',
                          boxShadow: '0 0 6px #FF4655',
                        }}
                      />
                    </div>
                  ) : (
                    <div className="absolute left-1/2 top-1/2">
                      <ValorantCrosshairRenderer
                        crosshair={ch}
                        movementErrorPx={simMoving ? 12 : 0}
                        firingErrorPx={simFiring ? 9 : 0}
                      />
                    </div>
                  )}
                </div>

                {/* Movement / Firing Error Simulators */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimMoving((v) => !v)}
                    className={`cursor-pointer border py-1.5 text-[11px] font-bold transition-colors ${
                      simMoving
                        ? 'border-[#FF4655] bg-[#FF4655]/25 text-white'
                        : 'border-[#ECE8E1]/20 bg-[#0b131c]/70 text-[#ECE8E1]/75'
                    }`}
                  >
                    {simMoving ? '移動エラー試写: ON' : '移動エラーを試写'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimFiring((v) => !v)}
                    className={`cursor-pointer border py-1.5 text-[11px] font-bold transition-colors ${
                      simFiring
                        ? 'border-[#FF4655] bg-[#FF4655]/25 text-white'
                        : 'border-[#ECE8E1]/20 bg-[#0b131c]/70 text-[#ECE8E1]/75'
                    }`}
                  >
                    {simFiring ? '射撃エラー試写: ON' : '射撃エラーを試写'}
                  </button>
                </div>

                {/* Pro Crosshair Presets */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                  <div className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#00F5D4]">
                    PRO PRESETS
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRO_CROSSHAIR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => updateCrosshair(preset.config)}
                        className="cursor-pointer border border-[#ECE8E1]/15 bg-[#121f2c] px-2.5 py-1.5 text-left hover:border-[#00F5D4]"
                      >
                        <div className="font-valorant text-sm font-bold leading-none text-[#ECE8E1]">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 text-[9px] text-[#ECE8E1]/60">{preset.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Crosshair Code Export / Import */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-[0.18em] text-[#00F5D4]">
                      CROSSHAIR CODE (インポート / エクスポート)
                    </span>
                    <button
                      type="button"
                      onClick={handleExportCrosshairCode}
                      className="cursor-pointer border border-[#00F5D4]/60 bg-[#00F5D4]/15 px-2 py-0.5 text-[10px] font-bold text-[#00F5D4] hover:bg-[#00F5D4]/25"
                    >
                      現在値をコード書き出し
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder="RP-CH1;00F5D4;4;2;2;100;0;2;100;..."
                      className="flex-1 border border-white/20 bg-[#070e15] px-2 py-1 font-mono text-[11px] text-white focus:border-[#00F5D4] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleImportCrosshairCode}
                      className="cursor-pointer bg-[#FF4655] px-3 py-1 text-[10px] font-bold text-white hover:bg-[#ff5d6b]"
                    >
                      読み込み
                    </button>
                  </div>
                  {codeStatus && (
                    <div
                      className={`text-[10px] ${
                        codeStatus.ok ? 'text-emerald-300' : 'text-rose-400'
                      }`}
                    >
                      {codeStatus.msg}
                    </div>
                  )}
                </div>

                {/* Saved Crosshair Profiles */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                  <div className="text-[10px] font-bold tracking-[0.18em] text-[#00F5D4]">
                    SAVED PROFILES (保存・複製・削除)
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newProfileName}
                      onChange={(e) => setNewProfileName(e.target.value)}
                      placeholder="新規プロファイル名"
                      className="flex-1 border border-white/20 bg-[#070e15] px-2 py-1 text-[11px] text-white focus:border-[#00F5D4] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      className="cursor-pointer border border-[#00F5D4] bg-[#00F5D4]/20 px-2.5 py-1 text-[10px] font-bold text-[#00F5D4]"
                    >
                      新規保存
                    </button>
                  </div>
                  {profiles.length > 0 && (
                    <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                      {profiles.map((prof) => (
                        <div
                          key={prof.id}
                          className="flex items-center justify-between border border-white/10 bg-[#081018] px-2 py-1 text-[11px]"
                        >
                          <span className="truncate font-bold text-white/90">{prof.name}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onUpdateSettings({ crosshair: { ...prof.config } })}
                              className="cursor-pointer border border-[#00F5D4]/50 px-1.5 py-0.5 text-[10px] text-[#00F5D4]"
                            >
                              適用
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateProfile(prof)}
                              className="cursor-pointer border border-white/20 px-1.5 py-0.5 text-[10px] text-white/75"
                            >
                              複製
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProfile(prof.id)}
                              className="cursor-pointer border border-[#FF4655]/50 px-1.5 py-0.5 text-[10px] text-[#FF4655]"
                            >
                              削除
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Detailed VALORANT Crosshair Sliders (Color, Outlines, Dot, Inner Lines, Outer Lines, Errors) */}
              <div className="space-y-3 lg:col-span-7">
                {/* Color Swatches */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                  <div className="mb-2 text-xs font-bold">クロスヘアカラー (COLOR)</div>
                  <div className="flex flex-wrap gap-2">
                    {CROSSHAIR_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => updateCrosshair({ color: c.hex })}
                        className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[11px] font-bold ${
                          ch.color.toUpperCase() === c.hex.toUpperCase()
                            ? 'border-[#ECE8E1] bg-white/15 text-white'
                            : 'border-[#ECE8E1]/15 bg-[#101a25] text-[#ECE8E1]/70'
                        }`}
                      >
                        <span
                          className="h-3 w-3 border border-black/40"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Center Dot & Outlines */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-bold">
                      <span>センタードット (CENTER DOT)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(ch.centerDot)}
                        onChange={(e) => updateCrosshair({ centerDot: e.target.checked })}
                        className="h-4 w-4 accent-[#00F5D4]"
                      />
                    </label>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>ドット太さ (SIZE)</span>
                        <span className="font-mono">{ch.centerDotSize ?? 2}px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={1}
                        value={ch.centerDotSize ?? 2}
                        onChange={(e) =>
                          updateCrosshair({ centerDotSize: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>ドット不透明度 (OPACITY)</span>
                        <span className="font-mono">
                          {Math.round((ch.centerDotOpacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={Math.round((ch.centerDotOpacity ?? 1) * 100)}
                        onChange={(e) =>
                          updateCrosshair({
                            centerDotOpacity: parseInt(e.target.value, 10) / 100,
                          })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                  </div>

                  <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-bold">
                      <span>アウトライン (OUTLINES)</span>
                      <input
                        type="checkbox"
                        checked={ch.outlines ?? true}
                        onChange={(e) => updateCrosshair({ outlines: e.target.checked })}
                        className="h-4 w-4 accent-[#00F5D4]"
                      />
                    </label>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>アウトライン太さ (THICKNESS)</span>
                        <span className="font-mono">{ch.outlineThickness ?? 1}px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={4}
                        step={1}
                        value={ch.outlineThickness ?? 1}
                        onChange={(e) =>
                          updateCrosshair({ outlineThickness: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>アウトライン不透明度 (OPACITY)</span>
                        <span className="font-mono">
                          {Math.round((ch.outlineOpacity ?? 0.75) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={Math.round((ch.outlineOpacity ?? 0.75) * 100)}
                        onChange={(e) =>
                          updateCrosshair({
                            outlineOpacity: parseInt(e.target.value, 10) / 100,
                          })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                  </div>
                </div>

                {/* Inner Lines */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                  <div className="text-[11px] font-bold tracking-wider text-[#00F5D4]">
                    インナーライン (INNER LINES)
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">長さ (LENGTH)</span>
                        <span className="font-mono font-bold">{ch.size}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={1}
                        value={ch.size}
                        onChange={(e) => updateCrosshair({ size: parseInt(e.target.value, 10) })}
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">太さ (THICKNESS)</span>
                        <span className="font-mono font-bold">{ch.thickness}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={1}
                        value={ch.thickness}
                        onChange={(e) =>
                          updateCrosshair({ thickness: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">オフセット (OFFSET)</span>
                        <span className="font-mono font-bold">{ch.gap}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={14}
                        step={1}
                        value={ch.gap}
                        onChange={(e) => updateCrosshair({ gap: parseInt(e.target.value, 10) })}
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">不透明度 (OPACITY)</span>
                        <span className="font-mono font-bold">
                          {Math.round((ch.innerOpacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round((ch.innerOpacity ?? 1) * 100)}
                        onChange={(e) =>
                          updateCrosshair({ innerOpacity: parseInt(e.target.value, 10) / 100 })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                  </div>
                </div>

                {/* Outer Lines */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-[11px] font-bold tracking-wider text-[#00F5D4]">
                      アウターライン (OUTER LINES)
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(ch.outerLines)}
                      onChange={(e) => updateCrosshair({ outerLines: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">アウター長さ (LENGTH)</span>
                        <span className="font-mono font-bold">{ch.outerLength ?? 2}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={1}
                        value={ch.outerLength ?? 2}
                        onChange={(e) =>
                          updateCrosshair({ outerLength: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">アウター太さ (THICKNESS)</span>
                        <span className="font-mono font-bold">{ch.outerThickness ?? 2}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={6}
                        step={1}
                        value={ch.outerThickness ?? 2}
                        onChange={(e) =>
                          updateCrosshair({ outerThickness: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">アウターオフセット (OFFSET)</span>
                        <span className="font-mono font-bold">{ch.outerOffset ?? 10}</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={24}
                        step={1}
                        value={ch.outerOffset ?? 10}
                        onChange={(e) =>
                          updateCrosshair({ outerOffset: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">アウター不透明度 (OPACITY)</span>
                        <span className="font-mono font-bold">
                          {Math.round((ch.outerOpacity ?? 0.35) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round((ch.outerOpacity ?? 0.35) * 100)}
                        onChange={(e) =>
                          updateCrosshair({ outerOpacity: parseInt(e.target.value, 10) / 100 })
                        }
                        className="w-full accent-[#00F5D4]"
                      />
                    </div>
                  </div>
                </div>

                {/* Movement & Firing Error Toggles */}
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold">移動エラー (MOVEMENT ERROR)</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        27.5%超で拡大・停止で即収束
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={ch.movementError ?? ch.dynamic}
                      onChange={(e) => updateCrosshair({ movementError: e.target.checked })}
                      className="h-4 w-4 accent-[#FF4655]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold">射撃エラー (FIRING ERROR)</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">リコイル蓄積に連動して拡大</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={ch.firingError ?? ch.dynamic}
                      onChange={(e) => updateCrosshair({ firingError: e.target.checked })}
                      className="h-4 w-4 accent-[#FF4655]"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* === 4. VIDEO / GRAPHICS TAB (グラフィック設定) === */}
          {tab === 'video' && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  VIDEO &amp; GRAPHICS SETTINGS
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  表示設定・レンダリング解像度・品質プリセット（WebGLレンダラーと直接連動）
                </div>
              </div>

              {/* Display Info & Fullscreen */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="text-[10px] text-[#ECE8E1]/55">表示解像度 (DISPLAY)</div>
                  <div className="mt-1 font-mono text-base font-bold text-white">
                    {screenW} × {screenH} (16:9基準)
                  </div>
                </div>
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="text-[10px] text-[#ECE8E1]/55">実効レンダリング解像度</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#00F5D4]">
                    {Math.round(screenW * resScale)} × {Math.round(screenH * resScale)} ({Math.round(resScale * 100)}%)
                  </div>
                </div>
                <div className="flex items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">フルスクリーン表示</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">ブラウザ全画面API切替</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    className="cursor-pointer border border-[#00F5D4] bg-[#00F5D4]/15 px-3 py-1.5 text-[11px] font-bold text-[#00F5D4] hover:bg-[#00F5D4]/25"
                  >
                    切替
                  </button>
                </div>
              </div>

              {/* Presets: AUTO, LOW, MEDIUM, HIGH, ULTRA, COMPETITIVE, CUSTOM */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span>品質プリセット (QUALITY PRESETS)</span>
                  <span className="font-mono text-[11px] text-[#00F5D4] tabular-nums">
                    実効品質: {GRAPHICS_QUALITY_LABELS_JA[effectiveGraphicsQuality || 'high']}
                    {typeof currentFps === 'number' && currentFps > 0 ? ` (${currentFps} FPS)` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-7">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ graphicsQuality: 'auto' })}
                    className={`cursor-pointer border py-2 text-xs font-bold ${
                      (settings.graphicsQuality || 'auto') === 'auto'
                        ? 'border-[#00F5D4] bg-[#00F5D4]/20 text-[#00F5D4]'
                        : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                    }`}
                  >
                    AUTO (60FPS)
                  </button>
                  {(
                    [
                      { id: 'low', q: 'low', label: 'LOW' },
                      { id: 'medium', q: 'medium', label: 'MEDIUM' },
                      { id: 'high', q: 'high', label: 'HIGH' },
                      { id: 'ultra', q: 'ultra', label: 'ULTRA' },
                      { id: 'competitive', q: 'very_low', label: 'COMPETITIVE' },
                      { id: 'custom', q: null, label: 'CUSTOM' },
                    ] as Array<{ id: GraphicsPresetId; q: GraphicsQuality | null; label: string }>
                  ).map((p) => {
                    const active =
                      settings.graphicsPreset === p.id ||
                      (p.q && settings.graphicsQuality === p.q && settings.graphicsPreset !== 'custom');
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyGraphicsPreset(p.id)}
                        className={`cursor-pointer border py-2 text-[11px] font-bold ${
                          active
                            ? 'border-[#FF4655] bg-[#FF4655]/25 text-white'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 text-[10px] text-[#ECE8E1]/55">
                  ※COMPETITIVE（競技設定）はポストエフェクト・影・パーティクルを抑えて視認性とFPSを最大化します。遮蔽物や当たり判定は変化しません。
                </div>
              </div>

              {/* Render Resolution Scale & FPS Limit */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>解像度スケール (50%〜100%)</span>
                    <span className="font-mono text-base font-bold text-[#00F5D4]">
                      {Math.round(resScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={5}
                    value={Math.round(resScale * 100)}
                    onChange={(e) =>
                      onUpdateSettings({
                        graphicsPreset: 'custom',
                        resolutionScale: parseInt(e.target.value, 10) / 100,
                      })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span>FPS上限 (FPS LIMIT)</span>
                    <span className="font-mono text-xs text-[#00F5D4]">
                      {(settings.fpsLimit ?? 0) === 0 ? '無制限 (VSync)' : `${settings.fpsLimit} FPS`}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      { value: 0, label: '無制限' },
                      { value: 60, label: '60' },
                      { value: 120, label: '120' },
                      { value: 144, label: '144' },
                      { value: 240, label: '240' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateSettings({ fpsLimit: opt.value })}
                        className={`cursor-pointer border py-1.5 font-mono text-xs font-bold ${
                          (settings.fpsLimit ?? 0) === opt.value
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Renderer-Backed Individual Graphics Controls */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-1.5 text-xs font-bold">影品質 (SHADOW QUALITY)</div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['off', 'low', 'medium', 'high'] as const).map((sq) => (
                      <button
                        key={sq}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ graphicsPreset: 'custom', shadowQuality: sq })
                        }
                        className={`cursor-pointer border py-1 text-[10px] font-bold uppercase ${
                          (settings.shadowQuality ?? 'high') === sq
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-white/10 bg-[#121d29] text-white/60'
                        }`}
                      >
                        {sq}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-1.5 text-xs font-bold">パーティクル・エフェクト品質</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'medium', 'high'] as const).map((pq) => (
                      <button
                        key={pq}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ graphicsPreset: 'custom', particleQuality: pq })
                        }
                        className={`cursor-pointer border py-1 text-[10px] font-bold uppercase ${
                          (settings.particleQuality ?? 'high') === pq
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-white/10 bg-[#121d29] text-white/60'
                        }`}
                      >
                        {pq}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-1.5 text-xs font-bold">描画距離 (DRAW DISTANCE)</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['near', 'medium', 'far'] as const).map((dd) => (
                      <button
                        key={dd}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ graphicsPreset: 'custom', drawDistance: dd })
                        }
                        className={`cursor-pointer border py-1 text-[10px] font-bold uppercase ${
                          (settings.drawDistance ?? 'far') === dd
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-white/10 bg-[#121d29] text-white/60'
                        }`}
                      >
                        {dd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">ブルーム・ポストエフェクト (BLOOM)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      アビリティ発光・マズルフラッシュの光彩表現
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.bloomEnabled !== false}
                    onChange={(e) =>
                      onUpdateSettings({
                        graphicsPreset: 'custom',
                        bloomEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">アンチエイリアス (ANTIALIAS)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      ジャギー軽減（WebGLコンテキスト再初期化時に完全適用）
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.antialiasEnabled !== false}
                    onChange={(e) =>
                      onUpdateSettings({
                        graphicsPreset: 'custom',
                        antialiasEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>
              </div>

              {/* Performance Overlay Mode */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span>パフォーマンスモニター表示 [F3]</span>
                  <span className="font-mono text-[10px] text-[#ECE8E1]/55">
                    実測FPS / Frame Timeグラフ / 1% Low / Draw Calls / RTT
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'off', label: 'OFF (非表示)' },
                      { id: 'simple', label: 'SIMPLE (簡易)' },
                      { id: 'detailed', label: 'DETAILED (グラフ+詳細)' },
                    ] as Array<{ id: PerfMonitorMode; label: string }>
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => onUpdateSettings({ perfMonitorMode: pm.id })}
                      className={`cursor-pointer border py-2 font-mono text-[11px] font-bold ${
                        (settings.perfMonitorMode || 'off') === pm.id
                          ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                          : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* === 5. AUDIO TAB (オーディオ設定) === */}
          {tab === 'audio' && (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#ECE8E1]/20 pb-1.5">
                <div>
                  <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    AUDIO CHANNELS &amp; SPATIAL SOUND
                  </div>
                  <div className="text-[11px] text-[#ECE8E1]/60">
                    各チャンネル音量はリアルタイムにWeb Audio APIエンジンへ反映されます
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 border border-white/15 bg-[#0b131c] px-3 py-1.5 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.masterMuted)}
                      onChange={(e) => onUpdateSettings({ masterMuted: e.target.checked })}
                      className="h-4 w-4 accent-[#FF4655]"
                    />
                    <span>全体ミュート</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 border border-white/15 bg-[#0b131c] px-3 py-1.5 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={settings.spatialAudioEnabled !== false}
                      onChange={(e) => onUpdateSettings({ spatialAudioEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                    <span>3D空間定位 (Stereo Pan)</span>
                  </label>
                </div>
              </div>

              {/* Channel Volume Sliders Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    { key: 'volume', label: 'マスター音量 (MASTER)', def: 0.7 },
                    { key: 'weaponVolume', label: '銃声・リロード音量 (WEAPON SFX)', def: 0.85 },
                    { key: 'footstepVolume', label: '足音・着地音量 (FOOTSTEPS)', def: 0.9 },
                    { key: 'abilityVolume', label: 'アビリティ効果音 (ABILITIES)', def: 0.85 },
                    { key: 'killSoundVolume', label: 'キルバナー・ACE効果音 (KILL CHIME)', def: 0.9 },
                    { key: 'announcerVolume', label: '勝敗演出・ファンファーレ (ANNOUNCER)', def: 0.85 },
                    { key: 'uiVolume', label: 'メニュー・UI操作音 (UI SFX)', def: 0.75 },
                    { key: 'bgmVolume', label: 'BGM音量 (MUSIC)', def: 0.6 },
                    { key: 'ambientVolume', label: '環境音 (AMBIENT)', def: 0.65 },
                    { key: 'voiceVolume', label: 'ボイスチャット出力音量', def: 0.8 },
                  ] as const
                ).map((chItem) => {
                  const rawVal = (settings[chItem.key] as number | undefined) ?? chItem.def;
                  return (
                    <div
                      key={chItem.key}
                      className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{chItem.label}</span>
                        <span className="font-mono text-[#00F5D4] tabular-nums">
                          {Math.round(rawVal * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(rawVal * 100)}
                        onChange={(e) =>
                          onUpdateSettings({
                            [chItem.key]: parseInt(e.target.value, 10) / 100,
                          } as Partial<GameSettings>)
                        }
                        className="mt-2 w-full accent-[#00F5D4]"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Quick Sound Test */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                <div className="mb-2 text-[11px] font-bold tracking-wider text-[#00F5D4]">
                  チャンネル別クイック試聴
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <button
                    type="button"
                    onClick={() => audioEngine.playGunshot('vandal', 0, 0, false)}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-1.5 text-xs font-bold hover:border-[#FF4655]"
                  >
                    銃声 (Vandal)
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playFootstep('concrete', 3, -0.45, true)}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-1.5 text-xs font-bold hover:border-[#00F5D4]"
                  >
                    足音 (左3D定位)
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playAbility('recon')}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-1.5 text-xs font-bold hover:border-[#00F5D4]"
                  >
                    アビリティ音
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playKillChime(5, true, true)}
                    className="cursor-pointer border border-amber-400/50 bg-amber-400/10 py-1.5 text-xs font-bold text-amber-300"
                  >
                    キル音 (ACE)
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playRoundResult(true)}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-1.5 text-xs font-bold hover:border-[#00F5D4]"
                  >
                    勝敗ファンファーレ
                  </button>
                </div>
              </div>

              {/* Launch Full Sound Manager */}
              <div className="flex flex-wrap items-center justify-between gap-4 border border-[#00F5D4]/45 bg-[#00F5D4]/10 p-3.5">
                <div>
                  <div className="text-xs font-bold text-[#ECE8E1]">
                    カスタムサウンドマネージャー（外部音源インポート＆IndexedDB保存）
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#ECE8E1]/70">
                    武器発砲音・リロード音・1st〜5thキル音を個別または一括インポートできます。
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSoundManager}
                  className="cursor-pointer bg-[#00F5D4] px-4 py-1.5 text-xs font-bold text-[#0f1923] hover:bg-[#7BF1A8]"
                >
                  サウンドマネージャーを開く
                </button>
              </div>
            </div>
          )}

          {/* === 6. NETWORK & COMMUNICATION TAB (通信・チャット設定) === */}
          {tab === 'network' && (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  NETWORK, SYNC &amp; COMMUNICATION
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  オンライン同期補間・パケット送信レート・テキスト/ボイスチャット制御
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>エンティティ補間バッファ (INTERPOLATION)</span>
                    <span className="font-mono text-[#00F5D4]">
                      {settings.networkInterpDelayMs ?? 45} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={settings.networkInterpDelayMs ?? 45}
                    onChange={(e) =>
                      onUpdateSettings({ networkInterpDelayMs: parseInt(e.target.value, 10) })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                  <div className="mt-1 text-[10px] text-[#ECE8E1]/55">
                    低くすると応答性が向上し、高くすると高ジッター回線での他プレイヤー移動が滑らかになります。
                  </div>
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span>目標同期チックレート (PACKET RATE)</span>
                    <span className="font-mono text-[#00F5D4]">
                      {settings.packetRateHz ?? 30} Hz
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([20, 30, 60] as const).map((hz) => (
                      <button
                        key={hz}
                        type="button"
                        onClick={() => onUpdateSettings({ packetRateHz: hz })}
                        className={`cursor-pointer border py-2 font-mono text-xs font-bold ${
                          (settings.packetRateHz ?? 30) === hz
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-white/15 bg-[#121d29] text-white/70'
                        }`}
                      >
                        {hz} Hz
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Text Chat & Voice Chat Settings */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">チームテキストチャット表示</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      味方チームのチャットメッセージと作戦ピン履歴を表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.textChatTeamEnabled !== false}
                    onChange={(e) => onUpdateSettings({ textChatTeamEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">全体テキストチャット (ALL CHAT)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      相手チームを含む全体チャットメッセージを表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.textChatAllEnabled !== false}
                    onChange={(e) => onUpdateSettings({ textChatAllEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>
              </div>

              {/* Microphone Permission Verification (Explicit User Action Only) */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#ECE8E1]">
                      ボイスチャット入力・マイク権限確認
                    </div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      ※ブラウザ規約に従い、下のボタンを押した時のみマイク権限 (`getUserMedia`) を要求します。
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestMicPermission}
                    className="cursor-pointer border border-[#00F5D4] bg-[#00F5D4]/15 px-3 py-1.5 text-xs font-bold text-[#00F5D4] hover:bg-[#00F5D4]/25"
                  >
                    マイク接続テストを実行
                  </button>
                </div>
                <div className="font-mono text-[11px]">
                  ステータス:{' '}
                  {micPermissionState === 'idle' && (
                    <span className="text-white/60">未確認（ボタン押下で権限確認）</span>
                  )}
                  {micPermissionState === 'granted' && (
                    <span className="text-emerald-300">マイク利用可能 (権限許可済み)</span>
                  )}
                  {micPermissionState === 'denied' && (
                    <span className="text-rose-400">
                      マイク権限が拒否またはデバイス未接続です（テキストチャット・ピンは利用可能）
                    </span>
                  )}
                  {micPermissionState === 'unsupported' && (
                    <span className="text-amber-300">このブラウザ環境では音声入力API非対応です</span>
                  )}
                </div>
              </div>

              {/* Architecture & Security Transparency Note (Section 18) */}
              <div className="border border-white/10 bg-[#081018] p-3.5 text-[11px] leading-relaxed text-[#ECE8E1]/70">
                <div className="mb-1 font-mono text-[10px] font-bold tracking-wider text-cyan-300">
                  ONLINE TRANSPORT &amp; HOST-AUTHORITATIVE SPECIFICATION
                </div>
                ・オンライン対戦は PeerJS (WebRTC DataChannel) + 同一オリジン BroadcastChannel によるホスト権威（Host-Authoritative）方式で動作します。
                <br />
                ・ホストは受信パケットの座標（NaN/無限大）・移動速度・射撃クールダウン・ダメージ値・クレジットを検証し、不正パケットを破棄します。
                <br />
                ・専用クラウドゲームサーバーを持たないブラウザP2P構成のため、ホスト切断時はローカルBOTまたはロビー復帰へ安全にフォールバックします。
              </div>
            </div>
          )}

          {/* === 7. MINIMAP & HUD TAB (HUD設定) === */}
          {tab === 'minimap_hud' && (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  MINIMAP &amp; HUD SETTINGS
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  ミニマップ回転・中心固定・サイズ・ズーム・視界コーン・HUDスケール
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>ミニマップサイズ</span>
                    <span className="font-mono text-[#00F5D4] tabular-nums">
                      {settings.minimapSize ?? 212} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={160}
                    max={250}
                    step={6}
                    value={settings.minimapSize ?? 212}
                    onChange={(e) =>
                      onUpdateSettings({ minimapSize: parseInt(e.target.value, 10) })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>ミニマップズーム</span>
                    <span className="font-mono text-[#00F5D4] tabular-nums">
                      {(settings.minimapZoom ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={85}
                    max={145}
                    step={5}
                    value={Math.round((settings.minimapZoom ?? 1) * 100)}
                    onChange={(e) =>
                      onUpdateSettings({ minimapZoom: parseInt(e.target.value, 10) / 100 })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div>
                    <div className="text-xs font-bold">ミニマップ回転 (ROTATE)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      ON: プレイヤー視点方向に追従回転 / OFF: 北固定
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.minimapRotate)}
                    onChange={(e) => onUpdateSettings({ minimapRotate: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div>
                    <div className="text-xs font-bold">プレイヤーを中心固定 (KEEP CENTERED)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      自機位置を常にミニマップ中央に維持
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.minimapKeepCentered !== false}
                    onChange={(e) => onUpdateSettings({ minimapKeepCentered: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div>
                    <div className="text-xs font-bold">味方視界コーン表示 (VISION CONES)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      ミニマップ上に味方の視線方向コーンを表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.minimapVisionCones !== false}
                    onChange={(e) => onUpdateSettings({ minimapVisionCones: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div>
                    <div className="text-xs font-bold">エリア名称表示 (REGION CALLOUTS)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      A SITE / MID / B MAIN 等のエリア名を表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.minimapShowCallouts !== false}
                    onChange={(e) => onUpdateSettings({ minimapShowCallouts: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div>
                    <div className="text-xs font-bold">コンバットレポート表示</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      デス時・ラウンド終了時に部位別ダメージ詳細を表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showCombatReport !== false}
                    onChange={(e) => onUpdateSettings({ showCombatReport: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>HUD 不透明度 / スケール</span>
                    <span className="font-mono text-[#00F5D4]">
                      {Math.round((settings.hudOpacity ?? 1) * 100)}% /{' '}
                      {Math.round((settings.hudScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={75}
                    max={100}
                    step={5}
                    value={Math.round((settings.hudOpacity ?? 1) * 100)}
                    onChange={(e) =>
                      onUpdateSettings({ hudOpacity: parseInt(e.target.value, 10) / 100 })
                    }
                    className="w-full accent-[#00F5D4]"
                  />
                  <input
                    type="range"
                    min={85}
                    max={115}
                    step={5}
                    value={Math.round((settings.hudScale ?? 1) * 100)}
                    onChange={(e) =>
                      onUpdateSettings({ hudScale: parseInt(e.target.value, 10) / 100 })
                    }
                    className="w-full accent-[#00F5D4]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* === 8. ACCESSIBILITY TAB (アクセシビリティ設定) === */}
          {tab === 'accessibility' && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  ACCESSIBILITY &amp; COLORBLIND OPTIONS
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  敵ハイライト色覚サポート・高コントラストUI・視覚軽減設定
                </div>
              </div>

              {/* Enemy Highlight Color (4 Colorblind Presets) */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#ECE8E1]">
                      敵のハイライトカラー (ENEMY HIGHLIGHT COLOR)
                    </div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      色覚特性に合わせて敵シルエット輪郭の発光色を変更します
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => {
                    const active = (settings.enemyHighlightColor || 'red') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ enemyHighlightColor: opt.id })}
                        className={`flex cursor-pointer items-center gap-3 border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#ECE8E1]'
                            : 'border-[#ECE8E1]/15 bg-[#121e2b] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 border border-white/40"
                          style={{ backgroundColor: opt.hex }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{opt.labelJa}</div>
                          <div className="truncate font-mono text-[10px] opacity-70">
                            {opt.subLabelJa}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">高コントラストUI</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      HUDパネルと文字境界のコントラストを強調
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.highContrastHud)}
                    onChange={(e) => onUpdateSettings({ highContrastHud: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">視差・揺れ軽減 (REDUCED MOTION)</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      画面遷移および被弾カメラ揺れを軽減
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.reducedMotion)}
                    onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div>
                    <div className="text-xs font-bold">音響字幕・視覚インジケーター</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      スパイク警告やアルティメット発動のテキスト通知
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.audioVisualIndicators !== false}
                    onChange={(e) => onUpdateSettings({ audioVisualIndicators: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
