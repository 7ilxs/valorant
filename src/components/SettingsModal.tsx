import React, { useState } from 'react';
import { audioEngine } from '../game/audio';
import { getWeaponFireSlotId } from '../game/soundStore';
import {
  AUDIO_SOURCE_MODE_OPTIONS,
  BOT_MODEL_STYLE_OPTIONS,
  BULLET_IMPACT_STYLE_OPTIONS,
  DEFAULT_SETTINGS,
  ENEMY_HIGHLIGHT_OPTIONS,
  FLASH_SCREEN_MODE_OPTIONS,
  GUN_SOUND_PRESET_OPTIONS,
  HIT_EFFECT_MODE_OPTIONS,
  KILL_SOUND_PRESET_OPTIONS,
  resolveEnemyHighlightHex,
} from '../game/constants';
import { GRAPHICS_QUALITY_LABELS_JA } from '../game/webglUtils';
import {
  BotDifficulty,
  BotModelStyle,
  BulletImpactStyle,
  CrosshairSettings,
  FlashScreenMode,
  GameSettings,
  GraphicsPresetId,
  GraphicsQuality,
  HitEffectMode,
  PerfMonitorMode,
  ResolvedGraphicsQuality,
  SavedCrosshairProfile,
} from '../game/types';
import {
  encodeValorantCrosshairCode,
  parseAnyCrosshairCode,
  PRO_CROSSHAIR_PRESETS,
  VALORANT_COLOR_PALETTE,
} from '../game/crosshairCodec';
import { computeSensitivityTelemetry } from '../game/sensitivityCalc';
import { KeybindsEditor } from './KeybindsEditor';
import { ValorantCrosshairRenderer, ValorantSniperReticle } from './ValorantCrosshair';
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
  ...VALORANT_COLOR_PALETTE.map((c) => ({ name: c.nameJa, hex: c.hex })),
  { name: 'ミント', hex: '#00F5D4' },
];

export function encodeCrosshairCode(ch: CrosshairSettings): string {
  return encodeValorantCrosshairCode(ch);
}

export function decodeCrosshairCode(raw: string): CrosshairSettings | null {
  const bundle = parseAnyCrosshairCode(raw);
  return bundle ? bundle.primary : null;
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
  const [previewBg, setPreviewBg] = useState<'bright' | 'map' | 'black'>('map');
  const [previewZoom, setPreviewZoom] = useState<1 | 4>(1);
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

  const primaryCh = settings.crosshair;
  const useSeparateAds = Boolean(settings.useSeparateAdsCrosshair);
  const useSeparateSniper = Boolean(settings.useSeparateSniperCrosshair);
  const activeAdsCh: CrosshairSettings = settings.adsCrosshair ?? primaryCh;
  const activeSniperCh: CrosshairSettings = settings.sniperCrosshair ?? {
    ...primaryCh,
    color: '#FF4655',
    centerDot: true,
    centerDotSize: Math.max(2, primaryCh.centerDotSize ?? 2),
    centerDotOpacity: primaryCh.centerDotOpacity ?? 1,
  };
  const ch: CrosshairSettings =
    crosshairScopeTab === 'ads'
      ? useSeparateAds
        ? activeAdsCh
        : primaryCh
      : crosshairScopeTab === 'sniper'
        ? useSeparateSniper
          ? activeSniperCh
          : {
              ...primaryCh,
              centerDot: true,
              centerDotSize: Math.max(2, primaryCh.centerDotSize ?? 2),
            }
        : primaryCh;
  const isEditingInheritedState =
    (crosshairScopeTab === 'ads' && !useSeparateAds) ||
    (crosshairScopeTab === 'sniper' && !useSeparateSniper);

  const sensVal = settings.sensitivity < 0.02 ? 0.3 : settings.sensitivity;
  const dpiVal = settings.mouseDpi ?? 800;
  const adsMultVal = settings.adsSensitivityMultiplier ?? 1.0;
  const scopeMultVal = settings.scopeSensitivityMultiplier ?? 1.0;
  const sensTelemetry = computeSensitivityTelemetry({
    sensitivity: sensVal,
    dpi: dpiVal,
    adsMultiplier: adsMultVal,
    scopeMultiplier: scopeMultVal,
  });
  const profiles: SavedCrosshairProfile[] = settings.savedCrosshairProfiles ?? [];

  const updateCrosshair = (partial: Partial<CrosshairSettings>) => {
    const merged: CrosshairSettings = { ...ch, ...partial };
    const moveErr = merged.movementError ?? merged.dynamic;
    const fireErr = merged.firingError ?? merged.dynamic;
    merged.dynamic = Boolean(moveErr || fireErr);
    if (crosshairScopeTab === 'ads') {
      onUpdateSettings({
        useSeparateAdsCrosshair: true,
        adsCrosshair: merged,
      });
    } else if (crosshairScopeTab === 'sniper') {
      onUpdateSettings({
        useSeparateSniperCrosshair: true,
        sniperCrosshair: merged,
      });
    } else {
      onUpdateSettings({ crosshair: merged });
    }
  };

  const handleExportCrosshairCode = () => {
    const code = encodeValorantCrosshairCode(primaryCh, {
      ads: settings.adsCrosshair,
      sniper: settings.sniperCrosshair,
      useSeparateAds,
      useSeparateSniper,
    });
    setCodeInput(code);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCodeStatus({
      ok: true,
      msg: 'VALORANT標準クロスヘアコードを生成しクリップボードへコピーしました',
    });
  };

  const handleImportCrosshairCode = () => {
    const decoded = parseAnyCrosshairCode(codeInput);
    if (!decoded) {
      setCodeStatus({
        ok: false,
        msg: '無効なコードです（例: 0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0）',
      });
      return;
    }
    const patch: Partial<GameSettings> = {};
    if (crosshairScopeTab === 'ads' && !decoded.ads) {
      patch.useSeparateAdsCrosshair = true;
      patch.adsCrosshair = decoded.primary;
    } else if (crosshairScopeTab === 'sniper' && !decoded.sniper) {
      patch.useSeparateSniperCrosshair = true;
      patch.sniperCrosshair = {
        ...decoded.primary,
        centerDot: decoded.primary.centerDot ?? true,
      };
    } else {
      patch.crosshair = decoded.primary;
      if (decoded.ads) {
        patch.adsCrosshair = decoded.ads;
        patch.useSeparateAdsCrosshair = true;
      }
      if (decoded.sniper) {
        patch.sniperCrosshair = decoded.sniper;
        patch.useSeparateSniperCrosshair = true;
      }
    }
    onUpdateSettings(patch);
    const extraNote =
      decoded.ignoredKeysCount > 0
        ? `（未対応パラメータ ${decoded.ignoredKeysCount} 件は安全にスキップ）`
        : '';
    setCodeStatus({
      ok: true,
      msg: `${decoded.format === 'valorant' ? 'VALORANT' : 'RP-CH1'}コードを適用しました${extraNote}`,
    });
  };

  const handleSaveProfile = () => {
    const name = (newProfileName.trim() || `PROFILE ${profiles.length + 1}`).slice(0, 24);
    const nextProfile: SavedCrosshairProfile = {
      id: `ch-${Date.now()}`,
      name,
      code: encodeValorantCrosshairCode(ch),
      config: { ...ch },
    };
    onUpdateSettings({ savedCrosshairProfiles: [...profiles, nextProfile] });
    setNewProfileName('');
  };

  const handleDuplicateProfile = (prof: SavedCrosshairProfile) => {
    const dup: SavedCrosshairProfile = {
      id: `ch-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${prof.name} (COPY)`.slice(0, 24),
      code: prof.code || encodeValorantCrosshairCode(prof.config),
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

  const highlightEnabled = settings.enemyHighlightEnabled !== false;
  const highlightWidth = settings.enemyHighlightWidth ?? 1.0;
  const highlightIntensity = settings.enemyHighlightIntensity ?? 1.0;
  const highlightWidenAtDistance = settings.enemyHighlightWidenAtDistance !== false;
  const highlightColorId = settings.enemyHighlightColor || 'red';
  const highlightCustomHex = settings.enemyHighlightCustomHex || '#ff2a55';
  const resolvedHighlightHex = resolveEnemyHighlightHex(highlightColorId, highlightCustomHex);

  const renderEnemyHighlightControls = (showSubLabels = false) => (
    <>
      <SettingRow
        label="敵輪郭ハイライト (Edge Glow)"
        hint="敵キャラクターの輪郭発光シェーダーの有効/無効（カスタムGLB含む）"
      >
        <SegmentedBool
          value={highlightEnabled}
          onChange={(v) => onUpdateSettings({ enemyHighlightEnabled: v })}
        />
      </SettingRow>
      <SettingRow
        label="敵のハイライトカラー"
        hint="赤・黄・紫・マゼンタまたはカスタムHexカラーで敵輪郭を強調"
      >
        <div className="flex w-full items-center gap-2">
          <span
            className="h-7 w-7 shrink-0 border border-white/30"
            style={{
              backgroundColor: resolvedHighlightHex,
              opacity: highlightEnabled ? 1 : 0.35,
            }}
          />
          <select
            value={highlightColorId}
            onChange={(e) =>
              onUpdateSettings({
                enemyHighlightColor: e.target.value as GameSettings['enemyHighlightColor'],
              })
            }
            className="h-8 w-full cursor-pointer border border-white/15 bg-[#25313e] px-3 text-xs font-medium text-white focus:border-[#18e6b8] focus:outline-none"
          >
            {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {showSubLabels ? `${opt.labelJa} (${opt.subLabelJa})` : opt.labelJa}
              </option>
            ))}
          </select>
        </div>
      </SettingRow>
      {highlightColorId === 'custom' && (
        <SettingRow label="カスタム輪郭カラー (Hex)" hint="#RRGGBB 形式で任意の輪郭色を指定">
          <div className="flex w-full items-center gap-2">
            <input
              type="color"
              value={resolvedHighlightHex}
              onChange={(e) =>
                onUpdateSettings({
                  enemyHighlightColor: 'custom',
                  enemyHighlightCustomHex: e.target.value,
                })
              }
              className="h-8 w-12 cursor-pointer border border-white/20 bg-[#25313e] p-0.5"
            />
            <input
              type="text"
              value={highlightCustomHex}
              maxLength={7}
              onChange={(e) => {
                const raw = e.target.value;
                onUpdateSettings({
                  enemyHighlightColor: 'custom',
                  enemyHighlightCustomHex: raw.startsWith('#') ? raw : `#${raw}`,
                });
              }}
              placeholder="#ff2a55"
              className="h-8 flex-1 border border-white/15 bg-[#25313e] px-3 font-mono text-xs text-white focus:border-[#18e6b8] focus:outline-none"
            />
          </div>
        </SettingRow>
      )}
      <SettingRow label="輪郭の太さ (Width)" hint="敵輪郭のエッジ幅を調整 (0.30〜2.20)">
        <DiamondSliderRow
          min={0.3}
          max={2.2}
          step={0.05}
          value={highlightWidth}
          displayValue={Number(highlightWidth.toFixed(2))}
          editable
          onChange={(v) =>
            onUpdateSettings({
              enemyHighlightWidth: Math.min(2.2, Math.max(0.3, Math.round(v * 100) / 100)),
            })
          }
        />
      </SettingRow>
      <SettingRow label="発光強度 (Intensity)" hint="敵輪郭のグロー輝度を調整 (0.20〜2.50)">
        <DiamondSliderRow
          min={0.2}
          max={2.5}
          step={0.05}
          value={highlightIntensity}
          displayValue={Number(highlightIntensity.toFixed(2))}
          editable
          onChange={(v) =>
            onUpdateSettings({
              enemyHighlightIntensity: Math.min(2.5, Math.max(0.2, Math.round(v * 100) / 100)),
            })
          }
        />
      </SettingRow>
      <SettingRow
        label="遠距離での輪郭強調 (Widen at Distance)"
        hint="遠距離の敵ほど輪郭をわずかに太く・明るくして視認性を維持"
      >
        <SegmentedBool
          value={highlightWidenAtDistance}
          onChange={(v) => onUpdateSettings({ enemyHighlightWidenAtDistance: v })}
        />
      </SettingRow>
    </>
  );

  const viewModelFov = settings.viewModelFov ?? 70;
  const viewModelHand = settings.viewModelHand ?? 'right';
  const viewModelVisible = settings.viewModelVisible !== false;
  const useLegacyWeaponVmesh = settings.useLegacyWeaponVmesh !== false;

  const renderViewModelControls = () => (
    <>
      <SettingRow
        label="モデルFOV (Model FOV)"
        hint="メインカメラFOVとは独立して一人称武器・腕の視野角を調整 (60°〜85°)"
      >
        <DiamondSliderRow
          min={60}
          max={85}
          step={1}
          value={viewModelFov}
          displayValue={`${Math.round(viewModelFov)}°`}
          editable
          onChange={(v) =>
            onUpdateSettings({
              viewModelFov: Math.min(85, Math.max(60, Math.round(v))),
            })
          }
        />
      </SettingRow>
      <SettingRow
        label="利き手 (Handedness)"
        hint="武器・腕モデルの表示を右利き／左利きに切替（ADS・マズル・薬莢も同期）"
      >
        <SegmentedBool
          value={viewModelHand === 'right'}
          trueLabel="右利き (Right)"
          falseLabel="左利き (Left)"
          onChange={(isRight) =>
            onUpdateSettings({ viewModelHand: isRight ? 'right' : 'left' })
          }
        />
      </SettingRow>
      <SettingRow
        label="一人称ビューモデルの表示"
        hint="OFFにしても射撃・クロスヘア・トレーサー・発砲音はすべて正常に機能"
      >
        <SegmentedBool
          value={viewModelVisible}
          onChange={(v) => onUpdateSettings({ viewModelVisible: v })}
        />
      </SettingRow>
      <SettingRow
        label="実3D銃モデル (.vmesh) を優先使用"
        hint="標準ON: 実3D銃メッシュ (.vmesh) にスキン・テクスチャ・発光を反映して表示"
      >
        <SegmentedBool
          value={useLegacyWeaponVmesh}
          onChange={(v) => onUpdateSettings({ useLegacyWeaponVmesh: v })}
        />
      </SettingRow>
    </>
  );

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
              {renderEnemyHighlightControls(false)}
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
              <SettingRow
                label="キャラクター / ボット外観モデル"
                hint="標準: 各エージェントの実3Dモデル（.vmesh / カスタムGLB）を表示"
              >
                <div className="grid w-full grid-cols-2 gap-1">
                  {BOT_MODEL_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.descJa}
                      onClick={() => onUpdateSettings({ botModelStyle: opt.id as BotModelStyle })}
                      className={`h-8 cursor-pointer border px-2 text-[11px] font-bold ${
                        (settings.botModelStyle ?? 'agent') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
                      }`}
                    >
                      {opt.id === 'training_bot' ? 'Training Bot' : 'エージェントモデル (.vmesh)'}
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SectionHeading
                title="マウス・感度計算テレメトリ"
                subtitle={`eDPI (${sensTelemetry.dpi}DPI): ${sensTelemetry.eDpi} · 360°: ${sensTelemetry.countsPer360.toLocaleString()} px (${sensTelemetry.cmPer360} cm)`}
              />
              <SettingRow label="感度: 照準 (VALORANT準拠)">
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
              <SettingRow
                label="マウスDPI目安（計算補助用）"
                hint="cm/360・eDPI算出用のハードウェアDPI参照値（ゲーム内の回転計算はピクセル×感度×0.07°）"
              >
                <div className="flex w-full items-center gap-1">
                  {[400, 800, 1600, 3200].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdateSettings({ mouseDpi: d })}
                      className={`h-8 flex-1 cursor-pointer border font-mono text-[11px] font-bold ${
                        dpiVal === d
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={100}
                    max={6400}
                    step={50}
                    value={dpiVal}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) {
                        onUpdateSettings({ mouseDpi: Math.min(6400, Math.max(100, Math.round(n))) });
                      }
                    }}
                    className="h-8 w-20 border border-white/15 bg-[#25313e] px-2 text-center font-mono text-xs font-semibold text-white tabular-nums focus:border-[#18e6b8] focus:outline-none"
                  />
                </div>
              </SettingRow>
              <SettingRow label="スコープ感度倍率 (Operator / Marshal / Outlaw)">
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
              <SettingRow label="ADS感度マルチプライヤー (ライフル / SMG / ピストル)">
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

              <div className="my-1.5 grid grid-cols-2 gap-2 border border-white/10 bg-[#0d1621]/90 p-3 font-mono text-[11px] tabular-nums sm:grid-cols-4">
                <div className="border border-white/8 bg-[#13202e] px-2.5 py-2">
                  <div className="text-[9px] font-bold tracking-wider text-[#8fa4b8]">
                    360°回転カウント目安
                  </div>
                  <div className="mt-0.5 text-sm font-black text-[#18e6b8]">
                    {sensTelemetry.countsPer360.toLocaleString()} px
                  </div>
                  <div className="text-[10px] text-white/60">
                    {sensTelemetry.cmPer360} cm/360° (180°: {sensTelemetry.cmPer180}cm)
                  </div>
                </div>
                <div className="border border-white/8 bg-[#13202e] px-2.5 py-2">
                  <div className="text-[9px] font-bold tracking-wider text-[#8fa4b8]">
                    eDPI / 1px回転角
                  </div>
                  <div className="mt-0.5 text-sm font-black text-white">
                    {sensTelemetry.eDpi} eDPI
                  </div>
                  <div className="text-[10px] text-white/60">
                    {sensTelemetry.degPerCount.toFixed(4)}° / count
                  </div>
                </div>
                <div className="border border-white/8 bg-[#13202e] px-2.5 py-2">
                  <div className="text-[9px] font-bold tracking-wider text-[#8fa4b8]">
                    実効ADS感度 (1.25x)
                  </div>
                  <div className="mt-0.5 text-sm font-black text-amber-300">
                    {sensTelemetry.effectiveAdsSens.toFixed(3)}
                  </div>
                  <div className="text-[10px] text-white/60">
                    360°: {sensTelemetry.adsCountsPer360.toLocaleString()} px ({sensTelemetry.adsCmPer360}cm)
                  </div>
                </div>
                <div className="border border-white/8 bg-[#13202e] px-2.5 py-2">
                  <div className="text-[9px] font-bold tracking-wider text-[#8fa4b8]">
                    実効スコープ感度 (2.5x)
                  </div>
                  <div className="mt-0.5 text-sm font-black text-cyan-300">
                    {sensTelemetry.effectiveScopeSens.toFixed(3)}
                  </div>
                  <div className="text-[10px] text-white/60">
                    360°: {sensTelemetry.scope25xCountsPer360.toLocaleString()} px ({sensTelemetry.scope25xCmPer360}cm)
                  </div>
                </div>
              </div>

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

              <SectionHeading
                title="一人称ビューモデル (VIEWMODEL)"
                subtitle="カメラFOVと独立して銃モデル・利き手・表示を調整"
              />
              {renderViewModelControls()}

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

          {/* === 3. クロスヘア (Crosshair Lab) === */}
          {tab === 'crosshair' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-6">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="grid grid-cols-3 gap-1 text-[11px] font-bold">
                      {(
                        [
                          { id: 'primary', label: '通常時 (Main)' },
                          { id: 'ads', label: `ADS時${useSeparateAds ? ' ●' : ''}` },
                          { id: 'sniper', label: `スナイパー${useSeparateSniper ? ' ●' : ''}` },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setCrosshairScopeTab(st.id)}
                          className={`cursor-pointer border px-2.5 py-1 ${
                            crosshairScopeTab === st.id
                              ? 'border-white/55 bg-[#4a5968] text-white'
                              : 'border-white/12 bg-[#25313e] text-[#9fb2c5] hover:text-white'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {([1, 4] as const).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setPreviewZoom(z)}
                          className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                            previewZoom === z
                              ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                              : 'border-white/15 bg-[#16212d] text-white/60 hover:text-white'
                          }`}
                        >
                          {z}x {z === 4 ? '拡大' : '実寸'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-white/55">
                      CROSSHAIR LAB PREVIEW ({previewZoom}x)
                    </span>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'bright', label: '明るい壁' },
                          { id: 'map', label: '標準マップ風' },
                          { id: 'black', label: '純黒・暗背景' },
                        ] as const
                      ).map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setPreviewBg(bg.id)}
                          className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold ${
                            previewBg === bg.id
                              ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                              : 'border-white/15 text-white/60 hover:text-white'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className="relative flex h-48 w-full items-center justify-center overflow-hidden border border-white/20"
                    style={{
                      background:
                        previewBg === 'bright'
                          ? 'linear-gradient(180deg, #e5dfd2 0%, #d4cab7 62%, #bfb29b 100%)'
                          : previewBg === 'map'
                            ? 'linear-gradient(180deg, #4b6b8a 0%, #8fa5b8 38%, #776c5d 39%, #48423a 100%)'
                            : '#05070a',
                    }}
                  >
                    {previewZoom === 4 && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundImage:
                            previewBg === 'bright'
                              ? 'linear-gradient(to right, rgba(15,23,42,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.09) 1px, transparent 1px)'
                              : 'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                          backgroundSize: '4px 4px',
                        }}
                      />
                    )}
                    <div
                      className="pointer-events-none rounded-full border border-white/25 bg-black/15"
                      style={{
                        width: 28 * (previewZoom === 4 ? 2.2 : 1),
                        height: 28 * (previewZoom === 4 ? 2.2 : 1),
                      }}
                    />

                    {crosshairScopeTab === 'sniper' ? (
                      <ValorantSniperReticle crosshair={ch} zoomScale={previewZoom} />
                    ) : (
                      <div className="absolute left-1/2 top-1/2">
                        <ValorantCrosshairRenderer
                          crosshair={ch}
                          movementErrorPx={simMoving ? 12 : 0}
                          firingErrorPx={simFiring ? 9 : 0}
                          zoomScale={previewZoom}
                        />
                      </div>
                    )}

                    <div className="pointer-events-none absolute bottom-1.5 left-2 bg-black/55 px-1.5 py-0.5 font-mono text-[9px] text-white/80">
                      {crosshairScopeTab === 'primary'
                        ? 'MAIN'
                        : crosshairScopeTab === 'ads'
                          ? useSeparateAds
                            ? 'ADS (個別設定)'
                            : 'ADS (MAINを継承)'
                          : useSeparateSniper
                            ? 'SNIPER (個別設定)'
                            : 'SNIPER (MAINを継承)'}
                      {previewZoom === 4 ? ' · 1マス = 1px (4x ZOOM)' : ' · 1:1 実寸'}
                    </div>
                  </div>

                  {crosshairScopeTab !== 'primary' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border border-white/15 bg-[#121d29] px-3 py-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white/85">
                          {crosshairScopeTab === 'ads' ? 'ADS時クロスヘア:' : 'スナイパースコープ:'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (crosshairScopeTab === 'ads') {
                              onUpdateSettings({ useSeparateAdsCrosshair: false });
                            } else {
                              onUpdateSettings({ useSeparateSniperCrosshair: false });
                            }
                          }}
                          className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold ${
                            isEditingInheritedState
                              ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                              : 'border-white/15 bg-[#1f2c3a] text-white/60'
                          }`}
                        >
                          Mainを引き継ぐ
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (crosshairScopeTab === 'ads') {
                              onUpdateSettings({
                                useSeparateAdsCrosshair: true,
                                adsCrosshair: settings.adsCrosshair ?? { ...primaryCh },
                              });
                            } else {
                              onUpdateSettings({
                                useSeparateSniperCrosshair: true,
                                sniperCrosshair: settings.sniperCrosshair ?? {
                                  ...primaryCh,
                                  color: '#FF4655',
                                  centerDot: true,
                                  centerDotSize: Math.max(2, primaryCh.centerDotSize ?? 2),
                                  centerDotOpacity: 1,
                                },
                              });
                            }
                          }}
                          className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold ${
                            !isEditingInheritedState
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-white/15 bg-[#1f2c3a] text-white/60'
                          }`}
                        >
                          個別設定を使う
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (crosshairScopeTab === 'ads') {
                            onUpdateSettings({
                              useSeparateAdsCrosshair: true,
                              adsCrosshair: { ...primaryCh },
                            });
                          } else {
                            onUpdateSettings({
                              useSeparateSniperCrosshair: true,
                              sniperCrosshair: {
                                ...primaryCh,
                                centerDot: true,
                                centerDotSize: Math.max(2, primaryCh.centerDotSize ?? 2),
                              },
                            });
                          }
                        }}
                        className="cursor-pointer border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-white/80 hover:bg-white/15"
                      >
                        Mainから複製
                      </button>
                    </div>
                  )}

                  {crosshairScopeTab !== 'sniper' && (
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
                  )}
                </div>

                <div className="space-y-2.5 lg:col-span-6">
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRO_CROSSHAIR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateCrosshair(preset.config)}
                        className="cursor-pointer border border-white/15 bg-[#182330] px-2.5 py-1.5 text-left transition-colors hover:border-[#18e6b8]"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-valorant text-sm font-bold leading-none text-white">
                            {preset.name}
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 border border-black/50"
                            style={{ backgroundColor: preset.config.color }}
                          />
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-[#9fb2c5]">
                          {preset.desc}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 border border-white/12 bg-[#16212d]/70 p-2.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#18e6b8]">
                      <span>VALORANT クロスヘアコード (IMPORT / EXPORT)</span>
                      <button
                        type="button"
                        onClick={handleExportCrosshairCode}
                        className="cursor-pointer underline hover:text-white"
                      >
                        コードをコピー出力
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value)}
                        placeholder="0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"
                        className="flex-1 border border-white/15 bg-[#0c141d] px-2 py-1 font-mono text-[11px] text-white focus:border-[#18e6b8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleImportCrosshairCode}
                        className="cursor-pointer bg-[#ff4655] px-3 py-1 text-[10px] font-bold text-white hover:bg-[#ff5f6d]"
                      >
                        適用
                      </button>
                    </div>
                    {codeStatus && (
                      <div className={`text-[10px] ${codeStatus.ok ? 'text-[#18e6b8]' : 'text-rose-400'}`}>
                        {codeStatus.msg}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 border border-white/12 bg-[#16212d]/70 p-2.5">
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
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateCrosshair({ ...prof.config })}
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

              <SectionHeading
                title={
                  crosshairScopeTab === 'primary'
                    ? 'クロスヘア全般 (通常時)'
                    : crosshairScopeTab === 'ads'
                      ? 'クロスヘア全般 (ADS時・変更すると自動で個別設定ON)'
                      : 'スナイパースコープ設定（変更すると自動で個別設定ON）'
                }
              />
              <SettingRow label="クロスヘアカラー">
                <div className="flex w-full flex-wrap items-center justify-end gap-1">
                  {CROSSHAIR_COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateCrosshair({ color: c.hex })}
                      className={`flex h-7 cursor-pointer items-center gap-1 border px-2 text-[10px] font-bold ${
                        ch.color.toUpperCase() === c.hex.toUpperCase()
                          ? 'border-white bg-[#4a5968] text-white'
                          : 'border-white/12 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 border border-black/40" style={{ backgroundColor: c.hex }} />
                      {c.name}
                    </button>
                  ))}
                  <label className="flex h-7 cursor-pointer items-center gap-1 border border-white/15 bg-[#25313e] px-2 text-[10px] font-bold text-white/80">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(ch.color) ? ch.color : '#00FFFF'}
                      onChange={(e) => updateCrosshair({ color: e.target.value.toUpperCase() })}
                      className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                    HEX
                  </label>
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
                title="一人称ビューモデル (VIEWMODEL)"
                subtitle="銃モデルのFOV・利き手・表示設定（アカウントDB自動保存）"
              />
              {renderViewModelControls()}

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

              <SectionHeading title="エイム視認性・トレーニングガイド" />
              <SettingRow label="壁のヘッドライン水平ガイド線（シアン色）">
                <SegmentedBool
                  value={Boolean(settings.headLevelGuideLines)}
                  onChange={(v) => onUpdateSettings({ headLevelGuideLines: v })}
                />
              </SettingRow>
              <SettingRow label="地面グリッド表示 (1m / 4m)">
                <SegmentedBool
                  value={Boolean(settings.groundGridOverlay)}
                  onChange={(v) => onUpdateSettings({ groundGridOverlay: v })}
                />
              </SettingRow>

              <SectionHeading title="被弾・撃破フィードバック演出" />
              <SettingRow
                label="弾道トレーサー表示 (Weapon Tracers)"
                hint="銃口から着弾点へ向かう光の筋を描画してリコイルと弾道を視認しやすくします"
              >
                <SegmentedBool
                  value={settings.weaponTracersEnabled !== false}
                  onChange={(v) => onUpdateSettings({ weaponTracersEnabled: v })}
                />
              </SettingRow>
              <SettingRow
                label="着弾痕スタイル (Bullet Impact)"
                hint="オフ / 標準（材質別デカール）/ 高視認カラー（リコイル確認用ネオン）"
              >
                <div className="grid w-full grid-cols-3 gap-1">
                  {BULLET_IMPACT_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ bulletImpactStyle: opt.id as BulletImpactStyle })
                      }
                      title={opt.descJa}
                      className={`h-8 cursor-pointer border text-[11px] font-semibold ${
                        (settings.bulletImpactStyle ?? 'default') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.labelJa}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="着弾痕サイズ倍率 (0.5x – 2.0x)">
                <DiamondSliderRow
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.bulletImpactScale ?? 1.0}
                  displayValue={`${(settings.bulletImpactScale ?? 1.0).toFixed(1)}x`}
                  onChange={(v) => onUpdateSettings({ bulletImpactScale: v })}
                />
              </SettingRow>
              <SettingRow label="着弾痕の表示時間 (Duration)">
                <DiamondSliderRow
                  min={2}
                  max={30}
                  step={1}
                  value={Math.round(settings.bulletImpactDuration ?? 12)}
                  displayValue={`${Math.round(settings.bulletImpactDuration ?? 12)}秒`}
                  onChange={(v) => onUpdateSettings({ bulletImpactDuration: v })}
                />
              </SettingRow>
              <SettingRow
                label="ヒットエフェクト (Hit Effect)"
                hint="命中時のパーティクル表現（ヘッドショット時はクリティカル演出を強化）"
              >
                <div className="grid w-full grid-cols-3 gap-1">
                  {HIT_EFFECT_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ hitEffectMode: opt.id as HitEffectMode })}
                      title={opt.descJa}
                      className={`h-8 cursor-pointer border text-[11px] font-semibold ${
                        (settings.hitEffectMode ?? 'blood') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.labelJa}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow
                label="撃破キルアイコン表示（画面下部中央）"
                hint="撃破時に画面下部中央へドクロ／ヘッドショット専用アイコンと1K〜ACE演出を表示（右上のキルフィードは維持）"
              >
                <SegmentedBool
                  value={settings.killIconEnabled !== false}
                  onChange={(v) => onUpdateSettings({ killIconEnabled: v })}
                />
              </SettingRow>
              <SettingRow
                label="フラッシュ被弾表示モード"
                hint="まぶしさを軽減するソフト白・グレー画面モード（Gray screen）に切替可能"
              >
                <div className="grid w-full grid-cols-3 gap-1">
                  {FLASH_SCREEN_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ flashScreenMode: opt.id as FlashScreenMode })
                      }
                      title={opt.descJa}
                      className={`h-8 cursor-pointer border text-[11px] font-semibold ${
                        (settings.flashScreenMode ?? 'full') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.labelJa}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow
                label="被弾時ヒットフラッシュ（色反転演出）"
                hint="命中した瞬間に敵キャラクターをフラッシュ反転してヒットを直感的に可視化"
              >
                <SegmentedBool
                  value={settings.hitFlashEnabled !== false}
                  onChange={(v) => onUpdateSettings({ hitFlashEnabled: v })}
                />
              </SettingRow>
              <SettingRow
                label="撃破後ドッグタグ＆光の柱マーカー（約2秒後）"
                hint="敵撃破から約2秒後に地面へドッグタグと光の柱を残す（リスポーン/次ラウンドで自動消去）"
              >
                <SegmentedBool
                  value={settings.deathMarkerEnabled !== false}
                  onChange={(v) => onUpdateSettings({ deathMarkerEnabled: v })}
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
              <SettingRow
                label="音源モード"
                hint="処理強化WAVサンプルとAimPro Target風のWeb Audio合成音を切り替えます"
              >
                <div className="grid w-full grid-cols-2 gap-1.5">
                  {AUDIO_SOURCE_MODE_OPTIONS.map((opt) => {
                    const active = (settings.audioSourceMode ?? 'processed_wav') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.descJa}
                        onClick={() => {
                          onUpdateSettings({ audioSourceMode: opt.id });
                          audioEngine.setChannelSettings({ audioSourceMode: opt.id });
                          audioEngine.previewSlot(getWeaponFireSlotId('vandal'));
                        }}
                        className={`h-8 cursor-pointer border px-2 text-[10px] font-bold transition-colors ${
                          active
                            ? 'border-white/55 bg-[#4a5968] text-white'
                            : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {opt.labelJa}
                      </button>
                    );
                  })}
                </div>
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

              <SectionHeading title="デフォルト合成音プリセット（カスタム音源未登録時）" />
              <SettingRow
                label="銃声シンセプリセット"
                hint="カスタムサウンドマネージャーで武器音源が登録されている場合はカスタム音源が優先されます"
              >
                <div className="grid w-full grid-cols-5 gap-1">
                  {GUN_SOUND_PRESET_OPTIONS.map((opt) => {
                    const active = (settings.gunSoundPreset ?? 'default') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.descJa}
                        onClick={() => {
                          onUpdateSettings({ gunSoundPreset: opt.id });
                          audioEngine.setChannelSettings({ gunSoundPreset: opt.id });
                          audioEngine.previewSlot(getWeaponFireSlotId('vandal'), {
                            forceMode: 'synth_aimpro',
                          });
                        }}
                        className={`h-8 cursor-pointer border px-1 text-[10px] font-bold transition-colors ${
                          active
                            ? 'border-white/55 bg-[#4a5968] text-white'
                            : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {opt.labelJa}
                      </button>
                    );
                  })}
                </div>
              </SettingRow>
              <SettingRow
                label="キル音プリセット (1K〜5K ACE)"
                hint="1K→5K ACE で段階的にピッチが上昇します（カスタムキル音登録時はカスタム音源が優先）"
              >
                <div className="grid w-full grid-cols-4 gap-1">
                  {KILL_SOUND_PRESET_OPTIONS.map((opt) => {
                    const active = (settings.killSoundPreset ?? 'classic') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.descJa}
                        onClick={() => {
                          onUpdateSettings({ killSoundPreset: opt.id });
                          audioEngine.setChannelSettings({ killSoundPreset: opt.id });
                          audioEngine.previewSlot('kill_3', { forceMode: 'synth_aimpro' });
                        }}
                        className={`h-8 cursor-pointer border px-1 text-[10px] font-bold transition-colors ${
                          active
                            ? 'border-white/55 bg-[#4a5968] text-white'
                            : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {opt.labelJa}
                      </button>
                    );
                  })}
                </div>
              </SettingRow>

              <SectionHeading title="試聴・外部サウンド管理" />
              <SettingRow label="武器・ヒット音試聴">
                <div className="grid w-full grid-cols-5 gap-1">
                  <button
                    type="button"
                    onClick={() => audioEngine.previewSlot(getWeaponFireSlotId('vandal'))}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[10px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    Vandal
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewSlot(getWeaponFireSlotId('phantom'))}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[10px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    Phantom
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewSlot(getWeaponFireSlotId('sheriff'))}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[10px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    Sheriff
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewHitmarker(false)}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#18e6b8]"
                  >
                    胴ヒット
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewHitmarker(true)}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[10px] font-semibold text-[#ff6b78] hover:border-[#ff4655]"
                  >
                    HSディンク
                  </button>
                </div>
              </SettingRow>
              <SettingRow label="立体定位・キル音試聴">
                <div className="grid w-full grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.previewSpatial3DFootsteps();
                    }}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[11px] font-semibold text-white hover:border-[#18e6b8]"
                  >
                    3D立体足音 (左→背後→右)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.previewKillStreakSequence();
                    }}
                    className="h-8 cursor-pointer border border-white/15 bg-[#25313e] text-[11px] font-semibold text-[#18e6b8] hover:border-[#18e6b8]"
                  >
                    1K〜5K連聴
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewSlot('kill_5')}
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
              {renderEnemyHighlightControls(true)}
              <SettingRow
                label="ボット外観モデル (Bot Model)"
                hint="関節分離された高視認Training Botと通常エージェントモデルを切替（カスタムGLBは維持）"
              >
                <div className="grid w-full grid-cols-2 gap-1">
                  {BOT_MODEL_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.descJa}
                      onClick={() => onUpdateSettings({ botModelStyle: opt.id as BotModelStyle })}
                      className={`h-8 cursor-pointer border px-2 text-[11px] font-bold ${
                        (settings.botModelStyle ?? 'agent') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5] hover:text-white'
                      }`}
                    >
                      {opt.id === 'training_bot' ? 'Training Bot' : 'エージェントモデル'}
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SectionHeading title="被弾・撃破フィードバック演出" />
              <SettingRow label="被弾時ヒットフラッシュ（色反転演出）">
                <SegmentedBool
                  value={settings.hitFlashEnabled !== false}
                  onChange={(v) => onUpdateSettings({ hitFlashEnabled: v })}
                />
              </SettingRow>
              <SettingRow label="撃破後ドッグタグ＆光の柱マーカー（約2秒後）">
                <SegmentedBool
                  value={settings.deathMarkerEnabled !== false}
                  onChange={(v) => onUpdateSettings({ deathMarkerEnabled: v })}
                />
              </SettingRow>

              <SectionHeading title="視覚・快適性オプション" />
              <SettingRow
                label="フラッシュ被弾表示モード"
                hint="閃光を受けた際の画面表示（フル白 / ソフト白 / グレー画面）"
              >
                <div className="grid w-full grid-cols-3 gap-1">
                  {FLASH_SCREEN_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ flashScreenMode: opt.id as FlashScreenMode })
                      }
                      title={opt.descJa}
                      className={`h-8 cursor-pointer border text-[11px] font-semibold ${
                        (settings.flashScreenMode ?? 'full') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.labelJa}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="ヒットエフェクト (Hit Effect)">
                <div className="grid w-full grid-cols-3 gap-1">
                  {HIT_EFFECT_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.descJa}
                      onClick={() => onUpdateSettings({ hitEffectMode: opt.id as HitEffectMode })}
                      className={`h-8 cursor-pointer border text-[11px] font-semibold ${
                        (settings.hitEffectMode ?? 'blood') === opt.id
                          ? 'border-white/55 bg-[#4a5968] text-white'
                          : 'border-white/10 bg-[#25313e] text-[#9fb2c5]'
                      }`}
                    >
                      {opt.labelJa}
                    </button>
                  ))}
                </div>
              </SettingRow>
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
