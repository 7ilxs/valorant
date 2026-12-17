import type { KeybindMap } from './keybinds';

export type WeaponId =
  | 'classic'
  | 'shorty'
  | 'frenzy'
  | 'ghost'
  | 'sheriff'
  | 'stinger'
  | 'spectre'
  | 'bucky'
  | 'judge'
  | 'bulldog'
  | 'guardian'
  | 'phantom'
  | 'vandal'
  | 'marshal'
  | 'outlaw'
  | 'operator'
  | 'ares'
  | 'odin'
  | 'knife';

export type WeaponCategory =
  | 'sidearm'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'heavy'
  | 'melee';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  nameJa: string;
  category: WeaponCategory;
  cost: number;
  slot: 1 | 2 | 3; // 1 = primary, 2 = secondary, 3 = melee
  fireMode: 'semi' | 'auto' | 'melee';
  rpm: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  equipTime: number;
  damageHead: number;
  damageBody: number;
  damageLeg: number;
  falloffStart: number;
  falloffMultiplier: number;
  baseSpread: number;
  moveSpread: number;
  recoilPerShot: number;
  maxRecoil: number;
  recoilRecovery: number;
  moveSpeedMultiplier: number;
  baseMoveSpeed?: number; // Exact VALORANT m/s (e.g. Knife 6.73, Rifle 5.4, Operator 5.13)
  recoilRecoverySec?: number; // Full recoil reset duration in seconds (Vandal 0.375s)
  damageRanges?: Array<{ maxDist: number; head: number; body: number; leg: number }>;
  hasScope?: boolean;
  scopeZoomFov?: number;
  scopeZoomMult?: number;
  scopeZoomMultSecondary?: number;
  adsZoomFov?: number;
  adsZoomMult?: number;
  hasBurst?: boolean;
  altFireMode?: 'burst3' | 'burst4' | 'airburst' | 'ads' | 'scope' | 'heavyMelee';
  pellets?: number;
  penetration?: 'Low' | 'Medium' | 'High';
  silenced?: boolean;
  accentColor: string;
}

export type AgentId =
  | 'jett'
  | 'sova'
  | 'sage'
  | 'omen'
  | 'phoenix'
  | 'reyna'
  | 'raze'
  | 'breach'
  | 'brimstone'
  | 'cypher'
  | 'viper'
  | 'killjoy'
  | 'skye'
  | 'yoru'
  | 'astra'
  | 'kayo'
  | 'chamber'
  | 'neon'
  | 'fade'
  | 'harbor'
  | 'gekko'
  | 'deadlock'
  | 'iso'
  | 'clove'
  | 'vyse'
  | 'tejo'
  | 'waylay'
  | 'veto'
  | 'miks'
  | 'hush'
  | 'oishi'
  | 'ube'
  | 'ito';

export type AbilityKey = 'C' | 'Q' | 'E' | 'X';

export type AbilityEffect =
  | 'updraft'
  | 'dash'
  | 'smoke'
  | 'damage'
  | 'recon'
  | 'flash'
  | 'slow'
  | 'heal'
  | 'wall'
  | 'overclock';

export interface PassiveAbilityDef {
  id: string;
  name: string;
  nameJa: string;
  description: string;
  cooldown?: number;
}

export type AbilityRechargeType =
  | 'none'
  | 'cooldown'
  | 'kills'
  | 'pickup'
  | 'shared_soul'
  | 'fuel';

export interface AbilityDef {
  key: AbilityKey;
  id: string;
  name: string;
  nameJa: string;
  description: string;
  iconUrl: string;
  effect: AbilityEffect;
  cooldown: number;
  maxCharges: number;
  initialCharges?: number;
  isSignature?: boolean;
  rechargeType?: AbilityRechargeType;
  killsToRecharge?: number;
  sharedPoolKey?: 'QE';
  usableWhenDead?: boolean;
  ultCost?: number;
  creditCost?: number;
}

export interface AgentConfig {
  id: AgentId;
  codename: string;
  nameJa: string;
  role: string;
  roleJa: string;
  accentHex: string;
  iconUrl: string;
  portraitUrl: string;
  tagline: string;
  ultPoints?: number;
  passive?: PassiveAbilityDef;
  abilities: AbilityDef[];
}

export type MapId =
  | 'ascent'
  | 'bind'
  | 'haven'
  | 'split'
  | 'icebox'
  | 'breeze'
  | 'fracture'
  | 'pearl'
  | 'lotus'
  | 'sunset'
  | 'abyss'
  | 'corrode'
  | 'summit';
export type MapPreference = MapId | 'random';
export type SiteId = 'A' | 'B' | 'C';

export type GameMode = 'tactical' | 'deathmatch' | 'practice';
export type TacticalQueueType =
  | 'competitive'
  | 'swift_competitive'
  | 'unrated'
  | 'swiftplay';
export type MatchQueueType =
  | TacticalQueueType
  | 'deathmatch'
  | 'custom'
  | 'practice';

export function isRankedQueueType(queueType?: MatchQueueType | null): boolean {
  return queueType === 'competitive' || queueType === 'swift_competitive';
}

export function isSwiftLengthQueueType(queueType?: MatchQueueType | null): boolean {
  return queueType === 'swiftplay' || queueType === 'swift_competitive';
}
export type Team = 'attackers' | 'defenders';
export type TeamPreference = Team | 'random';
export type RoundPhase = 'agentSelect' | 'buy' | 'combat' | 'planted' | 'roundEnd' | 'matchEnd';

export interface CrosshairSettings {
  color: string;
  size: number; // Inner line length (px)
  thickness: number; // Inner line thickness (px)
  gap: number; // Inner line offset (px)
  dynamic: boolean; // Legacy master dynamic flag (kept synced with movementError || firingError)
  innerOpacity?: number; // 0..1
  centerDot?: boolean;
  centerDotSize?: number; // 1..6 px
  centerDotOpacity?: number; // 0..1
  outlines?: boolean;
  outlineOpacity?: number; // 0..1
  outlineThickness?: number; // 1..2 px
  outerLines?: boolean;
  outerLength?: number; // 0..16 px
  outerThickness?: number; // 1..6 px
  outerOffset?: number; // 0..24 px
  outerOpacity?: number; // 0..1
  movementError?: boolean;
  firingError?: boolean;
}

export interface SavedCrosshairProfile {
  id: string;
  name: string;
  code: string;
  config: CrosshairSettings;
}

export type ResolvedGraphicsQuality = 'very_low' | 'low' | 'medium' | 'high' | 'ultra';
export type GraphicsQuality = 'auto' | ResolvedGraphicsQuality;
export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra' | 'competitive' | 'custom';
export type PerfMonitorMode = 'off' | 'simple' | 'detailed';
export type EnemyHighlightColorId =
  | 'red'
  | 'purple'
  | 'magenta'
  | 'yellow_protanopia'
  | 'yellow_deuteranopia'
  | 'custom';

export type ViewModelHand = 'right' | 'left';
export type BotModelStyle = 'training_bot' | 'agent';
export type KillSoundPresetId = 'classic' | 'crisp_chime' | 'heavy_bass' | 'electronic';
export type SynthGunSoundPresetId = 'default' | 'crisp' | 'heavy' | 'suppressed' | 'electronic';
export type AudioSourceMode = 'processed_wav' | 'synth_aimpro';
export type BulletImpactStyle = 'off' | 'default' | 'vibrant';
export type HitEffectMode = 'blood' | 'no_blood' | 'off';
export type FlashScreenMode = 'full' | 'soft' | 'gray';

export interface GameSettings {
  sensitivity: number; // Exact VALORANT sensitivity (e.g., 0.300; deg = px * sens * 0.07)
  mouseDpi?: number; // Mouse hardware DPI reference for eDPI & cm/360 telemetry (100..6400, default 800)
  adsSensitivityMultiplier?: number; // Scoped / ADS multiplier (e.g., 1.000)
  scopeSensitivityMultiplier?: number; // Sniper scope multiplier (e.g., 1.000)
  invertY?: boolean; // Invert vertical mouse look
  rawInput?: boolean; // Unadjusted pointer movement
  language?: 'ja' | 'en';
  showTutorialHints?: boolean;
  showNotifications?: boolean;
  mouseWheelWeaponSwitch?: boolean; // Switch primary/secondary/knife with mouse scroll wheel
  enemyHighlightEnabled?: boolean; // Master toggle for enemy Fresnel edge glow
  enemyHighlightColor?: EnemyHighlightColorId; // VALORANT-style enemy outline/rim highlight color
  enemyHighlightCustomHex?: string; // Custom hex color when enemyHighlightColor === 'custom'
  enemyHighlightWidth?: number; // 0.3..2.2 outline thickness multiplier (1.0 = default)
  enemyHighlightIntensity?: number; // 0.2..2.5 emissive glow strength multiplier (1.0 = default)
  enemyHighlightWidenAtDistance?: boolean; // Boost outline width & intensity at long range
  botModelStyle?: BotModelStyle; // 'training_bot' (articulated high-vis rig) | 'agent' (official .vmesh)
  hitFlashEnabled?: boolean; // Momentary hit flash / color-invert feedback on damaged bots
  deathMarkerEnabled?: boolean; // Spawn ground dog-tag + light pillar ~2s after elimination
  weaponTracersEnabled?: boolean; // Show high-visibility additive bullet tracers
  bulletImpactStyle?: BulletImpactStyle; // 'off' | 'default' (realistic decals) | 'vibrant' (high-vis recoil markers)
  bulletImpactScale?: number; // 0.5..2.0 bullet impact decal/marker scale multiplier
  bulletImpactDuration?: number; // 2..30 seconds before bullet decals auto-expire
  hitEffectMode?: HitEffectMode; // 'blood' | 'no_blood' (sparks) | 'off'
  killIconEnabled?: boolean; // Show animated bottom-center VALORANT kill medallion icon (1K-5K)
  flashScreenMode?: FlashScreenMode; // 'full' | 'soft' | 'gray' flashbang blind screen comfort mode
  horizontalFov?: number; // Fixed 103 deg VALORANT horizontal FOV
  viewModelFov?: number; // First-person weapon/arms horizontal FOV (60..85 deg, default 70)
  viewModelHand?: ViewModelHand; // Dominant hand for first-person viewmodel ('right' | 'left')
  viewModelVisible?: boolean; // Show/hide first-person weapon & arms viewmodel
  useLegacyWeaponVmesh?: boolean; // Optional toggle to override multi-part procedural weapons with legacy single-STL .vmesh
  volume: number;
  masterMuted?: boolean;
  weaponVolume?: number; // 0..1
  footstepVolume?: number; // 0..1
  abilityVolume?: number; // 0..1
  uiVolume?: number; // 0..1
  bgmVolume?: number; // 0..1
  killSoundVolume?: number; // 0..1
  announcerVolume?: number; // 0..1 (Victory/Defeat/Round announcer)
  ambientVolume?: number; // 0..1
  spatialAudioEnabled?: boolean;
  killSoundPreset?: KillSoundPresetId; // Selectable default synthesized kill banner sound preset (when no custom slot)
  gunSoundPreset?: SynthGunSoundPresetId; // Selectable default synthesized gunshot sound texture (when no custom slot)
  audioSourceMode?: AudioSourceMode; // 'processed_wav' (DSP-enhanced WAVs) | 'synth_aimpro' (AimPro Target-style Web Audio synth)
  crosshair: CrosshairSettings;
  adsCrosshair?: CrosshairSettings;
  sniperCrosshair?: CrosshairSettings;
  useSeparateAdsCrosshair?: boolean;
  useSeparateSniperCrosshair?: boolean;
  savedCrosshairProfiles?: SavedCrosshairProfile[];
  graphicsQuality?: GraphicsQuality;
  graphicsPreset?: GraphicsPresetId;
  shadowQuality?: 'off' | 'low' | 'medium' | 'high';
  bloomEnabled?: boolean;
  antialiasEnabled?: boolean;
  particleQuality?: 'low' | 'medium' | 'high';
  drawDistance?: 'near' | 'medium' | 'far';
  perfMonitorMode?: PerfMonitorMode;
  keybinds?: KeybindMap;
  fpsLimit?: number; // 0 = unlimited, or 60 / 120 / 144 / 240
  resolutionScale?: number; // 0.5..1.0 render pixel ratio scale
  minimapSize?: number; // 160..240 px diameter
  minimapZoom?: number; // 0.85..1.45 zoom multiplier
  minimapRotate?: boolean; // Rotate radar with player heading
  minimapKeepCentered?: boolean;
  minimapVisionCones?: boolean;
  minimapShowCallouts?: boolean;
  hudScale?: number; // 0.85..1.15 UI scale
  hudOpacity?: number; // 0.75..1.0 HUD opacity
  showCombatReport?: boolean; // Show Combat Report card on death/round end
  voiceInputMode?: 'ptt' | 'auto';
  voiceVolume?: number; // 0..1
  micVolume?: number; // 0..1
  voiceTeamEnabled?: boolean;
  voicePartyEnabled?: boolean;
  networkInterpDelayMs?: number; // 30..150 ms
  packetRateHz?: 20 | 30 | 60;
  textChatAllEnabled?: boolean;
  textChatTeamEnabled?: boolean;
  reducedMotion?: boolean;
  highContrastHud?: boolean;
  audioVisualIndicators?: boolean;
  colorblindLabels?: boolean;
  headLevelGuideLines?: boolean; // Cyan horizontal head-height (1.58m) reference guide line on walls
  groundGridOverlay?: boolean; // Tactical 1m/4m floor alignment grid overlay
  botDifficulty?: BotDifficulty;
}

export type PracticeSubMode =
  | 'aim'
  | 'moving'
  | 'random'
  | 'tracking'
  | 'flick'
  | 'recoil'
  | 'headshot'
  | 'timed'
  | 'free';
export type PracticeBotMotion =
  | 'static'
  | 'strafe'
  | 'random'
  | 'strafe_shoot'
  | 'corner_peek';
export type PracticeDistance = 'close' | 'medium' | 'far';
export type PracticeDifficulty = 'easy' | 'medium' | 'hard' | 'radiant';

export interface PracticeConfig {
  subMode: PracticeSubMode;
  difficulty?: PracticeDifficulty;
  botCount: number;
  botHp: number;
  botArmor?: 0 | 25 | 50;
  botSpeed: number;
  botMotion: PracticeBotMotion;
  randomCrouch?: boolean; // Mix random crouches during gunfights / movement
  infiniteAmmo: boolean;
  infiniteAbilities?: boolean;
  godMode: boolean;
  durationSec: number; // 0 = unlimited
  targetDistance: PracticeDistance;
  headshotOnly: boolean;
  noRecoil?: boolean; // Practice-only zero recoil & zero firing error for tap/flick drills
}

export type FlickClassification = 'optimal' | 'overflick' | 'shortflick';

export interface AimTrajectorySample {
  tMs: number;
  dxDeg: number;
  dyDeg: number;
  speedDegPerSec: number;
  isShot?: boolean;
  isHit?: boolean;
}

export interface AimTrajectorySegment {
  id: number;
  headshot: boolean;
  durationMs: number;
  targetDxDeg: number;
  targetDyDeg: number;
  classification: FlickClassification;
  targetDistanceDeg: number;
  pathLengthDeg: number;
  efficiencyPct: number;
  overshootDeg: number;
  undershootDeg: number;
  peakOvershootPoint: { dxDeg: number; dyDeg: number } | null;
  shortStopPoint: { dxDeg: number; dyDeg: number } | null;
  samples: AimTrajectorySample[];
}

export interface AimTrajectorySummary {
  segments: AimTrajectorySegment[];
  optimalCount: number;
  overflickCount: number;
  shortflickCount: number;
  avgEfficiencyPct: number;
  avgAcquisitionMs: number;
}

export interface PracticeStats {
  active: boolean;
  subMode: PracticeSubMode;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  kills: number;
  accuracyPct: number;
  headshotPct: number;
  avgReactionMs: number | null;
  fastestReactionMs?: number | null;
  elapsedSec: number;
  remainingSec: number | null;
  score: number;
  lastDamage: number;
  lastHitHeadshot: boolean;
  weaponUsed?: WeaponId;
  timerCompleted?: boolean;
  bestForMode?: { bestScore: number; bestKills: number } | null;
  trajectorySummary?: AimTrajectorySummary;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard' | 'radiant';
export type CustomModePreset = 'standard' | 'swiftplay' | 'deathmatch';
export type CustomRoomVisibility = 'open' | 'closed';

export interface CustomMatchConfig {
  mapPref: MapPreference;
  mode: 'tactical' | 'deathmatch';
  modePreset?: CustomModePreset;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  maxRoundsToWin: number; // 1..13 (Standard=13, Swiftplay=5)
  teamSize: number; // 1..5
  botCount: number; // 0..9
  botDifficulty: BotDifficulty;
  startCredits: number;
  unrestrictedBuy: boolean;
  friendlyFire: boolean;
  infiniteAmmo: boolean;
  infiniteAbilities: boolean;
  infiniteCredits?: boolean;
  invulnerable?: boolean;
  allowCheats?: boolean;
  overtimeWinByTwo?: boolean; // true = 12-12 Win by 2, false = Sudden Death
  autoBalance?: boolean; // Auto-fill remaining empty slots with Bots on start
  roomVisibility?: CustomRoomVisibility;
  roundTimeSec: number;
  buyTimeSec: number;
  deathmatchTarget: number;
}

export type PingType = 'enemy' | 'move' | 'defend' | 'attack' | 'caution' | 'regroup';

export interface TacticalPing {
  id: string;
  type: PingType;
  x: number;
  y: number;
  z: number;
  senderId: string;
  senderName: string;
  team: Team;
  createdAt: number;
  expiresAt: number;
}

export interface PerfTelemetry {
  fps: number;
  avgFps: number;
  onePercentLowFps: number;
  frameTimeMs: number;
  frameTimeJitterMs: number;
  frameTimeHistoryMs?: number[];
  renderedObjects?: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs?: number;
  estimatedTextureVramSavedMb?: number;
  downscaledTextures?: number;
  mergedStaticDrawCallsSaved?: number;
  convertedLambertMaterials?: number;
  dedupedMaterials?: number;
  activeLoads: number;
  cachedAssets: number;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  webglStatus: 'active' | 'lost' | 'software' | 'unavailable';
  effectiveQuality: ResolvedGraphicsQuality;
  autoQualityEnabled: boolean;
  networkPingMs: number | null;
  packetLossPct?: number | null;
  bytesSentPerSec: number | null;
  bytesRecvPerSec: number | null;
  activeBallisticFx: number;
  horizontalSpeed?: number;
  maxMoveSpeed?: number;
  movementError?: number;
  firingError?: number;
  isStoppingAccurate?: boolean;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  assisterName?: string;
  victimName: string;
  victimTeam: Team;
  weaponId: WeaponId | 'ability' | 'spike';
  abilityName?: string;
  headshot: boolean;
  isFirstBlood?: boolean;
  timestamp: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: Team;
  agentId: AgentId;
  agentLocked?: boolean;
  isPlayer: boolean;
  isBot?: boolean;
  alive: boolean;
  hp: number;
  shield: number;
  kills: number;
  deaths: number;
  assists: number;
  damageDealt?: number;
  acs?: number;
  firstKills?: number;
  firstDeaths?: number;
  spikePlants?: number;
  spikeDefuses?: number;
  pingMs?: number | null;
  credits: number;
  weaponId: WeaponId;
  ultPoints?: number;
  ultMaxPoints?: number;
}

export interface RoundHistoryEntry {
  round: number;
  winner: Team;
  reason: 'elim' | 'spike' | 'defuse' | 'time';
  reasonDetail?: string;
  playerSide?: Team;
  attackersScore?: number;
  defendersScore?: number;
  playerKills?: number;
  playerDeaths?: number;
  playerDamage?: number;
  spikePlanted?: boolean;
  spikeDefused?: boolean;
  isAce?: boolean;
  isTeamAce?: boolean;
  isPerfect?: boolean;
  isClutch?: boolean;
  isThrifty?: boolean;
  isFlawless?: boolean;
  roundOutcome?: 'ACE' | 'TEAM_ACE' | 'PERFECT' | 'CLUTCH' | 'THRIFTY' | 'WON' | 'LOST';
  loadoutDiffCredits?: number;
  events?: Array<{
    t?: number;
    kind: 'kill' | 'plant' | 'defuse' | 'roundEnd' | 'info';
    description: string;
  }>;
}

export type ShieldTier = 'light' | 'heavy';

export interface RefundableBuyState {
  primaryWeapon: WeaponId | null;
  primaryCost?: number;
  secondaryWeapon: WeaponId | null;
  secondaryCost?: number;
  shieldTier: ShieldTier | null;
  shieldCost?: number;
  abilityCharges?: Partial<Record<AbilityKey, { count: number; totalCost: number }>>;
}

export interface MinimapEntity {
  id: string;
  x: number;
  z: number;
  yaw?: number;
  team: Team;
  agentId?: AgentId;
  name?: string;
  isPlayer?: boolean;
  visible: boolean;
}

export interface MinimapSmoke {
  id: string;
  x: number;
  z: number;
  radius: number;
  colorHex: number;
}

export interface MinimapAbilityZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  kind: 'molly' | 'slow' | 'recon';
  colorHex: number;
}

export interface MinimapTrapwire {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  state: 'DEPLOYING' | 'IDLE' | 'TRIGGERED' | 'ZAPPED' | 'REARMING' | 'DESTROYED';
  disabled: boolean;
}

export interface DamageIndicatorEntry {
  id: number;
  angleDeg: number; // 0 = straight ahead, +90 = right, -90 = left, 180 = behind
  amount: number;
  timestamp: number;
}

export interface NearbyDroppedWeaponInfo {
  id: number;
  weaponId: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
  slot: 1 | 2;
}

export interface SpectatorTargetAbilitySummary {
  key: AbilityKey;
  name: string;
  charges: number;
  maxCharges: number;
  ready: boolean;
}

export interface ReplayHudEvent {
  id: string;
  t: number;
  kind: 'kill' | 'plant' | 'defuse' | 'roundEnd';
  label: string;
  team: Team;
}

export interface ReplayHudState {
  available: boolean;
  active: boolean;
  playing: boolean;
  speed: 0.5 | 1 | 2;
  roundNumber: number;
  availableRounds: number[];
  currentSec: number;
  durationSec: number;
  events: ReplayHudEvent[];
}

export interface WeaponRequestEntry {
  requesterId: string;
  requesterName: string;
  requesterAgent: AgentId;
  requesterCredits: number;
  weaponId: WeaponId;
  cost: number;
  createdAt: number;
}

export interface AbilityChargeState {
  key: AbilityKey;
  charges: number;
  maxCharges: number;
  cooldownRemaining: number;
  active: boolean;
}

export interface HudSnapshot {
  isMultiplayer: boolean;
  roomId: string | null;
  myClientId: string | null;
  myRole: 'player' | 'spectator';
  isHost: boolean;
  spectating: boolean;
  spectateTargetId: string | null;
  spectateTargetName: string | null;
  spectateTargetTeam: Team | null;
  spectateTargetAgent: AgentId | null;
  spectateTargetHp: number;
  spectateTargetShield: number;
  spectateTargetWeapon: WeaponId | null;
  spectateTargetAmmo?: number;
  spectateTargetMaxMag?: number;
  spectateTargetReserve?: number;
  spectateTargetIsBot?: boolean;
  spectateTargetAbilities?: SpectatorTargetAbilitySummary[];
  spectateTargetKills: number;
  spectateTargetDeaths: number;
  spectateCameraMode: 'pov' | 'third' | 'free' | 'siteA' | 'mid' | 'siteB' | 'siteC';
  spectateXray: boolean;

  mapId: MapId;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  phase: RoundPhase | 'lobby';
  roundNumber: number;
  maxRoundsToWin: number;
  attackersScore: number;
  defendersScore: number;
  phaseTimer: number;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikePosition: { x: number; z: number } | null;
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  spikeHalfDefused: boolean;
  spikeCarrierId: string | null;
  actionProgress: number; // 0..1 when planting or defusing
  actionLabel: string | null;
  canPlant: boolean;
  canDefuse: boolean;

  playerTeam: Team;
  playerAgent: AgentId;
  playerAgentLocked: boolean;
  playerAlive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  credits: number;
  activeSlot: 1 | 2 | 3 | 4;
  primaryWeapon: WeaponId | null;
  secondaryWeapon: WeaponId;
  hasSecondaryWeapon?: boolean;
  currentWeapon: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
  isReloading: boolean;
  reloadProgress: number;
  isScoped: boolean;
  isAds?: boolean;
  scopeZoomLevel?: number;
  isWalking: boolean;
  isCrouching: boolean;
  dynamicSpreadPx: number;
  movementErrorPx?: number;
  firingErrorPx?: number;
  movementErrorDeg?: number;
  firingErrorDeg?: number;
  speedRatio?: number;
  counterStrafeState?: 'ok' | 'decel' | 'moving' | 'air';
  isStoppingAccurate?: boolean;
  networkPingMs?: number;
  hitmarker: 'none' | 'body' | 'head' | 'kill';
  damageFlash: number;
  damageIndicators?: DamageIndicatorEntry[];
  lowHpWarning?: boolean;
  emptyMagWarning?: boolean;
  nearbyDroppedWeapon?: NearbyDroppedWeaponInfo | null;
  interactPrompt?: string | null;
  onRope?: boolean;
  blindFlash: number;
  blindFlashAgentId?: AgentId | null;
  healFlash: number;
  reconActive: boolean;
  overclockActive: boolean;

  abilities: AbilityChargeState[];
  attackersAlive: number;
  defendersAlive: number;
  roundBanner: {
    eventId?: number;
    title: string;
    labelJa?: string;
    subtitle: string;
    outcome?: 'ACE' | 'TEAM_ACE' | 'PERFECT' | 'CLUTCH' | 'THRIFTY' | 'WON' | 'LOST';
    viewerWon?: boolean;
    badge?:
      | 'ACE'
      | 'TEAM_ACE'
      | 'TEAM ACE'
      | 'PERFECT'
      | 'CLUTCH'
      | 'THRIFTY'
      | 'FLAWLESS'
      | 'MATCH POINT'
      | 'OVERTIME'
      | 'SIDE SWAP'
      | 'BUY PHASE'
      | 'ROUND START';
    tone: 'attackers' | 'defenders' | 'neutral';
  } | null;

  killStreakBanner: {
    eventId?: number;
    count: number;
    headshot: boolean;
    timestamp: number;
    isFinalKill?: boolean;
    isFirstBlood?: boolean;
    victimName?: string;
    weaponId?: WeaponId | 'ability' | 'spike';
  } | null;

  killFeed: KillFeedEntry[];
  scoreboard: ScoreboardEntry[];
  minimapEntities: MinimapEntity[];
  minimapSmokes?: MinimapSmoke[];
  minimapAbilityZones?: MinimapAbilityZone[];
  minimapTrapwires?: MinimapTrapwire[];
  pings: TacticalPing[];
  playerPos: { x: number; z: number; yaw: number };
  callout: string;
  deathmatchKills: number;
  deathmatchTarget: number;
  pointerLocked: boolean;
  webglError: string | null;
  webglRecoverable?: boolean;
  combatReport?: CombatReportEntry[];
  driveMapActive?: boolean;
  driveMapSourceName?: string | null;
  driveMapLoadingStatus?: string | null;
  driveMapLoadingProgress?: number | null;
  roomLoadingHold?: boolean;
  driveMapError?: { url: string; status: number | null; detail: string } | null;
  realMinimap?: {
    dataUrl: string;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    officialTransform?: {
      imageUrl: string;
      fallbackUrl?: string;
      xMul: number;
      yMul: number;
      xAdd: number;
      yAdd: number;
      centerTx: number;
      centerTz: number;
    };
    sites: Array<{
      id: 'A' | 'B' | 'C';
      x: number;
      z: number;
      radius: number;
      plantRects?: Array<[number, number, number, number]>;
      plantOutline?: Array<[number, number]>;
    }>;
  } | null;
  practiceStats?: PracticeStats;
  practiceConfig?: PracticeConfig;
  customConfig?: CustomMatchConfig | null;
  effectiveGraphicsQuality: ResolvedGraphicsQuality;
  minimapJammed?: boolean;
  disarmedToMelee?: boolean;
  spreadDebuffActive?: boolean;
  vulnerableActive?: boolean;
  nearsightActive?: boolean;
  concussActive?: boolean;
  slowActive?: boolean;
  suppressActive?: boolean;
  deafenActive?: boolean;
  detainActive?: boolean;
  hinderActive?: boolean;
  levitateActive?: boolean;
  abilityImmuneActive?: boolean;
  hushTelekinesisCd?: number;
  hushTelekinesisTargetLabel?: string | null;
  harborCoveShieldReady?: boolean;
  decayAmount?: number;
  viperFuel?: number;
  isoDuelActive?: boolean;
  supportBuffActive?: boolean;
  armedAbility?: {
    key: AbilityKey;
    abilityId: string;
    nameJa: string;
    hintJa: string;
    remainingSec?: number;
  } | null;
  duelistHudState?: {
    /** Active hint for 2-stage / deployed / standby abilities */
    statusHintJa?: string | null;
    /** Jett E 12s Tailwind window */
    jettTailwindRemainingSec?: number;
    /** Jett X Blade Storm remaining knives (1..5) */
    jettKnivesRemaining?: number;
    jettKnivesEquipped?: boolean;
    /** Raze X Showstopper remaining time */
    razeRocketRemainingSec?: number;
    /** Phoenix X Run It Back remaining time */
    phoenixUltRemainingSec?: number;
    /** Reyna active Soul Orb ready indicator + Empress timer */
    reynaSoulOrbAvailable?: boolean;
    reynaEmpressRemainingSec?: number;
    /** Yoru X Dimensional Drift remaining time */
    yoruDriftRemainingSec?: number;
    /** Neon E Battery 0..100 + High Gear active + Slide charges + Overdrive timer */
    neonBatteryPct?: number;
    neonHighGearActive?: boolean;
    neonSlideCharges?: number;
    neonOverdriveRemainingSec?: number;
    /** Iso C Double Tap focus / flow / shield */
    isoFocusRemainingSec?: number;
    isoFlowRemainingSec?: number;
    isoShieldActive?: boolean;
    /** Waylay E Refract remaining time */
    waylayRefractRemainingSec?: number;
    /** Hush Q / E 8s standby timers */
    hushFlashStandbySec?: number;
    hushPullStandbySec?: number;
  } | null;
  initiatorHudState?: {
    statusHintJa?: string | null;
    /** Sova Q/E & Breach E charge bar [0..1] + Sova bounce count (0..2) */
    chargeRatio?: number;
    chargeLabelJa?: string;
    sovaBounces?: 0 | 1 | 2;
    /** Sova X Hunter's Fury remaining time & shots */
    sovaFuryRemainingSec?: number;
    sovaFuryShotsLeft?: number;
    /** Skye C Regrowth remaining pool (0..100) + channeling state */
    skyeHealPool?: number;
    skyeHealingActive?: boolean;
    /** Skye E flash hit confirmation or KAY/O E suppress count banner */
    intelAlertJa?: string | null;
    /** KAY/O X NULL/cmd active timer or downed timer */
    kayoCmdRemainingSec?: number;
    kayoDownedRemainingSec?: number;
    /** Gekko F-hold orb pickup prompt/progress */
    gekkoOrbPromptJa?: string | null;
    gekkoOrbPickupProgress?: number;
    /** Active controllable drone/creature POV (Sova C, Skye Q, Gekko X, Tejo C) */
    controlledDrone?: {
      kind: 'sova_c' | 'skye_q' | 'gekko_x' | 'tejo_c';
      nameJa: string;
      remainingSec: number;
      hp: number;
      maxHp: number;
      actionReady: boolean;
      hintJa: string;
    } | null;
    /** Tejo E AR Target Map / Tejo X Tactical Map targeting overlay */
    tejoMapOverlay?: {
      mode: 'salvo' | 'armageddon';
      rangeMeters: number;
      cursorX: number;
      cursorZ: number;
      targets: Array<{ x: number; z: number }>;
      maxTargets: number;
      startPoint: { x: number; z: number } | null;
    } | null;
  } | null;
  controllerHudState?: {
    statusHintJa?: string | null;
    intelAlertJa?: string | null;
    /** Brimstone C Stim / Miks Q Harmonize active timer */
    stimRemainingSec?: number;
    harmonizeSharedAllyName?: string | null;
    /** Omen E / Harbor E 3D smoke placement HUD */
    smoke3dPlacement?: {
      agent: 'omen' | 'harbor';
      distanceMeters: number;
      minDistance: number;
      maxDistance: number;
      phasedView: boolean;
    } | null;
    /** Omen X From the Shadows channeling timer */
    omenShadowRemainingSec?: number;
    /** Viper Q orb / E wall deployed & active state + Pit timer */
    viperOrbDeployed?: boolean;
    viperOrbActive?: boolean;
    viperOrbPickupPromptJa?: string | null;
    viperWallDeployed?: boolean;
    viperWallActive?: boolean;
    viperPitActive?: boolean;
    viperPitOutTimer?: number;
    /** Astra Astral Form & Star state */
    astraAstralForm?: boolean;
    astraDivideMode?: boolean;
    astraStarsRemaining?: number;
    astraPlacedStars?: number;
    astraTargetedStarPromptJa?: string | null;
    /** Clove C Kill/Assist window + Overheal timer + X Not Dead Yet grace/revive timer */
    clovePickMeUpReadySec?: number;
    cloveOverhealRemainingSec?: number;
    cloveDeadUltGraceSec?: number;
    cloveReviveRemainingSec?: number;
    cloveDeadSmokeAvailable?: boolean;
    /** Miks C mode toggle */
    miksPulseMode?: 'stun' | 'heal';
    /** Shared Controller Tactical Map Overlay (Brimstone E/X, Omen X, Clove E, Miks E) */
    controllerMapOverlay?: {
      mode: 'brimstone_smoke' | 'brimstone_orbital' | 'omen_ult' | 'clove_smoke' | 'miks_smoke';
      titleJa: string;
      hintJa: string;
      rangeMeters: number;
      fullMap: boolean;
      cursorX: number;
      cursorZ: number;
      targets: Array<{ x: number; z: number }>;
      maxTargets: number;
    } | null;
  } | null;
  sentinelHudState?: {
    statusHintJa?: string | null;
    intelAlertJa?: string | null;
    /** Remote / nearby F-key prompt (Cypher Q/E/C, Killjoy C/Q/E, Chamber C/E, Deadlock C/Q, Vyse C/E, Veto C/E) */
    fKeyPromptJa?: string | null;
    /** Sage C Barrier Orb preview angle/orientation + active wall HP/fortify status */
    sageWallOrientation?: 'horizontal' | 'vertical';
    sageWallYawOffsetDeg?: number;
    sageWallFortified?: boolean;
    sageResurrectProgress?: number;
    sageHealRemainingSec?: number;
    sageResChannelSec?: number;
    /** Cypher C Trapwire placement indicator + F-recall channel progress */
    cypherTrapwirePlacementValid?: boolean;
    cypherTrapwireRecallProgress?: number;
    cypherTrapwireRecallTarget?: boolean;
    /** Cypher E Spycam remote POV active + dart cooldown */
    cypherSpycamActive?: boolean;
    cypherSpycamPlaced?: boolean;
    cypherSpycamDartCooldownSec?: number;
    cypherTaggedByDart?: boolean;
    cypherDartRemoveProgress?: number;
    /** Killjoy E Turret orientation preview + X Lockdown countdown */
    killjoyTurretPlaced?: boolean;
    killjoyTurretFlipped?: boolean;
    killjoyAlarmbotPlaced?: boolean;
    killjoyLockdownTimerSec?: number;
    killjoyLockdownHp?: number;
    killjoyLockdownCountdownSec?: number;
    /** Chamber Q Headhunter / X Tour De Force equipped & bullets + E Rendezvous in-range indicator */
    chamberWeaponEquipped?: 'headhunter' | 'tour_de_force' | null;
    chamberHeadhunterBullets?: number;
    chamberTourDeForceBullets?: number;
    chamberBulletsLeft?: number;
    chamberRendezvousInRange?: boolean;
    chamberInRendezvousRange?: boolean;
    /** Deadlock C GravNet ensnared F-hold removal progress + X Annihilation cocoon status */
    deadlockGravNetTrapped?: boolean;
    deadlockGravNetRemoveProgress?: number;
    deadlockGravNetRemovePct?: number;
    deadlockCocoonPullSec?: number;
    /** Vyse E Arc Rose deployed + X Steel Garden countdown / primary weapon jammed status */
    vyseArcRosePlaced?: boolean;
    vyseArcRoseThroughWall?: boolean;
    vyseArcRoseReady?: boolean;
    vyseSteelGardenTimerSec?: number;
    vyseSteelGardenCountdownSec?: number;
    primaryWeaponJammedSec?: number;
    /** Veto C Crosscut count + E Interceptor active timer + X Evolution active */
    vetoCrosscutCount?: number;
    vetoCrosscutTeleportReady?: boolean;
    vetoInterceptorActiveSec?: number;
    vetoInterceptorRemainingSec?: number;
    vetoEvolutionActive?: boolean;
  } | null;
  ultPoints?: number;
  ultMaxPoints?: number;
  fps?: number;
  roundHistory?: RoundHistoryEntry[];
  inSmokeIntensity?: number;
  inSmokeColorHex?: string | null;
  inSmokeDense?: boolean;
  dashSpeedEffect?: number;
  ultimateBanner?: {
    id: number;
    agentId: AgentId;
    agentNameJa: string;
    abilityNameJa: string;
    abilityNameEn: string;
    casterName: string;
    isAlly: boolean;
    isLocal: boolean;
    accentHex: string;
    remainingSec: number;
    maxDurationSec: number;
  } | null;
  refundableBuy?: RefundableBuyState;
  weaponRequests?: WeaponRequestEntry[];
  halftimeRoundsPlayed?: number;
  replayState?: ReplayHudState | null;
  matchSummaryTelemetry?: {
    matchId: string;
    durationSec: number;
    shotsFired: number;
    shotsHit: number;
    headshots: number;
    damageDealt: number;
    firstKills: number;
    firstDeaths: number;
    spikePlants: number;
    spikeDefuses: number;
    hitZones: { head: number; body: number; leg: number };
    weaponKills: Partial<Record<WeaponId | 'ability' | 'spike', number>>;
    abilityUsage: Partial<Record<AbilityKey, number>>;
  };
}

export interface CombatReportEntry {
  opponentName: string;
  opponentAgent: AgentId;
  opponentTeam: Team;
  dmgDealt: number;
  hitsDealt: { head: number; body: number; leg: number };
  dmgTaken: number;
  hitsTaken: { head: number; body: number; leg: number };
  weaponId: WeaponId | 'ability' | 'spike';
  killedOpponent: boolean;
  killedByOpponent: boolean;
}
