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

const SectionHeading: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div className="mb-1.5 mt-4 flex items-baseline justify-between border-b border-white/10 pb-1.5 first:mt-0">
    <span className="text-xs font-bold tracking-wider text-[#cbd5e1]">{title}</span>
    {subtitle && <span className="text-[10px] text-[#7f93a8]">{subtitle}</span>}
  </div>
);

const SettingRow: React.FC<{
  label: string;
  hint?: string;
  indented?: boolean;
  children: React.ReactNode;
}> = ({ label, hint, indented, children }) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#16212d]/55 px-4 py-2.5 transition-colors hover:bg-[#1b2836]/75 ${
      indented ? 'pl-8' : ''
    }`}
  >
    <div className="flex min-w-0 flex-1 items-center gap-2">
      {indented && <span className="text-xs text-white/35">—</span>}
      <span className="text-xs font-medium text-[#dce5ee]">{label}</span>
      {hint && (
        <span
          title={hint}
          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/30 text-[9px] text-white/65"
        >
          i
        </span>
      )}
    </div>
    <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-[370px]">{children}</div>
  </div>
);

const SegmentedBool: React.FC<{
  value: boolean;
  trueLabel?: string;
  falseLabel?: string;
  onChange: (next: boolean) => void;
}> = ({ value, trueLabel = 'オン', falseLabel = 'オフ', onChange }) => (
  <div className="grid w-full grid-cols-2 gap-1">
    <button
      type="button"
      onClick={() => onChange(true)}
      className={`h-8 cursor-pointer border text-xs font-semibold transition-colors ${
        value
          ? 'border-white/55 bg-[#4a5968] text-white'
          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
      }`}
    >
      {trueLabel}
    </button>
    <button
      type="button"
      onClick={() => onChange(false)}
      className={`h-8 cursor-pointer border text-xs font-semibold transition-colors ${
        !value
          ? 'border-white/55 bg-[#4a5968] text-white'
          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
      }`}
    >
      {falseLabel}
    </button>
  </div>
);

const DiamondSliderRow: React.FC<{
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue?: string | number;
  onChange: (val: number) => void;
  editable?: boolean;
}> = ({ value, min, max, step, displayValue, onChange, editable }) => (
  <div className="flex w-full items-center gap-3">
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={Math.min(max, Math.max(min, value))}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="val-range-diamond flex-1"
    />
    {editable ? (
      <input
        type="number"
        min={min}
        max={max * 2.5}
        step={step}
        value={displayValue ?? value}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="h-8 w-28 border border-white/15 bg-[#25313e] px-2 text-center font-mono text-xs font-semibold text-white tabular-nums focus:border-[#18e6b8] focus:outline-none"
      />
    ) : (
      <div className="flex h-8 w-28 items-center justify-center border border-white/15 bg-[#25313e] font-mono text-xs font-semibold text-white tabular-nums">
        {displayValue ?? value}
      </div>
    )}
  </div>
);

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
    setCodeStatus({ ok: true, msg: 'クロスヘアコードを生成しコピーしました' });
  };

  const handleImportCrosshairCode = () => {
    const decoded = decodeCrosshairCode(codeInput);
    if (!decoded) {
      setCodeStatus({
        ok: false,
        msg: '無効なクロスヘアコードです（RP-CH1;... 形式）',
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
    onUpdateSettings({ savedCrosshairProfiles: [...profiles, nextProfile] });
    setNewProfileName('');
  };

  const handleDuplicateProfile = (prof: SavedCrosshairProfile) => {
    const dup: SavedCrosshairProfile = {
      id: `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${prof.name} (COPY)`.slice(0, 24),
      code: prof.code || encodeCrosshairCode(prof.config),
      config: { ...prof.config },
    };
    onUpdateSettings({ savedCrosshairProfiles: [...profiles, dup] });
  };

  const handleDeleteProfile = (id: string) => {
    onUpdateSettings({ savedCrosshairProfiles: profiles.filter((p) => p.id !== id) });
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
    <div className="val-settings-backdrop fixed inset-0 z-[80] flex flex-col text-[#ece8e1] select-none">
      {/* Top Bar: Left `← | 設定` · Centered Tabs · Right Account/Lobby */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/10 bg-[#0b131d]/75 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiBack();
            onClose();
          }}
          className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#cbd5e1] transition-colors hover:text-white"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#0f1923] font-black">
            ←
          </span>
          <span className="text-white/35">|</span>
          <span className="text-sm font-bold text-[#ece8e1]">設定</span>
        </button>

        <nav className="flex h-full items-stretch gap-2 overflow-x-auto sm:gap-5">
          {(
            [
              { id: 'general', label: '一般' },
              { id: 'keybinds', label: '操作' },
              { id: 'crosshair', label: 'クロスヘア' },
              { id: 'video', label: 'グラフィック' },
              { id: 'audio', label: 'オーディオ' },
              { id: 'network', label: '通信' },
              { id: 'minimap_hud', label: 'HUD' },
              { id: 'accessibility', label: 'アクセシビリティ' },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick(false);
                  setTab(t.id);
                }}
                className={`relative flex h-full cursor-pointer items-center px-2 text-xs font-semibold tracking-wider transition-colors whitespace-nowrap sm:text-[13px] ${
                  active ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ece8e1]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 sm:flex">
          {accountDisplayTag && (
            <span className="font-mono text-[11px] font-semibold text-[#18e6b8]">
              {accountDisplayTag} (DB保存)
            </span>
          )}
          <button
            type="button"
            onClick={onOpenMainMenu}
            className="cursor-pointer border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-white/40 hover:text-white"
          >
            ロビーへ戻る
          </button>
        </div>
      </header>

      {/* Scrollable Centered Settings Body (Matches Screenshot 2) */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto w-full max-w-[920px] pr-2">
          {/* === 1. 一般 === */}
          {tab === 'general' && (
            <div className="space-y-1">
              <SectionHeading title="アカウント" subtitle="設定変更時にアカウントDBへ自動保存" />
              <SettingRow label="接続アカウント" hint="現在ログイン中のRiot ID / プレイヤー識別子">
                <div className="flex h-8 w-full items-center justify-between border border-white/12 bg-[#25313e] px-3 font-mono text-xs text-[#18e6b8]">
                  <span>✓ 認証済み · {accountDisplayTag || 'LOCAL PLAYER'}</span>
                  <span className="text-[10px] text-white/60">DB同期中</span>
                </div>
              </SettingRow>

              <SectionHeading title="アクセシビリティ" />
              <SettingRow label="テキスト言語">
                <select
                  value={settings.language ?? 'ja'}
                  onChange={(e) => onUpdateSettings({ language: e.target.value as 'ja' | 'en' })}
                  className="h-8 w-full cursor-pointer border border-white/15 bg-[#25313e] px-3 text-xs font-medium text-white focus:border-[#18e6b8] focus:outline-none"
                >
                  <option value="ja">日本語 (日本)</option>
                  <option value="en">English (US)</option>
                </select>
              </SettingRow>
              <SettingRow
                label="敵のハイライトカラー"
                hint="色覚サポート用の敵キャラクター輪郭カラー"
              >
                <select
                  value={settings.enemyHighlightColor || 'red'}
                  onChange={(e) =>
                    onUpdateSettings({
                      enemyHighlightColor: e.target.value as GameSettings['enemyHighlightColor'],
                    })
                  }
                  className="h-8 w-full cursor-pointer border border-white/15 bg-[#25313e] px-3 text-xs font-medium text-white focus:border-[#18e6b8] focus:outline-none"
                >
                  {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.labelJa}
                    </option>
                  ))}
                </select>
              </SettingRow>
              <SettingRow label="AI BOT難易度">
                <div className="grid w-full grid-cols-4 gap-1">
                  {(['easy', 'normal', 'hard', 'radiant'] as BotDifficulty[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onUpdateSettings({ botDifficulty: b })}
                      className={`h-8 cursor-pointer border text-[11px] font-bold uppercase ${
                        (settings.botDifficulty ?? 'normal') === b
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SectionHeading
                title="マウス"
                subtitle={`eDPI (800DPI換算): ${Math.round(sensVal * 800)}`}
              />
              <SettingRow label="感度: 照準">
                <DiamondSliderRow
                  min={0.05}
                  max={2.0}
                  step={0.005}
                  value={sensVal}
                  displayValue={Number(sensVal.toFixed(3))}
                  editable
                  onChange={(v) =>
                    onUpdateSettings({ sensitivity: Math.min(5, Math.max(0.01, v)) })
                  }
                />
              </SettingRow>
              <SettingRow label="スコープ感度倍率">
                <DiamondSliderRow
                  min={0.2}
                  max={2.0}
                  step={0.005}
                  value={scopeMultVal}
                  displayValue={Number(scopeMultVal.toFixed(3))}
                  editable
                  onChange={(v) =>
                    onUpdateSettings({
                      scopeSensitivityMultiplier: Math.min(3, Math.max(0.1, v)),
                    })
                  }
                />
              </SettingRow>
              <SettingRow label="ADS感度マルチプライヤー">
                <DiamondSliderRow
                  min={0.2}
                  max={2.0}
                  step={0.005}
                  value={adsMultVal}
                  displayValue={Number(adsMultVal.toFixed(3))}
                  editable
                  onChange={(v) =>
                    onUpdateSettings({
                      adsSensitivityMultiplier: Math.min(3, Math.max(0.1, v)),
                    })
                  }
                />
              </SettingRow>
              <SettingRow label="マウス反転">
                <SegmentedBool
                  value={Boolean(settings.invertY)}
                  onChange={(v) => onUpdateSettings({ invertY: v })}
                />
              </SettingRow>
              <SettingRow
                label="Raw Input Buffer"
                hint="OSポインタ加速を経由しない直接入力要求"
              >
                <SegmentedBool
                  value={settings.rawInput !== false}
                  onChange={(v) => onUpdateSettings({ rawInput: v })}
                />
              </SettingRow>

              <SectionHeading title="マップ" />
              <SettingRow label="回転" hint="プレイヤーの視点方向に応じてミニマップを回転">
                <SegmentedBool
                  value={Boolean(settings.minimapRotate)}
                  trueLabel="回転"
                  falseLabel="固定"
                  onChange={(v) => onUpdateSettings({ minimapRotate: v })}
                />
              </SettingRow>
              <SettingRow label="プレイヤーを中心固定" indented>
                <SegmentedBool
                  value={settings.minimapKeepCentered !== false}
                  trueLabel="常に中心"
                  falseLabel="マップ固定"
                  onChange={(v) => onUpdateSettings({ minimapKeepCentered: v })}
                />
              </SettingRow>
              <SettingRow label="ミニマップサイズ">
                <DiamondSliderRow
                  min={160}
                  max={250}
                  step={2}
                  value={settings.minimapSize ?? 212}
                  displayValue={`${(((settings.minimapSize ?? 212) / 180)).toFixed(2)}`}
                  onChange={(v) => onUpdateSettings({ minimapSize: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="ミニマップズーム">
                <DiamondSliderRow
                  min={0.85}
                  max={1.45}
                  step={0.05}
                  value={settings.minimapZoom ?? 1.0}
                  displayValue={(settings.minimapZoom ?? 1.0).toFixed(2)}
                  onChange={(v) => onUpdateSettings({ minimapZoom: v })}
                />
              </SettingRow>

              <SectionHeading title="その他・リセット" />
              <SettingRow label="マウスホイールで武器・ナイフ切替">
                <SegmentedBool
                  value={settings.mouseWheelWeaponSwitch !== false}
                  onChange={(v) => onUpdateSettings({ mouseWheelWeaponSwitch: v })}
                />
              </SettingRow>
              <SettingRow label="チュートリアルヒント表示">
                <SegmentedBool
                  value={settings.showTutorialHints !== false}
                  onChange={(v) => onUpdateSettings({ showTutorialHints: v })}
                />
              </SettingRow>
              <SettingRow label="システム・パーティー通知表示">
                <SegmentedBool
                  value={settings.showNotifications !== false}
                  onChange={(v) => onUpdateSettings({ showNotifications: v })}
                />
              </SettingRow>
              <SettingRow label="全設定を初期状態に戻す">
                {!confirmResetAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(true)}
                    className="h-8 w-full cursor-pointer border border-[#ff4655]/50 bg-[#ff4655]/15 text-xs font-bold text-[#ff8a93] hover:bg-[#ff4655] hover:text-white"
                  >
                    初期値にリセット
                  </button>
                ) : (
                  <div className="grid w-full grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ ...DEFAULT_SETTINGS });
                        setConfirmResetAll(false);
                      }}
                      className="h-8 cursor-pointer bg-[#ff4655] text-xs font-black text-white"
                    >
                      確定リセット
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="h-8 cursor-pointer border border-white/20 bg-[#25313e] text-xs text-white"
                    >
                      キャンセル
                    </button>
                  </div>
                )}
              </SettingRow>
            </div>
          )}

          {/* === 2. 操作 (KEYBINDS) === */}
          {tab === 'keybinds' && (
            <KeybindsEditor
              keybinds={settings.keybinds}
              onChangeKeybinds={(next) => onUpdateSettings({ keybinds: next })}
            />
          )}

          {/* === 3. クロスヘア === */}
          {tab === 'crosshair' && (
            <div className="space-y-4">
              {/* Top Live Preview + Scope Tabs + Presets + Code Import/Export */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-6">
                  <div className="flex items-center justify-between">
                    <div className="grid grid-cols-3 gap-1 text-[11px] font-bold">
                      {(
                        [
                          { id: 'primary', label: 'メイン' },
                          { id: 'ads', label: 'ADS照準' },
                          { id: 'sniper', label: 'スナイパー' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setCrosshairScopeTab(st.id)}
                          className={`cursor-pointer border px-3 py-1 ${
                            crosshairScopeTab === st.id
                              ? 'border-white/55 bg-[#4a5968] text-white'
                              : 'border-white/12 bg-[#25313e] text-[#9fb2c5]'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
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
                              ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                              : 'border-white/15 text-white/60'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className="relative flex h-44 w-full items-center justify-center border border-white/20"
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

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSimMoving((v) => !v)}
                      className={`h-8 cursor-pointer border text-[11px] font-bold ${
                        simMoving
                          ? 'border-[#ff4655] bg-[#ff4655]/25 text-white'
                          : 'border-white/15 bg-[#1b2735] text-[#cbd5e1]'
                      }`}
                    >
                      {simMoving ? '移動エラー試写: ON' : '移動エラー試写'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimFiring((v) => !v)}
                      className={`h-8 cursor-pointer border text-[11px] font-bold ${
                        simFiring
                          ? 'border-[#ff4655] bg-[#ff4655]/25 text-white'
                          : 'border-white/15 bg-[#1b2735] text-[#cbd5e1]'
                      }`}
                    >
                      {simFiring ? '射撃エラー試写: ON' : '射撃エラー試写'}
                    </button>
                  </div>
                </div>

                {/* Pro Presets, Crosshair Code & Saved Profiles */}
                <div className="space-y-2.5 lg:col-span-6">
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRO_CROSSHAIR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => updateCrosshair(preset.config)}
                        className="cursor-pointer border border-white/15 bg-[#182330] px-3 py-2 text-left hover:border-[#18e6b8]"
                      >
                        <div className="font-valorant text-base font-bold leading-none text-white">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#9fb2c5]">{preset.desc}</div>
                      </button>
                    ))}
                  </div>

                  <div className="border border-white/12 bg-[#16212d]/70 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#18e6b8]">
                      <span>CROSSHAIR CODE</span>
                      <button
                        type="button"
                        onClick={handleExportCrosshairCode}
                        className="cursor-pointer underline hover:text-white"
                      >
                        コード書き出し
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value)}
                        placeholder="RP-CH1;00F5D4;4;2;2;100;..."
                        className="flex-1 border border-white/15 bg-[#0c141d] px-2 py-1 font-mono text-[11px] text-white focus:border-[#18e6b8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleImportCrosshairCode}
                        className="cursor-pointer bg-[#ff4655] px-3 py-1 text-[10px] font-bold text-white"
                      >
                        読込
                      </button>
                    </div>
                    {codeStatus && (
                      <div className={`text-[10px] ${codeStatus.ok ? 'text-[#18e6b8]' : 'text-rose-400'}`}>
                        {codeStatus.msg}
                      </div>
                    )}
                  </div>

                  <div className="border border-white/12 bg-[#16212d]/70 p-2.5 space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        placeholder="新規プロファイル名"
                        className="flex-1 border border-white/15 bg-[#0c141d] px-2 py-1 text-[11px] text-white focus:border-[#18e6b8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSaveProfile}
                        className="cursor-pointer border border-[#18e6b8] bg-[#18e6b8]/15 px-2.5 py-1 text-[10px] font-bold text-[#18e6b8]"
                      >
                        プロファイル保存
                      </button>
                    </div>
                    {profiles.length > 0 && (
                      <div className="max-h-20 space-y-1 overflow-y-auto">
                        {profiles.map((prof) => (
                          <div
                            key={prof.id}
                            className="flex items-center justify-between border border-white/10 bg-[#0b131c] px-2 py-1 text-[10px]"
                          >
                            <span className="truncate font-bold text-white">{prof.name}</span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => onUpdateSettings({ crosshair: { ...prof.config } })}
                                className="cursor-pointer text-[#18e6b8]"
                              >
                                適用
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateProfile(prof)}
                                className="cursor-pointer text-white/70"
                              >
                                複製
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProfile(prof.id)}
                                className="cursor-pointer text-[#ff4655]"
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
              </div>

              {/* Clean VALORANT-Row Sliders */}
              <SectionHeading title="クロスヘア全般" />
              <SettingRow label="クロスヘアカラー">
                <div className="flex w-full flex-wrap justify-end gap-1.5">
                  {CROSSHAIR_COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateCrosshair({ color: c.hex })}
                      className={`flex h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-[11px] font-bold ${
                        ch.color.toUpperCase() === c.hex.toUpperCase()
                          ? 'border-white bg-[#4a5968] text-white'
                          : 'border-white/12 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      <span className="h-3 w-3 border border-black/40" style={{ backgroundColor: c.hex }} />
                      {c.name}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="輪郭 (アウトライン)">
                <SegmentedBool
                  value={ch.outlines ?? true}
                  onChange={(v) => updateCrosshair({ outlines: v })}
                />
              </SettingRow>
              <SettingRow label="輪郭の不透明度" indented>
                <DiamondSliderRow
                  min={10}
                  max={100}
                  step={5}
                  value={Math.round((ch.outlineOpacity ?? 0.75) * 100)}
                  displayValue={`${Math.round((ch.outlineOpacity ?? 0.75) * 100)}%`}
                  onChange={(v) => updateCrosshair({ outlineOpacity: v / 100 })}
                />
              </SettingRow>
              <SettingRow label="輪郭の太さ" indented>
                <DiamondSliderRow
                  min={1}
                  max={4}
                  step={1}
                  value={ch.outlineThickness ?? 1}
                  onChange={(v) => updateCrosshair({ outlineThickness: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="センタードット">
                <SegmentedBool
                  value={Boolean(ch.centerDot)}
                  onChange={(v) => updateCrosshair({ centerDot: v })}
                />
              </SettingRow>
              <SettingRow label="センタードットの太さ" indented>
                <DiamondSliderRow
                  min={1}
                  max={6}
                  step={1}
                  value={ch.centerDotSize ?? 2}
                  onChange={(v) => updateCrosshair({ centerDotSize: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="センタードットの不透明度" indented>
                <DiamondSliderRow
                  min={10}
                  max={100}
                  step={5}
                  value={Math.round((ch.centerDotOpacity ?? 1) * 100)}
                  displayValue={`${Math.round((ch.centerDotOpacity ?? 1) * 100)}%`}
                  onChange={(v) => updateCrosshair({ centerDotOpacity: v / 100 })}
                />
              </SettingRow>

              <SectionHeading title="インナーライン" />
              <SettingRow label="インナーラインの不透明度">
                <DiamondSliderRow
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round((ch.innerOpacity ?? 1) * 100)}
                  displayValue={`${Math.round((ch.innerOpacity ?? 1) * 100)}%`}
                  onChange={(v) => updateCrosshair({ innerOpacity: v / 100 })}
                />
              </SettingRow>
              <SettingRow label="インナーラインの長さ">
                <DiamondSliderRow
                  min={0}
                  max={16}
                  step={1}
                  value={ch.size}
                  onChange={(v) => updateCrosshair({ size: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="インナーラインの太さ">
                <DiamondSliderRow
                  min={1}
                  max={6}
                  step={1}
                  value={ch.thickness}
                  onChange={(v) => updateCrosshair({ thickness: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="インナーラインのオフセット">
                <DiamondSliderRow
                  min={0}
                  max={14}
                  step={1}
                  value={ch.gap}
                  onChange={(v) => updateCrosshair({ gap: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="移動エラー">
                <SegmentedBool
                  value={ch.movementError ?? ch.dynamic}
                  onChange={(v) => updateCrosshair({ movementError: v })}
                />
              </SettingRow>
              <SettingRow label="射撃エラー">
                <SegmentedBool
                  value={ch.firingError ?? ch.dynamic}
                  onChange={(v) => updateCrosshair({ firingError: v })}
                />
              </SettingRow>

              <SectionHeading title="アウターライン" />
              <SettingRow label="アウターラインを表示">
                <SegmentedBool
                  value={Boolean(ch.outerLines)}
                  onChange={(v) => updateCrosshair({ outerLines: v })}
                />
              </SettingRow>
              <SettingRow label="アウターラインの長さ" indented>
                <DiamondSliderRow
                  min={0}
                  max={12}
                  step={1}
                  value={ch.outerLength ?? 2}
                  onChange={(v) => updateCrosshair({ outerLength: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="アウターラインの太さ" indented>
                <DiamondSliderRow
                  min={1}
                  max={6}
                  step={1}
                  value={ch.outerThickness ?? 2}
                  onChange={(v) => updateCrosshair({ outerThickness: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="アウターラインのオフセット" indented>
                <DiamondSliderRow
                  min={2}
                  max={24}
                  step={1}
                  value={ch.outerOffset ?? 10}
                  onChange={(v) => updateCrosshair({ outerOffset: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="アウターラインの不透明度" indented>
                <DiamondSliderRow
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round((ch.outerOpacity ?? 0.35) * 100)}
                  displayValue={`${Math.round((ch.outerOpacity ?? 0.35) * 100)}%`}
                  onChange={(v) => updateCrosshair({ outerOpacity: v / 100 })}
                />
              </SettingRow>
            </div>
          )}

          {/* === 4. グラフィック === */}
          {tab === 'video' && (
            <div className="space-y-1">
              <SectionHeading title="一般・ディスプレイ" />
              <SettingRow label="画面解像度 / 実効解像度">
                <div className="flex h-8 w-full items-center justify-center border border-white/15 bg-[#25313e] font-mono text-xs text-white">
                  {Math.round(screenW * resScale)} × {Math.round(screenH * resScale)} ({Math.round(resScale * 100)}%)
                </div>
              </SettingRow>
              <SettingRow label="フルスクリーン表示">
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="h-8 w-full cursor-pointer border border-white/20 bg-[#25313e] text-xs font-semibold text-white hover:border-[#18e6b8]"
                >
                  フルスクリーン切替
                </button>
              </SettingRow>
              <SettingRow label="FPS上限">
                <div className="grid w-full grid-cols-5 gap-1">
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
                      className={`h-8 cursor-pointer border font-mono text-xs font-bold ${
                        (settings.fpsLimit ?? 0) === opt.value
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SectionHeading
                title="グラフィック品質"
                subtitle={`実効: ${GRAPHICS_QUALITY_LABELS_JA[effectiveGraphicsQuality || 'high']}${
                  typeof currentFps === 'number' && currentFps > 0 ? ` (${currentFps} FPS)` : ''
                }`}
              />
              <SettingRow label="品質プリセット">
                <select
                  value={
                    (settings.graphicsQuality || 'auto') === 'auto'
                      ? 'auto'
                      : settings.graphicsPreset || 'high'
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === 'auto') onUpdateSettings({ graphicsQuality: 'auto' });
                    else applyGraphicsPreset(v as GraphicsPresetId);
                  }}
                  className="h-8 w-full cursor-pointer border border-white/15 bg-[#25313e] px-3 text-xs font-medium text-white"
                >
                  <option value="auto">オート (目標60FPS自動調整)</option>
                  <option value="ultra">ULTRA (最高)</option>
                  <option value="high">HIGH (高)</option>
                  <option value="medium">MEDIUM (中)</option>
                  <option value="low">LOW (低)</option>
                  <option value="competitive">COMPETITIVE (競技向け最大FPS)</option>
                  <option value="custom">CUSTOM (カスタム)</option>
                </select>
              </SettingRow>
              <SettingRow label="解像度スケール">
                <DiamondSliderRow
                  min={50}
                  max={100}
                  step={5}
                  value={Math.round(resScale * 100)}
                  displayValue={`${Math.round(resScale * 100)}%`}
                  onChange={(v) =>
                    onUpdateSettings({ graphicsPreset: 'custom', resolutionScale: v / 100 })
                  }
                />
              </SettingRow>
              <SettingRow label="影品質">
                <div className="grid w-full grid-cols-4 gap-1">
                  {(['off', 'low', 'medium', 'high'] as const).map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsPreset: 'custom', shadowQuality: sq })}
                      className={`h-8 cursor-pointer border text-[11px] font-bold uppercase ${
                        (settings.shadowQuality ?? 'high') === sq
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="パーティクル品質">
                <div className="grid w-full grid-cols-3 gap-1">
                  {(['low', 'medium', 'high'] as const).map((pq) => (
                    <button
                      key={pq}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsPreset: 'custom', particleQuality: pq })}
                      className={`h-8 cursor-pointer border text-[11px] font-bold uppercase ${
                        (settings.particleQuality ?? 'high') === pq
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {pq}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="描画距離">
                <div className="grid w-full grid-cols-3 gap-1">
                  {(['near', 'medium', 'far'] as const).map((dd) => (
                    <button
                      key={dd}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsPreset: 'custom', drawDistance: dd })}
                      className={`h-8 cursor-pointer border text-[11px] font-bold uppercase ${
                        (settings.drawDistance ?? 'far') === dd
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {dd}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="ブルーム (Bloom)">
                <SegmentedBool
                  value={settings.bloomEnabled !== false}
                  onChange={(v) => onUpdateSettings({ graphicsPreset: 'custom', bloomEnabled: v })}
                />
              </SettingRow>
              <SettingRow label="アンチエイリアス">
                <SegmentedBool
                  value={settings.antialiasEnabled !== false}
                  onChange={(v) => onUpdateSettings({ graphicsPreset: 'custom', antialiasEnabled: v })}
                />
              </SettingRow>

              <SectionHeading title="ステータス表示 [F3]" />
              <SettingRow label="クライアントFPS / GPUパフォーマンス表示">
                <div className="grid w-full grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'off', label: '非表示' },
                      { id: 'simple', label: '簡易' },
                      { id: 'detailed', label: '詳細' },
                    ] as Array<{ id: PerfMonitorMode; label: string }>
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => onUpdateSettings({ perfMonitorMode: pm.id })}
                      className={`h-8 cursor-pointer border text-xs font-semibold ${
                        (settings.perfMonitorMode || 'off') === pm.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </SettingRow>
            </div>
          )}

          {/* === 5. オーディオ === */}
          {tab === 'audio' && (
            <div className="space-y-1">
              <SectionHeading title="サウンド全般" />
              <SettingRow label="全体ミュート">
                <SegmentedBool
                  value={Boolean(settings.masterMuted)}
                  onChange={(v) => onUpdateSettings({ masterMuted: v })}
                />
              </SettingRow>
              <SettingRow label="HRTF / 3D空間定位オーディオ">
                <SegmentedBool
                  value={settings.spatialAudioEnabled !== false}
                  onChange={(v) => onUpdateSettings({ spatialAudioEnabled: v })}
                />
              </SettingRow>

              <SectionHeading title="チャンネル別音量" />
              {(
                [
                  { key: 'volume', label: 'マスター音量', def: 0.7 },
                  { key: 'weaponVolume', label: '効果音（銃声・リロード）', def: 0.85 },
                  { key: 'footstepVolume', label: '足音・着地音量', def: 0.9 },
                  { key: 'abilityVolume', label: 'アビリティ効果音', def: 0.85 },
                  { key: 'killSoundVolume', label: 'キルバナー音', def: 0.9 },
                  { key: 'announcerVolume', label: 'エージェント / アナウンサーボイス', def: 0.85 },
                  { key: 'uiVolume', label: 'UI・メニュー操作音', def: 0.75 },
                  { key: 'bgmVolume', label: 'BGM音量', def: 0.6 },
                  { key: 'ambientVolume', label: '環境音', def: 0.65 },
                  { key: 'voiceVolume', label: 'ボイスチャット出力音量', def: 0.8 },
                ] as const
              ).map((chItem) => {
                const rawVal = (settings[chItem.key] as number | undefined) ?? chItem.def;
                return (
                  <SettingRow key={chItem.key} label={chItem.label}>
                    <DiamondSliderRow
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(rawVal * 100)}
                      displayValue={`${Math.round(rawVal * 100)}%`}
                      onChange={(v) =>
                        onUpdateSettings({ [chItem.key]: v / 100 } as Partial<GameSettings>)
                      }
                    />
                  </SettingRow>
                );
              })}

              <SectionHeading title="試聴・外部サウンド管理" />
              <SettingRow label="サウンド試聴">
                <div className="grid w-full grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => audioEngine.playGunshot('vandal', 0, 0, false)}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[11px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    銃声
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playFootstep('concrete', 3, -0.45, true)}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[11px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    足音 (左3D)
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playKillChime(5, true, true)}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[11px] font-semibold text-amber-300 hover:border-amber-300"
                  >
                    ACE音
                  </button>
                </div>
              </SettingRow>
              <SettingRow label="カスタムサウンドマネージャー">
                <button
                  type="button"
                  onClick={onOpenSoundManager}
                  className="h-8 w-full cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 text-xs font-bold text-[#18e6b8] hover:bg-[#18e6b8] hover:text-[#0f1923]"
                >
                  サウンドマネージャーを開く (IndexedDB保存)
                </button>
              </SettingRow>
            </div>
          )}

          {/* === 6. 通信 === */}
          {tab === 'network' && (
            <div className="space-y-1">
              <SectionHeading title="ネットワークバッファ・同期" />
              <SettingRow label="ネットワークバッファリング">
                <DiamondSliderRow
                  min={20}
                  max={100}
                  step={5}
                  value={settings.networkInterpDelayMs ?? 45}
                  displayValue={`${settings.networkInterpDelayMs ?? 45} ms`}
                  onChange={(v) => onUpdateSettings({ networkInterpDelayMs: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="同期パケットレート">
                <div className="grid w-full grid-cols-3 gap-1">
                  {([20, 30, 60] as const).map((hz) => (
                    <button
                      key={hz}
                      type="button"
                      onClick={() => onUpdateSettings({ packetRateHz: hz })}
                      className={`h-8 cursor-pointer border font-mono text-xs font-bold ${
                        (settings.packetRateHz ?? 30) === hz
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {hz} Hz
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SectionHeading title="テキスト / ボイスチャット" />
              <SettingRow label="チームチャット表示">
                <SegmentedBool
                  value={settings.textChatTeamEnabled !== false}
                  onChange={(v) => onUpdateSettings({ textChatTeamEnabled: v })}
                />
              </SettingRow>
              <SettingRow label="全体チャット (ALL) 表示">
                <SegmentedBool
                  value={settings.textChatAllEnabled !== false}
                  onChange={(v) => onUpdateSettings({ textChatAllEnabled: v })}
                />
              </SettingRow>
              <SettingRow label="マイク権限テスト">
                <div className="flex w-full items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRequestMicPermission}
                    className="h-8 flex-1 cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 text-xs font-bold text-[#18e6b8]"
                  >
                    テスト実行
                  </button>
                  <span className="font-mono text-[11px] text-[#cbd5e1]">
                    {micPermissionState === 'idle'
                      ? '未確認'
                      : micPermissionState === 'granted'
                      ? '利用可能 ✓'
                      : micPermissionState === 'denied'
                      ? '拒否/未接続'
                      : '非対応'}
                  </span>
                </div>
              </SettingRow>
            </div>
          )}

          {/* === 7. HUD === */}
          {tab === 'minimap_hud' && (
            <div className="space-y-1">
              <SectionHeading title="ミニマップ設定" />
              <SettingRow label="回転">
                <SegmentedBool
                  value={Boolean(settings.minimapRotate)}
                  trueLabel="回転"
                  falseLabel="固定"
                  onChange={(v) => onUpdateSettings({ minimapRotate: v })}
                />
              </SettingRow>
              <SettingRow label="プレイヤーを中心固定" indented>
                <SegmentedBool
                  value={settings.minimapKeepCentered !== false}
                  onChange={(v) => onUpdateSettings({ minimapKeepCentered: v })}
                />
              </SettingRow>
              <SettingRow label="ミニマップサイズ">
                <DiamondSliderRow
                  min={160}
                  max={250}
                  step={6}
                  value={settings.minimapSize ?? 212}
                  displayValue={`${settings.minimapSize ?? 212} px`}
                  onChange={(v) => onUpdateSettings({ minimapSize: Math.round(v) })}
                />
              </SettingRow>
              <SettingRow label="ミニマップズーム">
                <DiamondSliderRow
                  min={85}
                  max={145}
                  step={5}
                  value={Math.round((settings.minimapZoom ?? 1) * 100)}
                  displayValue={`${(settings.minimapZoom ?? 1).toFixed(2)}x`}
                  onChange={(v) => onUpdateSettings({ minimapZoom: v / 100 })}
                />
              </SettingRow>
              <SettingRow label="味方視界コーン表示">
                <SegmentedBool
                  value={settings.minimapVisionCones !== false}
                  onChange={(v) => onUpdateSettings({ minimapVisionCones: v })}
                />
              </SettingRow>
              <SettingRow label="エリアコールアウト名表示">
                <SegmentedBool
                  value={settings.minimapShowCallouts !== false}
                  onChange={(v) => onUpdateSettings({ minimapShowCallouts: v })}
                />
              </SettingRow>

              <SectionHeading title="HUD表示" />
              <SettingRow label="コンバットレポート表示">
                <SegmentedBool
                  value={settings.showCombatReport !== false}
                  onChange={(v) => onUpdateSettings({ showCombatReport: v })}
                />
              </SettingRow>
              <SettingRow label="HUD不透明度">
                <DiamondSliderRow
                  min={75}
                  max={100}
                  step={5}
                  value={Math.round((settings.hudOpacity ?? 1) * 100)}
                  displayValue={`${Math.round((settings.hudOpacity ?? 1) * 100)}%`}
                  onChange={(v) => onUpdateSettings({ hudOpacity: v / 100 })}
                />
              </SettingRow>
              <SettingRow label="HUDスケール">
                <DiamondSliderRow
                  min={85}
                  max={115}
                  step={5}
                  value={Math.round((settings.hudScale ?? 1) * 100)}
                  displayValue={`${Math.round((settings.hudScale ?? 1) * 100)}%`}
                  onChange={(v) => onUpdateSettings({ hudScale: v / 100 })}
                />
              </SettingRow>
            </div>
          )}

          {/* === 8. アクセシビリティ === */}
          {tab === 'accessibility' && (
            <div className="space-y-1">
              <SectionHeading title="色覚サポート・敵ハイライト" />
              <SettingRow label="敵のハイライトカラー">
                <select
                  value={settings.enemyHighlightColor || 'red'}
                  onChange={(e) =>
                    onUpdateSettings({
                      enemyHighlightColor: e.target.value as GameSettings['enemyHighlightColor'],
                    })
                  }
                  className="h-8 w-full cursor-pointer border border-white/15 bg-[#25313e] px-3 text-xs font-medium text-white"
                >
                  {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.labelJa} ({opt.subLabelJa})
                    </option>
                  ))}
                </select>
              </SettingRow>

              <SectionHeading title="視覚・快適性オプション" />
              <SettingRow label="高コントラストHUD">
                <SegmentedBool
                  value={Boolean(settings.highContrastHud)}
                  onChange={(v) => onUpdateSettings({ highContrastHud: v })}
                />
              </SettingRow>
              <SettingRow label="視覚エフェクト・画面揺れ軽減">
                <SegmentedBool
                  value={Boolean(settings.reducedMotion)}
                  onChange={(v) => onUpdateSettings({ reducedMotion: v })}
                />
              </SettingRow>
              <SettingRow label="全体テキストチャットを表示">
                <SegmentedBool
                  value={settings.textChatAllEnabled !== false}
                  onChange={(v) => onUpdateSettings({ textChatAllEnabled: v })}
                />
              </SettingRow>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Center Cream Close Button (Matching Screenshot 2) */}
      <footer className="flex shrink-0 items-center justify-center border-t border-white/10 bg-[#0b131d]/85 py-3">
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiConfirm();
            onClose();
          }}
          className="cursor-pointer border border-white/50 bg-[#ece8e1] px-10 py-2 text-xs font-bold tracking-[0.12em] text-[#0f1923] shadow-lg ring-1 ring-white/40 ring-offset-2 ring-offset-[#0b131d] transition-colors hover:bg-white"
        >
          設定を閉じる
        </button>
      </footer>
    </div>
  );
};
