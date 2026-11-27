import React, { useState } from 'react';
import { audioEngine } from '../game/audio';
import { ENEMY_HIGHLIGHT_OPTIONS } from '../game/constants';
import { GRAPHICS_QUALITY_LABELS_JA } from '../game/webglUtils';
import {
  CrosshairSettings,
  GameSettings,
  GraphicsQuality,
  PerfMonitorMode,
  ResolvedGraphicsQuality,
} from '../game/types';
import { KeybindsEditor } from './KeybindsEditor';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  effectiveGraphicsQuality?: ResolvedGraphicsQuality;
  currentFps?: number;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onOpenSoundManager: () => void;
  onOpenMainMenu: () => void;
  onClose: () => void;
}

type SettingsTab = 'general' | 'video' | 'keybinds' | 'crosshair' | 'minimap_hud' | 'audio';

const CROSSHAIR_COLOR_PRESETS = [
  { name: 'シアン', hex: '#00F5D4' },
  { name: 'ホワイト', hex: '#ECE8E1' },
  { name: 'グリーン', hex: '#22C55E' },
  { name: 'イエロー', hex: '#FACC15' },
  { name: 'レッド', hex: '#FF4655' },
  { name: 'ピンク', hex: '#F472B6' },
];

const PRO_CROSSHAIR_PRESETS: Array<{ name: string; desc: string; config: Partial<CrosshairSettings> }> = [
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
      outlineOpacity: 0.75,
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
      outlineOpacity: 0.9,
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
      outlineOpacity: 0.85,
      movementError: true,
      firingError: false,
      dynamic: true,
    },
  },
];

export const ValorantCrosshairRenderer: React.FC<{
  crosshair: CrosshairSettings;
  movementErrorPx?: number;
  firingErrorPx?: number;
}> = ({ crosshair, movementErrorPx = 0, firingErrorPx = 0 }) => {
  const showMoveErr = crosshair.movementError ?? crosshair.dynamic;
  const showFireErr = crosshair.firingError ?? crosshair.dynamic;
  const extraOffset =
    (showMoveErr ? Math.min(20, movementErrorPx) : 0) +
    (showFireErr ? Math.min(18, firingErrorPx) : 0);
  const gap = Math.max(0, crosshair.gap + extraOffset);
  const len = Math.max(0, crosshair.size);
  const thick = Math.max(1, crosshair.thickness);
  const innerOpacity = crosshair.innerOpacity ?? 1;
  const showOutlines = crosshair.outlines ?? true;
  const outlineOpacity = crosshair.outlineOpacity ?? 0.75;
  const outlineShadow = showOutlines
    ? `0 0 0 1px rgba(0, 0, 0, ${outlineOpacity})`
    : 'none';
  const showDot = crosshair.centerDot ?? false;
  const dotSize = Math.max(1, crosshair.centerDotSize ?? 2);
  const dotOpacity = crosshair.centerDotOpacity ?? 1;

  return (
    <div className="pointer-events-none relative h-0 w-0">
      {len > 0 && innerOpacity > 0 && (
        <>
          {/* Top Inner Line */}
          <div
            style={{
              position: 'absolute',
              left: -thick / 2,
              bottom: gap,
              width: thick,
              height: len,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          {/* Bottom Inner Line */}
          <div
            style={{
              position: 'absolute',
              left: -thick / 2,
              top: gap,
              width: thick,
              height: len,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          {/* Left Inner Line */}
          <div
            style={{
              position: 'absolute',
              top: -thick / 2,
              right: gap,
              width: len,
              height: thick,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
          {/* Right Inner Line */}
          <div
            style={{
              position: 'absolute',
              top: -thick / 2,
              left: gap,
              width: len,
              height: thick,
              backgroundColor: crosshair.color,
              opacity: innerOpacity,
              boxShadow: outlineShadow,
            }}
          />
        </>
      )}

      {/* Optional Center Dot */}
      {showDot && dotOpacity > 0 && (
        <div
          style={{
            position: 'absolute',
            left: -dotSize / 2,
            top: -dotSize / 2,
            width: dotSize,
            height: dotSize,
            backgroundColor: crosshair.color,
            opacity: dotOpacity,
            boxShadow: outlineShadow,
          }}
        />
      )}
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  effectiveGraphicsQuality,
  currentFps,
  onUpdateSettings,
  onOpenSoundManager,
  onOpenMainMenu,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [previewBg, setPreviewBg] = useState<'sand' | 'dark' | 'sky'>('sand');
  const [simMoving, setSimMoving] = useState(false);
  const [simFiring, setSimFiring] = useState(false);

  if (!open) return null;

  const ch = settings.crosshair;
  const sensVal = settings.sensitivity < 0.02 ? 0.3 : settings.sensitivity;
  const adsMultVal = settings.adsSensitivityMultiplier ?? 1.0;

  const updateCrosshair = (partial: Partial<CrosshairSettings>) => {
    const merged: CrosshairSettings = { ...ch, ...partial };
    const moveErr = merged.movementError ?? merged.dynamic;
    const fireErr = merged.firingError ?? merged.dynamic;
    merged.dynamic = Boolean(moveErr || fireErr);
    onUpdateSettings({ crosshair: merged });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 select-none"
      style={{ backgroundColor: 'rgba(8, 14, 21, 0.78)', backdropFilter: 'blur(8px)' }}
    >
      <div className="val-hud-panel flex h-[min(680px,92vh)] w-full max-w-[980px] flex-col overflow-hidden text-[#ECE8E1] shadow-2xl">
        {/* Top VALORANT Settings Tab Bar */}
        <div className="flex items-center justify-between border-b border-[#ECE8E1]/20 bg-[#0b131c]/90 px-5">
          <div className="flex items-stretch gap-1">
            <div className="flex items-center pr-5">
              <span className="font-valorant text-2xl font-bold tracking-[0.16em] text-[#FF4655]">
                SETTINGS
              </span>
            </div>
            {(
              [
                { id: 'general', label: '一般', sub: 'GENERAL' },
                { id: 'video', label: 'ビデオ', sub: 'VIDEO' },
                { id: 'keybinds', label: '操作・キー', sub: 'KEYBINDS' },
                { id: 'crosshair', label: 'クロスヘア', sub: 'CROSSHAIR' },
                { id: 'minimap_hud', label: 'HUD・マップ', sub: 'MINIMAP' },
                { id: 'audio', label: 'オーディオ', sub: 'AUDIO' },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`cursor-pointer border-b-2 px-3.5 py-3 text-left transition-colors ${
                    active
                      ? 'border-[#FF4655] bg-white/[0.06] text-[#ECE8E1]'
                      : 'border-transparent text-[#ECE8E1]/55 hover:text-[#ECE8E1]'
                  }`}
                >
                  <div className="text-xs font-bold tracking-wider whitespace-nowrap">{t.label}</div>
                  <div className="font-valorant text-[11px] tracking-[0.16em] text-[#00F5D4]/80 leading-none">
                    {t.sub}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMainMenu}
              className="cursor-pointer border border-[#ECE8E1]/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#ECE8E1]/85 hover:border-[#FF4655] hover:text-[#FF4655]"
            >
              メインロビーへ
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer bg-[#FF4655] px-4 py-1.5 text-[11px] font-bold tracking-wider text-white hover:bg-[#e53a49]"
            >
              試合に戻る [ESC]
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* === GENERAL TAB === */}
          {tab === 'general' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                  <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    MOUSE / AIM
                  </div>
                  <div className="text-[11px] text-[#ECE8E1]/60">
                    VALORANT完全準拠計算式: 回転角度 = 移動px × 感度 × 0.07
                  </div>
                </div>

                {/* Aim Sensitivity (3 decimals) */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">照準感度 (AIM SENSITIVITY)</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        小数点第3位まで精密指定可能（標準例: 0.300）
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
                      className="w-24 border border-[#00F5D4]/50 bg-[#081018] px-2 py-1 text-right font-mono-tabular text-sm font-bold text-[#00F5D4] focus:border-[#FF4655] focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={2.0}
                    step={0.005}
                    value={Math.min(2.0, Math.max(0.05, sensVal))}
                    onChange={(e) =>
                      onUpdateSettings({ sensitivity: parseFloat(e.target.value) })
                    }
                    className="mt-2.5 w-full accent-[#FF4655]"
                  />
                  <div className="mt-1 flex justify-between font-mono-tabular text-[10px] text-[#ECE8E1]/45">
                    <span>0.050 (ローセンシ)</span>
                    <span>eDPI(800): {Math.round(sensVal * 800)}</span>
                    <span>2.000 (ハイセンシ)</span>
                  </div>
                </div>

                {/* Scoped / ADS Sensitivity Multiplier (3 decimals) */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">
                        スコープ倍率感度 (ADS / SCOPE MULTIPLIER)
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        オペレーター・ADS時の感度倍率（標準: 1.000）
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
                      className="w-24 border border-[#00F5D4]/50 bg-[#081018] px-2 py-1 text-right font-mono-tabular text-sm font-bold text-[#00F5D4] focus:border-[#FF4655] focus:outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.005}
                    value={Math.min(2.0, Math.max(0.2, adsMultVal))}
                    onChange={(e) =>
                      onUpdateSettings({
                        adsSensitivityMultiplier: parseFloat(e.target.value),
                      })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>

                {/* Raw Input + Horizontal FOV Lock */}
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">RAW INPUT BUFFER</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">OSマウス加速無効化</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.rawInput !== false}
                      onChange={(e) => onUpdateSettings({ rawInput: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                  <div className="flex items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">水平FOV</div>
                      <div className="text-[10px] text-[#ECE8E1]/55">本家VALORANT固定</div>
                    </div>
                    <span className="font-valorant text-2xl font-bold text-[#00F5D4] tabular-nums">
                      103°
                    </span>
                  </div>
                </div>

                {/* Mouse Wheel Weapon / Knife Switch */}
                <label className="flex cursor-pointer items-center justify-between border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 transition-colors hover:border-[#00F5D4]/40">
                  <div>
                    <div className="text-xs font-bold text-[#ECE8E1]">
                      マウスホイールで武器・ナイフ切替
                    </div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      スクロール上下でプライマリ武器・サイドアーム・ナイフを循環切替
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

                {/* VALORANT Enemy Highlight Color (4 Accessibility Presets) */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#ECE8E1]">
                        敵のハイライトカラー (ENEMY HIGHLIGHT COLOR)
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/55">
                        敵チームの輪郭発光カラーをリアルタイム切替（味方には非表示）
                      </div>
                    </div>
                    <span
                      className="h-3.5 w-3.5 shrink-0 border border-white/50 shadow-sm"
                      style={{
                        backgroundColor:
                          ENEMY_HIGHLIGHT_OPTIONS.find(
                            (o) => o.id === (settings.enemyHighlightColor || 'red')
                          )?.hex || '#ff2a2a',
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => {
                      const active = (settings.enemyHighlightColor || 'red') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ enemyHighlightColor: opt.id })}
                          className={`flex cursor-pointer items-center gap-2 border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#00F5D4] bg-[#00F5D4]/12 text-[#ECE8E1]'
                              : 'border-[#ECE8E1]/15 bg-[#121e2b] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40 hover:text-[#ECE8E1]'
                          }`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 border border-white/40"
                            style={{ backgroundColor: opt.hex }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-bold leading-tight">
                              {opt.labelJa}
                            </div>
                            <div className="truncate font-mono text-[9px] opacity-65">
                              {opt.subLabelJa}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Graphics & Telemetry Column */}
              <div className="space-y-4">
                <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                  <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                    VIDEO &amp; PHYSICS SPEC
                  </div>
                  <div className="text-[11px] text-[#ECE8E1]/60">
                    描画品質および物理挙動のリファレンス値
                  </div>
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold">
                    <span>グラフィック品質 (60FPS 自動最適化対応)</span>
                    <span className="font-mono text-[10px] text-[#00F5D4] tabular-nums">
                      {(settings.graphicsQuality || 'auto') === 'auto'
                        ? `オート（現在：${
                            GRAPHICS_QUALITY_LABELS_JA[effectiveGraphicsQuality || 'high']
                          }${typeof currentFps === 'number' && currentFps > 0 ? ` / ${currentFps} FPS` : ''}）`
                        : GRAPHICS_QUALITY_LABELS_JA[
                            (settings.graphicsQuality || 'high') as ResolvedGraphicsQuality
                          ]}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ graphicsQuality: 'auto' })}
                    className={`mb-2 flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-left transition-colors ${
                      (settings.graphicsQuality || 'auto') === 'auto'
                        ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#ECE8E1]'
                        : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/75 hover:border-[#ECE8E1]/40'
                    }`}
                  >
                    <div>
                      <div className="font-mono text-xs font-bold tracking-wider text-[#00F5D4]">
                        AUTO（オート · 目標60FPS自動調整）
                      </div>
                      <div className="text-[10px] text-[#ECE8E1]/60">
                        55FPS未満で段階的に軽量化 / 59FPS以上維持で自動復元
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[#00F5D4]">
                      {(settings.graphicsQuality || 'auto') === 'auto' ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(
                      [
                        { id: 'ultra', label: '最高', sub: 'Lv.4' },
                        { id: 'high', label: '高', sub: 'Lv.3' },
                        { id: 'medium', label: '中', sub: 'Lv.2' },
                        { id: 'low', label: '低', sub: 'Lv.1' },
                        { id: 'very_low', label: '最低', sub: 'Lv.0' },
                      ] as Array<{ id: GraphicsQuality; label: string; sub: string }>
                    ).map((p) => {
                      const active = (settings.graphicsQuality || 'auto') === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onUpdateSettings({ graphicsQuality: p.id })}
                          className={`cursor-pointer border py-1.5 text-center transition-colors ${
                            active
                              ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                              : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                          }`}
                        >
                          <div className="text-[11px] font-bold">{p.label}</div>
                          <div className="font-mono text-[9px] opacity-65">{p.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5">
                  <div className="mb-2 text-xs font-bold">FPS・パフォーマンス統計</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'off', label: 'OFF' },
                        { id: 'simple', label: 'SIMPLE' },
                        { id: 'detailed', label: 'DETAILED' },
                      ] as Array<{ id: PerfMonitorMode; label: string }>
                    ).map((pm) => {
                      const active = (settings.perfMonitorMode || 'off') === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => onUpdateSettings({ perfMonitorMode: pm.id })}
                          className={`cursor-pointer border py-2 font-mono text-[11px] font-bold transition-colors ${
                            active
                              ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                              : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                          }`}
                        >
                          {pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Authentic Physics Spec Summary */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3.5 font-mono text-[11px] space-y-1.5">
                  <div className="text-[10px] font-bold tracking-[0.18em] text-[#FF4655]">
                    VALORANT UNIFIED PHYSICS SPEC
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#ECE8E1]/60">目線高度 (立ち / しゃがみ)</span>
                    <span className="text-[#ECE8E1]">1.55m / 1.05m</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#ECE8E1]/60">移動速度 (ナイフ / ライフル / Op)</span>
                    <span className="text-[#00F5D4]">6.73 / 5.40 / 5.13 m/s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#ECE8E1]/60">ストッピング完全精度閾値</span>
                    <span className="text-[#00F5D4]">最大速度の 27.5% 以下</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#ECE8E1]/60">ジャンプ最高到達高度</span>
                    <span className="text-[#ECE8E1]">1.05m (箱乗り対応)</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* === VIDEO TAB === */}
          {tab === 'video' && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  VIDEO &amp; DISPLAY QUALITY
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  描画解像度スケール・フレームレート上限・自動最適化（実測値のみ表示）
                </div>
              </div>

              {/* Render Resolution Scale */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <div>
                    <div>レンダリング解像度スケール (RESOLUTION SCALE)</div>
                    <div className="text-[10px] font-normal text-[#ECE8E1]/55">
                      下げると描画負荷を大幅に軽減し、フレームレートを安定化します
                    </div>
                  </div>
                  <span className="font-mono text-base font-bold text-[#00F5D4] tabular-nums">
                    {Math.round((settings.resolutionScale ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={100}
                  step={5}
                  value={Math.round((settings.resolutionScale ?? 1) * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ resolutionScale: parseInt(e.target.value, 10) / 100 })
                  }
                  className="mt-2.5 w-full accent-[#00F5D4]"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-[#ECE8E1]/45">
                  <span>70% (軽量優先)</span>
                  <span>85% (バランス)</span>
                  <span>100% (ネイティブ)</span>
                </div>
              </div>

              {/* FPS Limit */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span>最大フレームレート上限 (FPS LIMIT)</span>
                  <span className="font-mono text-xs text-[#00F5D4] tabular-nums">
                    {(settings.fpsLimit ?? 0) === 0 ? '無制限 (モニター同期)' : `${settings.fpsLimit} FPS`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 0, label: '無制限' },
                    { value: 60, label: '60 FPS' },
                    { value: 120, label: '120 FPS' },
                    { value: 144, label: '144 FPS' },
                  ].map((opt) => {
                    const active = (settings.fpsLimit ?? 0) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateSettings({ fpsLimit: opt.value })}
                        className={`cursor-pointer border py-2 font-mono text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Graphics Quality Selector */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span>グラフィック品質プリセット</span>
                  <span className="font-mono text-[11px] text-[#00F5D4] tabular-nums">
                    現在: {GRAPHICS_QUALITY_LABELS_JA[effectiveGraphicsQuality || 'high']}
                    {typeof currentFps === 'number' && currentFps > 0 ? ` (${currentFps} FPS)` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {(
                    [
                      { id: 'auto', label: 'AUTO' },
                      { id: 'ultra', label: '最高' },
                      { id: 'high', label: '高' },
                      { id: 'medium', label: '中' },
                      { id: 'low', label: '低' },
                      { id: 'very_low', label: '最低' },
                    ] as Array<{ id: GraphicsQuality; label: string }>
                  ).map((p) => {
                    const active = (settings.graphicsQuality || 'auto') === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onUpdateSettings({ graphicsQuality: p.id })}
                        className={`cursor-pointer border py-2 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Performance Overlay Mode */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span>FPS・描画パフォーマンスオーバーレイ</span>
                  <span className="font-mono text-[10px] text-[#ECE8E1]/55">
                    実測FPS・フレーム時間・ドローコールのみ表示
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'off', label: 'OFF (非表示)' },
                      { id: 'simple', label: 'SIMPLE (FPSのみ)' },
                      { id: 'detailed', label: 'DETAILED (実測詳細)' },
                    ] as Array<{ id: PerfMonitorMode; label: string }>
                  ).map((pm) => {
                    const active = (settings.perfMonitorMode || 'off') === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => onUpdateSettings({ perfMonitorMode: pm.id })}
                        className={`cursor-pointer border py-2 font-mono text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                            : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70 hover:border-[#ECE8E1]/40'
                        }`}
                      >
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* === MINIMAP & HUD TAB === */}
          {tab === 'minimap_hud' && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  MINIMAP &amp; HUD LAYOUT
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  ミニマップのサイズ・ズーム・回転方式および試合HUDの視認性をカスタマイズ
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
                      ON: 視点方向に追従回転 / OFF: 北固定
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
                    <div className="text-xs font-bold">コンバットレポート表示</div>
                    <div className="text-[10px] text-[#ECE8E1]/55">
                      デス時・ラウンド終了時に与被ダメージ詳細を表示
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showCombatReport !== false}
                    onChange={(e) => onUpdateSettings({ showCombatReport: e.target.checked })}
                    className="h-4 w-4 accent-[#00F5D4]"
                  />
                </label>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>HUD 不透明度 (OPACITY)</span>
                    <span className="font-mono text-[#00F5D4] tabular-nums">
                      {Math.round((settings.hudOpacity ?? 1) * 100)}%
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
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>

                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>HUD スケール</span>
                    <span className="font-mono text-[#00F5D4] tabular-nums">
                      {Math.round((settings.hudScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={85}
                    max={115}
                    step={5}
                    value={Math.round((settings.hudScale ?? 1) * 100)}
                    onChange={(e) =>
                      onUpdateSettings({ hudScale: parseInt(e.target.value, 10) / 100 })
                    }
                    className="mt-2.5 w-full accent-[#00F5D4]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* === CROSSHAIR TAB === */}
          {tab === 'crosshair' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Live Interactive Crosshair Preview */}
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

                {/* Preview Viewport */}
                <div
                  className="relative flex h-56 w-full items-center justify-center border border-[#ECE8E1]/25"
                  style={{
                    background:
                      previewBg === 'sand'
                        ? 'linear-gradient(180deg, #b8c8d8 0%, #c8b89d 58%, #8f7e67 100%)'
                        : previewBg === 'sky'
                          ? 'linear-gradient(180deg, #3b82f6 0%, #93c5fd 65%, #475569 100%)'
                          : 'linear-gradient(180deg, #16212e 0%, #0d151f 100%)',
                  }}
                >
                  {/* Simulated head-level silhouette target */}
                  <div className="pointer-events-none h-10 w-10 rounded-full border border-white/25 bg-black/20" />
                  <div className="absolute left-1/2 top-1/2">
                    <ValorantCrosshairRenderer
                      crosshair={ch}
                      movementErrorPx={simMoving ? 12 : 0}
                      firingErrorPx={simFiring ? 9 : 0}
                    />
                  </div>
                </div>

                {/* Movement / Firing Error Preview Simulators */}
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
                    {simMoving ? '移動中テスト: ON' : '移動エラーをプレビュー'}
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
                    {simFiring ? '射撃中テスト: ON' : '射撃エラーをプレビュー'}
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
              </div>

              {/* Right: Detailed VALORANT Crosshair Sliders */}
              <div className="space-y-3 lg:col-span-7">
                {/* Color Swatches */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3">
                  <div className="mb-2 text-xs font-bold">クロスヘアカラー</div>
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

                {/* Inner Lines */}
                <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2.5">
                  <div className="text-[11px] font-bold tracking-wider text-[#00F5D4]">
                    インナーライン (INNER LINES)
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#ECE8E1]/75">長さ (LENGTH)</span>
                        <span className="font-mono-tabular font-bold">{ch.size}</span>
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
                        <span className="font-mono-tabular font-bold">{ch.thickness}</span>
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
                        <span className="font-mono-tabular font-bold">{ch.gap}</span>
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
                        <span className="font-mono-tabular font-bold">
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

                {/* Center Dot & Outlines */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-bold">
                      <span>センタードット</span>
                      <input
                        type="checkbox"
                        checked={Boolean(ch.centerDot)}
                        onChange={(e) => updateCrosshair({ centerDot: e.target.checked })}
                        className="h-4 w-4 accent-[#00F5D4]"
                      />
                    </label>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>ドットサイズ</span>
                        <span className="font-mono-tabular">{ch.centerDotSize ?? 2}px</span>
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
                  </div>

                  <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-3 space-y-2">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-bold">
                      <span>輪郭 (OUTLINES)</span>
                      <input
                        type="checkbox"
                        checked={ch.outlines ?? true}
                        onChange={(e) => updateCrosshair({ outlines: e.target.checked })}
                        className="h-4 w-4 accent-[#00F5D4]"
                      />
                    </label>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#ECE8E1]/70">
                        <span>輪郭の不透明度</span>
                        <span className="font-mono-tabular">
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

          {/* === AUDIO TAB === */}
          {tab === 'audio' && (
            <div className="mx-auto max-w-2xl space-y-5">
              <div className="border-b border-[#ECE8E1]/20 pb-1.5">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ECE8E1]">
                  AUDIO &amp; LOCAL SOUND ENGINE
                </div>
                <div className="text-[11px] text-[#ECE8E1]/60">
                  Web Audio API + IndexedDB ローカル保存によるゼロ遅延サウンドシステム
                </div>
              </div>

              {/* Master Volume */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>マスター音量 (MASTER VOLUME)</span>
                  <span className="font-mono-tabular text-base text-[#00F5D4]">
                    {Math.round(settings.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(settings.volume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ volume: parseInt(e.target.value, 10) / 100 })
                  }
                  className="mt-2.5 w-full accent-[#00F5D4]"
                />
              </div>

              {/* Quick Zero-Latency Sound Test Buttons */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4">
                <div className="mb-2.5 text-[11px] font-bold tracking-wider text-[#00F5D4]">
                  クイック試聴 (サウンドテスト)
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => audioEngine.playGunshot('vandal', 0, 0, false)}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-2 text-xs font-bold hover:border-[#FF4655] hover:text-[#FF4655]"
                  >
                    ヴァンダル発砲
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playReload('vandal')}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-2 text-xs font-bold hover:border-[#00F5D4] hover:text-[#00F5D4]"
                  >
                    ヴァンダルリロード
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playHitmarker(true)}
                    className="cursor-pointer border border-[#ECE8E1]/20 bg-[#14202d] py-2 text-xs font-bold hover:border-[#FF4655] hover:text-[#FF4655]"
                  >
                    ヘッドショット
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.playKillChime(5, true, true)}
                    className="cursor-pointer border border-amber-400/50 bg-amber-400/10 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
                  >
                    5TH KILL / ACE
                  </button>
                </div>
              </div>

              {/* Voice Chat Preferences */}
              <div className="border border-[#ECE8E1]/15 bg-[#0b131c]/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold tracking-wider text-[#00F5D4]">
                    ボイスチャット設定 (VOICE CHAT)
                  </div>
                  <span className="font-mono text-[10px] text-[#ECE8E1]/55">
                    入力方式・音量設定（ローカル保存）
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ voiceInputMode: 'ptt' })}
                    className={`cursor-pointer border py-2 text-xs font-bold transition-colors ${
                      (settings.voiceInputMode ?? 'ptt') === 'ptt'
                        ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                        : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                    }`}
                  >
                    プッシュトゥトーク [V]
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ voiceInputMode: 'auto' })}
                    className={`cursor-pointer border py-2 text-xs font-bold transition-colors ${
                      settings.voiceInputMode === 'auto'
                        ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4]'
                        : 'border-[#ECE8E1]/15 bg-[#121d29] text-[#ECE8E1]/70'
                    }`}
                  >
                    自動音声検出
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#ECE8E1]/75">ボイス受信音量</span>
                      <span className="font-mono tabular-nums">
                        {Math.round((settings.voiceVolume ?? 0.8) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((settings.voiceVolume ?? 0.8) * 100)}
                      onChange={(e) =>
                        onUpdateSettings({ voiceVolume: parseInt(e.target.value, 10) / 100 })
                      }
                      className="w-full accent-[#00F5D4]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#ECE8E1]/75">マイク入力ゲイン</span>
                      <span className="font-mono tabular-nums">
                        {Math.round((settings.micVolume ?? 0.85) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((settings.micVolume ?? 0.85) * 100)}
                      onChange={(e) =>
                        onUpdateSettings({ micVolume: parseInt(e.target.value, 10) / 100 })
                      }
                      className="w-full accent-[#00F5D4]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0d1722] px-3 py-2 text-xs">
                    <span>チームボイスチャット</span>
                    <input
                      type="checkbox"
                      checked={settings.voiceTeamEnabled !== false}
                      onChange={(e) => onUpdateSettings({ voiceTeamEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0d1722] px-3 py-2 text-xs">
                    <span>パーティーボイスチャット</span>
                    <input
                      type="checkbox"
                      checked={settings.voicePartyEnabled !== false}
                      onChange={(e) => onUpdateSettings({ voicePartyEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#00F5D4]"
                    />
                  </label>
                </div>
              </div>

              {/* Launch Full Sound Manager */}
              <div className="flex flex-wrap items-center justify-between gap-4 border border-[#00F5D4]/45 bg-[#00F5D4]/10 p-4">
                <div>
                  <div className="text-sm font-bold text-[#ECE8E1]">
                    サウンドマネージャー（フォルダ一括インポート＆切り出し設定）
                  </div>
                  <div className="mt-0.5 text-xs text-[#ECE8E1]/70">
                    Googleドライブ等からダウンロードした音声フォルダを読み込み、IndexedDBへ永久保存します。
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSoundManager}
                  className="cursor-pointer bg-[#00F5D4] px-4 py-2 text-xs font-bold text-[#0f1923] hover:bg-[#7BF1A8] whitespace-nowrap"
                >
                  サウンドマネージャーを開く
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: KEYBINDS */}
          {tab === 'keybinds' && (
            <KeybindsEditor
              keybinds={settings.keybinds}
              onChangeKeybinds={(next) => onUpdateSettings({ keybinds: next })}
            />
          )}
        </div>
      </div>
    </div>
  );
};
