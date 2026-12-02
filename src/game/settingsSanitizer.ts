import { DEFAULT_SETTINGS } from './constants';
import { DEFAULT_KEYBINDS, type KeybindActionId, type KeybindMap } from './keybinds';
import type {
  BotDifficulty,
  CrosshairSettings,
  EnemyHighlightColorId,
  GameSettings,
  GraphicsPresetId,
  GraphicsQuality,
  PerfMonitorMode,
  SavedCrosshairProfile,
} from './types';

export interface AccountSettingsRecord {
  userId: string;
  displayTag: string;
  settings: GameSettings;
  updatedAt: number;
}

const VALID_GRAPHICS_QUALITIES = new Set<GraphicsQuality>([
  'auto',
  'very_low',
  'low',
  'medium',
  'high',
  'ultra',
]);

const VALID_GRAPHICS_PRESETS = new Set<GraphicsPresetId>([
  'low',
  'medium',
  'high',
  'ultra',
  'competitive',
  'custom',
]);

const VALID_SHADOW_QUALITIES = new Set(['off', 'low', 'medium', 'high']);
const VALID_TIER_QUALITIES = new Set(['low', 'medium', 'high']);
const VALID_DRAW_DISTANCES = new Set(['near', 'medium', 'far']);
const VALID_PERF_MODES = new Set<PerfMonitorMode>(['off', 'simple', 'detailed']);
const VALID_HIGHLIGHT_COLORS = new Set<EnemyHighlightColorId>([
  'red',
  'purple',
  'yellow_protanopia',
  'yellow_deuteranopia',
]);
const VALID_BOT_DIFFICULTIES = new Set<BotDifficulty>(['easy', 'normal', 'hard', 'radiant']);
const VALID_PACKET_RATES = new Set([20, 30, 60]);

export function sanitizeAccountUserId(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return cleaned.length >= 3 ? cleaned : '';
}

export function normalizeAccountDisplayTag(rawTag: unknown, name?: unknown, tag?: unknown): string {
  const cleanName = String(name ?? '')
    .trim()
    .replace(/#/g, '')
    .slice(0, 16);
  const cleanTag = String(tag ?? '')
    .trim()
    .replace(/^#/, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
  if (cleanName && cleanTag) {
    return `${cleanName}#${cleanTag}`;
  }
  const combined = String(rawTag ?? '').trim();
  const hashIdx = combined.indexOf('#');
  if (hashIdx > 0) {
    const n = combined.slice(0, hashIdx).trim().replace(/#/g, '').slice(0, 16);
    const t = combined
      .slice(hashIdx + 1)
      .trim()
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4);
    if (n && t) return `${n}#${t}`;
  }
  return '';
}

function clampFinite(val: unknown, fallback: number, min: number, max: number, integer = false): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const clamped = Math.max(min, Math.min(max, val));
  return integer ? Math.round(clamped) : Math.round(clamped * 10000) / 10000;
}

function boolOr(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) return trimmed.toUpperCase();
  return fallback;
}

export function sanitizeCrosshairSettings(
  raw: unknown,
  fallback: CrosshairSettings = DEFAULT_SETTINGS.crosshair
): CrosshairSettings {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const movementError = boolOr(
    obj.movementError,
    boolOr(obj.dynamic, fallback.movementError ?? true)
  );
  const firingError = boolOr(
    obj.firingError,
    boolOr(obj.dynamic, fallback.firingError ?? true)
  );
  const dynamic = boolOr(obj.dynamic, movementError || firingError);

  return {
    color: sanitizeHexColor(obj.color, fallback.color),
    size: clampFinite(obj.size, fallback.size, 0, 24, true),
    thickness: clampFinite(obj.thickness, fallback.thickness, 1, 10, true),
    gap: clampFinite(obj.gap, fallback.gap, -6, 24, true),
    dynamic,
    innerOpacity: clampFinite(obj.innerOpacity, fallback.innerOpacity ?? 0.95, 0, 1),
    centerDot: boolOr(obj.centerDot, fallback.centerDot ?? false),
    centerDotSize: clampFinite(obj.centerDotSize, fallback.centerDotSize ?? 2, 1, 8, true),
    centerDotOpacity: clampFinite(obj.centerDotOpacity, fallback.centerDotOpacity ?? 1, 0, 1),
    outlines: boolOr(obj.outlines, fallback.outlines ?? true),
    outlineOpacity: clampFinite(obj.outlineOpacity, fallback.outlineOpacity ?? 0.75, 0, 1),
    outlineThickness: clampFinite(obj.outlineThickness, fallback.outlineThickness ?? 1, 1, 3, true),
    outerLines: boolOr(obj.outerLines, fallback.outerLines ?? false),
    outerLength: clampFinite(obj.outerLength, fallback.outerLength ?? 2, 0, 16, true),
    outerThickness: clampFinite(obj.outerThickness, fallback.outerThickness ?? 2, 1, 6, true),
    outerOffset: clampFinite(obj.outerOffset, fallback.outerOffset ?? 10, 0, 24, true),
    outerOpacity: clampFinite(obj.outerOpacity, fallback.outerOpacity ?? 0.6, 0, 1),
    movementError,
    firingError,
  };
}

function sanitizeCrosshairProfiles(raw: unknown): SavedCrosshairProfile[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SavedCrosshairProfile[] = [];
  for (const item of raw.slice(0, 16)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec.id ?? '').trim().slice(0, 64);
    const name = String(rec.name ?? '').trim().slice(0, 40);
    const code = String(rec.code ?? '').trim().slice(0, 128);
    if (!id || !name) continue;
    out.push({
      id,
      name,
      code,
      config: sanitizeCrosshairSettings(rec.config, DEFAULT_SETTINGS.crosshair),
    });
  }
  return out;
}

function sanitizeKeybinds(raw: unknown, fallback: KeybindMap): KeybindMap {
  const out: KeybindMap = { ...fallback };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const obj = raw as Record<string, unknown>;
  (Object.keys(DEFAULT_KEYBINDS) as KeybindActionId[]).forEach((actionId) => {
    const v = obj[actionId];
    if (typeof v === 'string' && v.length <= 24 && /^[A-Za-z0-9_]*$/.test(v)) {
      out[actionId] = v;
    }
  });
  return out;
}

function normalizeGraphicsQuality(raw: unknown, fallback: GraphicsQuality): GraphicsQuality {
  if (typeof raw === 'string' && VALID_GRAPHICS_QUALITIES.has(raw as GraphicsQuality)) {
    return raw as GraphicsQuality;
  }
  if (raw === 'balanced') return 'medium';
  if (raw === 'performance') return 'low';
  return fallback;
}

export function sanitizeGameSettings(
  raw: unknown,
  fallback: GameSettings = DEFAULT_SETTINGS
): GameSettings {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const fallbackKeybinds = fallback.keybinds
    ? sanitizeKeybinds(fallback.keybinds, DEFAULT_KEYBINDS)
    : { ...DEFAULT_KEYBINDS };

  const crosshair = sanitizeCrosshairSettings(obj.crosshair, fallback.crosshair);
  const adsCrosshair =
    obj.adsCrosshair && typeof obj.adsCrosshair === 'object'
      ? sanitizeCrosshairSettings(obj.adsCrosshair, crosshair)
      : fallback.adsCrosshair
        ? sanitizeCrosshairSettings(fallback.adsCrosshair, crosshair)
        : undefined;
  const sniperCrosshair =
    obj.sniperCrosshair && typeof obj.sniperCrosshair === 'object'
      ? sanitizeCrosshairSettings(obj.sniperCrosshair, crosshair)
      : fallback.sniperCrosshair
        ? sanitizeCrosshairSettings(fallback.sniperCrosshair, crosshair)
        : undefined;

  const savedCrosshairProfiles =
    sanitizeCrosshairProfiles(obj.savedCrosshairProfiles) ?? fallback.savedCrosshairProfiles;

  const sanitized: GameSettings = {
    sensitivity: clampFinite(obj.sensitivity, fallback.sensitivity, 0.01, 5.0),
    adsSensitivityMultiplier: clampFinite(
      obj.adsSensitivityMultiplier,
      fallback.adsSensitivityMultiplier ?? 1.0,
      0.1,
      3.0
    ),
    scopeSensitivityMultiplier: clampFinite(
      obj.scopeSensitivityMultiplier,
      fallback.scopeSensitivityMultiplier ?? 1.0,
      0.1,
      3.0
    ),
    invertY: boolOr(obj.invertY, fallback.invertY ?? false),
    rawInput: boolOr(obj.rawInput, fallback.rawInput ?? true),
    language: obj.language === 'en' ? 'en' : obj.language === 'ja' ? 'ja' : (fallback.language ?? 'ja'),
    showTutorialHints: boolOr(obj.showTutorialHints, fallback.showTutorialHints ?? true),
    showNotifications: boolOr(obj.showNotifications, fallback.showNotifications ?? true),
    mouseWheelWeaponSwitch: boolOr(
      obj.mouseWheelWeaponSwitch,
      fallback.mouseWheelWeaponSwitch ?? true
    ),
    enemyHighlightColor:
      typeof obj.enemyHighlightColor === 'string' &&
      VALID_HIGHLIGHT_COLORS.has(obj.enemyHighlightColor as EnemyHighlightColorId)
        ? (obj.enemyHighlightColor as EnemyHighlightColorId)
        : (fallback.enemyHighlightColor ?? 'red'),
    horizontalFov: clampFinite(obj.horizontalFov, fallback.horizontalFov ?? 103, 70, 120, true),
    volume: clampFinite(obj.volume, fallback.volume, 0, 1),
    masterMuted: boolOr(obj.masterMuted, fallback.masterMuted ?? false),
    weaponVolume: clampFinite(obj.weaponVolume, fallback.weaponVolume ?? 0.85, 0, 1),
    footstepVolume: clampFinite(obj.footstepVolume, fallback.footstepVolume ?? 0.9, 0, 1),
    abilityVolume: clampFinite(obj.abilityVolume, fallback.abilityVolume ?? 0.85, 0, 1),
    uiVolume: clampFinite(obj.uiVolume, fallback.uiVolume ?? 0.75, 0, 1),
    bgmVolume: clampFinite(obj.bgmVolume, fallback.bgmVolume ?? 0.55, 0, 1),
    killSoundVolume: clampFinite(obj.killSoundVolume, fallback.killSoundVolume ?? 0.9, 0, 1),
    announcerVolume: clampFinite(obj.announcerVolume, fallback.announcerVolume ?? 0.85, 0, 1),
    ambientVolume: clampFinite(obj.ambientVolume, fallback.ambientVolume ?? 0.5, 0, 1),
    spatialAudioEnabled: boolOr(obj.spatialAudioEnabled, fallback.spatialAudioEnabled ?? true),
    crosshair,
    ...(adsCrosshair ? { adsCrosshair } : {}),
    ...(sniperCrosshair ? { sniperCrosshair } : {}),
    useSeparateAdsCrosshair: boolOr(
      obj.useSeparateAdsCrosshair,
      fallback.useSeparateAdsCrosshair ?? false
    ),
    ...(savedCrosshairProfiles ? { savedCrosshairProfiles } : {}),
    graphicsQuality: normalizeGraphicsQuality(
      obj.graphicsQuality,
      fallback.graphicsQuality ?? 'auto'
    ),
    graphicsPreset:
      typeof obj.graphicsPreset === 'string' &&
      VALID_GRAPHICS_PRESETS.has(obj.graphicsPreset as GraphicsPresetId)
        ? (obj.graphicsPreset as GraphicsPresetId)
        : (fallback.graphicsPreset ?? 'high'),
    shadowQuality:
      typeof obj.shadowQuality === 'string' && VALID_SHADOW_QUALITIES.has(obj.shadowQuality)
        ? (obj.shadowQuality as GameSettings['shadowQuality'])
        : (fallback.shadowQuality ?? 'high'),
    bloomEnabled: boolOr(obj.bloomEnabled, fallback.bloomEnabled ?? true),
    antialiasEnabled: boolOr(obj.antialiasEnabled, fallback.antialiasEnabled ?? true),
    particleQuality:
      typeof obj.particleQuality === 'string' && VALID_TIER_QUALITIES.has(obj.particleQuality)
        ? (obj.particleQuality as GameSettings['particleQuality'])
        : (fallback.particleQuality ?? 'high'),
    drawDistance:
      typeof obj.drawDistance === 'string' && VALID_DRAW_DISTANCES.has(obj.drawDistance)
        ? (obj.drawDistance as GameSettings['drawDistance'])
        : (fallback.drawDistance ?? 'far'),
    perfMonitorMode:
      typeof obj.perfMonitorMode === 'string' &&
      VALID_PERF_MODES.has(obj.perfMonitorMode as PerfMonitorMode)
        ? (obj.perfMonitorMode as PerfMonitorMode)
        : (fallback.perfMonitorMode ?? 'off'),
    keybinds: sanitizeKeybinds(obj.keybinds, fallbackKeybinds),
    fpsLimit: clampFinite(obj.fpsLimit, fallback.fpsLimit ?? 0, 0, 360, true),
    resolutionScale: clampFinite(obj.resolutionScale, fallback.resolutionScale ?? 1.0, 0.5, 1.5),
    minimapSize: clampFinite(obj.minimapSize, fallback.minimapSize ?? 212, 120, 300, true),
    minimapZoom: clampFinite(obj.minimapZoom, fallback.minimapZoom ?? 1.0, 0.5, 2.0),
    minimapRotate: boolOr(obj.minimapRotate, fallback.minimapRotate ?? false),
    minimapKeepCentered: boolOr(obj.minimapKeepCentered, fallback.minimapKeepCentered ?? true),
    minimapVisionCones: boolOr(obj.minimapVisionCones, fallback.minimapVisionCones ?? true),
    minimapShowCallouts: boolOr(obj.minimapShowCallouts, fallback.minimapShowCallouts ?? true),
    hudScale: clampFinite(obj.hudScale, fallback.hudScale ?? 1.0, 0.7, 1.3),
    hudOpacity: clampFinite(obj.hudOpacity, fallback.hudOpacity ?? 1.0, 0.3, 1.0),
    showCombatReport: boolOr(obj.showCombatReport, fallback.showCombatReport ?? true),
    voiceInputMode:
      obj.voiceInputMode === 'auto'
        ? 'auto'
        : obj.voiceInputMode === 'ptt'
          ? 'ptt'
          : (fallback.voiceInputMode ?? 'ptt'),
    voiceVolume: clampFinite(obj.voiceVolume, fallback.voiceVolume ?? 0.8, 0, 1),
    micVolume: clampFinite(obj.micVolume, fallback.micVolume ?? 0.85, 0, 1),
    voiceTeamEnabled: boolOr(obj.voiceTeamEnabled, fallback.voiceTeamEnabled ?? true),
    voicePartyEnabled: boolOr(obj.voicePartyEnabled, fallback.voicePartyEnabled ?? true),
    networkInterpDelayMs: clampFinite(
      obj.networkInterpDelayMs,
      fallback.networkInterpDelayMs ?? 60,
      10,
      200,
      true
    ),
    packetRateHz:
      typeof obj.packetRateHz === 'number' && VALID_PACKET_RATES.has(obj.packetRateHz)
        ? (obj.packetRateHz as 20 | 30 | 60)
        : (fallback.packetRateHz ?? 30),
    textChatAllEnabled: boolOr(obj.textChatAllEnabled, fallback.textChatAllEnabled ?? true),
    textChatTeamEnabled: boolOr(obj.textChatTeamEnabled, fallback.textChatTeamEnabled ?? true),
    reducedMotion: boolOr(obj.reducedMotion, fallback.reducedMotion ?? false),
    highContrastHud: boolOr(obj.highContrastHud, fallback.highContrastHud ?? false),
    audioVisualIndicators: boolOr(
      obj.audioVisualIndicators,
      fallback.audioVisualIndicators ?? true
    ),
    colorblindLabels: boolOr(obj.colorblindLabels, fallback.colorblindLabels ?? false),
    botDifficulty:
      typeof obj.botDifficulty === 'string' &&
      VALID_BOT_DIFFICULTIES.has(obj.botDifficulty as BotDifficulty)
        ? (obj.botDifficulty as BotDifficulty)
        : (fallback.botDifficulty ?? 'normal'),
  };

  return sanitized;
}
