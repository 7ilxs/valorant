import * as THREE from 'three';
import { AbilitySpec, getAbilitySpec } from './abilityCatalog';
import { assetManager, AssetPriority, isCustomGlbAgent } from './assetManager';
import { findPlantSiteAt, isPointInSitePlantZone } from './officialMinimap';
import {
  audioEngine,
  FootstepSurface,
  shouldEmitActorFootstep,
  SPRINT_FOOTSTEP_SPEED_THRESHOLD,
} from './audio';
import {
  BallisticEffectsManager,
  getWeaponMuzzleFlashProfile,
  ImpactMaterialKind,
} from './ballisticEffects';
import {
  BOT_RUN_SPEED,
  BOT_SHIFT_WALK_SPEED,
  BotAimHeadliner,
  BotEconomyManager,
  BotEntityView,
  BotSoundSystem,
  BotStopAndShootController,
  BotTacticalDecision,
  BotTacticalDecisionEngine,
  BotTacticalState,
  BotUtilityInventory,
  BotUtilityKind,
  BotWorldContext,
  createInitialTeamBlackboard,
  findNextWaypointOnPath,
  TeamTacticalBlackboard,
  Vec3Like,
} from './botTacticalAI';
import {
  RoundHistoryEntry,
  saveMatchHistoryRecord,
  uploadMatchHistoryRecord,
} from './careerStore';
import { EnemyHighlightConfig, getWeaponAnimCategory } from './characterAnimator';
import {
  AGENT_IDS,
  AGENTS,
  ECONOMY,
  getAbilityCreditCost,
  getFreeRoundAbilityCharges,
  getWeaponDamageAtDistance,
  resolveEnemyHighlightHex,
  SHIELD_OPTIONS,
  WEAPONS,
} from './constants';
import { CUSTOM_ABILITY_CONFIG, CustomAbilityManager } from './customAbilities';
import { DeathMarkerManager } from './deathMarkers';
import {
  ALL_DRIVE_GLB_MAP_IDS,
  buildCustomGlbCombatArena,
  DRIVE_GLB_MAP_IDS,
  DriveMapArena,
  DriveMapErrorInfo,
  getDriveGlbLightingConfig,
  loadDriveMapArena,
  loadValTrainerCombatArena,
} from './driveMapArena';
import { getAimProMapEntry } from './aimProMaps';
import {
  buildTacticalMap,
  isPointInPlayableProceduralMap,
  MAP_BOUNDS,
  MapBuildResult,
  WaypointNode,
} from './map';
import {
  MapRopeDef,
  findNearestGrabbableRope,
  getDriveMapRopes,
  getDriveMapTeleporters,
  stepRopeTraversal,
} from './mapTraversal';
import {
  AIMPRO_HEAD_LEVEL_HEIGHT_M,
  getValorantLightingSpec,
  preloadValorantBaseTextures,
  setAimProVisualGuides,
} from './mapVisualUpgrade';
import {
  AIMPRO_MOVEMENT,
  AIMPRO_WEAPON_BALLISTICS,
  AIMPRO_WEAPON_RUN_SPEEDS,
  AimProSpring2D,
  evalAimProCurve,
  recoverAimProProgress,
  stepAimProHorizontalVelocity,
} from './aimProPhysics';
import {
  DEFAULT_KEYBINDS,
  KeybindActionId,
  KeybindMap,
  isKeybindCaptureActive,
  loadSavedKeybinds,
  mouseButtonToCode,
  normalizeKeybinds,
} from './keybinds';
import { MAPS_DATA, pickRandomMapId } from './mapsData';
import { VALTRAINER_MAP_CATALOG } from './valTrainerLoader';
import {
  AgentModelBundle,
  buildAgentModel,
  CharacterActionKind,
  buildSpikeModel,
  buildWeaponViewModel,
  updateWeaponViewModelSkinAnimation,
  WeaponViewModel,
} from './models';
import { loadWeaponVmesh } from './vmeshLoader';
import {
  getWeaponSkinMuzzleFlashColors,
  getWeaponSkinTheme,
  getWeaponSkinTracerColor,
} from './weaponSkinsData';
import { TacticalNetClient } from './netClient';
import type { HostArenaAdapter } from './peerMatchTransport';
import type {
  ChatMessage,
  NetPlayerState,
  ParticipantRole,
  RoomSnapshot,
  SpectatorCameraMode,
} from './netTypes';
import { PerformanceAndAutoQualityController } from './perfMonitor';
import { recordMatchProgression } from './progressionStore';
import { PRACTICE_DIFFICULTY_PRESETS, PracticeRangeController } from './practiceRange';
import { RecordedRoundReplay, RoundReplayRecorder } from './replayRecorder';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  AbilityChargeState,
  AbilityEffect,
  AbilityKey,
  AgentId,
  CombatReportEntry,
  CustomMatchConfig,
  CustomRoomVisibility,
  DamageIndicatorEntry,
  GameMode,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  KillFeedEntry,
  MapId,
  MapPreference,
  MatchQueueType,
  MinimapAbilityZone,
  MinimapEntity,
  MinimapSmoke,
  NearbyDroppedWeaponInfo,
  PerfTelemetry,
  PingType,
  PracticeConfig,
  RefundableBuyState,
  ReplayHudState,
  WeaponRequestEntry,
  ResolvedGraphicsQuality,
  RoundHistoryEntry as HudRoundHistoryEntry,
  RoundPhase,
  ScoreboardEntry,
  SiteId,
  SpectatorTargetAbilitySummary,
  TacticalPing,
  Team,
  TeamPreference,
  WeaponId,
} from './types';
import {
  clearWeaponSkinScopeTextures,
  markWeaponSkinScopeTexturesNeedsUpdate,
} from './weaponSkinsData';
import {
  clearScopedTextureCache,
  createSafeWebGLRenderer,
  createStudioEnvironment,
  disposeObject3D,
  getQualityConfig,
  markSceneResourcesNeedsUpdate,
  markScopedTextureCacheNeedsUpdate,
  releaseWebGLRenderer,
  StudioEnvironmentHandle,
  updateScopedTextureAnisotropy,
} from './webglUtils';
import {
  clearBlindFlashState,
  computeFlashBlindDuration,
  createInitialBlindFlashState,
  PlayerBlindFlashState,
  STATUS_CONSTANTS,
  stepBlindFlashState,
  triggerBlindFlashState,
} from './systems/statusEffects';
import { MATCH_RULE_CONSTANTS } from './systems/matchRules';
import { globalMapMarkerRegistry } from './systems/mapMarkers';
import {
  computePhoenixCurveballVelocity,
  DUELIST_CONSTANTS,
  getDuelistControlConfig,
  getJettKnifeDamage,
  getNeonOverdriveDamage,
  isDuelistAgent,
  stepNeonBattery,
} from './duelistAbilities';
import {
  INITIATOR_CONSTANTS,
  computeBreachFaultLineRange,
  computeSovaBoltSpeed,
  computeTejoDeliveryDamage,
  getInitiatorControlConfig,
  isInitiatorAgent,
} from './initiatorAbilities';
import {
  CONTROLLER_CONSTANTS,
  getControllerControlConfig,
  isControllerAgent,
  stepSmokePlacementDistance,
  stepViperFuel,
} from './controllerAbilities';
import {
  SENTINEL_CONSTANTS,
  computeChamberHeadhunterDamage,
  computeSageBarrierMaxHp,
  getSentinelControlConfig,
  isSentinelAgent,
} from './sentinelAbilities';
import {
  resolveSafeDroneSpawn,
  stepControlledDronePhysics,
  type DroneWorldAdapter,
} from './dronePhysics';
import {
  animateAbilityObject,
  buildAbilityProjectileModel,
  buildAbilityWallModel,
  buildAbilityZoneModel,
  buildControlledDroneModel,
  buildCypherTripwireModel,
  buildDeployableModel,
  buildSeekerModel,
  orientAbilityProjectileAlongVelocity,
  setAbilityObjectOpacity,
  tagDeployableId,
} from './abilityModels';

interface ActiveTracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  totalDist: number;
  traveled: number;
  speed: number;
  streakLen: number;
  baseOpacity: number;
  widthScale: number;
  isVaporContrail: boolean;
  isAbilityBeam?: boolean;
}

interface PooledWorldMuzzleLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

interface ActiveImpact {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ActiveSmoke {
  id: string;
  mesh: THREE.Mesh;
  innerMesh?: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  baseRadius: number;
  life: number;
  maxLife: number;
  age: number;
  colorHex: number;
}

interface ActiveProjectile {
  kind:
    | 'smoke'
    | 'shock'
    | 'flash'
    | 'molotov'
    | 'rocket'
    | 'cluster'
    | 'recon_dart'
    | 'suppress'
    | 'slow_orb'
    | 'wave_blind'
    | 'vortex_pull'
    | 'levitate_orb';
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  gravity: number;
  ownerTeam: Team;
  ownerName: string;
  spec: AbilitySpec;
  bouncesLeft?: number;
  bouncedCount?: number;
  guided?: boolean;
  holdKeyToGuide?: 'ability1' | 'fire';
  recastGuided?: boolean;
  curveLateral?: number;
  curveAge?: number;
  curveBaseForwardX?: number;
  curveBaseForwardZ?: number;
  curveBaseVelY?: number;
  maxAirTimeBeforeDrop?: number;
  airTime?: number;
  droppedStraight?: boolean;
  requireBounceToFlash?: boolean;
  postBounceFuseSec?: number;
  stickySatchel?: boolean;
  stuckToSurface?: boolean;
  delayedSubCluster?: boolean;
  traveledDist?: number;
  maxRange?: number;
  piercesWalls?: boolean;
  isBlazeWallBuilder?: boolean;
  blazeSegmentsLeft?: number;
  blazeSegAccum?: number;
  isNeonRelay?: boolean;
  isHushDisplacement?: boolean;
  isWaylaySaturate?: boolean;
  isReynaLeer?: boolean;
  // Initiator-specific projectile behaviors
  isSkyeHawk?: boolean;
  skyeHawkStopped?: boolean;
  isSovaRecon?: boolean;
  isKayoFrag?: boolean;
  isKayoFlash?: boolean;
  isKayoKnife?: boolean;
  isFadeSeize?: boolean;
  isFadeHaunt?: boolean;
  isFadeNightfall?: boolean;
  isGekkoMosh?: boolean;
  isGekkoDizzy?: boolean;
  dizzyChargeTimer?: number;
  dizzyFired?: boolean;
  isTejoDelivery?: boolean;
  stickyInitiator?: boolean;
  // Controller-specific projectile behaviors
  isBrimstoneMolly?: boolean;
  isOmenParanoia?: boolean;
  isViperSnakeBite?: boolean;
  isViperOrbEmitter?: boolean;
  isHarborStormSurge?: boolean;
  isHighTideWallBuilder?: boolean;
  highTideSegmentsLeft?: number;
  highTideSegAccum?: number;
  isCloveMeddle?: boolean;
  isMiksPulseProj?: boolean;
  miksPulseMode?: 'stun' | 'heal';
  abilityId?: string;
  ownerIsLocal?: boolean;
  sourceAbilityKey?: AbilityKey;
  casterAgentId?: AgentId;
}

interface ActiveSlowField {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  radius: number;
  life: number;
  slowFactor: number;
  ownerTeam?: Team;
  applyVulnerable?: number;
  applyStun?: number;
  applyDecay?: number;
  applyDisarm?: number;
  applySuppress?: number;
}

interface ActiveDotPool {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  radius: number;
  life: number;
  dps: number;
  ownerTeam: Team;
  ownerName: string;
  tickAccum: number;
  isTallBeam?: boolean;
  healsOwner?: boolean;
  ownerIsLocal?: boolean;
  applyVulnerable?: number;
  applyDecay?: number;
}

interface ActiveTurret {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  life: number;
  fireTimer: number;
  damage: number;
  range: number;
  ownerTeam: Team;
  ownerName: string;
  isInterceptor?: boolean;
  isPulseDevice?: boolean;
  pulseHealMode?: boolean;
  applyStun?: number;
}

interface ActiveSeeker {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  radius: number;
  damage: number;
  blind?: number;
  recon?: number;
  stun?: number;
  suppress?: number;
  ownerTeam: Team;
  ownerName: string;
  ownerIsLocal?: boolean;
  recoverableKey?: AbilityKey;
  guided?: boolean;
  abilityId?: string;
  isBoomBot?: boolean;
  lockedTargetId?: string | null;
  warnTimer?: number;
  isYoruDecoy?: boolean;
  dormant?: boolean;
  decoyModel?: AgentModelBundle;
  decoyWeaponId?: WeaponId;
  decoyYaw?: number;
  decoyWalkPhase?: number;
  decoyIdleOffset?: number;
  decoyFlashWindup?: number;
  decoyFlinchTimer?: number;
  hp?: number;
  maxHp?: number;
  deployableId?: string;
  // Initiator-specific seeker behaviors
  isSkyeSeeker?: boolean;
  assignedTargetId?: string | null;
  isFadeProwler?: boolean;
  holdFireToSteer?: boolean;
  isGekkoWingman?: boolean;
  wingmanTask?: 'seek' | 'plant' | 'defuse';
  wingmanTaskPos?: THREE.Vector3;
  wingmanTaskTimer?: number;
}

interface ActiveCurtainWall {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  normalX: number;
  normalZ: number;
  halfLen: number;
  life: number;
  maxLife?: number;
  fadeDuration?: number;
  dps: number;
  ownerTeam: Team;
  ownerName: string;
  velX: number;
  velZ: number;
  tickAccum: number;
  healsOwner?: boolean;
  residualHealOwner?: boolean;
  blocksBullets?: boolean;
  ownerIsLocal?: boolean;
  slowFactor?: number;
  applyDecay?: number;
}

interface ActorEntity {
  id: string;
  name: string;
  team: Team;
  agentId: AgentId;
  isBot: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  pitch: number;
  crouching: boolean;
  weaponId: WeaponId;
  kills: number;
  deaths: number;
  assists: number;
  credits: number;
  model: AgentModelBundle;
  // Local Solo AI fields
  waypointTarget: WaypointNode | null;
  lastWaypointId: string | null;
  navLastCheckPos: THREE.Vector3;
  navCheckTimer: number;
  navStuckCount: number;
  blockedWaypoints: Map<string, number>;
  steerAvoidYaw: number;
  steerAvoidTimer: number;
  fireCooldown: number;
  burstShotsLeft: number;
  burstPause: number;
  strafeDir: number;
  strafeTimer: number;
  reactionTimer: number;
  alertTimer: number;
  duelShotsFired: number;
  idleOffset: number;
  blindTimer: number;
  reconTimer: number;
  spottedByPlayer: boolean;
  walkPhase: number;
  respawnTimer: number;
  plantingProgress: number;
  defusingProgress: number;
  agentLocked: boolean;
  slowTimer?: number;
  spreadDebuffTimer?: number;
  vulnerableTimer?: number;
  stunTimer?: number;
  suppressTimer?: number;
  hinderTimer?: number;
  disarmPrimaryTimer?: number;
  nearsightTimer?: number;
  deafenTimer?: number;
  detainTimer?: number;
  detainAnchorPos?: THREE.Vector3;
  decayTimer?: number;
  decayAmount?: number;
  dashTimer?: number;
  dashVelX?: number;
  dashVelZ?: number;
  // Individualized tactical personality & anti-clumping navigation
  botRole: 'entry' | 'lurker' | 'anchor' | 'midControl' | 'support';
  combatStyle: 'strafe' | 'crouch' | 'jiggle' | 'push';
  assignedSiteIdx: number;
  laneBias: number; // -1 left flank, 0 mid, +1 right flank
  speedMult: number;
  startDelayTimer: number;
  holdTimer: number;
  scanBaseYaw: number;
  scanPhase: number;
  wpOffsetX: number;
  wpOffsetZ: number;
  flinchTimer?: number;
  damageDir?: number;
  actionAnimTimer?: number;
  actionAnimKind?: CharacterActionKind;
  prevPosY?: number;
  deathAnimTimer?: number;
  deathFallProgress?: number;
  deathFallDir?: number;
  ultPoints?: number;
  damageDealt?: number;
  firstKills?: number;
  firstDeaths?: number;
  spikePlants?: number;
  spikeDefuses?: number;
  // VALORANT Tactical AI state (FSM, stopping velocity, stealth walk, utility charges)
  tacticalState: BotTacticalState;
  isWalking: boolean;
  velX: number;
  velZ: number;
  isStoppingForShot: boolean;
  utility: BotUtilityInventory;
  utilityCooldown: number;
  survivedLastRound: boolean;
  lastDefuseSoundSec: number;
  tacticalGoalPos: Vec3Like | null;
  tacticalLookPos: Vec3Like | null;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _raycaster = new THREE.Raycaster();

// Exact VALORANT 1 unit = 1m Player Physics Constants
const PLAYER_RADIUS = 0.35; // Capsule radius 0.35m (clean doorway & corridor clearance)
const PLAYER_HEIGHT = 1.75; // Standing capsule height 1.75m
const CROUCH_PLAYER_HEIGHT = 1.25; // Crouching capsule height 1.25m (lowers collider ONLY, zero mesh scale.y)
const PLAYER_STEP_HEIGHT = 0.45; // Smooth auto step-up height (procedural maps)
const DRIVE_3D_STEP_HEIGHT = 0.66; // Smooth auto step-up height for steep 3D GLB & ValTrainer stairs (keeps >= 1m cover solid)
const STAND_EYE_HEIGHT = 1.60; // Standing eye height 1.60m
const CROUCH_EYE_HEIGHT = 1.05; // Crouching eye height 1.05m
const GRAVITY = AIMPRO_MOVEMENT.jump.gravity; // Exact AimPro jump gravity (~24.4565 m/s^2)
const JUMP_VELOCITY = AIMPRO_MOVEMENT.jump.launchSpeed; // Exact AimPro launchSpeed 7.5 m/s (~1.15m apex)
const VALORANT_HORIZONTAL_FOV_DEG = 103;
const STOPPING_SPEED_THRESHOLD_RATIO = AIMPRO_MOVEMENT.stoppingThresholdRatio; // Exact 27.5% stopping zone
const FULL_STOP_EPSILON = AIMPRO_MOVEMENT.fullStopEpsilon; // Horizontal speed <= 0.04 m/s snaps to exact 0.00 m/s

function computeVerticalFovFromHorizontal(horizontalFovDeg: number, aspect: number): number {
  const safeAspect = Math.max(0.5, aspect || 16 / 9);
  const hRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(horizontalFovDeg, 10, 140));
  const vRad = 2 * Math.atan(Math.tan(hRad * 0.5) / safeAspect);
  return THREE.MathUtils.radToDeg(vRad);
}

export class TacticalGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onChatCallback?: (msg: ChatMessage) => void;
  private onRoomSnapshotCallback?: (snap: RoomSnapshot, clientId: string) => void;
  private onNetErrorCallback?: (message: string) => void;
  private onRoomKickedCallback?: (reason: string) => void;

  private renderer!: THREE.WebGLRenderer;
  private studioEnv: StudioEnvironmentHandle | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private viewModelScene!: THREE.Scene;
  private viewModelCamera!: THREE.PerspectiveCamera;
  private vmHemiLight: THREE.HemisphereLight | null = null;
  private vmSunLight: THREE.DirectionalLight | null = null;
  private vmFillLight: THREE.DirectionalLight | null = null;
  private weaponCameraGroup!: THREE.Group;
  private vmAirAlpha = 0;
  private vmLandDip = 0;
  private wasPlayerGrounded = true;
  private textures!: ProceduralTextureSet;
  private map!: MapBuildResult;
  private isSoftwareGl = false;

  private frameId = 0;
  private lastTime = performance.now();
  private lastPacedFrameMs = 0;
  private disposed = false;
  private contextLost = false;
  private renderPaused = false;
  private introHold = false;
  private roomLoadingHold = false;
  private hudAccum = 0;
  private netSyncAccum = 0;
  private webglError: string | null = null;
  private deathmatchRespawnTimer: number | null = null;

  // Viewmodels (lazy on-demand + priority prefetch)
  private viewModels: Partial<Record<WeaponId, WeaponViewModel>> = {};
  private viewModelLoadController: AbortController | null = null;
  private activeViewModel: WeaponViewModel | null = null;
  private muzzleFlashTimer = 0;
  private muzzleFlashDuration = 0.044;
  private muzzleFlashPeakLight = 2.4;
  private muzzleFlashCoreOpacity = 0.94;
  private weaponRecoilOffset = 0;
  private weaponBobPhase = 0;
  private equipTimer = 0;

  // Spike 3D
  private spikeMesh!: THREE.Group;
  private spikeBeepTimer = 0;

  // Dynamic FX lists + reusable object pools for realistic flying bullet streaks & impact spark flares
  private tracerUnitGeo: THREE.BufferGeometry | null = null;
  private impactUnitGeo: THREE.PlaneGeometry | null = null;
  private tracerStreakTex: THREE.CanvasTexture | null = null;
  private impactFlareTex: THREE.CanvasTexture | null = null;
  private muzzleLight: THREE.PointLight | null = null;
  private tpMuzzleLights: PooledWorldMuzzleLight[] = [];
  private lastPracticeKillAtMs = 0;
  private tracerPool: THREE.Mesh[] = [];
  private impactPool: THREE.Mesh[] = [];
  private maxActiveTracers = 40;
  private maxActiveImpacts = 24;
  private tracers: ActiveTracer[] = [];
  private impacts: ActiveImpact[] = [];
  private smokes: ActiveSmoke[] = [];
  private projectiles: ActiveProjectile[] = [];
  private slowFields: ActiveSlowField[] = [];
  private dotPools: ActiveDotPool[] = [];
  private turrets: ActiveTurret[] = [];
  private seekers: ActiveSeeker[] = [];
  private curtainWalls: ActiveCurtainWall[] = [];
  private levitateTimers: Map<string, number> = new Map();
  private reconWaveMesh: THREE.Object3D | null = null;
  private reconWaveTimer = 0;

  // Map & Lighting refs
  private currentMapId: MapId = 'ascent';
  private selectedMapPref: MapPreference = 'random';
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private viewModelAgentId: AgentId = 'jett';
  private teleporterCooldown = 0;
  private activeRope: { rope: MapRopeDef; t: number } | null = null;
  private ropeCooldown = 0;
  private ropeSoundTimer = 0;
  private readonly traversalActorScratch: Array<{ x: number; y: number; z: number }> = [];

  // Input state
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private pointerLocked = false;
  private uiInputBlocked = false;

  // Real 3D .glb combat arena overlay (replaces blocky fallback with authentic .glb map)
  private driveArena: DriveMapArena | null = null;
  private driveMapLoadToken = 0;
  private driveMapLoadingStatus: string | null = null;
  private driveMapLoadingProgress: number | null = null;
  private driveMapError: DriveMapErrorInfo | null = null;

  // Settings
  private settings: GameSettings = {
    sensitivity: 0.0022,
    volume: 0.55,
    graphicsQuality: 'auto',
    mouseWheelWeaponSwitch: true,
    enemyHighlightEnabled: true,
    enemyHighlightColor: 'red',
    enemyHighlightCustomHex: '#ff2a55',
    enemyHighlightWidth: 1.0,
    enemyHighlightIntensity: 1.0,
    enemyHighlightWidenAtDistance: true,
    hitFlashEnabled: true,
    deathMarkerEnabled: true,
    weaponTracersEnabled: true,
    bulletImpactStyle: 'default',
    bulletImpactScale: 1.0,
    bulletImpactDuration: 12,
    hitEffectMode: 'blood',
    killIconEnabled: true,
    flashScreenMode: 'full',
    viewModelFov: 70,
    viewModelHand: 'right',
    viewModelVisible: true,
    useLegacyWeaponVmesh: true,
    botModelStyle: 'agent',
    audioSourceMode: 'processed_wav',
    crosshair: {
      color: '#22d3ee',
      size: 6,
      thickness: 2,
      gap: 4,
      dynamic: true,
    },
  };
  private stoppingConsoleLogEnabled = false;
  private stoppingDebugLogTimer = 0;

  // Multiplayer state
  private netClient: TacticalNetClient | null = null;
  private isMultiplayer = false;
  private roomId: string | null = null;
  private myClientId: string | null = null;
  private myRole: ParticipantRole = 'player';
  private hostId: string | null = null;
  private lastRoomRound = 0;
  private lastRoomPhase: RoundPhase | 'lobby' = 'lobby';
  private remotePlayersMeta: NetPlayerState[] = [];
  private playerProfileIdentity: { userId?: string; playerName: string; playerTag?: string } = {
    playerName: 'AGENT',
  };

  // Spectator state
  private spectateTargetId: string | null = null;
  private spectateCameraMode: SpectatorCameraMode = 'pov';
  private spectateXray = false;
  private freeCamPos = new THREE.Vector3(0, 12, 22);
  private freeCamYaw = 0;
  private freeCamPitch = -0.35;

  // Match & Round state
  private running = false;
  private mode: GameMode = 'tactical';
  private phase: RoundPhase | 'lobby' = 'buy';
  private roundNumber = 1;
  private maxRoundsToWin = ECONOMY.standardMaxRoundsToWin;
  private attackersScore = 0;
  private defendersScore = 0;
  private attackersLossStreak = 0;
  private defendersLossStreak = 0;
  private phaseTimer = 10;
  private roundBanner: HudSnapshot['roundBanner'] = null;
  private roundBannerTimer = 0;

  // Spike state
  private spikeState: HudSnapshot['spikeState'] = 'carried';
  private spikePos = new THREE.Vector3(0, 0, 23);
  private spikeSite: SiteId | null = null;
  private spikeFuseRemaining = 45;
  private spikeHalfDefused = false;
  private spikeCarrierId: string | null = 'player';
  private actionProgress = 0;
  private actionLabel: string | null = null;
  private playerActionSoundTimer = 0;

  // VALORANT Tactical Bot AI Coordinators (spatial sound & team blackboards)
  private botSoundSystem = new BotSoundSystem();
  private teamBlackboards: Record<Team, TeamTacticalBlackboard> = {
    attackers: createInitialTeamBlackboard(2, 0),
    defenders: createInitialTeamBlackboard(2, 0),
  };

  // Player state
  private playerTeam: Team = 'attackers';
  private playerAgent: AgentId = 'jett';
  private playerAgentLocked = false;
  private playerAlive = true;
  private playerPos = new THREE.Vector3(0, 0, 23);
  private lastSafePlayerPos = new THREE.Vector3(0, 0, 23);
  private hasLastSafePlayerPos = false;
  private playerVel = new THREE.Vector3();
  private playerGrounded = true;
  private playerYaw = 0;
  private playerPitch = 0;
  private eyeHeight = STAND_EYE_HEIGHT;
  private hp = 100;
  private maxHp = 100;
  private shield = 0;
  private maxShield = 0;
  private credits = ECONOMY.startCredits;
  private playerKills = 0;
  private playerDeaths = 0;
  private playerAssists = 0;
  private roundKillStreak = 0;
  private deathmatchKills = 0;
  private deathmatchTarget = 20;

  // Player weapons & ammo
  private activeSlot: 1 | 2 | 3 = 2;
  private primaryWeapon: WeaponId | null = null;
  private secondaryWeapon: WeaponId = 'classic';
  private magAmmo: Record<WeaponId, number> = {
    classic: 12,
    shorty: 2,
    frenzy: 13,
    ghost: 15,
    sheriff: 6,
    stinger: 20,
    spectre: 30,
    bucky: 5,
    judge: 5,
    bulldog: 24,
    guardian: 12,
    phantom: 30,
    vandal: 25,
    marshal: 5,
    outlaw: 2,
    operator: 5,
    ares: 50,
    odin: 100,
    knife: 0,
  };
  private reserveAmmo: Record<WeaponId, number> = {
    classic: 36,
    shorty: 6,
    frenzy: 39,
    ghost: 45,
    sheriff: 24,
    stinger: 60,
    spectre: 90,
    bucky: 10,
    judge: 15,
    bulldog: 72,
    guardian: 36,
    phantom: 90,
    vandal: 75,
    marshal: 15,
    outlaw: 10,
    operator: 10,
    ares: 100,
    odin: 200,
    knife: 0,
  };
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private isScoped = false;
  private scopeZoomLevel = 1;
  private isAds = false;
  private inspectTimer = 0;
  private combatReport = new Map<string, CombatReportEntry>();
  private recoilSpread = 0;
  private recoilPitchKick = 0;
  private recoilYawKick = 0;
  private cameraRecoilRoll = 0;
  private recoilProgress = 0;
  private sprayTimeSinceSwitch = 0;
  private consecutiveShots = 0;
  private timeSinceLastShot = 99;
  private lastActiveFireInterval = 0.12;
  private sprayHorizontalDir = 1;
  private footstepTimer = 0;
  private dashTimer = 0;
  private dashVel = new THREE.Vector3();
  private sprintTimer = 0;
  private healRemaining = 0;
  private healMaxCap = 100;

  // Abilities
  private abilities: AbilityChargeState[] = [];
  private reconActiveTimer = 0;
  private overclockTimer = 0;

  // Feedback flashes
  private hitmarker: HudSnapshot['hitmarker'] = 'none';
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private blindFlash = 0;
  private blindFlashState: PlayerBlindFlashState = createInitialBlindFlashState();
  private blindFlashAgentId: AgentId | null = null;
  private healFlash = 0;
  private killStreakBanner: HudSnapshot['killStreakBanner'] = null;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;
  private bannerEventSeq = 1;
  private killBannerEventSeq = 1;
  private damageIndicators: DamageIndicatorEntry[] = [];
  private damageIndicatorSeq = 1;
  private recentDamageByVictim = new Map<
    string,
    Array<{ attackerId: string; attackerName: string; team: Team; atMs: number }>
  >();
  private firstBloodTakenThisRound = false;
  private playerEnteredClutchThisRound = false;
  private droppedWeapons: Array<{
    id: number;
    weaponId: WeaponId;
    ammoInMag: number;
    ammoReserve: number;
    pos: THREE.Vector3;
    mesh: THREE.Group;
  }> = [];
  private droppedWeaponSeq = 1;

  // Custom Match Observer Real 3D Round Replay State
  private replayRecorder = new RoundReplayRecorder();
  private replayActive = false;
  private replayPlaying = false;
  private replaySpeed: 0.5 | 1 | 2 = 1;
  private replayTimeSec = 0;
  private replayTargetRound: RecordedRoundReplay | null = null;
  private savedLiveActorTransforms = new Map<
    string,
    { x: number; y: number; z: number; yaw: number; pitch: number; alive: boolean; visible: boolean }
  >();
  private savedLiveSpikeState: { visible: boolean; x: number; y: number; z: number } | null = null;

  // Actors (Solo Bots OR Multiplayer Remote Players & Bots)
  private actors: ActorEntity[] = [];

  // Integrated Upgrade Subsystems (Features 1..10)
  private perfController = new PerformanceAndAutoQualityController();
  private pendingAutoQuality: ResolvedGraphicsQuality | null = null;
  private shadowFrameCounter = 0;
  private shadowUpdateInterval = 1;
  private baseHemiIntensity = 0.92;
  private baseVmHemiIntensity = 1.05;
  private ballisticFx: BallisticEffectsManager | null = null;
  private deathMarkers: DeathMarkerManager | null = null;
  private practicePeekCovers: THREE.Mesh[] = [];
  private customAbilities: CustomAbilityManager | null = null;
  private practiceController = new PracticeRangeController();
  private customMatchConfig: CustomMatchConfig | null = null;
  private queueType: MatchQueueType = 'swiftplay';
  private soloMatchRules: {
    maxRoundsToWin: number;
    overtimeWinByTwo: boolean;
    roundTimeSec: number;
    buyTimeSec: number;
  } = {
    maxRoundsToWin: ECONOMY.standardMaxRoundsToWin,
    overtimeWinByTwo: false,
    roundTimeSec: 100,
    buyTimeSec: MATCH_RULE_CONSTANTS.BUY_PHASE_DURATION_SEC,
  };

  // Tactical Pings (3D Beacons + Minimap)
  private pings: TacticalPing[] = [];
  private pingMeshes = new Map<string, THREE.Group>();
  private pingBeaconGeo: THREE.CylinderGeometry | null = null;
  private pingRingGeo: THREE.RingGeometry | null = null;
  private pingSeq = 1;

  // Career Match Telemetry (deduplicated by matchId)
  private matchId = '';
  private matchStartMs = 0;
  private matchShotsFired = 0;
  private matchShotsHit = 0;
  private matchHeadshots = 0;
  private matchDamageDealt = 0;
  private matchFirstKills = 0;
  private matchFirstDeaths = 0;
  private matchSpikePlants = 0;
  private matchSpikeDefuses = 0;
  private matchHitZones: { head: number; body: number; leg: number } = { head: 0, body: 0, leg: 0 };
  private matchAbilityUsage: Partial<Record<AbilityKey, number>> = { C: 0, Q: 0, E: 0, X: 0 };
  private matchWeaponKills: Partial<Record<WeaponId | 'ability' | 'spike', number>> = {};
  private matchRoundResults: RoundHistoryEntry[] = [];
  private currentRoundPlayerDamage = 0;
  private currentRoundPlayerDied = false;
  private currentRoundSpikePlanted = false;
  private currentRoundSpikeDefused = false;
  private currentRoundEvents: Array<{
    t?: number;
    kind: 'kill' | 'plant' | 'defuse' | 'roundEnd' | 'info';
    description: string;
  }> = [];
  private matchSaved = false;

  // Custom Agent Status & Visual Viewmodel Sway
  private ultPoints = 0;
  private ultMaxPoints = 7;
  private viewModelSwayX = 0;
  private viewModelSwayY = 0;
  private mouseSwayX = 0;
  private mouseSwayY = 0;
  private mouseSwayRoll = 0;
  private boltKick = 0;
  private adsBlend = 0;
  private vmSpringPrimary = new AimProSpring2D(180, 22, 12);
  private vmSpringSecondary = new AimProSpring2D(115, 16, 10);
  private vmKickAlpha = 0;
  private vmKickAlpha2 = 0;
  private vmNoiseX = 0;
  private vmNoiseY = 0;
  private vmNoiseZ = 0;
  private vmNoiseRoll = 0;
  private vmNoisePitch = 0;
  private vmNoiseYaw = 0;
  private vmCrouchAlpha = 0;
  private adsKickCm = 0;
  private vmNoiseSeed = 1337;
  private vmBobAmp = 0;
  private strafeTiltRoll = 0;
  private strafeTiltX = 0;
  private vmKickZPos = 0;
  private vmKickZVel = 0;
  private vmKickPitchPos = 0;
  private vmKickPitchVel = 0;
  private vmKickRollPos = 0;
  private vmKickRollVel = 0;
  private currentVmHFov = 70;
  private prevReloading = false;
  private currentHorizontalFov = VALORANT_HORIZONTAL_FOV_DEG;
  private currentFps = 60;
  private inSmokeIntensity = 0;
  private dashSpeedEffect = 0;
  private reloadTotalDuration = 2.0;
  private meleeSwingTimer = 0;
  private meleeSwingDuration = 0.34;
  private meleeSwingDir = 1;
  private meleeSwingHeavy = false;
  private smokeIdSeq = 1;
  private hudRoundHistory: HudRoundHistoryEntry[] = [];
  private weaponRequests: WeaponRequestEntry[] = [];
  private allyRequestFulfillTimer = 0;
  private roundPurchases: {
    primary: { weaponId: WeaponId; paid: number; prevWeapon: WeaponId | null } | null;
    secondary: { weaponId: WeaponId; paid: number; prevWeapon: WeaponId } | null;
    shield: { tier: 'light' | 'heavy'; paid: number; prevShield: number; prevMaxShield: number } | null;
    abilities: Partial<Record<AbilityKey, { count: number; totalCost: number }>>;
  } = { primary: null, secondary: null, shield: null, abilities: {} };
  private practiceOriginPos = new THREE.Vector3(0, 0, 20);
  private practiceForwardDir = new THREE.Vector3(0, 0, -1);
  private keybinds: KeybindMap = loadSavedKeybinds();
  private lastWheelSwitchMs = 0;

  // 2026 VALORANT 30-Agent Shared Status, Passives & Multi-Stage Ability State
  private signatureKillProgress = 0;
  private reynaSoulOrbTimer = 0;
  private isoDoubleTapShield = false;
  private playerInvulnTimer = 0;
  private playerAbilityImmuneTimer = 0;
  private playerStunTimer = 0;
  private playerSuppressTimer = 0;
  private playerHinderTimer = 0;
  private playerVulnerableTimer = 0;
  private playerDisarmPrimaryTimer = 0;
  private playerNearsightTimer = 0;
  private playerDeafenTimer = 0;
  private playerDetainTimer = 0;
  private playerLevitateTimer = 0;
  private playerDetainAnchorPos = new THREE.Vector3();
  private playerDecayTimer = 0;
  private playerDecayAmount = 0;
  private viperFuel = 100;
  private isoDuelTimer = 0;
  private isoDuelSavedPlayerPos: THREE.Vector3 | null = null;
  private isoDuelTargetBotId: string | null = null;
  private isoDuelSavedBotPos: THREE.Vector3 | null = null;
  private isoDuelArenaMesh: THREE.Group | null = null;
  private deployables: Array<{
    id: string;
    abilityId: string;
    ownerTeam: Team;
    ownerName: string;
    pos: THREE.Vector3;
    hp: number;
    maxHp: number;
    life: number;
    mesh: THREE.Object3D;
  }> = [];
  private phoenixReturnAnchor: {
    pos: THREE.Vector3;
    yaw: number;
    timer: number;
    initialShield: number;
    mesh: THREE.Object3D;
  } | null = null;
  private anchorBeacons = new Map<
    string,
    { pos: THREE.Vector3; timer: number; mesh: THREE.Object3D; invulnDuration?: number }
  >();
  private harborCoveSmokeId: string | null = null;
  private harborCoveShieldActive = false;
  private cloveReviveTimer = 0;
  private kayoCommandTimer = 0;
  private kayoPulseAccum = 0;
  private miksPulseHealMode = false;
  private miksHarmonizeTimer = 0;
  private hushTelekinesisCd = 0;
  private hushTelekinesisTargetLabel: string | null = null;
  private gekkoOrbs: Array<{
    abilityKey: AbilityKey;
    pos: THREE.Vector3;
    mesh: THREE.Object3D;
    life: number;
  }> = [];

  // Patch 13.11 Duelist Exact Equip/Active/Multi-Stage State
  private armedAbility: {
    key: AbilityKey;
    abilityId: string;
    nameJa: string;
    hintJa: string;
    expireTimer?: number;
  } | null = null;
  private phoenixResidualHealTimer = 0;
  private jettTailwindWindowTimer = 0;
  private jettKnivesRemaining = 0;
  private jettKnivesEquipped = false;
  private razeRocketTimer = 0;
  private razeRocketEquipped = false;
  private reynaSoulOrbs: Array<{ id: string; pos: THREE.Vector3; life: number; mesh: THREE.Object3D }> = [];
  private reynaDevourTether: { orbPos: THREE.Vector3; timer: number; mesh: THREE.Mesh } | null = null;
  private reynaOverhealDecayDelay = 0;
  private reynaDismissTimer = 0;
  private reynaEmpressTimer = 0;
  private reynaLeerEyes: Array<{
    id: string;
    pos: THREE.Vector3;
    life: number;
    hp: number;
    ownerTeam: Team;
    mesh: THREE.Object3D;
  }> = [];
  private yoruGatecrashOrb: {
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    moving: boolean;
    timer: number;
    mesh: THREE.Object3D;
    hp: number;
    depId: string;
  } | null = null;
  private yoruDriftTimer = 0;
  private neonBattery = 100;
  private neonHighGearActive = false;
  private neonSlideCharges = 1;
  private neonSlideKillProgress = 0;
  private neonSlideTimer = 0;
  private neonSlideDir = new THREE.Vector3();
  private neonOverdriveTimer = 0;
  private neonOverdriveBeamCooldown = 0;
  private isoFocusTimer = 0;
  private isoFlowTimer = 0;
  private isoEnergyOrbs: Array<{ id: string; pos: THREE.Vector3; life: number; mesh: THREE.Object3D }> = [];
  private waylaySecondDashPending: { delay: number; speed: number; duration: number } | null = null;
  private waylaySpeedBoostTimer = 0;
  private hushFlowHover: { timer: number; anchorPos: THREE.Vector3 } | null = null;
  private hushFlowLeapTimer = 0;
  private hushStandbyOrbs: {
    Q?: { timer: number; mesh: THREE.Object3D };
    E?: { timer: number; mesh: THREE.Object3D };
  } = {};
  private delayedExplosions: Array<{
    timer: number;
    pos: THREE.Vector3;
    kind: 'neon_stun' | 'raze_sub' | 'waylay_saturate' | 'waylay_x' | 'yoru_decoy_flash';
    ownerTeam: Team;
    ownerName: string;
    yaw?: number;
    dir?: THREE.Vector3;
    spec: AbilitySpec;
    casterAgentId?: AgentId;
    ringMesh?: THREE.Mesh;
  }> = [];

  // --- Patch 13.11 Initiator Gameplay State ---
  private initiatorChargeState: {
    abilityId: 'sova_q' | 'sova_e' | 'breach_e';
    key: AbilityKey;
    ratio: number;
    maxChargeSec: number;
    labelJa: string;
  } | null = null;
  private sovaBoltBounces: 0 | 1 | 2 = 0;
  private sovaFuryTimer = 0;
  private sovaFuryShotsLeft = 0;
  private sovaFuryShotCd = 0;
  private skyeRegrowthPool = 100;
  private skyeRegrowthActive = false;
  private initiatorIntelAlert: { textJa: string; timer: number } | null = null;
  private kayoDownedTimer = 0;
  private kayoReviveProgress = 0;
  private gekkoOrbPickupProgress = 0;
  private gekkoThrashRecoveredThisRound = false;
  private fadeTrailTimers: Map<string, number> = new Map();
  private controlledDrone: {
    kind: 'sova_c' | 'skye_q' | 'gekko_x' | 'tejo_c';
    nameJa: string;
    hintJa: string;
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    timer: number;
    hp: number;
    maxHp: number;
    actionCd: number;
    depId: string;
    mesh: THREE.Group;
  } | null = null;
  private tejoMapState: {
    mode: 'salvo' | 'armageddon';
    key: AbilityKey;
    rangeMeters: number;
    cursorX: number;
    cursorZ: number;
    targets: Array<{ x: number; z: number }>;
    maxTargets: number;
    startPoint: { x: number; z: number } | null;
  } | null = null;
  private initiatorBeacons: Array<{
    id: string;
    kind:
      | 'sova_recon'
      | 'breach_aftershock'
      | 'breach_flashpoint'
      | 'breach_faultline'
      | 'breach_rolling'
      | 'kayo_frag'
      | 'kayo_knife'
      | 'fade_seize'
      | 'fade_haunt'
      | 'gekko_mosh'
      | 'tejo_delivery'
      | 'tejo_salvo'
      | 'tejo_armageddon';
    pos: THREE.Vector3;
    dir?: THREE.Vector3;
    endPos?: THREE.Vector3;
    ownerTeam: Team;
    ownerName: string;
    ownerIsLocal: boolean;
    warmupTimer: number;
    pulseTimer: number;
    pulsesLeft: number;
    activeTimer: number;
    radius: number;
    damage: number;
    hp?: number;
    maxHp?: number;
    depId?: string;
    range?: number;
    width?: number;
    mesh: THREE.Object3D;
    casterAgentId?: AgentId;
  }> = [];

  // --- Patch 13.11 Controller State Fields ---
  private mouseDownRight = false;
  private controllerIntelAlert: { textJa: string; timer: number } | null = null;
  private brimstoneStimTimer = 0;
  private omenShroudCastTimer = 0;
  private omenShroudTargetPos: THREE.Vector3 | null = null;
  private omenShadowState: {
    timer: number;
    targetPos: THREE.Vector3;
    returnPos: THREE.Vector3;
    depId: string;
    mesh: THREE.Group;
  } | null = null;
  private smoke3dPlacementState: {
    agent: 'omen' | 'harbor';
    key: AbilityKey;
    distance: number;
    minDistance: number;
    maxDistance: number;
    phasedView: boolean;
    markerMesh: THREE.Mesh;
  } | null = null;
  private controllerMarkerMesh: THREE.Mesh | null = null;
  private viperOrbState: {
    pos: THREE.Vector3;
    active: boolean;
    smokeId: string | null;
    mesh: THREE.Object3D;
  } | null = null;
  private viperWallState: {
    origin: THREE.Vector3;
    yaw: number;
    active: boolean;
    wallMeshes: THREE.Object3D[];
    emitterMesh: THREE.Group;
  } | null = null;
  private viperPitState: {
    center: THREE.Vector3;
    outTimer: number;
    smokeIds: string[];
    ringMesh: THREE.Mesh;
  } | null = null;
  private astraAstralForm = false;
  private astraCamPos = new THREE.Vector3();
  private astraDivideMode = false;
  private astraDivideStart: { x: number; z: number } | null = null;
  private astraStarsRemaining = 1;
  private astraPlacedStars: Array<{
    id: string;
    pos: THREE.Vector3;
    armTimer: number;
    mesh: THREE.Object3D;
  }> = [];
  private clovePickMeUpWindowTimer = 0;
  private cloveOverhealTimer = 0;
  private cloveDeadUltGraceTimer = 0;
  private cloveGhostTimer = 0;
  private cloveDeadSmokeUsed = false;
  private cloveDeathPos = new THREE.Vector3();
  private miksPulseMode: 'stun' | 'heal' = 'stun';
  private miksHarmonizeSharedAllyId: string | null = null;
  private miksHarmonizeSharedAllyName: string | null = null;
  private playerBassQuakeSlowTimer = 0;
  private controllerMapState: {
    mode: 'brimstone_smoke' | 'brimstone_orbital' | 'omen_ult' | 'clove_smoke' | 'miks_smoke';
    titleJa: string;
    hintJa: string;
    key: AbilityKey;
    rangeMeters: number;
    fullMap: boolean;
    cursorX: number;
    cursorZ: number;
    targets: Array<{ x: number; z: number }>;
    maxTargets: number;
  } | null = null;
  private controllerBeacons: Array<{
    id: string;
    kind:
      | 'brimstone_stim'
      | 'brimstone_smoke_drop'
      | 'brimstone_orbital'
      | 'astra_gravity'
      | 'astra_nova'
      | 'astra_divide'
      | 'harbor_storm'
      | 'harbor_reckoning'
      | 'miks_pulse'
      | 'miks_bassquake';
    pos: THREE.Vector3;
    dir?: THREE.Vector3;
    endPos?: THREE.Vector3;
    ownerTeam: Team;
    ownerName: string;
    ownerIsLocal: boolean;
    warmupTimer: number;
    pulseTimer: number;
    pulsesLeft: number;
    activeTimer: number;
    radius: number;
    damage: number;
    hp?: number;
    maxHp?: number;
    depId?: string;
    stopped?: boolean;
    pulseMode?: 'stun' | 'heal';
    hitActorIds?: Set<string>;
    mesh: THREE.Object3D;
  }> = [];

  // --- Patch 13.11 Sentinel Exact Gameplay State ---
  private sageWallHorizontal = true; // true =橫(perpendicular to player), false = 縦(parallel)
  private sageWallYawOffset = 0; // fine adjustment when holding C + moving mouse
  private sageWallPreviewMesh: THREE.Object3D | null = null;
  private sageActiveWalls: Array<{
    pos: THREE.Vector3;
    yaw: number;
    age: number;
    life: number;
    fortified: boolean;
    hp: number;
    maxHp: number;
    colliderRef?: any;
    mesh: THREE.Object3D;
  }> = [];
  private sageHealOverTimeTimer = 0;
  private sageHealOverTimeRate = 0;
  private sageResurrectChannel: {
    corpsePos: THREE.Vector3;
    targetName: string;
    timer: number;
  } | null = null;

  private cypherSpycamState: {
    pos: THREE.Vector3;
    normal: THREE.Vector3;
    yaw: number;
    pitch: number;
    viewing: boolean;
    dartCd: number;
    mesh: THREE.Object3D;
  } | null = null;
  private cypherTaggedEnemies: Array<{
    actorId: string;
    pingTimer: number;
    mesh?: THREE.Object3D;
  }> = [];
  private playerCypherDartTagged = false;
  private playerCypherDartRemoveProgress = 0;
  private cypherNeuralTheftPulseTimer = 0;
  private cypherNeuralTheftPulsesLeft = 0;

  private killjoyTurretFlip180 = false;
  private killjoyTurretState: {
    pos: THREE.Vector3;
    facingYaw: number;
    hp: number;
    maxHp: number;
    burstCd: number;
    mesh: THREE.Object3D;
  } | null = null;
  private killjoyAlarmbotState: {
    pos: THREE.Vector3;
    chasingTargetPos: THREE.Vector3 | null;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;
  private killjoyLockdownState: {
    pos: THREE.Vector3;
    timer: number;
    hp: number;
    maxHp: number;
    ownerTeam: 'attackers' | 'defenders';
    mesh: THREE.Object3D;
  } | null = null;

  private chamberWeaponEquipped: 'headhunter' | 'tour_de_force' | null = null;
  private chamberTourDeForceBullets = 0;
  private chamberFireCooldown = 0;
  private chamberTrademarkState: {
    pos: THREE.Vector3;
    triggeredTimer: number;
    triggered: boolean;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;
  private chamberRendezvousAnchor: {
    pos: THREE.Vector3;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;

  private deadlockGravNetTrapped = false;
  private deadlockGravNetRemoveProgress = 0;
  private deadlockSonicSensors: Array<{
    pos: THREE.Vector3;
    normal: THREE.Vector3;
    triggeredTimer: number;
    triggered: boolean;
    hp: number;
    mesh: THREE.Object3D;
  }> = [];
  private deadlockBarrierMeshes: Array<{
    pos: THREE.Vector3;
    life: number;
    hp: number;
    colliders: any[];
    mesh: THREE.Object3D;
  }> = [];
  private deadlockCocoonState: {
    targetActorId: string;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    timer: number;
    duration: number;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;

  private vyseArcRoseThroughWall = false;
  private vyseArcRoseState: {
    pos: THREE.Vector3;
    flashingTimer: number;
    rearmCd: number;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;
  private vyseShearTraps: Array<{
    pos: THREE.Vector3;
    yaw: number;
    triggered: boolean;
    wallTimer: number;
    colliderRef?: any;
    mesh: THREE.Object3D;
  }> = [];
  private vyseSteelGardenTimer = 0;
  private vyseSteelGardenOrigin = new THREE.Vector3();

  private vetoCrosscutVortices: Array<{
    id: string;
    pos: THREE.Vector3;
    armTimer: number;
    hp: number;
    mesh: THREE.Object3D;
  }> = [];
  private vetoChokeholdTraps: Array<{
    pos: THREE.Vector3;
    hp: number;
    mesh: THREE.Object3D;
  }> = [];
  private vetoInterceptorState: {
    pos: THREE.Vector3;
    active: boolean;
    activeTimer: number;
    hp: number;
    mesh: THREE.Object3D;
  } | null = null;
  private vetoEvolutionActive = false;
  private vetoLastCombatTimer = 0;

  private sentinelRemoteDeployables: Array<{
    id: string;
    kind: 'cypher_tripwire' | 'cypher_cage' | 'killjoy_nanoswarm' | 'vyse_razorvine';
    pos: THREE.Vector3;
    posB?: THREE.Vector3;
    active: boolean;
    activeTimer: number;
    tetheredActorId?: string;
    tetherTimer?: number;
    hp: number;
    mesh: THREE.Object3D;
  }> = [];

  private customModsCache = {
    moveSpeedMult: 1,
    fireRateMult: 1,
    reloadMult: 1,
    spreadMult: 1,
    incomingDamageMult: 1,
    debuffImmune: false,
    minimapJammed: false,
    audioMasked: false,
    disarmedToMelee: false,
  };

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onChat?: (msg: ChatMessage) => void,
    onRoomSnapshot?: (snap: RoomSnapshot, clientId: string) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onChatCallback = onChat;
    this.onRoomSnapshotCallback = onRoomSnapshot;
    this.initScene();
    this.bindEvents();
    audioEngine.setMatchAudioSuppressed(true);
    this.running = false;
    this.emitHud();
  }

  private onWeaponSkinChanged = () => {
    clearWeaponSkinScopeTextures('match');
    this.rebuildViewModels(this.playerAgent);
  };

  private onVisibilityChange = () => {
    if (!document.hidden && !this.disposed) {
      this.lastTime = performance.now();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unlockPointer();
    this.webglError =
      'WebGLコンテキストが失われました。自動復旧を待機中、または下のボタンから3Dレンダリングを再初期化できます。';
    this.emitHud();
  };

  private onContextRestored = () => {
    if (this.disposed || !this.renderer) return;
    this.contextLost = false;
    this.webglError = null;
    try {
      this.studioEnv?.dispose();
      this.studioEnv = createStudioEnvironment(this.renderer);
      if (this.scene) {
        this.scene.environment = this.studioEnv.envMap;
      }
      this.textures?.markNeedsUpdate();
      markScopedTextureCacheNeedsUpdate('match');
      markWeaponSkinScopeTexturesNeedsUpdate('match');
      if (this.scene) {
        markSceneResourcesNeedsUpdate(this.scene);
      }
      this.applyGraphicsQuality(this.settings.graphicsQuality || 'auto');
      this.lastTime = performance.now();
      this.startLoop();
    } catch (err) {
      console.warn('[engine] WebGL context restore rebuild failed:', err);
      this.webglError =
        'WebGLコンテキスト復旧時のリソース再構築に失敗しました。再初期化をお試しください。';
    }
    this.emitHud();
  };

  private attachCanvasContextListeners(canvas: HTMLCanvasElement) {
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  private detachCanvasContextListeners(canvas: HTMLCanvasElement) {
    canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  private initScene() {
    let created;
    try {
      created = createSafeWebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      this.webglError =
        '3Dレンダリングを初期化できません。ブラウザのハードウェアアクセラレーションを確認するか、再初期化をお試しください。';
      this.emitHud();
      return;
    }

    this.renderer = created.renderer;
    this.isSoftwareGl = created.isSoftwareGl;
    assetManager.configureEnvironment({ isSoftwareGl: this.isSoftwareGl });

    const qualityCfg = getQualityConfig(
      this.settings.graphicsQuality || 'auto',
      this.isSoftwareGl
    );

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    const initPixelRatio =
      qualityCfg.pixelRatioScale < 1.0
        ? qualityCfg.pixelRatioScale
        : Math.min(window.devicePixelRatio || 1, qualityCfg.maxPixelRatio);
    this.renderer.setPixelRatio(initPixelRatio);
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = qualityCfg.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.attachCanvasContextListeners(canvas);
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xbcd9f5);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xc9dff5, 0.0036);

    this.studioEnv = createStudioEnvironment(this.renderer);
    this.scene.environment = this.studioEnv.envMap;
    this.scene.environmentIntensity = 0.72 * qualityCfg.envIntensityMultiplier;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);
    const baseVFov = computeVerticalFovFromHorizontal(VALORANT_HORIZONTAL_FOV_DEG, aspect);
    this.camera = new THREE.PerspectiveCamera(baseVFov, aspect, 0.08, 320);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // AimPro Dual-Pass Viewmodel Scene & Dedicated Camera (prevents wall clipping & matches AimPro weapon FOV)
    this.viewModelScene = new THREE.Scene();
    this.viewModelScene.environment = this.studioEnv.envMap;
    this.viewModelScene.environmentIntensity = 0.78 * qualityCfg.envIntensityMultiplier;
    const vmBaseVFov = computeVerticalFovFromHorizontal(76, aspect);
    this.viewModelCamera = new THREE.PerspectiveCamera(vmBaseVFov, aspect, 0.02, 16);
    this.viewModelCamera.rotation.order = 'YXZ';
    this.viewModelScene.add(this.viewModelCamera);

    this.weaponCameraGroup = new THREE.Group();
    this.viewModelCamera.add(this.weaponCameraGroup);

    const vmHemi = new THREE.HemisphereLight(0xcbe8ff, 0x7c6854, 1.05);
    this.vmHemiLight = vmHemi;
    this.viewModelScene.add(vmHemi);

    const vmSun = new THREE.DirectionalLight(0xfff3db, 2.0);
    vmSun.position.set(24, 42, 22);
    this.vmSunLight = vmSun;
    this.viewModelScene.add(vmSun);

    const vmFill = new THREE.DirectionalLight(0x8ec5fc, 0.55);
    vmFill.position.set(-22, 18, -18);
    this.vmFillLight = vmFill;
    this.viewModelScene.add(vmFill);

    // VALORANT Ascent-Grade 3-Point Mediterranean Outdoor Lighting:
    // Crisp sky/terracotta bounce + Golden Directional Sunlight with Soft Shadows + Cool Azure Rim Fill
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x7c6854, 0.92);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3db, 2.15);
    sun.position.set(38, 62, 30);
    sun.castShadow = qualityCfg.shadowsEnabled;
    sun.shadow.mapSize.set(qualityCfg.shadowMapSize, qualityCfg.shadowMapSize);
    sun.shadow.camera.left = -72;
    sun.shadow.camera.right = 72;
    sun.shadow.camera.top = 72;
    sun.shadow.camera.bottom = -72;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 210;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3.2;
    this.sunLight = sun;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x8ec5fc, 0.45);
    fill.position.set(-32, 26, -28);
    this.fillLight = fill;
    this.scene.add(fill);

    // Shared pooled geometries & radial textures for realistic VALORANT bullet streaks & impact flares
    this.tracerUnitGeo = this.createCrossedTracerGeometry(0.042);
    this.impactUnitGeo = new THREE.PlaneGeometry(0.42, 0.42);
    this.tracerStreakTex = this.createBulletStreakTexture();
    this.impactFlareTex = this.createImpactFlareTexture();
    this.muzzleLight = new THREE.PointLight(0xffb454, 0, 6.4, 2);
    this.muzzleLight.position.set(0.22, -0.1, -0.82);
    this.weaponCameraGroup.add(this.muzzleLight);
    // Small fixed pool of 3P dynamic short muzzle PointLights (zero per-shot allocations)
    this.tpMuzzleLights = [];
    for (let i = 0; i < 3; i++) {
      const pLight = new THREE.PointLight(0xffb854, 0, 6.2, 2);
      pLight.position.set(0, -100, 0);
      this.scene.add(pLight);
      this.tpMuzzleLights.push({ light: pLight, life: 0, maxLife: 0.044, peakIntensity: 0 });
    }
    this.applyViewModelHandedness();
    this.maxActiveTracers = Math.max(40, qualityCfg.maxTracers);
    this.maxActiveImpacts = qualityCfg.maxImpacts;

    const maxAniso = Math.min(
      qualityCfg.anisotropyCap,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    // Ensure fresh GPU texture handles for this new match WebGL context (never reuse textures from prior destroyed matches)
    clearScopedTextureCache('match');
    clearWeaponSkinScopeTextures('match');
    void preloadValorantBaseTextures();
    this.textures = createProceduralTextures(maxAniso);
    this.map = buildTacticalMap(this.currentMapId, this.textures, this.isSoftwareGl);
    this.map.group.visible = !DRIVE_GLB_MAP_IDS.has(this.currentMapId);
    this.scene.add(this.map.group);
    this.applyBiomeLightingForMap(this.currentMapId);
    this.syncVisualGuides();

    this.rebuildViewModels(this.playerAgent);
    // Pre-warm core high-poly weapon .vmesh geometries so 1P switching & 3P bots never flash simplified fallbacks
    for (const coreWeapon of ['classic', 'vandal', 'phantom', 'knife'] as WeaponId[]) {
      const theme = getWeaponSkinTheme(coreWeapon);
      const slug = theme.customMeshOverrides?.[coreWeapon] || coreWeapon;
      void loadWeaponVmesh(slug, AssetPriority.HIGH);
    }

    window.addEventListener('val-weapon-skin-changed', this.onWeaponSkinChanged);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.spikeMesh = buildSpikeModel();
    this.spikeMesh.visible = false;
    this.scene.add(this.spikeMesh);

    // Ballistic VFX pool, Death Marker VFX, Custom Agent Ability Manager, Tactical Ping shared geometries
    this.ballisticFx = new BallisticEffectsManager(this.scene);
    this.ballisticFx.applyQuality(qualityCfg.id, this.maxActiveImpacts);
    this.syncBallisticImpactSettings();
    this.deathMarkers = new DeathMarkerManager(
      this.scene,
      this.settings.deathMarkerEnabled !== false
    );
    this.customAbilities = new CustomAbilityManager(this.scene);
    this.pingBeaconGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.4, 8);
    this.pingRingGeo = new THREE.RingGeometry(0.32, 0.5, 18);
    this.perfController.setUserQuality(this.settings.graphicsQuality || 'auto');
    globalMapMarkerRegistry.attachScene(this.scene, this.currentMapId);
  }

  public setRenderPaused(paused: boolean) {
    if (this.renderPaused === paused) return;
    this.renderPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  public setIntroHold(held: boolean) {
    if (this.introHold === held) return;
    this.introHold = held;
    if (!held) {
      this.lastTime = performance.now();
    }
  }

  public reportMatchLoadReady() {
    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'room:loadingReady', ready: true });
    }
  }

  public reinitializeRenderer(): boolean {
    if (this.disposed) return false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    if (this.renderer) {
      this.detachCanvasContextListeners(this.renderer.domElement);
      this.studioEnv?.dispose();
      this.studioEnv = null;
      releaseWebGLRenderer(this.renderer);
    }

    let created;
    try {
      created = createSafeWebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      this.webglError =
        '3Dレンダリングの再初期化に失敗しました。ブラウザのタブを再読み込みしてください。';
      this.emitHud();
      return false;
    }

    this.renderer = created.renderer;
    this.isSoftwareGl = created.isSoftwareGl;
    this.contextLost = false;
    this.webglError = null;
    assetManager.configureEnvironment({ isSoftwareGl: this.isSoftwareGl });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.attachCanvasContextListeners(canvas);
    this.container.appendChild(canvas);

    this.onResize();

    this.studioEnv = createStudioEnvironment(this.renderer);
    if (this.scene) {
      this.scene.environment = this.studioEnv.envMap;
      if (this.viewModelScene) {
        this.viewModelScene.environment = this.studioEnv.envMap;
      }
      this.textures?.markNeedsUpdate();
      markScopedTextureCacheNeedsUpdate('match');
      markWeaponSkinScopeTexturesNeedsUpdate('match');
      markSceneResourcesNeedsUpdate(this.scene);
    }

    this.applyGraphicsQuality(this.settings.graphicsQuality || 'auto');
    this.applyBiomeLightingForMap(this.currentMapId);
    this.lastTime = performance.now();
    this.startLoop();
    this.emitHud();
    return true;
  }

  private applyGraphicsQuality(quality: GraphicsQuality) {
    this.pendingAutoQuality = null;
    const resolved = this.perfController.setUserQuality(quality);
    this.applyResolvedGraphicsQuality(resolved, false);
    this.emitHud();
  }

  private applyResolvedGraphicsQuality(resolved: ResolvedGraphicsQuality, isAutoAdjust = false) {
    if (!this.renderer) return;
    const cfg = getQualityConfig(resolved, this.isSoftwareGl);
    const isAuto = this.perfController.isAutoEnabled();

    // Always apply resolution & shadow scaling even mid-combat.
    // Auto-adjust runs via pendingAutoQuality immediately BEFORE renderSceneWithViewModel(),
    // so resizing the drawing buffer never presents a cleared black frame.
    const resScale = Math.max(0.5, Math.min(1.0, this.settings.resolutionScale ?? 1.0));
    const drsMult = this.perfController.getDynamicResolutionMultiplier();
    const basePixelRatio =
      cfg.pixelRatioScale < 1.0
        ? cfg.pixelRatioScale
        : Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio);
    const targetPixelRatio = Math.max(0.28, basePixelRatio * resScale * drsMult);
    const pixelRatioChanged = Math.abs(this.renderer.getPixelRatio() - targetPixelRatio) > 0.015;
    if (pixelRatioChanged) {
      this.renderer.setPixelRatio(targetPixelRatio);
    }

    const shadowSetting = this.settings.shadowQuality;
    let effectiveShadowsEnabled: boolean;
    let targetShadowMapSize: number;
    if (shadowSetting === 'off') {
      effectiveShadowsEnabled = false;
      targetShadowMapSize = 256;
    } else if (isAuto) {
      // In AUTO 60FPS mode, let the adaptive tier turn shadows off on medium/low/very_low
      // instead of being forced ON by the default 'high' shadowQuality setting.
      effectiveShadowsEnabled = cfg.shadowsEnabled;
      const userCap =
        shadowSetting === 'low' ? 512 : shadowSetting === 'medium' ? 1024 : 2048;
      targetShadowMapSize = Math.min(cfg.shadowMapSize, userCap);
    } else {
      effectiveShadowsEnabled = shadowSetting ? true : cfg.shadowsEnabled;
      targetShadowMapSize =
        shadowSetting === 'low'
          ? 512
          : shadowSetting === 'medium'
          ? 1024
          : shadowSetting === 'high'
          ? this.isSoftwareGl
            ? 512
            : 1024
          : cfg.shadowMapSize;
    }

    const prevShadows = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = effectiveShadowsEnabled;
    this.renderer.shadowMap.type = cfg.shadowType;
    this.shadowUpdateInterval = effectiveShadowsEnabled ? Math.max(1, cfg.shadowUpdateInterval) : 0;
    this.renderer.shadowMap.autoUpdate = effectiveShadowsEnabled && this.shadowUpdateInterval <= 1;

    if (this.sunLight) {
      this.sunLight.castShadow = effectiveShadowsEnabled;
      if (
        effectiveShadowsEnabled &&
        (this.sunLight.shadow.mapSize.width !== targetShadowMapSize ||
          this.sunLight.shadow.mapSize.height !== targetShadowMapSize)
      ) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(targetShadowMapSize, targetShadowMapSize);
      }
      if (effectiveShadowsEnabled || prevShadows !== effectiveShadowsEnabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    // Secondary fill & 3P muzzle lights: disable on low / very_low to reduce per-fragment shader lighting cost
    if (this.fillLight) {
      this.fillLight.visible = !cfg.disableFillLights;
    }
    if (this.vmFillLight) {
      this.vmFillLight.visible = !cfg.disableFillLights;
    }
    if (cfg.disableFillLights && this.tpMuzzleLights) {
      for (const m of this.tpMuzzleLights) {
        m.light.intensity = 0;
        m.life = 0;
      }
    }

    // Toggle PMREM cubemap IBL on lowest tier (compensate hemisphere light so scene never darkens)
    if (this.scene) {
      const targetEnv = cfg.disableEnvironmentMap ? null : this.studioEnv?.envMap ?? null;
      if (this.scene.environment !== targetEnv) {
        this.scene.environment = targetEnv;
      }
      if (this.viewModelScene && this.viewModelScene.environment !== targetEnv) {
        this.viewModelScene.environment = targetEnv;
      }
      if (this.hemiLight) {
        this.hemiLight.intensity = cfg.disableEnvironmentMap
          ? this.baseHemiIntensity * 1.24
          : this.baseHemiIntensity;
      }
      if (this.vmHemiLight) {
        this.vmHemiLight.intensity = cfg.disableEnvironmentMap
          ? this.baseVmHemiIntensity * 1.18
          : this.baseVmHemiIntensity;
      }
    }

    // If manually invoked outside the pre-render frame hook, immediately redraw so canvas is never blank
    if (pixelRatioChanged && !isAutoAdjust && !this.renderPaused && this.scene && this.camera) {
      this.renderSceneWithViewModel();
    }

    const pQuality = this.settings.particleQuality;
    if (isAuto) {
      this.maxActiveTracers = cfg.maxTracers;
      this.maxActiveImpacts = cfg.maxImpacts;
      this.ballisticFx?.applyQuality(cfg.id, this.maxActiveImpacts);
    } else if (pQuality === 'low') {
      this.maxActiveTracers = Math.min(cfg.maxTracers, 16);
      this.maxActiveImpacts = Math.min(cfg.maxImpacts, 12);
      this.ballisticFx?.applyQuality('low', this.maxActiveImpacts);
    } else if (pQuality === 'medium') {
      this.maxActiveTracers = Math.min(cfg.maxTracers, 36);
      this.maxActiveImpacts = Math.min(cfg.maxImpacts, 24);
      this.ballisticFx?.applyQuality('medium', this.maxActiveImpacts);
    } else {
      this.maxActiveTracers = cfg.maxTracers;
      this.maxActiveImpacts = cfg.maxImpacts;
      this.ballisticFx?.applyQuality(cfg.id, this.maxActiveImpacts);
    }

    if (this.camera) {
      const dd = this.settings.drawDistance;
      const userFar = dd === 'near' ? 165 : dd === 'medium' ? 245 : 340;
      const targetFar = isAuto ? Math.min(userFar, cfg.cameraFar) : userFar;
      if (Math.abs(this.camera.far - targetFar) > 1) {
        this.camera.far = targetFar;
        this.camera.updateProjectionMatrix();
      }
    }

    // Keep global environment brightness consistent across quality tiers so quality shifts never darken the world
    if (this.scene) {
      if (this.driveArena || DRIVE_GLB_MAP_IDS.has(this.currentMapId)) {
        const glbCfg = getDriveGlbLightingConfig(this.currentMapId);
        this.scene.environmentIntensity =
          this.settings.bloomEnabled === false
            ? glbCfg.environmentIntensity * 0.9
            : glbCfg.environmentIntensity;
      } else {
        this.scene.environmentIntensity = this.settings.bloomEnabled === false ? 0.62 : 0.72;
      }
    }

    const maxAniso = Math.min(
      cfg.anisotropyCap,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.textures?.setAnisotropy(maxAniso);
    updateScopedTextureAnisotropy('match', maxAniso);
  }

  public getPerfTelemetry(): PerfTelemetry {
    const netStats = this.isMultiplayer && this.netClient ? this.netClient.getNetworkStats() : null;
    const wId = this.getCurrentWeaponId();
    const stopState = this.computeMovementInaccuracy(wId);
    return this.perfController.collectTelemetry({
      renderer: this.renderer || null,
      contextLost: this.contextLost,
      isSoftwareGl: this.isSoftwareGl,
      networkPingMs: netStats?.pingMs ?? null,
      packetLossPct: netStats?.packetLossPct ?? null,
      bytesSentPerSec: netStats?.bytesSentPerSec ?? null,
      bytesRecvPerSec: netStats?.bytesRecvPerSec ?? null,
      activeBallisticFx: this.ballisticFx?.getActiveCount() ?? 0,
      renderedObjects: this.scene ? this.scene.children.length : undefined,
      horizontalSpeed: stopState.horizontalSpeed,
      maxMoveSpeed: stopState.maxRunSpeed,
      movementError: stopState.moveSpread,
      firingError: this.recoilSpread,
      isStoppingAccurate: stopState.isAccurate,
    });
  }

  private ensureViewModel(
    wId: WeaponId,
    priority: AssetPriority = AssetPriority.CRITICAL
  ): WeaponViewModel | null {
    if (!this.weaponCameraGroup) return null;
    const expectedSkinTheme = getWeaponSkinTheme(wId);
    const expectedCacheKey = `${expectedSkinTheme.id}:${expectedSkinTheme.pattern}:${expectedSkinTheme.primaryColor}:${expectedSkinTheme.secondaryColor}:${expectedSkinTheme.accentColor}:${expectedSkinTheme.emissiveColor}`;
    const existing = this.viewModels[wId];
    if (
      existing &&
      existing.skinId === expectedSkinTheme.id &&
      (!existing.skinCacheKey || existing.skinCacheKey === expectedCacheKey)
    ) {
      if (!existing.hasRealGlb) {
        existing.ensureVmeshLoaded?.(priority, this.viewModelLoadController?.signal);
      }
      return existing;
    }
    if (existing) {
      this.weaponCameraGroup.remove(existing.group);
      disposeObject3D(existing.group);
      delete this.viewModels[wId];
    }

    const vm = buildWeaponViewModel(
      wId,
      this.viewModelAgentId,
      this.textures,
      priority,
      this.viewModelLoadController?.signal,
      undefined,
      'match',
      this.settings.useLegacyWeaponVmesh !== false
    );
    vm.group.visible = false;
    vm.group.position.set(vm.restPos[0], vm.restPos[1], vm.restPos[2]);
    vm.group.rotation.set(vm.restRot[0], vm.restRot[1], vm.restRot[2]);
    this.weaponCameraGroup.add(vm.group);
    this.viewModels[wId] = vm;
    return vm;
  }

  private prefetchLoadoutWeapons() {
    if (!this.weaponCameraGroup || this.disposed) return;
    const equipped = this.getCurrentWeaponId();
    const candidates: Array<{ id: WeaponId; prio: AssetPriority }> = [];
    if (this.primaryWeapon && this.primaryWeapon !== equipped) {
      candidates.push({ id: this.primaryWeapon, prio: AssetPriority.HIGH });
    }
    if (this.secondaryWeapon && this.secondaryWeapon !== equipped) {
      candidates.push({ id: this.secondaryWeapon, prio: AssetPriority.HIGH });
    }
    if (equipped !== 'knife') {
      candidates.push({ id: 'knife', prio: AssetPriority.HIGH });
    }
    for (const c of candidates) {
      if (!this.viewModels[c.id]) {
        this.ensureViewModel(c.id, c.prio);
      }
    }
  }

  private rebuildViewModels(agentId: AgentId) {
    if (!this.weaponCameraGroup) return;
    this.viewModelLoadController?.abort();
    this.viewModelLoadController = new AbortController();

    (Object.keys(this.viewModels) as WeaponId[]).forEach((k) => {
      const old = this.viewModels[k];
      if (!old) return;
      this.weaponCameraGroup.remove(old.group);
      disposeObject3D(old.group);
    });
    this.viewModels = {};
    this.viewModelAgentId = agentId;

    // P0: Build ONLY the currently equipped weapon immediately; prefetch secondary/knife at P1/P2
    const curWId = this.getCurrentWeaponId();
    this.activeViewModel = this.ensureViewModel(curWId, AssetPriority.CRITICAL);
    this.applyViewModelHandedness();
    if (this.activeViewModel && this.playerAlive && !this.isSpectating()) {
      this.activeViewModel.group.visible = !this.isScoped && this.isViewModelEnabled();
    }
    this.prefetchLoadoutWeapons();
  }

  private isLeftHanded(): boolean {
    return this.settings.viewModelHand === 'left';
  }

  private isViewModelEnabled(): boolean {
    return this.settings.viewModelVisible !== false;
  }

  private isTrainingBotModelEnabled(): boolean {
    return this.settings.botModelStyle === 'training_bot';
  }

  private isPracticeNoRecoil(): boolean {
    return this.mode === 'practice' && Boolean(this.practiceController.getConfig().noRecoil);
  }

  private getTargetViewModelHFov(): number {
    const baseVmFov = THREE.MathUtils.clamp(this.settings.viewModelFov ?? 70, 60, 85);
    const easedAds = this.adsBlend * this.adsBlend * (3 - 2 * this.adsBlend);
    const adsVmFov = Math.max(52, baseVmFov - 10);
    return THREE.MathUtils.lerp(baseVmFov, adsVmFov, easedAds);
  }

  private applyViewModelHandedness() {
    if (!this.weaponCameraGroup) return;
    const handSign = this.isLeftHanded() ? -1 : 1;
    // Mirror weaponCameraGroup across X=0; WebGLRenderer flips frontFace winding for negative determinant
    this.weaponCameraGroup.scale.set(handSign, 1, 1);
    this.weaponCameraGroup.updateMatrixWorld(true);
  }

  private resetViewModelReloadPose(vm: WeaponViewModel | null) {
    if (!vm) return;
    if (vm.magazineGroup) {
      vm.magazineGroup.visible = true;
      vm.magazineGroup.position.set(0, 0, 0);
      vm.magazineGroup.rotation.set(0, 0, 0);
      for (let i = 0; i < vm.magazineGroup.children.length; i++) {
        const ch = vm.magazineGroup.children[i];
        if (ch.userData.isReloadMag) ch.visible = false;
      }
    }
    if (vm.boltGroup) {
      vm.boltGroup.position.set(0, 0, 0);
    }
    if (vm.leftArmGroup) {
      vm.leftArmGroup.position.copy(vm.leftArmBasePos);
    }
  }

  private disposeDriveArena() {
    if (this.driveArena) {
      this.scene?.remove(this.driveArena.group);
      this.driveArena.dispose();
      this.driveArena = null;
    }
  }

  private renderSceneWithViewModel() {
    if (!this.renderer || !this.scene || !this.camera) return;
    // Synchronize 3D HRTF Web Audio listener with active camera position & orientation every frame
    _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _vecB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    audioEngine.updateListener(this.camera.position, _forward, _vecB);

    if (this.renderer.shadowMap.enabled && this.shadowUpdateInterval > 1) {
      this.shadowFrameCounter = (this.shadowFrameCounter + 1) % this.shadowUpdateInterval;
      if (this.shadowFrameCounter === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);

    const showVm =
      Boolean(this.viewModelScene && this.viewModelCamera) &&
      this.isViewModelEnabled() &&
      this.playerAlive &&
      this.myRole === 'player' &&
      !this.isSpectating() &&
      !this.isScoped &&
      Boolean(this.activeViewModel?.group.visible);

    if (showVm) {
      this.viewModelCamera.position.copy(this.camera.position);
      this.viewModelCamera.quaternion.copy(this.camera.quaternion);
      this.viewModelCamera.updateMatrixWorld();
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.viewModelScene, this.viewModelCamera);
      this.renderer.autoClear = true;
    }
  }

  private applyBiomeLightingForMap(mapId: string) {
    if (!this.scene) return;
    const spec = getValorantLightingSpec(mapId);
    const aimProEntry = getAimProMapEntry(mapId);
    const useDriveGlbLighting = Boolean(this.driveArena) || DRIVE_GLB_MAP_IDS.has(mapId);
    const envDisabled = getQualityConfig(
      this.perfController.getEffectiveQuality(),
      this.isSoftwareGl
    ).disableEnvironmentMap;

    if (useDriveGlbLighting) {
      const glbCfg = getDriveGlbLightingConfig(mapId);
      this.scene.background = new THREE.Color(glbCfg.skyHex);
      this.scene.fog = new THREE.FogExp2(glbCfg.fogHex, glbCfg.fogDensity);
      this.scene.environmentIntensity =
        this.settings.bloomEnabled === false
          ? glbCfg.environmentIntensity * 0.9
          : glbCfg.environmentIntensity;
      this.baseHemiIntensity = glbCfg.hemiIntensity;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(glbCfg.hemiSkyHex);
        this.hemiLight.groundColor.setHex(glbCfg.hemiGroundHex);
        this.hemiLight.intensity = envDisabled
          ? this.baseHemiIntensity * 1.24
          : this.baseHemiIntensity;
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(glbCfg.sunHex);
        this.sunLight.intensity = glbCfg.sunIntensity;
        this.sunLight.position.set(glbCfg.sunPos[0], glbCfg.sunPos[1], glbCfg.sunPos[2]);
        this.sunLight.shadow.radius = glbCfg.shadowRadius;
        this.sunLight.shadow.bias = glbCfg.shadowBias;
        this.sunLight.shadow.normalBias = glbCfg.shadowNormalBias;
      }
      if (this.fillLight) {
        this.fillLight.color.setHex(glbCfg.fillHex);
        this.fillLight.intensity = glbCfg.fillIntensity;
      }
      this.baseVmHemiIntensity = Math.max(1.05, glbCfg.hemiIntensity * 0.96);
      if (this.vmHemiLight) {
        this.vmHemiLight.color.setHex(glbCfg.hemiSkyHex);
        this.vmHemiLight.groundColor.setHex(glbCfg.hemiGroundHex);
        this.vmHemiLight.intensity = envDisabled
          ? this.baseVmHemiIntensity * 1.18
          : this.baseVmHemiIntensity;
      }
      if (this.vmSunLight) {
        this.vmSunLight.color.setHex(glbCfg.sunHex);
        this.vmSunLight.intensity = Math.max(1.85, glbCfg.sunIntensity * 1.15);
        this.vmSunLight.position.set(glbCfg.sunPos[0], glbCfg.sunPos[1], glbCfg.sunPos[2]);
      }
      if (this.vmFillLight) {
        this.vmFillLight.color.setHex(glbCfg.fillHex);
        this.vmFillLight.intensity = Math.max(0.5, glbCfg.fillIntensity * 1.1);
      }
      if (this.renderer) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = glbCfg.exposure;
      }
      return;
    }

    this.scene.background = new THREE.Color(spec.skyHex);
    this.scene.fog = new THREE.FogExp2(spec.fogHex, spec.fogDensity);
    this.baseHemiIntensity = spec.hemiIntensity;
    if (this.hemiLight) {
      this.hemiLight.color.setHex(spec.hemiSkyHex);
      this.hemiLight.groundColor.setHex(spec.hemiGroundHex);
      this.hemiLight.intensity = envDisabled
        ? this.baseHemiIntensity * 1.24
        : this.baseHemiIntensity;
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(spec.sunHex);
      this.sunLight.intensity = spec.sunIntensity;
      this.sunLight.position.set(spec.sunPos[0], spec.sunPos[1], spec.sunPos[2]);
    }
    if (this.fillLight) {
      this.fillLight.color.setHex(spec.fillHex);
      this.fillLight.intensity = spec.fillIntensity;
    }
    // Keep 1P Viewmodel scene lights harmonized with current AimPro map biome
    this.baseVmHemiIntensity = Math.max(0.95, spec.hemiIntensity * 1.08);
    if (this.vmHemiLight) {
      this.vmHemiLight.color.setHex(spec.hemiSkyHex);
      this.vmHemiLight.groundColor.setHex(spec.hemiGroundHex);
      this.vmHemiLight.intensity = envDisabled
        ? this.baseVmHemiIntensity * 1.18
        : this.baseVmHemiIntensity;
    }
    if (this.vmSunLight) {
      this.vmSunLight.color.setHex(spec.sunHex);
      this.vmSunLight.intensity = Math.max(1.8, spec.sunIntensity * 0.94);
      this.vmSunLight.position.set(spec.sunPos[0], spec.sunPos[1], spec.sunPos[2]);
    }
    if (this.vmFillLight) {
      this.vmFillLight.color.setHex(spec.fillHex);
      this.vmFillLight.intensity = Math.max(0.48, spec.fillIntensity * 1.12);
    }
    if (this.renderer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = aimProEntry
        ? Math.min(spec.exposure, aimProEntry.exposure)
        : spec.exposure;
    }
  }

  private syncVisualGuides() {
    const showHeadLine = Boolean(this.settings.headLevelGuideLines);
    const showGroundGrid = Boolean(this.settings.groundGridOverlay);
    const floorY = this.driveArena?.meta?.bounds?.floorY ?? 0;
    const hasDriveGuides = Boolean(this.driveArena?.setVisualGuides);
    // DriveArena provides multi-level height-conforming 3D ribbons & floor grid, so skip scalar-plane
    // shader overlays when DriveArena is mounted to avoid mismatched elevations across upper/lower rooms.
    setAimProVisualGuides({
      headLevelGuideLines: hasDriveGuides ? false : showHeadLine,
      groundGridOverlay: hasDriveGuides ? false : showGroundGrid,
      floorY,
    });
    this.driveArena?.setVisualGuides?.(showHeadLine, showGroundGrid);
    // Use 3D geometry guides on procedural maps (and software GL) for crisp visibility even without derivatives
    const show3DHead = showHeadLine && (this.isSoftwareGl || !this.driveArena);
    const show3DGrid = showGroundGrid && this.isSoftwareGl;
    this.map?.setVisualGuides?.(show3DHead, show3DGrid);
    for (const cover of this.practicePeekCovers) {
      cover.traverse((child) => {
        if (child.userData.isPeekHeadLine) {
          child.visible = showHeadLine;
        }
      });
    }
  }

  private applyDriveArenaToMap(arena: DriveMapArena) {
    this.disposeDriveArena();
    this.driveArena = arena;
    this.driveMapLoadingStatus = null;
    this.driveMapLoadingProgress = null;
    this.driveMapError = null;
    if (this.map) {
      // Hide procedural fallback boxes — render the real 3D .glb map architecture!
      this.map.group.visible = false;
      this.map.attackerSpawns = arena.meta.attackerSpawns.map(
        (s) => new THREE.Vector3(s.x, s.y, s.z)
      );
      this.map.defenderSpawns = arena.meta.defenderSpawns.map(
        (s) => new THREE.Vector3(s.x, s.y, s.z)
      );
      this.map.deathmatchSpawns = arena.meta.deathmatchSpawns.map(
        (s) => new THREE.Vector3(s.x, s.y, s.z)
      );
      this.map.sites = arena.meta.sites.map((s) => ({
        id: s.id,
        name: s.label || `SITE ${s.id}`,
        x: s.x,
        z: s.z,
        w: s.radius * 2,
        d: s.radius * 2,
        radius: s.radius,
        plantRects: s.plantRects,
        plantOutline: s.plantOutline,
      }));
      this.map.waypoints = arena.meta.waypoints.map((w) => ({
        id: w.id,
        x: w.x,
        z: w.z,
        neighbors: w.neighbors,
      }));
      this.map.teleporters = arena.teleporters ?? getDriveMapTeleporters(this.currentMapId);
      this.map.ropes = arena.ropes ?? getDriveMapRopes(this.currentMapId);
    }
    this.activeRope = null;
    this.ropeCooldown = 0;
    this.applyBiomeLightingForMap(this.currentMapId);
    this.syncVisualGuides();
    if (arena.buyBarriersGroup) {
      arena.buyBarriersGroup.visible = this.mode === 'tactical' && this.phase === 'buy';
    }
    this.scene.add(arena.group);
    globalMapMarkerRegistry.syncWithRealArena(this.currentMapId, arena.meta);
    globalMapMarkerRegistry.attachScene(this.scene, this.currentMapId);

    if (this.spikeState === 'planted' || this.spikeState === 'dropped') {
      const groundY = this.resolveSpikeGroundY(this.spikePos.x, this.spikePos.y, this.spikePos.z);
      this.spikePos.y = groundY;
      this.spikeMesh.position.copy(this.spikePos);
    }

    // Ensure shadows refresh cleanly over the newly mounted GLB architecture
    if (this.renderer && this.sunLight) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Reposition player & bots cleanly onto validated, wall-free, spaced 3D GLB spawns
    if (!this.isMultiplayer && (this.phase === 'buy' || this.phase === 'combat')) {
      if (this.mode === 'practice') {
        const spCand = this.map.attackerSpawns[1] || this.map.attackerSpawns[0] || new THREE.Vector3(0, 0, 20);
        const safePlayer = this.resolveSafeArenaSpawn(spCand, [], 1.5);
        this.playerPos.copy(safePlayer);
        this.lastSafePlayerPos.copy(safePlayer);
        this.hasLastSafePlayerPos = true;
        this.playerVel.set(0, 0, 0);
        this.practiceOriginPos.copy(safePlayer);
        const defRef = this.map.defenderSpawns[0] || new THREE.Vector3(0, 0, 0);
        this.playerYaw = Math.atan2(-(defRef.x - this.playerPos.x), -(defRef.z - this.playerPos.z));
        this.practiceForwardDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
        this.rebuildPracticeBots();
      } else {
        this.snapEntitiesToCurrentSpawns();
      }
    } else if (this.isMultiplayer) {
      // Push live 3D arena physics & validated spawns to the P2P host transport (re-snaps all bots/players on host!)
      this.netClient?.setHostArenaAdapter(this.buildHostArenaAdapter());

      if (this.phase === 'buy' || this.phase === 'combat') {
        const occupied = this.actors.filter((a) => a.alive).map((a) => ({ x: a.pos.x, y: a.pos.y, z: a.pos.z }));
        const teamSpawns =
          this.mode === 'deathmatch' && this.map.deathmatchSpawns.length > 0
            ? this.map.deathmatchSpawns
            : this.playerTeam === 'attackers'
            ? this.map.attackerSpawns
            : this.map.defenderSpawns;
        const primarySpawn = teamSpawns[0];
        const tooFarFromTeamSpawnInBuy =
          this.phase === 'buy' &&
          this.mode === 'tactical' &&
          primarySpawn &&
          Math.hypot(this.playerPos.x - primarySpawn.x, this.playerPos.z - primarySpawn.z) > 16;
        const spawnCandidate = tooFarFromTeamSpawnInBuy && primarySpawn ? primarySpawn : this.playerPos;
        const safe = this.resolveSafeArenaSpawn(spawnCandidate, occupied, 1.5);
        this.playerPos.copy(safe);
        this.lastSafePlayerPos.copy(safe);
        this.hasLastSafePlayerPos = true;
        this.playerVel.set(0, 0, 0);
        if (tooFarFromTeamSpawnInBuy && this.mode === 'tactical') {
          const oppRef =
            this.playerTeam === 'attackers' ? this.map.defenderSpawns[0] : this.map.attackerSpawns[0];
          if (oppRef) {
            this.playerYaw = Math.atan2(-(oppRef.x - safe.x), -(oppRef.z - safe.z));
          }
        }
        this.netClient?.send({
          type: 'player:move',
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.playerYaw,
          pitch: this.playerPitch,
          crouching: this.isActionHeld('crouch'),
          walkPhase: 0,
          weaponId: this.getCurrentWeaponId(),
        });
      }
    }
    this.emitHud();
  }

  /**
   * Builds a live 3D physics & spawn adapter for the P2P Host transport so online bots and spawns
   * use the exact same 3D GLB/ValTrainer triangle collision, floor height, and LOS raycasting as solo mode.
   */
  private buildHostArenaAdapter(): HostArenaAdapter | null {
    const arena = this.driveArena;
    if (!arena) return null;
    const physics = arena.physics;
    const meta = arena.meta;
    const scratchPos = new THREE.Vector3();
    const scratchOrig = new THREE.Vector3();
    const scratchDir = new THREE.Vector3();

    return {
      mapId: this.currentMapId,
      bounds: { ...meta.bounds },
      attackerSpawns: meta.attackerSpawns.map((s) => ({ ...s })),
      defenderSpawns: meta.defenderSpawns.map((s) => ({ ...s })),
      deathmatchSpawns: meta.deathmatchSpawns.map((s) => ({ ...s })),
      sites: meta.sites.map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        z: s.z,
        radius: s.radius,
        plantRects: s.plantRects,
      })),
      waypoints: meta.waypoints.map((w) => ({
        id: w.id,
        x: w.x,
        y: w.y,
        z: w.z,
        neighbors: [...w.neighbors],
      })),
      resolveSafeSpawn: (candidate, occupied, minSpacing = 1.6) =>
        physics.findSafeSpawnPoint(candidate, occupied, {
          clearanceRadius: 0.78,
          minSpacing,
          maxSearchRadius: 7.5,
        }),
      moveAndSlideBot: (x, y, z, dx, dz, radius = 0.38) => {
        scratchPos.set(x, y, z);
        const slide = physics.resolveCapsuleSlide(
          scratchPos,
          dx,
          dz,
          radius,
          PLAYER_HEIGHT,
          DRIVE_3D_STEP_HEIGHT - 0.02
        );
        const refY = Math.max(y, scratchPos.y);
        let groundY = physics.getGroundHeight(
          scratchPos.x,
          scratchPos.z,
          refY,
          DRIVE_3D_STEP_HEIGHT + 0.35
        );
        if (groundY === null) {
          groundY = physics.getGroundHeight(
            scratchPos.x,
            scratchPos.z,
            refY + 0.75,
            DRIVE_3D_STEP_HEIGHT + 1.1
          );
        }
        if (groundY === null) {
          return { x: scratchPos.x, y: scratchPos.y, z: scratchPos.z, hitWall: slide.hitWall, grounded: true };
        }
        if (refY - groundY > 2.4 || groundY - y > DRIVE_3D_STEP_HEIGHT + 0.38) {
          return { x, y, z, hitWall: true, grounded: false };
        }
        return { x: scratchPos.x, y: groundY, z: scratchPos.z, hitWall: slide.hitWall, grounded: true };
      },
      hasLineOfSight: (ax, ay, az, bx, by, bz) => {
        const dx = bx - ax;
        const dy = by - ay;
        const dz = bz - az;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.2) return true;
        scratchOrig.set(ax, ay, az);
        scratchDir.set(dx / dist, dy / dist, dz / dist);
        const hit = physics.raycast(scratchOrig, scratchDir, dist - 0.12);
        return !hit || hit.dist >= dist - 0.18;
      },
      probeClearDistance: (x, y, z, dirX, dirZ, maxDist) => {
        const len = Math.hypot(dirX, dirZ);
        if (len < 1e-4) return maxDist;
        scratchDir.set(dirX / len, 0, dirZ / len);
        let best = maxDist;
        for (const hOff of [0.6, 1.35]) {
          scratchOrig.set(x, y + hOff, z);
          const hit = physics.raycast(scratchOrig, scratchDir, best);
          if (hit && hit.dist < best) best = hit.dist;
        }
        return best;
      },
    };
  }

  /**
   * Resolves a spawn candidate to a guaranteed walkable, wall-free, ceiling-clear floor coordinate
   * separated by at least `minSpacing` meters from all `occupied` positions.
   */
  private resolveSafeArenaSpawn(
    candidate: THREE.Vector3,
    occupied: Array<{ x: number; y?: number; z: number }>,
    minSpacing = 1.5
  ): THREE.Vector3 {
    if (this.driveArena) {
      const safe = this.driveArena.physics.findSafeSpawnPoint(
        { x: candidate.x, y: candidate.y, z: candidate.z },
        occupied,
        { clearanceRadius: 0.8, minSpacing, maxSearchRadius: 8.0 }
      );
      return new THREE.Vector3(safe.x, safe.y, safe.z);
    }

    // Procedural fallback map safety: enforce minimum spacing & ground height
    const isFarEnough = (x: number, z: number) =>
      occupied.every((o) => Math.hypot(x - o.x, z - o.z) >= minSpacing);

    let px = candidate.x;
    let pz = candidate.z;
    if (!isFarEnough(px, pz)) {
      let found = false;
      for (let r = 1.6; r <= 8.0 && !found; r += 1.2) {
        for (let a = 0; a < 12; a++) {
          const theta = (a / 12) * Math.PI * 2;
          const tx = THREE.MathUtils.clamp(candidate.x + Math.cos(theta) * r, MAP_BOUNDS.minX + 1.5, MAP_BOUNDS.maxX - 1.5);
          const tz = THREE.MathUtils.clamp(candidate.z + Math.sin(theta) * r, MAP_BOUNDS.minZ + 1.5, MAP_BOUNDS.maxZ - 1.5);
          if (isFarEnough(tx, tz)) {
            px = tx;
            pz = tz;
            found = true;
            break;
          }
        }
      }
    }
    const gy = this.getSupportHeight(px, pz, candidate.y + 1.5, 0.42);
    return new THREE.Vector3(px, gy + 0.1, pz);
  }

  private snapEntitiesToCurrentSpawns() {
    const attSpawns = this.map.attackerSpawns;
    const defSpawns = this.map.defenderSpawns;
    const occupied: Array<{ x: number; y: number; z: number }> = [];

    if (this.mode === 'deathmatch' && this.map.deathmatchSpawns.length > 0) {
      const safe = this.resolveSafeArenaSpawn(this.map.deathmatchSpawns[0], occupied, 1.8);
      this.playerPos.copy(safe);
    } else if (this.playerTeam === 'attackers' && attSpawns.length > 0) {
      const safe = this.resolveSafeArenaSpawn(attSpawns[Math.min(1, attSpawns.length - 1)], occupied, 1.6);
      this.playerPos.copy(safe);
      const defRef = defSpawns[0] || new THREE.Vector3(0, 0, 0);
      this.playerYaw = Math.atan2(-(defRef.x - this.playerPos.x), -(defRef.z - this.playerPos.z));
    } else if (defSpawns.length > 0) {
      const safe = this.resolveSafeArenaSpawn(defSpawns[Math.min(1, defSpawns.length - 1)], occupied, 1.6);
      this.playerPos.copy(safe);
      const atkRef = attSpawns[0] || new THREE.Vector3(0, 0, 0);
      this.playerYaw = Math.atan2(-(atkRef.x - this.playerPos.x), -(atkRef.z - this.playerPos.z));
    }
    occupied.push({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z });
    this.lastSafePlayerPos.copy(this.playerPos);
    this.hasLastSafePlayerPos = true;
    this.playerVel.set(0, 0, 0);

    let attIdx = 0;
    let defIdx = 0;
    this.actors.forEach((bot, idx) => {
      let rawSpawn: THREE.Vector3 | null = null;
      if (this.mode === 'deathmatch' && this.map.deathmatchSpawns.length > 0) {
        rawSpawn = this.map.deathmatchSpawns[(idx + 1) % this.map.deathmatchSpawns.length];
      } else if (bot.team === 'attackers' && attSpawns.length > 0) {
        rawSpawn = attSpawns[attIdx === 1 && this.playerTeam === 'attackers' ? 0 : attIdx % attSpawns.length];
        attIdx++;
      } else if (defSpawns.length > 0) {
        rawSpawn = defSpawns[defIdx === 1 && this.playerTeam === 'defenders' ? 2 % defSpawns.length : defIdx % defSpawns.length];
        defIdx++;
      }
      if (rawSpawn) {
        const safe = this.resolveSafeArenaSpawn(rawSpawn, occupied, 1.6);
        bot.pos.copy(safe);
        occupied.push({ x: safe.x, y: safe.y, z: safe.z });
      }
      bot.waypointTarget = null;
      bot.lastWaypointId = null;
      bot.model.root.position.copy(bot.pos);
    });
  }

  private loadDrive3DMapForCurrent(mapId: MapId) {
    if (!this.renderer || typeof window === 'undefined') return;
    this.hasLastSafePlayerPos = false;
    const token = ++this.driveMapLoadToken;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const hasBundledGlb = DRIVE_GLB_MAP_IDS.has(mapId);
    const hasOnDemandGlb = ALL_DRIVE_GLB_MAP_IDS.has(mapId);
    const isValTrainerMap = !hasBundledGlb && VALTRAINER_MAP_CATALOG.some((m) => m.key === mapId);

    this.driveMapError = null;

    if (hasBundledGlb) {
      // Pre-bundled .glb maps (Ascent, Bind): load directly with full progress bar
      if (this.map) this.map.group.visible = false;
      this.driveMapLoadingProgress = 0;
      this.driveMapLoadingStatus = `3Dマップ (${mapId.toUpperCase()}) を読み込み中... 0%`;
      this.emitHud();

      loadDriveMapArena(mapId, maxAniso, this.isSoftwareGl, (msg, percent) => {
        if (token !== this.driveMapLoadToken || this.disposed) return;
        this.driveMapLoadingStatus = msg;
        this.driveMapLoadingProgress = Math.max(0, Math.min(100, Math.round(percent)));
        this.emitHud();
      }).then(({ arena, error }) => {
        if (token !== this.driveMapLoadToken || this.disposed) {
          arena?.dispose();
          return;
        }
        if (arena) {
          this.applyDriveArenaToMap(arena);
        } else {
          this.driveMapLoadingStatus = null;
          this.driveMapLoadingProgress = null;
          this.driveMapError = error ?? {
            url: `${import.meta.env.BASE_URL || '/'}models/maps/drive_${mapId}.glb`,
            status: null,
            detail: '3Dマップモデルのデコードに失敗しました',
          };
          console.error('[engine] 3D GLB map load failed:', this.driveMapError);
          this.emitHud();
        }
      });
      return;
    }

    // All other AimPro / VALORANT 3D maps (Split, Haven, Lotus, Sunset, Abyss, Corrode, Summit, Icebox, Breeze, Fracture, Pearl):
    // 1) Make the fast 3D arena immediately playable (ValTrainer or upgraded procedural map) so gameplay never stalls.
    // 2) Simultaneously stream/compile the full textured 3D .glb map in the background and hot-swap seamlessly once ready!
    let fullGlbApplied = false;

    if (isValTrainerMap) {
      if (this.map) this.map.group.visible = true;
      loadValTrainerCombatArena(mapId, maxAniso, this.isSoftwareGl).then((arena) => {
        if (token !== this.driveMapLoadToken || this.disposed || fullGlbApplied) {
          arena?.dispose();
          return;
        }
        if (arena) {
          this.applyDriveArenaToMap(arena);
        }
      });
    } else if (this.map) {
      this.map.group.visible = true;
    }

    // Keep gameplay immediately active without blocking loading overlay while full .glb streams/compiles in background
    this.driveMapLoadingStatus = null;
    this.driveMapLoadingProgress = null;
    this.emitHud();

    if (hasOnDemandGlb) {
      loadDriveMapArena(mapId, maxAniso, this.isSoftwareGl).then(({ arena }) => {
        if (token !== this.driveMapLoadToken || this.disposed) {
          arena?.dispose();
          return;
        }
        if (arena) {
          fullGlbApplied = true;
          this.applyDriveArenaToMap(arena);
        }
      });
    }
  }

  public retryDriveMapLoad() {
    this.driveMapError = null;
    this.loadDrive3DMapForCurrent(this.currentMapId);
  }

  /**
   * Complete Match Termination & Resource Cleanup when returning to the Lobby from any mode
   * (Practice Range / Unrated / Deathmatch / Custom).
   * Cancels rAF/timers, stops & silences ALL audio, disconnects P2P/multiplayer, and disposes active match 3D assets.
   */
  public exitMatchToLobby() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;

    if (this.deathmatchRespawnTimer !== null) {
      window.clearTimeout(this.deathmatchRespawnTimer);
      this.deathmatchRespawnTimer = null;
    }

    // Abort any in-flight 3D map or viewmodel async loads
    this.driveMapLoadToken++;
    this.driveMapLoadingStatus = null;
    this.driveMapLoadingProgress = null;
    this.driveMapError = null;
    this.viewModelLoadController?.abort();
    this.viewModelLoadController = null;

    // Disconnect multiplayer P2P / WebSocket & stop practice bots
    this.disconnectMultiplayer();
    this.practiceController.stop();

    // Release pointer & clear all input flags
    this.keys = {};
    this.mouseDownLeft = false;
    this.uiInputBlocked = false;
    this.isAds = false;
    this.isScoped = false;
    this.unlockPointer();

    // Dispose dynamic 3D match entities, projectiles, smokes, decals, pings, dropped weapons, and loaded 3D arena
    this.clearDynamicRoundEffects();
    this.clearDroppedWeapons();
    if (this.replayActive) this.exitReplay();
    this.replayRecorder.resetMatch();
    this.damageIndicators = [];
    this.recentDamageByVictim.clear();
    this.clearActors();
    this.clearAllPingMeshes();
    this.disposeDriveArena();
    if (this.spikeMesh) {
      this.spikeMesh.visible = false;
    }
    if (this.map) {
      this.map.group.visible = false;
    }

    // Clear WebGL framebuffer so no stale match frame lingers behind lobby
    if (this.renderer && !this.contextLost) {
      try {
        this.renderer.clear();
      } catch {
        // ignore
      }
    }

    // Immediately stop & silence all match audio (BGM, gunshots, footsteps, reverb tails, ambient, DOM <audio>)
    audioEngine.stopAllSounds(true);

    this.phase = 'lobby';
    this.roundBanner = null;
    this.killStreakBanner = null;
    this.emitHud();
  }

  public async launchCustomGlbCombat(
    buffer: ArrayBuffer,
    label: string,
    mode: GameMode,
    team: TeamPreference
  ) {
    if (!this.renderer) return;
    this.disconnectMultiplayer();
    this.isMultiplayer = false;
    this.myRole = 'player';
    this.running = true;
    this.lastTime = performance.now();
    audioEngine.setMatchAudioSuppressed(false);
    audioEngine.unlock();
    this.unlockPointer();
    this.ensureLoopRunning();

    const token = ++this.driveMapLoadToken;
    this.driveMapError = null;
    this.driveMapLoadingProgress = 35;
    this.driveMapLoadingStatus = `3Dマップ (${label}) の衝突判定を構築中...`;
    this.setupSoloMatch(mode, this.playerAgent, team, false);

    try {
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const arena = await buildCustomGlbCombatArena(buffer, label, maxAniso, this.isSoftwareGl);
      if (token !== this.driveMapLoadToken || this.disposed) {
        arena.dispose();
        return;
      }
      this.applyDriveArenaToMap(arena);
    } catch (err) {
      console.error('[engine] Custom GLB combat load failed:', err);
      this.driveMapLoadingStatus = null;
      this.driveMapLoadingProgress = null;
      this.driveMapError = {
        url: label,
        status: null,
        detail: err instanceof Error ? err.message : String(err),
      };
      this.emitHud();
    }
  }

  public switchMap(mapId: MapId) {
    if (!this.scene || !this.textures) return;
    const resolved = MAPS_DATA[mapId] ? mapId : 'ascent';
    this.clearDynamicRoundEffects();
    this.disposeDriveArena();
    if (this.map) {
      this.scene.remove(this.map.group);
      this.map.dispose();
    }
    this.currentMapId = resolved;
    this.map = buildTacticalMap(resolved, this.textures, this.isSoftwareGl);
    this.map.group.visible = !DRIVE_GLB_MAP_IDS.has(resolved);
    this.scene.add(this.map.group);

    this.applyBiomeLightingForMap(resolved);
    this.syncVisualGuides();
    this.loadDrive3DMapForCurrent(resolved);
  }

  public updateSettings(partial: Partial<GameSettings>) {
    const prevQuality = this.settings.graphicsQuality;
    const prevHighlightEnabled = this.settings.enemyHighlightEnabled;
    const prevHighlight = this.settings.enemyHighlightColor;
    const prevHighlightHex = this.settings.enemyHighlightCustomHex;
    const prevHighlightWidth = this.settings.enemyHighlightWidth;
    const prevHighlightIntensity = this.settings.enemyHighlightIntensity;
    const prevHighlightWiden = this.settings.enemyHighlightWidenAtDistance;
    const prevResScale = this.settings.resolutionScale ?? 1.0;
    const prevShadow = this.settings.shadowQuality;
    const prevParticle = this.settings.particleQuality;
    const prevDraw = this.settings.drawDistance;
    const prevBloom = this.settings.bloomEnabled;
    const prevUseLegacyWeaponVmesh = this.settings.useLegacyWeaponVmesh !== false;
    const prevBotModelStyle = this.settings.botModelStyle ?? 'agent';
    const nextKeybinds = partial.keybinds
      ? normalizeKeybinds(partial.keybinds)
      : this.keybinds;
    this.keybinds = nextKeybinds;
    this.settings = {
      ...this.settings,
      ...partial,
      keybinds: nextKeybinds,
      crosshair: partial.crosshair
        ? { ...this.settings.crosshair, ...partial.crosshair }
        : this.settings.crosshair,
    };
    audioEngine.setChannelSettings({
      volume: this.settings.volume,
      masterMuted: this.settings.masterMuted,
      weaponVolume: this.settings.weaponVolume,
      footstepVolume: this.settings.footstepVolume,
      abilityVolume: this.settings.abilityVolume,
      uiVolume: this.settings.uiVolume,
      bgmVolume: this.settings.bgmVolume,
      killSoundVolume: this.settings.killSoundVolume,
      announcerVolume: this.settings.announcerVolume,
      ambientVolume: this.settings.ambientVolume,
      spatialAudioEnabled: this.settings.spatialAudioEnabled,
      killSoundPreset: this.settings.killSoundPreset,
      gunSoundPreset: this.settings.gunSoundPreset,
      audioSourceMode: this.settings.audioSourceMode,
    });
    this.updateCameraFov();
    if (partial.viewModelHand !== undefined) {
      this.applyViewModelHandedness();
    }
    if (
      partial.useLegacyWeaponVmesh !== undefined &&
      (this.settings.useLegacyWeaponVmesh !== false) !== prevUseLegacyWeaponVmesh
    ) {
      this.rebuildViewModels(this.playerAgent);
    }
    if (
      partial.botModelStyle !== undefined &&
      (this.settings.botModelStyle ?? 'agent') !== prevBotModelStyle
    ) {
      this.rebuildBotModelsForStyleChange();
    }
    if (partial.viewModelVisible !== undefined && this.activeViewModel) {
      this.activeViewModel.group.visible =
        this.playerAlive && !this.isSpectating() && !this.isScoped && this.isViewModelEnabled();
    }
    if (
      (partial.graphicsQuality && partial.graphicsQuality !== prevQuality) ||
      (typeof partial.resolutionScale === 'number' &&
        Math.abs(partial.resolutionScale - prevResScale) > 0.01) ||
      (partial.shadowQuality !== undefined && partial.shadowQuality !== prevShadow) ||
      (partial.particleQuality !== undefined && partial.particleQuality !== prevParticle) ||
      (partial.drawDistance !== undefined && partial.drawDistance !== prevDraw) ||
      (partial.bloomEnabled !== undefined && partial.bloomEnabled !== prevBloom)
    ) {
      this.applyGraphicsQuality(this.settings.graphicsQuality ?? 'auto');
    }
    if (
      partial.headLevelGuideLines !== undefined ||
      partial.groundGridOverlay !== undefined
    ) {
      this.syncVisualGuides();
    }
    if (partial.deathMarkerEnabled !== undefined) {
      this.deathMarkers?.setEnabled(this.settings.deathMarkerEnabled !== false);
    }
    if (
      partial.bulletImpactStyle !== undefined ||
      partial.bulletImpactScale !== undefined ||
      partial.bulletImpactDuration !== undefined ||
      partial.hitEffectMode !== undefined
    ) {
      this.syncBallisticImpactSettings();
    }
    if (partial.weaponTracersEnabled === false) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        if (!this.tracers[i].isAbilityBeam) {
          this.releaseTracerMesh(this.tracers[i].mesh);
          this.tracers.splice(i, 1);
        }
      }
    }
    if (
      this.settings.enemyHighlightEnabled !== prevHighlightEnabled ||
      this.settings.enemyHighlightColor !== prevHighlight ||
      this.settings.enemyHighlightCustomHex !== prevHighlightHex ||
      this.settings.enemyHighlightWidth !== prevHighlightWidth ||
      this.settings.enemyHighlightIntensity !== prevHighlightIntensity ||
      this.settings.enemyHighlightWidenAtDistance !== prevHighlightWiden
    ) {
      const hlCfg = this.buildEnemyHighlightConfig();
      for (const actor of this.actors) {
        actor.model.setEnemyHighlightConfig?.(hlCfg);
        this.tintActorByPerspective(actor.model, actor.team);
      }
    }
  }

  // --- Solo Launcher ---
  public startSoloMatch(
    mode: GameMode,
    agent: AgentId,
    team: TeamPreference,
    mapPref: MapPreference = 'random',
    options?: {
      queueType?: MatchQueueType;
      maxRoundsToWin?: number;
      overtimeWinByTwo?: boolean;
      roundTimeSec?: number;
      buyTimeSec?: number;
    }
  ) {
    this.disconnectMultiplayer();
    this.isMultiplayer = false;
    this.customMatchConfig = null;
    const inferredQueue: MatchQueueType =
      options?.queueType ||
      (mode === 'deathmatch'
        ? 'deathmatch'
        : options?.maxRoundsToWin === 13
        ? options?.overtimeWinByTwo
          ? 'competitive'
          : 'unrated'
        : 'swiftplay');
    this.queueType = inferredQueue;
    const isLongMatch = inferredQueue === 'competitive' || inferredQueue === 'unrated';
    this.soloMatchRules = {
      maxRoundsToWin: options?.maxRoundsToWin ?? (isLongMatch ? 13 : ECONOMY.standardMaxRoundsToWin),
      overtimeWinByTwo: options?.overtimeWinByTwo ?? inferredQueue === 'competitive',
      roundTimeSec: options?.roundTimeSec ?? (isLongMatch ? 100 : 85),
      buyTimeSec:
        options?.buyTimeSec ??
        (isLongMatch ? 25 : MATCH_RULE_CONSTANTS.BUY_PHASE_DURATION_SEC),
    };
    this.practiceController.stop();
    this.myRole = 'player';
    this.running = true;
    this.lastTime = performance.now();
    this.selectedMapPref = mapPref;
    const chosenMap: MapId =
      mapPref && mapPref !== 'random' && DRIVE_GLB_MAP_IDS.has(mapPref)
        ? mapPref
        : pickRandomMapId();
    if (mode === 'practice') {
      this.startPracticeRange(undefined, chosenMap, agent);
      return;
    }
    if (chosenMap !== this.currentMapId || !this.driveArena) {
      this.switchMap(chosenMap);
    }
    audioEngine.setMatchAudioSuppressed(false);
    audioEngine.unlock();
    this.unlockPointer();
    const effectiveTeam: TeamPreference = 'random';
    this.setupSoloMatch(mode, agent, effectiveTeam, false);
    this.ensureLoopRunning();
  }

  // --- Custom Match Launcher ---
  public startCustomMatch(
    config: CustomMatchConfig,
    agent: AgentId,
    _team: TeamPreference
  ) {
    this.disconnectMultiplayer();
    this.isMultiplayer = false;
    this.practiceController.stop();
    this.queueType = 'custom';
    const resolvedCustomPref: MapPreference = config.mapPref || 'random';
    this.customMatchConfig = {
      ...config,
      mapPref: resolvedCustomPref,
      queueType: 'custom',
      isCompetitive: false,
    };
    this.myRole = 'player';
    this.running = true;
    this.lastTime = performance.now();
    this.selectedMapPref = resolvedCustomPref;
    const chosenMap: MapId =
      resolvedCustomPref !== 'random' && DRIVE_GLB_MAP_IDS.has(resolvedCustomPref)
        ? resolvedCustomPref
        : pickRandomMapId();
    if (chosenMap !== this.currentMapId || !this.driveArena) {
      this.switchMap(chosenMap);
    }
    audioEngine.setMatchAudioSuppressed(false);
    audioEngine.unlock();
    this.unlockPointer();
    this.setupSoloMatch(config.mode, agent, 'random', false);
    this.ensureLoopRunning();
  }

  // --- Practice Range Launcher & Controls ---
  public startPracticeRange(
    config?: Partial<PracticeConfig>,
    mapId: MapId = 'ascent',
    agentId: AgentId = this.playerAgent
  ) {
    const resolvedMapId: MapId = DRIVE_GLB_MAP_IDS.has(mapId) ? mapId : 'ascent';
    this.disconnectMultiplayer();
    this.isMultiplayer = false;
    this.customMatchConfig = null;
    this.myRole = 'player';
    this.mode = 'practice';
    this.playerAgent = agentId;
    this.playerTeam = 'attackers';
    this.playerAgentLocked = true;
    this.running = true;
    this.lastTime = performance.now();

    if (agentId !== this.viewModelAgentId) {
      this.rebuildViewModels(agentId);
    }
    if (resolvedMapId !== this.currentMapId || !this.driveArena) {
      this.switchMap(resolvedMapId);
    }

    audioEngine.setMatchAudioSuppressed(false);
    audioEngine.unlock();
    this.practiceController.start(config);
    this.setupPracticeArena();
    this.ensureLoopRunning();
    this.emitHud();
  }

  private setupPracticeArena() {
    this.clearDynamicRoundEffects();
    this.clearActors();

    this.phase = 'combat';
    this.phaseTimer = 0;
    this.roundNumber = 1;
    this.attackersScore = 0;
    this.defendersScore = 0;
    this.playerAlive = true;
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 50;
    this.maxShield = 50;
    this.credits = 9999;
    this.primaryWeapon = this.primaryWeapon || 'vandal';
    this.secondaryWeapon = 'classic';
    this.setBarriersVisible(false);
    this.spikeMesh.visible = false;
    this.spikeState = 'carried';
    this.spikeCarrierId = null;
    this.killFeed = [];
    this.roundKillStreak = 0;
    this.ultPoints = this.getAgentUltMax(this.playerAgent);
    this.ultMaxPoints = this.getAgentUltMax(this.playerAgent);

    const rawSp = this.map.attackerSpawns[1] || this.map.attackerSpawns[0] || new THREE.Vector3(0, 0, 20);
    const sp = this.resolveSafeArenaSpawn(rawSp, [], 1.5);
    this.playerPos.copy(sp);
    const defRef = this.map.defenderSpawns[0] || new THREE.Vector3(0, 0, 0);
    this.playerYaw = this.driveArena
      ? Math.atan2(-(defRef.x - sp.x), -(defRef.z - sp.z))
      : 0;
    this.playerPitch = 0;
    this.playerVel.set(0, 0, 0);
    this.practiceOriginPos.copy(sp);
    this.practiceForwardDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();

    this.resetLocalLoadoutForRound();
    this.practiceController.resetStats(this.playerYaw, this.playerPitch);
    this.practiceController.setWeaponUsed(this.getCurrentWeaponId());
    this.rebuildPracticeBots();
    this.roundBanner = null;
    this.roundBannerTimer = 0;
  }

  private clearPracticePeekCovers() {
    for (const cover of this.practicePeekCovers) {
      this.scene?.remove(cover);
      disposeObject3D(cover);
    }
    this.practicePeekCovers = [];
  }

  private rebuildPracticePeekCovers() {
    this.clearPracticePeekCovers();
    if (this.mode !== 'practice' || !this.scene) return;
    const cfg = this.practiceController.getConfig();
    if (cfg.botMotion !== 'corner_peek') return;

    const rightX = -this.practiceForwardDir.z;
    const rightZ = this.practiceForwardDir.x;
    const facingYaw = Math.atan2(this.practiceForwardDir.x, this.practiceForwardDir.z);

    for (const bot of this.actors) {
      const slot = this.practiceController.getSlot(bot.id);
      if (!slot) continue;
      // Place sleek holographic corner wall slightly in front of the bot's hide anchor
      const coverX = slot.cornerCoverX - this.practiceForwardDir.x * 0.65;
      const coverZ = slot.cornerCoverZ - this.practiceForwardDir.z * 0.65;
      const groundY = this.resolveSpikeGroundY(coverX, bot.pos.y, coverZ);
      const wallGeo = new THREE.BoxGeometry(1.55, 2.25, 0.24);
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x1e2c3d,
        emissive: 0x18e6b8,
        emissiveIntensity: 0.24,
        roughness: 0.45,
        metalness: 0.35,
        transparent: true,
        opacity: 0.72,
      });
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.set(coverX, groundY + 1.125, coverZ);
      wallMesh.rotation.y = facingYaw;
      wallMesh.userData.isPeekCover = true;

      // Crisp cyan edge strip indicating the peek corner side
      const edgeGeo = new THREE.BoxGeometry(0.06, 2.28, 0.27);
      const edgeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, fog: false, toneMapped: false });
      const edgeStrip = new THREE.Mesh(edgeGeo, edgeMat);
      edgeStrip.position.set(slot.peekSide * 0.77, 0, 0);
      wallMesh.add(edgeStrip);

      // Horizontal cyan head-level alignment band at 1.58m above local floor
      const headBandGeo = new THREE.BoxGeometry(1.58, 0.052, 0.27);
      const headBandMat = new THREE.MeshBasicMaterial({
        color: 0x2ef2ff,
        fog: false,
        toneMapped: false,
      });
      const headBand = new THREE.Mesh(headBandGeo, headBandMat);
      headBand.position.set(0, AIMPRO_HEAD_LEVEL_HEIGHT_M - 1.125, 0);
      headBand.userData.isPeekHeadLine = true;
      headBand.visible = Boolean(this.settings.headLevelGuideLines);
      wallMesh.add(headBand);

      // Keep corner cover centered slightly toward the hiding side so peek swing clears cleanly
      wallMesh.position.x -= rightX * slot.peekSide * 0.22;
      wallMesh.position.z -= rightZ * slot.peekSide * 0.22;

      this.scene.add(wallMesh);
      this.practicePeekCovers.push(wallMesh);
    }
  }

  private firePracticeBotShot(bot: ActorEntity) {
    const cfg = this.practiceController.getConfig();
    const eyeY = bot.pos.y + (bot.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT);
    const origin = new THREE.Vector3(bot.pos.x, eyeY - 0.14, bot.pos.z);
    const target = new THREE.Vector3(
      this.playerPos.x + (Math.random() - 0.5) * 0.45,
      this.playerPos.y + this.eyeHeight - 0.22 + (Math.random() - 0.5) * 0.35,
      this.playerPos.z + (Math.random() - 0.5) * 0.45
    );
    const aimDir = target.clone().sub(origin);
    const dist = aimDir.length();
    if (dist < 0.2) return;
    aimDir.divideScalar(dist);

    bot.actionAnimKind = 'shoot';
    bot.actionAnimTimer = 0.2;
    bot.model.triggerMuzzleFlash?.(bot.weaponId);
    const muzzleWorld = bot.model.getMuzzleWorldPosition
      ? bot.model.getMuzzleWorldPosition(new THREE.Vector3())
      : origin.clone();
    const tracerOrigin =
      muzzleWorld.distanceTo(origin) < 1.85 ? muzzleWorld : origin;
    this.triggerWorldMuzzleLight(tracerOrigin, bot.weaponId);

    const camDist = origin.distanceTo(this.camera.position);
    audioEngine.playGunshot(
      bot.weaponId,
      camDist,
      this.computeStereoPan(origin),
      false,
      origin
    );
    const endPt = origin.clone().addScaledVector(aimDir, Math.min(dist + 2.5, 42));
    this.spawnTracer(tracerOrigin, endPt, 0xff9466, {
      silenced: bot.weaponId === 'phantom' || bot.weaponId === 'spectre' || bot.weaponId === 'ghost',
      sniper: bot.weaponId === 'operator' || bot.weaponId === 'outlaw' || bot.weaponId === 'marshal',
      enemy: true,
    });

    if (!cfg.godMode && this.playerAlive) {
      const diff = cfg.difficulty ?? 'medium';
      const hitChance =
        diff === 'radiant' ? 0.22 : diff === 'hard' ? 0.14 : diff === 'easy' ? 0.04 : 0.08;
      if (Math.random() < hitChance) {
        this.applyDamageToPlayer(12, false, bot.name, bot.team, bot.weaponId, 'body');
      }
    }
  }

  private rebuildPracticeBots() {
    this.clearActors();
    this.clearPracticePeekCovers();
    this.deathMarkers?.clearAll();
    const cfg = this.practiceController.getConfig();
    const botPool: AgentId[] = ['phoenix', 'reyna', 'jett', 'omen', 'sova', 'sage', 'chamber', 'viper'];
    const enemyTeam: Team = 'defenders';
    const hlCfg = this.buildEnemyHighlightConfig();

    for (let i = 0; i < cfg.botCount; i++) {
      const ag = botPool[i % botPool.length];
      const model = buildAgentModel(enemyTeam, ag, this.textures, {
        textureScope: 'match',
        priority: AssetPriority.HIGH,
        enemyHighlightConfig: hlCfg,
        useTrainingBot: this.isTrainingBotModelEnabled(),
      });
      this.tintActorByPerspective(model, enemyTeam);
      this.scene.add(model.root);
      const actor = this.makeActorEntity(`practice_${i}`, `TARGET-${i + 1}`, enemyTeam, ag, true, model);
      actor.weaponId = 'vandal';
      actor.model.setWeapon?.('vandal');
      this.placePracticeBotAtSlot(actor, i, cfg.botCount);
      this.actors.push(actor);
    }
    if (cfg.botMotion === 'corner_peek') {
      this.rebuildPracticePeekCovers();
    }
  }

  private placePracticeBotAtSlot(bot: ActorEntity, slotIdx: number, totalSlots: number) {
    const cfg = this.practiceController.getConfig();
    const raw = this.practiceController.computeSpawnPosition(
      this.practiceOriginPos.x,
      this.practiceOriginPos.z,
      this.practiceForwardDir.x,
      this.practiceForwardDir.z,
      slotIdx,
      totalSlots
    );
    const bnd = this.driveArena ? this.driveArena.meta.bounds : MAP_BOUNDS;
    const cx = THREE.MathUtils.clamp(raw.x, bnd.minX + 2.5, bnd.maxX - 2.5);
    const cz = THREE.MathUtils.clamp(raw.z, bnd.minZ + 2.5, bnd.maxZ - 2.5);
    const occupied: Array<{ x: number; y: number; z: number }> = [
      { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
    ];
    for (const other of this.actors) {
      if (other.id !== bot.id && other.alive) {
        occupied.push({ x: other.pos.x, y: other.pos.y, z: other.pos.z });
      }
    }
    const safe = this.resolveSafeArenaSpawn(
      new THREE.Vector3(cx, this.practiceOriginPos.y, cz),
      occupied,
      1.6
    );
    bot.pos.copy(safe);
    bot.targetPos.copy(bot.pos);
    bot.hp = cfg.botHp;
    bot.maxHp = cfg.botHp;
    bot.shield = cfg.botArmor ?? 0;
    bot.alive = true;
    bot.crouching = false;
    bot.isStoppingForShot = false;
    bot.respawnTimer = 0;
    bot.blindTimer = 0;
    bot.reconTimer = 0;
    // Golden-angle phase desync so multi-bot squads never march in lockstep
    bot.walkPhase = (slotIdx * 2.39996 + Math.random() * 1.4) % (Math.PI * 2);
    bot.idleOffset = slotIdx * 1.73 + Math.random() * 2.5;
    bot.yaw = Math.atan2(-(this.playerPos.x - safe.x), -(this.playerPos.z - safe.z));
    bot.targetYaw = bot.yaw;
    bot.flinchTimer = 0;
    bot.deathAnimTimer = 0;
    bot.model.root.position.copy(bot.pos);
    bot.model.root.rotation.set(0, bot.yaw, 0);
    bot.model.root.visible = true;
    bot.model.updateLocomotion?.({
      walkPhase: bot.walkPhase,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: bot.idleOffset,
      dt: 0.016,
      isDead: false,
      weaponCategory: getWeaponAnimCategory(bot.weaponId),
    });
    this.deathMarkers?.removeForActor(bot.id);
    this.practiceController.registerTargetSpawn(bot.id, safe.x, safe.z);
  }

  public updatePracticeConfig(partial: Partial<PracticeConfig>) {
    if (this.mode !== 'practice') return;
    const prev = this.practiceController.getConfig();
    const next = this.practiceController.updateConfig(partial);
    const needsRebuild =
      prev.botCount !== next.botCount ||
      prev.subMode !== next.subMode ||
      prev.targetDistance !== next.targetDistance;
    if (needsRebuild) {
      this.practiceController.resetStats(this.playerYaw, this.playerPitch);
      this.rebuildPracticeBots();
    } else {
      if (prev.botHp !== next.botHp || prev.botArmor !== next.botArmor) {
        this.actors.forEach((b) => {
          b.maxHp = next.botHp;
          b.hp = next.botHp;
          b.shield = next.botArmor ?? 0;
        });
      }
      if (prev.botMotion !== next.botMotion) {
        this.actors.forEach((b) => {
          b.isStoppingForShot = false;
          const slot = this.practiceController.getSlot(b.id);
          if (slot) {
            slot.cornerCoverX = slot.anchorX;
            slot.cornerCoverZ = slot.anchorZ;
            slot.behaviorPhase = next.botMotion === 'corner_peek' ? 'corner_hide' : 'move';
            slot.phaseTimer =
              next.botMotion === 'corner_peek'
                ? 0.35 + Math.random() * 0.55
                : 0.6 + Math.random() * 0.65;
            slot.burstShotsRemaining = 0;
            slot.shotCooldown = 0;
          }
        });
        this.rebuildPracticePeekCovers();
      }
      if (!next.randomCrouch) {
        this.actors.forEach((b) => {
          b.crouching = false;
        });
      }
    }
    if (next.noRecoil) {
      this.recoilProgress = 0;
      this.recoilSpread = 0;
      this.recoilPitchKick = 0;
      this.recoilYawKick = 0;
      this.cameraRecoilRoll = 0;
      this.consecutiveShots = 0;
    }
    this.emitHud();
  }

  public resetPracticeSession() {
    if (this.mode !== 'practice') return;
    this.practiceController.resetStats(this.playerYaw, this.playerPitch);
    this.ballisticFx?.clearDecalsOnly();
    this.deathMarkers?.clearAll();
    this.rebuildPracticeBots();
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  public selectPracticeWeapon(wId: WeaponId) {
    if (this.mode !== 'practice') return;
    const cfg = WEAPONS[wId];
    if (!cfg) return;
    if (cfg.slot === 1) {
      this.primaryWeapon = wId;
      this.ensureViewModel(wId, AssetPriority.CRITICAL);
      this.equipSlot(1);
    } else if (cfg.slot === 2) {
      this.secondaryWeapon = wId;
      this.ensureViewModel(wId, AssetPriority.CRITICAL);
      this.equipSlot(2);
    } else {
      this.equipSlot(3);
    }
    this.magAmmo[wId] = cfg.magSize;
    this.reserveAmmo[wId] = cfg.reserveAmmo;
    this.isReloading = false;
    this.practiceController.setWeaponUsed(this.getCurrentWeaponId());
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  public clearPracticeDecals() {
    this.ballisticFx?.clearDecalsOnly();
    audioEngine.playUiClick(true);
  }

  public setPlayerIdentity(identity: {
    userId?: string;
    playerName: string;
    playerTag?: string;
  }) {
    this.playerProfileIdentity = {
      userId: identity.userId,
      playerName: (identity.playerName || 'AGENT').trim().slice(0, 16) || 'AGENT',
      playerTag: identity.playerTag,
    };
  }

  public setMultiplayerErrorCallbacks(
    onError?: (message: string) => void,
    onKicked?: (reason: string) => void
  ) {
    this.onNetErrorCallback = onError;
    this.onRoomKickedCallback = onKicked;
  }

  // --- Multiplayer Launcher ---
  public joinMultiplayerRoom(params: {
    roomId: string;
    name: string;
    userId?: string;
    displayTag?: string;
    role: ParticipantRole;
    team: TeamPreference;
    agentId: AgentId;
    mode: GameMode;
    queueType?: MatchQueueType;
    isCompetitive?: boolean;
    fillBots: boolean;
    mapPref?: MapPreference;
    initialMapId?: MapId;
    visibility?: CustomRoomVisibility;
    customConfig?: Partial<CustomMatchConfig>;
    transport?: 'peerjs' | 'websocket';
    hostPeerId?: string;
    preferHost?: boolean;
    autoStartAgentSelect?: boolean;
    partyId?: string;
    expectedHumanCount?: number;
  }) {
    this.disconnectMultiplayer();
    this.isMultiplayer = true;
    this.myRole = params.role;
    this.playerAgent = params.agentId;
    this.playerTeam = params.team === 'random' ? 'attackers' : params.team;
    this.mode = params.mode;
    this.queueType =
      params.queueType ||
      (params.isCompetitive
        ? 'competitive'
        : params.mode === 'deathmatch'
        ? 'deathmatch'
        : params.customConfig?.queueType ||
          (params.customConfig ? 'custom' : 'swiftplay'));
    this.roomId = params.roomId;
    this.lastRoomRound = 0;
    this.lastRoomPhase = 'lobby';
    this.customMatchConfig = null;
    this.matchId = `mp_${params.roomId}_${Date.now()}`;
    this.matchStartMs = Date.now();
    this.matchSaved = false;
    this.matchShotsFired = 0;
    this.matchShotsHit = 0;
    this.matchHeadshots = 0;
    this.matchDamageDealt = 0;
    this.matchWeaponKills = {};
    this.matchRoundResults = [];
    this.playerProfileIdentity.playerName =
      (params.name || this.playerProfileIdentity.playerName || 'AGENT').trim().slice(0, 16) ||
      'AGENT';
    this.clearActors();
    this.clearDynamicRoundEffects();
    this.running = true;
    this.lastTime = performance.now();
    audioEngine.setMatchAudioSuppressed(false);
    audioEngine.unlock();
    this.ensureLoopRunning();

    this.netClient = new TacticalNetClient({
      onWelcome: (clientId, snapshot) => {
        this.myClientId = clientId;
        this.applyRoomSnapshot(snapshot);
        this.onRoomSnapshotCallback?.(snapshot, clientId);
      },
      onSnapshot: (snapshot) => {
        this.applyRoomSnapshot(snapshot);
        if (this.myClientId) {
          this.onRoomSnapshotCallback?.(snapshot, this.myClientId);
        }
      },
      onTracer: (msg) => {
        const start = new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z);
        const end = new THREE.Vector3(msg.endPoint.x, msg.endPoint.y, msg.endPoint.z);
        const dist = this.camera.position.distanceTo(start);
        audioEngine.playGunshot(msg.weaponId, dist, this.computeStereoPan(start), false, start);
        const isSilenced =
          msg.weaponId === 'phantom' || msg.weaponId === 'spectre' || msg.weaponId === 'ghost';
        const isSniper =
          msg.weaponId === 'operator' || msg.weaponId === 'outlaw' || msg.weaponId === 'marshal';
        // Trigger smooth shooting recoil animation + 3P volumetric muzzle flash on the firing remote actor
        let shooter: ActorEntity | null = null;
        let bestDist = 2.4;
        for (const a of this.actors) {
          if (!a.alive) continue;
          const d = Math.hypot(a.pos.x - start.x, a.pos.z - start.z);
          if (d < bestDist) {
            bestDist = d;
            shooter = a;
          }
        }
        let flashPos = start;
        if (shooter) {
          shooter.actionAnimTimer = 0.24;
          shooter.actionAnimKind = 'shoot';
          shooter.model.triggerMuzzleFlash?.(msg.weaponId);
          if (shooter.model.getMuzzleWorldPosition) {
            const mPos = shooter.model.getMuzzleWorldPosition(new THREE.Vector3());
            if (mPos.distanceTo(start) < 2.2) {
              flashPos = mPos;
            }
          }
        }
        this.triggerWorldMuzzleLight(flashPos, msg.weaponId);
        this.spawnTracer(flashPos, end, isSniper ? 0xfff4d6 : 0xffcb78, {
          silenced: isSilenced,
          sniper: isSniper,
        });
        // Remote 3D muzzle smoke puff
        const shotDir = end.clone().sub(flashPos).normalize();
        this.ballisticFx?.spawnMuzzleSmokePuff(flashPos, shotDir, this.camera.position);
        if (msg.headshot) {
          this.ballisticFx?.spawnHitEffect(end, null, this.camera.position, true);
          if ((this.settings.hitEffectMode ?? 'blood') !== 'off') {
            this.spawnImpact(
              end,
              (this.settings.hitEffectMode ?? 'blood') === 'no_blood' ? 0xfde047 : 0xff3b3b
            );
          }
        } else if ((this.settings.bulletImpactStyle ?? 'default') !== 'off') {
          this.spawnImpact(
            end,
            (this.settings.bulletImpactStyle ?? 'default') === 'vibrant' ? 0x00f5d4 : 0xffdfa0
          );
        }
      },
      onReload: (msg) => {
        const pos = new THREE.Vector3(msg.pos.x, msg.pos.y, msg.pos.z);
        const dist = this.camera.position.distanceTo(pos);
        if (dist < 22) {
          audioEngine.playReload(msg.weaponId, dist, this.computeStereoPan(pos), pos);
        }
      },
      onHitConfirm: (msg) => {
        this.matchShotsHit += 1;
        if (msg.headshot) this.matchHeadshots += 1;
        this.matchDamageDealt += Math.max(0, Math.round(msg.dmg || 0));
        if (msg.killed) {
          const wId = this.getCurrentWeaponId();
          this.matchWeaponKills[wId] = (this.matchWeaponKills[wId] ?? 0) + 1;
          this.hitmarker = 'kill';
          this.hitmarkerTimer = 0.28;
          this.roundKillStreak += 1;
          const remainingEnemies = this.actors.filter(
            (a) => a.team !== this.playerTeam && a.alive
          ).length;
          const isFinalKill = this.mode === 'tactical' && remainingEnemies <= 1;
          audioEngine.playHitmarker(msg.headshot);
          audioEngine.playKillChime(this.roundKillStreak, msg.headshot);
          this.killStreakBanner = {
            count: this.roundKillStreak,
            headshot: msg.headshot,
            isFinalKill,
            weaponId: wId,
            timestamp: Date.now(),
          };
        } else {
          this.hitmarker = msg.headshot ? 'head' : 'body';
          this.hitmarkerTimer = 0.18;
          audioEngine.playHitmarker(msg.headshot);
        }
      },
      onDamaged: () => {
        this.damageFlash = 0.75;
        audioEngine.playHitmarker(false);
      },
      onAbilityFx: (msg) => {
        this.handleRemoteAbilityFx(msg);
      },
      onChat: (message) => {
        this.onChatCallback?.(message);
      },
      onPingSync: (pings) => {
        this.applyServerPings(pings);
      },
      onKicked: (reason) => {
        this.roundBanner = {
          title: 'KICKED',
          subtitle: reason,
          tone: 'neutral',
        };
        this.roundBannerTimer = 4.0;
        audioEngine.playUiClick(false);
        this.onRoomKickedCallback?.(reason);
        this.emitHud();
      },
      onError: (message) => {
        this.roundBanner = {
          title: 'NOTICE',
          subtitle: message,
          tone: 'neutral',
        };
        this.roundBannerTimer = 3.2;
        audioEngine.playUiClick(false);
        this.onNetErrorCallback?.(message);
        this.emitHud();
      },
      onDisconnect: () => {
        this.roundBanner = {
          title: 'DISCONNECTED',
          subtitle: 'オンライン接続が切断されました',
          tone: 'neutral',
        };
        this.roundBannerTimer = 4.0;
        this.emitHud();
      },
    });

    if (this.driveArena) {
      this.netClient.setHostArenaAdapter(this.buildHostArenaAdapter());
    }
    this.netClient.connectAndJoin({
      type: 'room:join',
      transport: params.transport ?? 'peerjs',
      ...params,
    });
  }

  public disconnectMultiplayer() {
    if (this.netClient) {
      this.netClient.disconnect();
      this.netClient = null;
    }
    this.isMultiplayer = false;
    this.myClientId = null;
    this.roomId = null;
    this.hostId = null;
    this.customMatchConfig = null;
    this.queueType = 'swiftplay';
    this.clearAllPingMeshes();
  }

  public startMultiplayerMatch() {
    this.netClient?.send({ type: 'room:startMatch' });
  }

  public switchMultiplayerRole(
    role: ParticipantRole,
    team: Team,
    agentId: AgentId,
    slotIndex?: number
  ) {
    this.myRole = role;
    this.playerTeam = team;
    this.playerAgent = agentId;
    this.netClient?.send({ type: 'room:switchRole', role, team, agentId, slotIndex });
  }

  public toggleLobbyReady(ready?: boolean) {
    this.netClient?.send({ type: 'room:toggleReady', ready });
  }

  public addLobbyBot(team: Team, slotIndex?: number) {
    this.netClient?.send({ type: 'room:addBot', team, slotIndex });
  }

  public removeLobbyBot(botId: string) {
    this.netClient?.send({ type: 'room:removeBot', botId });
  }

  public kickLobbyPlayer(targetId: string) {
    this.netClient?.send({ type: 'room:kickPlayer', targetId });
  }

  public transferRoomHost(targetId: string) {
    this.netClient?.send({ type: 'room:transferHost', targetId });
  }

  public applyCustomCheat(
    action:
      | 'endRound'
      | 'toggleInvulnerable'
      | 'toggleInfiniteAmmo'
      | 'toggleInfiniteCredits'
      | 'toggleInfiniteAbilities'
      | 'skipBuy'
      | 'respawn',
    opts?: { winnerTeam?: Team; value?: boolean }
  ) {
    if (this.isMultiplayer) {
      this.netClient?.send({
        type: 'room:cheat',
        action,
        winnerTeam: opts?.winnerTeam,
        value: opts?.value,
      });
      return;
    }
    if (!this.customMatchConfig?.allowCheats) return;
    switch (action) {
      case 'endRound': {
        if (this.mode === 'tactical' && (this.phase === 'buy' || this.phase === 'combat' || this.phase === 'planted')) {
          this.endSoloRound(opts?.winnerTeam || this.playerTeam, 'チート: ラウンド強制終了');
        }
        break;
      }
      case 'toggleInvulnerable': {
        this.customMatchConfig.invulnerable =
          typeof opts?.value === 'boolean' ? opts.value : !this.customMatchConfig.invulnerable;
        break;
      }
      case 'toggleInfiniteAmmo': {
        this.customMatchConfig.infiniteAmmo =
          typeof opts?.value === 'boolean' ? opts.value : !this.customMatchConfig.infiniteAmmo;
        break;
      }
      case 'toggleInfiniteCredits': {
        const nextVal =
          typeof opts?.value === 'boolean' ? opts.value : !this.customMatchConfig.infiniteCredits;
        this.customMatchConfig.infiniteCredits = nextVal;
        if (nextVal) this.credits = ECONOMY.maxCredits;
        break;
      }
      case 'toggleInfiniteAbilities': {
        this.customMatchConfig.infiniteAbilities =
          typeof opts?.value === 'boolean' ? opts.value : !this.customMatchConfig.infiniteAbilities;
        if (this.customMatchConfig.infiniteAbilities) {
          this.abilities.forEach((a) => {
            a.charges = a.maxCharges;
            a.cooldownRemaining = 0;
          });
        }
        break;
      }
      case 'skipBuy': {
        if (this.phase === 'buy') {
          this.phaseTimer = 0.05;
        }
        break;
      }
      case 'respawn': {
        if (this.phase === 'buy' || this.phase === 'combat' || this.phase === 'planted') {
          const spList =
            this.playerTeam === 'attackers' ? this.map.attackerSpawns : this.map.defenderSpawns;
          const sp = spList[0] || new THREE.Vector3(0, 0.1, 0);
          const safe = this.resolveSafeArenaSpawn(sp, [], 1.5);
          this.playerPos.copy(safe);
          this.playerVel.set(0, 0, 0);
          this.playerAlive = true;
          this.hp = 100;
          this.shield = 50;
          this.maxShield = 50;
        }
        break;
      }
    }
    this.emitHud();
  }

  public selectAgent(agentId: AgentId, lock: boolean) {
    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'room:selectAgent', agentId, lock });
      return;
    }
    if (this.phase !== 'agentSelect') return;
    if (this.playerAgentLocked) return;
    // Bots wait until the player locks in before picking, so only non-bot teammates can block selection
    const takenByAlly = this.actors.some(
      (a) => !a.isBot && a.team === this.playerTeam && a.agentId === agentId
    );
    if (takenByAlly) {
      audioEngine.playUiClick(false);
      return;
    }
    this.playerAgent = agentId;
    this.playerAgentLocked = lock;
    if (lock) {
      if (agentId !== this.viewModelAgentId) {
        this.rebuildViewModels(agentId);
      }
      // After player locks in, bots randomly pick unique remaining agents
      this.randomizeSoloBotAgentsAfterLock();
      audioEngine.playUiClick(true);
      this.startSoloRound();
    } else {
      audioEngine.playUiClick(true);
      this.emitHud();
    }
  }

  public updateRoomConfig(
    mode: GameMode,
    fillBots: boolean,
    mapPref?: MapPreference,
    customConfig?: Partial<CustomMatchConfig>,
    visibility?: CustomRoomVisibility
  ) {
    this.netClient?.send({
      type: 'room:updateConfig',
      mode,
      fillBots,
      mapPref,
      visibility,
      customConfig,
    });
  }

  public sendChat(text: string, channel: 'all' | 'team' = 'all') {
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'chat:send', text: clean, channel });
    } else {
      this.onChatCallback?.({
        id: `local_${Date.now()}_${Math.random()}`,
        senderName: 'YOU',
        senderRole: 'player',
        senderTeam: this.playerTeam,
        channel,
        text: clean,
        timestamp: Date.now(),
      });
    }
  }

  public setUiInputBlocked(blocked: boolean) {
    this.uiInputBlocked = blocked;
    if (blocked) {
      this.mouseDownLeft = false;
      this.keys = {};
    }
  }

  // --- Spectator & Custom Observer Controls ---
  public isSpectating(): boolean {
    if (this.myRole === 'spectator') return true;
    if (
      !this.playerAlive &&
      this.phase !== 'lobby' &&
      this.phase !== 'agentSelect' &&
      this.phase !== 'roundEnd' &&
      this.phase !== 'matchEnd'
    ) {
      return true;
    }
    return false;
  }

  public setSpectateCameraMode(mode: SpectatorCameraMode) {
    if (this.myRole === 'spectator') {
      const allowed: SpectatorCameraMode[] = [
        'pov',
        'third',
        'free',
        'siteA',
        'mid',
        'siteB',
        'siteC',
      ];
      this.spectateCameraMode = allowed.includes(mode) ? mode : 'pov';
      if (this.spectateCameraMode === 'free' && this.camera) {
        this.freeCamPos.copy(this.camera.position);
        const eul = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
        this.freeCamYaw = eul.y;
        this.freeCamPitch = THREE.MathUtils.clamp(eul.x, -Math.PI * 0.45, Math.PI * 0.45);
      }
    } else {
      // Normal dead player: strictly locked to ally POV or 3rd-person follow (never free cam)
      this.spectateCameraMode = mode === 'third' ? 'third' : 'pov';
    }
    this.emitHud();
  }

  public toggleSpectateXray() {
    // Strictly Custom Observer only; normal dead players never receive enemy X-ray
    if (this.myRole === 'spectator') {
      this.spectateXray = !this.spectateXray;
    } else {
      this.spectateXray = false;
    }
    this.emitHud();
  }

  public selectSpectateTarget(id: string) {
    const candidates = this.getSpectatableActors();
    const target = candidates.find((a) => a.id === id);
    if (!target) return;
    this.spectateTargetId = target.id;
    if (this.spectateCameraMode !== 'pov' && this.spectateCameraMode !== 'third') {
      this.spectateCameraMode = 'pov';
    }
    this.emitHud();
  }

  public cycleSpectateTarget(delta: number) {
    const candidates = this.getSpectatableActors();
    if (candidates.length === 0) {
      this.spectateTargetId = null;
      return;
    }
    const curIdx = candidates.findIndex((c) => c.id === this.spectateTargetId);
    const nextIdx =
      curIdx < 0 ? 0 : (curIdx + delta + candidates.length) % candidates.length;
    this.spectateTargetId = candidates[nextIdx].id;
    this.emitHud();
  }

  private getSpectatableActors(): ActorEntity[] {
    if (this.myRole === 'spectator') {
      return this.actors.filter((a) => a.alive);
    }
    // Normal team match dead player: strictly living allies only
    return this.actors.filter((a) => a.alive && a.team === this.playerTeam);
  }

  // --- Custom Match Observer Real 3D Round Replay Controls ---
  public enterReplay(roundNumber?: number) {
    if (this.myRole !== 'spectator') return;
    const rec =
      roundNumber !== undefined
        ? this.replayRecorder.getRoundByNumber(roundNumber)
        : this.replayRecorder.getLatestPlayableRound();
    if (!rec || rec.frames.length < 4) return;

    if (!this.replayActive) {
      this.savedLiveActorTransforms.clear();
      for (const a of this.actors) {
        this.savedLiveActorTransforms.set(a.id, {
          x: a.pos.x,
          y: a.pos.y,
          z: a.pos.z,
          yaw: a.yaw,
          pitch: a.pitch,
          alive: a.alive,
          visible: a.model.root.visible,
        });
      }
      this.savedLiveSpikeState = {
        visible: this.spikeMesh.visible,
        x: this.spikeMesh.position.x,
        y: this.spikeMesh.position.y,
        z: this.spikeMesh.position.z,
      };
    }

    this.replayTargetRound = rec;
    this.replayActive = true;
    this.replayPlaying = true;
    this.replayTimeSec = 0;
    this.applyReplayFrameAtTime(0);
    this.emitHud();
  }

  public exitReplay() {
    if (!this.replayActive) return;
    this.replayActive = false;
    this.replayPlaying = false;
    this.replayTargetRound = null;
    for (const a of this.actors) {
      const saved = this.savedLiveActorTransforms.get(a.id);
      if (saved) {
        a.model.root.position.set(saved.x, saved.y, saved.z);
        a.model.root.rotation.y = saved.yaw;
        a.model.root.visible = saved.visible;
      }
    }
    if (this.savedLiveSpikeState) {
      this.spikeMesh.visible = this.savedLiveSpikeState.visible;
      this.spikeMesh.position.set(
        this.savedLiveSpikeState.x,
        this.savedLiveSpikeState.y,
        this.savedLiveSpikeState.z
      );
      this.savedLiveSpikeState = null;
    }
    this.savedLiveActorTransforms.clear();
    this.emitHud();
  }

  public setReplayPlaying(playing: boolean) {
    if (!this.replayActive) return;
    this.replayPlaying = playing;
    this.emitHud();
  }

  public setReplaySpeed(speed: 0.5 | 1 | 2) {
    this.replaySpeed = speed;
    this.emitHud();
  }

  public seekReplay(timeSec: number) {
    if (!this.replayActive || !this.replayTargetRound) return;
    this.replayTimeSec = Math.max(0, Math.min(this.replayTargetRound.durationSec, timeSec));
    this.applyReplayFrameAtTime(this.replayTimeSec);
    this.emitHud();
  }

  private applyReplayFrameAtTime(timeSec: number) {
    if (!this.replayTargetRound) return;
    const frame = RoundReplayRecorder.sampleInterpolatedFrame(this.replayTargetRound, timeSec);
    if (!frame) return;
    const frameMap = new Map(frame.actors.map((f) => [f.id, f]));
    for (const a of this.actors) {
      const fa = frameMap.get(a.id);
      if (!fa) {
        a.model.root.visible = false;
        continue;
      }
      a.model.root.position.set(fa.x, fa.y, fa.z);
      a.model.root.rotation.y = fa.yaw;
      a.model.root.visible = fa.alive;
    }
    if (frame.spikeState === 'planted' || frame.spikeState === 'dropped') {
      this.spikeMesh.visible = true;
      this.spikeMesh.position.set(frame.spikeX, frame.spikeY, frame.spikeZ);
    } else {
      this.spikeMesh.visible = false;
    }
  }

  private applyRoomSnapshot(snap: RoomSnapshot) {
    if (
      snap.mapId &&
      (snap.mapId !== this.currentMapId ||
        (!this.driveArena &&
          !this.driveMapLoadingStatus &&
          !this.driveMapError &&
          DRIVE_GLB_MAP_IDS.has(snap.mapId)))
    ) {
      this.switchMap(snap.mapId);
    }
    this.roomId = snap.roomId;
    this.hostId = snap.hostId;
    this.mode = snap.mode;
    this.phase = snap.phase;
    this.roundNumber = snap.roundNumber;
    this.maxRoundsToWin = snap.maxRoundsToWin;
    this.customMatchConfig = snap.customConfig ? { ...snap.customConfig } : null;
    this.queueType =
      snap.queueType ||
      snap.customConfig?.queueType ||
      (snap.isCompetitive || snap.customConfig?.isCompetitive
        ? 'competitive'
        : snap.mode === 'deathmatch'
        ? 'deathmatch'
        : snap.customConfig
        ? 'custom'
        : 'swiftplay');
    this.deathmatchTarget = snap.customConfig?.deathmatchTarget ?? 20;
    const prevSpikeState = this.spikeState;
    this.attackersScore = snap.attackersScore;
    this.defendersScore = snap.defendersScore;
    this.phaseTimer = snap.phaseTimer;
    this.spikeState = snap.spikeState;
    this.spikeSite = snap.spikeSite;
    this.spikeFuseRemaining = snap.spikeFuseRemaining;
    this.spikeHalfDefused = Boolean(snap.spikeHalfDefused);
    this.spikeCarrierId = snap.spikeCarrierId;
    if (this.spikeState === 'planted' || this.spikeState === 'dropped') {
      const groundY = this.resolveSpikeGroundY(snap.spikePos.x, snap.spikePos.y, snap.spikePos.z);
      this.spikePos.set(snap.spikePos.x, groundY, snap.spikePos.z);
    } else {
      this.spikePos.set(snap.spikePos.x, snap.spikePos.y, snap.spikePos.z);
    }
    if (this.spikeState === 'detonated' && prevSpikeState !== 'detonated') {
      audioEngine.playSpikeExplode();
    }
    const nowSnapMs = Date.now();
    this.killFeed = (snap.killFeed || []).filter((k) => nowSnapMs - k.timestamp < 4500);
    this.remotePlayersMeta = snap.players;
    this.roomLoadingHold = Boolean(snap.loadingHold);

    if (snap.phase === 'agentSelect') {
      this.unlockPointer();
    }

    if (snap.roundBanner) {
      this.roundBanner = snap.roundBanner;
      this.roundBannerTimer = 2.2;
    } else if (this.phase === 'combat' && this.roundBannerTimer <= 0) {
      this.roundBanner = null;
    }

    this.setBarriersVisible(this.phase === 'buy');

    // Spike 3D visibility
    this.spikeMesh.visible = this.spikeState === 'planted' || this.spikeState === 'dropped';
    if (this.spikeMesh.visible) {
      this.spikeMesh.position.copy(this.spikePos);
    }

    const me = snap.players.find((p) => p.id === this.myClientId);
    const isFreshMatchStart =
      (this.lastRoomPhase === 'lobby' ||
        this.lastRoomPhase === 'agentSelect' ||
        this.lastRoomPhase === 'matchEnd') &&
      (snap.phase === 'buy' || snap.phase === 'combat') &&
      snap.roundNumber === 1;
    if (isFreshMatchStart) {
      this.matchId = `mp_${snap.roomId}_${Date.now()}`;
      this.matchStartMs = Date.now();
      this.matchSaved = false;
      this.matchShotsFired = 0;
      this.matchShotsHit = 0;
      this.matchHeadshots = 0;
      this.matchDamageDealt = 0;
      this.matchFirstKills = 0;
      this.matchFirstDeaths = 0;
      this.matchSpikePlants = 0;
      this.matchSpikeDefuses = 0;
      this.matchHitZones = { head: 0, body: 0, leg: 0 };
      this.matchAbilityUsage = { C: 0, Q: 0, E: 0, X: 0 };
      this.matchWeaponKills = {};
      this.matchRoundResults = [];
      this.hudRoundHistory = [];
    }

    const isNewRound =
      snap.roundNumber !== this.lastRoomRound ||
      (snap.phase === 'buy' && this.lastRoomPhase !== 'buy') ||
      (snap.phase === 'combat' &&
        (this.lastRoomPhase === 'lobby' || this.lastRoomPhase === 'agentSelect'));

    if (isNewRound) {
      this.clearAllPingMeshes();
    }

    if (
      snap.phase === 'roundEnd' &&
      this.lastRoomPhase !== 'roundEnd' &&
      snap.roundBanner &&
      (snap.roundBanner.tone === 'attackers' || snap.roundBanner.tone === 'defenders')
    ) {
      if (!this.matchRoundResults.some((r) => r.round === snap.roundNumber)) {
        const roundDetail = snap.roundBanner.subtitle || snap.roundBanner.title;
        this.matchRoundResults.push({
          round: snap.roundNumber,
          winner: snap.roundBanner.tone,
          reason: roundDetail,
          playerSide: this.playerTeam,
          attackersScore: snap.attackersScore,
          defendersScore: snap.defendersScore,
        });
        const hudReason: HudRoundHistoryEntry['reason'] = roundDetail.includes('解除')
          ? 'defuse'
          : roundDetail.includes('起爆')
          ? 'spike'
          : roundDetail.includes('時間')
          ? 'time'
          : 'elim';
        if (!this.hudRoundHistory.some((r) => r.round === snap.roundNumber)) {
          this.hudRoundHistory.push({
            round: snap.roundNumber,
            winner: snap.roundBanner.tone,
            reason: hudReason,
            reasonDetail: roundDetail,
            playerSide: this.playerTeam,
            attackersScore: snap.attackersScore,
            defendersScore: snap.defendersScore,
          });
        }
      }
    }

    if (me) {
      this.myRole = me.role;
      this.playerTeam = me.team;
      this.playerAgent = me.agentId;
      if (me.agentId !== this.viewModelAgentId) {
        this.rebuildViewModels(me.agentId);
      }
      this.playerAgentLocked = me.agentLocked;
      const wasAlive = this.playerAlive;
      this.playerAlive = me.alive;
      this.hp = me.hp;
      this.shield = me.shield;
      this.credits = me.credits;
      this.playerKills = me.kills;
      this.playerDeaths = me.deaths;
      this.playerAssists = me.assists;
      this.deathmatchKills = me.kills;

      if (me.primaryWeapon !== this.primaryWeapon) {
        this.primaryWeapon = me.primaryWeapon;
        if (this.primaryWeapon) this.equipSlot(1);
      }
      if (me.secondaryWeapon !== this.secondaryWeapon) {
        this.secondaryWeapon = me.secondaryWeapon;
      }

      if (isNewRound || (!wasAlive && me.alive)) {
        const rawMe = new THREE.Vector3(me.x, me.y, me.z);
        if (this.driveArena) {
          const occupied = this.actors
            .filter((a) => a.alive)
            .map((a) => ({ x: a.pos.x, y: a.pos.y, z: a.pos.z }));
          const safe = this.resolveSafeArenaSpawn(rawMe, occupied, 1.5);
          this.playerPos.copy(safe);
          if (Math.hypot(safe.x - me.x, safe.z - me.z) > 0.35 || Math.abs(safe.y - me.y) > 0.35) {
            this.netClient?.send({
              type: 'player:move',
              x: safe.x,
              y: safe.y,
              z: safe.z,
              yaw: me.yaw,
              pitch: me.pitch,
              crouching: false,
              walkPhase: 0,
              weaponId: this.getCurrentWeaponId(),
            });
          }
        } else {
          this.playerPos.copy(rawMe);
        }
        this.playerYaw = me.yaw;
        this.playerPitch = me.pitch;
        this.playerVel.set(0, 0, 0);
        this.roundKillStreak = 0;
        this.resetLocalLoadoutForRound();
      }
    }

    if (snap.phase === 'matchEnd' && this.lastRoomPhase !== 'matchEnd' && this.myRole === 'player') {
      const won =
        this.playerTeam === 'attackers'
          ? snap.attackersScore > snap.defendersScore
          : snap.defendersScore > snap.attackersScore;
      const draw = snap.attackersScore === snap.defendersScore;
      audioEngine.playRoundResult(won);
      this.persistCompletedMatch(draw ? 'draw' : won ? 'victory' : 'defeat');
    }

    this.lastRoomRound = snap.roundNumber;
    this.lastRoomPhase = snap.phase;

    // Sync remote players & server bots
    const seenIds = new Set<string>();
    for (const np of snap.players) {
      if (np.id === this.myClientId || np.role === 'spectator') continue;
      seenIds.add(np.id);
      let actor = this.actors.find((a) => a.id === np.id);
      if (!actor || actor.agentId !== np.agentId) {
        if (actor) {
          this.scene.remove(actor.model.root);
          disposeObject3D(actor.model.root);
          const idx = this.actors.indexOf(actor);
          if (idx >= 0) this.actors.splice(idx, 1);
        }
        const model = buildAgentModel(np.team, np.agentId, this.textures, {
          textureScope: 'match',
          priority: AssetPriority.HIGH,
          initialWeaponId: np.weaponId,
          enemyHighlightConfig: this.buildEnemyHighlightConfig(),
          useTrainingBot: np.isBot && this.isTrainingBotModelEnabled(),
        });
        this.tintActorByPerspective(model, np.team);
        this.scene.add(model.root);
        const resolvedName = np.isBot ? AGENTS[np.agentId]?.nameJa || np.name : np.name;
        actor = this.makeActorEntity(np.id, resolvedName, np.team, np.agentId, np.isBot, model);
        actor.pos.set(np.x, np.y, np.z);
        actor.yaw = np.yaw;
        this.actors.push(actor);
      } else if (actor.team !== np.team) {
        actor.team = np.team;
        this.tintActorByPerspective(actor.model, np.team);
      }

      const wasActorAlive = actor.alive;
      const prevHp = actor.hp;
      const prevShield = actor.shield;
      actor.name = np.isBot ? AGENTS[np.agentId]?.nameJa || np.name : np.name;
      actor.agentLocked = np.agentLocked;
      actor.alive = np.alive;
      actor.hp = np.hp;
      actor.shield = np.shield;
      if (wasActorAlive && np.alive && (np.hp < prevHp || np.shield < prevShield)) {
        actor.flinchTimer = 0.28;
        actor.damageDir = Math.random() > 0.5 ? 1 : -1;
        if (this.settings.hitFlashEnabled !== false) {
          actor.model.triggerHitFlash?.(0.9);
        }
      }
      actor.credits = np.credits;
      actor.kills = np.kills;
      actor.deaths = np.deaths;
      actor.assists = np.assists;
      actor.weaponId = np.weaponId;
      actor.model.setWeapon?.(np.weaponId);
      actor.crouching = np.crouching;
      actor.pitch = np.pitch;
      actor.reconTimer = np.reconTimer;
      actor.targetPos.set(np.x, np.y, np.z);
      actor.targetYaw = np.yaw;
      actor.walkPhase = np.walkPhase;
      if (wasActorAlive && !np.alive) {
        actor.deathFallProgress = 0.01;
        actor.deathFallDir = Math.random() > 0.5 ? 1 : -1;
        if (this.settings.hitFlashEnabled !== false) {
          actor.model.triggerHitFlash?.(1.0);
        }
        const markerY = this.resolveSpikeGroundY(actor.pos.x, actor.pos.y, actor.pos.z);
        const markerHex =
          actor.team === this.playerTeam
            ? '#38bdf8'
            : resolveEnemyHighlightHex(
                this.settings.enemyHighlightColor,
                this.settings.enemyHighlightCustomHex
              );
        this.deathMarkers?.scheduleMarker(
          actor.id,
          { x: actor.pos.x, y: markerY, z: actor.pos.z },
          markerHex,
          2.0
        );
      } else if (np.alive) {
        if (!wasActorAlive) {
          this.deathMarkers?.removeForActor(actor.id);
          actor.model.updateLocomotion?.({
            walkPhase: actor.walkPhase,
            speedRatio: 0,
            localMoveX: 0,
            localMoveZ: -1,
            idleTime: actor.idleOffset,
            dt: 0.016,
            isDead: false,
            weaponCategory: getWeaponAnimCategory(actor.weaponId),
          });
        }
        actor.deathFallProgress = 0;
        actor.model.root.rotation.x = 0;
        actor.model.root.rotation.z = 0;
        actor.model.root.visible = true;
      }
    }

    // Remove disconnected actors
    for (let i = this.actors.length - 1; i >= 0; i--) {
      if (!seenIds.has(this.actors[i].id)) {
        this.scene.remove(this.actors[i].model.root);
        disposeObject3D(this.actors[i].model.root);
        this.actors.splice(i, 1);
      }
    }

    // Auto-pick a spectator target if none or dead
    if (this.isSpectating()) {
      const valid = this.getSpectatableActors();
      if (!valid.some((v) => v.id === this.spectateTargetId)) {
        this.spectateTargetId = valid[0]?.id || null;
      }
    }

    this.emitHud();
  }

  private buildEnemyHighlightConfig(): EnemyHighlightConfig {
    return {
      enabled: this.settings.enemyHighlightEnabled !== false,
      colorHex: resolveEnemyHighlightHex(
        this.settings.enemyHighlightColor,
        this.settings.enemyHighlightCustomHex
      ),
      width: this.settings.enemyHighlightWidth ?? 1.0,
      intensity: this.settings.enemyHighlightIntensity ?? 1.0,
      widenAtDistance: this.settings.enemyHighlightWidenAtDistance !== false,
    };
  }

  private tintActorByPerspective(model: AgentModelBundle, team: Team) {
    const isBlueTeam =
      this.myRole === 'spectator' ? team === 'attackers' : team === this.playerTeam;
    const hlCfg = this.buildEnemyHighlightConfig();
    if (model.setTeamPerspective) {
      model.setTeamPerspective(isBlueTeam, hlCfg.colorHex, hlCfg);
    } else {
      const enemyHexNum = new THREE.Color(hlCfg.colorHex).getHex();
      model.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          if (obj.material.emissiveIntensity > 0.5) {
            const c = isBlueTeam ? 0x38bdf8 : enemyHexNum;
            obj.material.color.setHex(c);
            obj.material.emissive.setHex(c);
          }
        }
      });
    }
    // Recon / scan outline stays strictly independent of enemy highlight color
    model.reconOutlineMat.color.setHex(team === 'attackers' ? 0x38bdf8 : 0xff4655);
  }

  private rebuildBotModelsForStyleChange(): void {
    const hlCfg = this.buildEnemyHighlightConfig();
    const useTrainingBot = this.isTrainingBotModelEnabled();
    for (const actor of this.actors) {
      if (!actor.isBot || isCustomGlbAgent(actor.agentId)) continue;
      const prevPos = actor.model.root.position.clone();
      const prevRot = actor.model.root.rotation.clone();
      const prevVisible = actor.model.root.visible;
      const prevReconVisible = actor.model.reconShell.visible;
      this.scene.remove(actor.model.root);
      disposeObject3D(actor.model.root);

      const nextModel = buildAgentModel(actor.team, actor.agentId, this.textures, {
        textureScope: 'match',
        priority: AssetPriority.HIGH,
        initialWeaponId: actor.weaponId,
        enemyHighlightConfig: hlCfg,
        useTrainingBot,
      });
      this.tintActorByPerspective(nextModel, actor.team);
      nextModel.root.position.copy(prevPos);
      nextModel.root.rotation.copy(prevRot);
      nextModel.root.visible = prevVisible;
      nextModel.reconShell.visible = prevReconVisible;
      this.scene.add(nextModel.root);
      actor.model = nextModel;
      if (actor.alive) {
        this.applyActorLocomotion(actor, 0, 0, 0.016, false);
      }
    }
  }

  private getEffectiveHalftimeRounds(): number {
    return Math.max(1, this.maxRoundsToWin - 1);
  }

  private resetLocalLoadoutForRound(resetPaidAbilities = false) {
    this.clearDynamicRoundEffects();
    const agentCfg = AGENTS[this.playerAgent];
    const unrestricted =
      this.mode === 'practice' ||
      this.mode === 'deathmatch' ||
      Boolean(this.customMatchConfig?.unrestrictedBuy) ||
      Boolean(this.customMatchConfig?.infiniteAbilities);

    const prevMap = new Map<AbilityKey, number>();
    if (!resetPaidAbilities) {
      for (const prev of this.abilities) {
        prevMap.set(prev.key, prev.charges);
      }
    }

    this.ultMaxPoints =
      agentCfg.ultPoints ?? agentCfg.abilities.find((a) => a.key === 'X')?.ultCost ?? 7;

    this.abilities = agentCfg.abilities.map((a) => {
      let charges: number;
      if (unrestricted) {
        charges = a.maxCharges;
      } else if (a.key === 'X') {
        charges = this.ultPoints >= this.ultMaxPoints ? 1 : 0;
      } else {
        const freeBase = getFreeRoundAbilityCharges(
          a.key,
          a.maxCharges,
          a.initialCharges,
          a.isSignature
        );
        const carried = resetPaidAbilities ? 0 : prevMap.get(a.key) ?? 0;
        charges = Math.min(a.maxCharges, Math.max(freeBase, carried));
      }
      return {
        key: a.key,
        charges,
        maxCharges: a.maxCharges,
        cooldownRemaining: 0,
        active: false,
      };
    });
    (Object.keys(WEAPONS) as WeaponId[]).forEach((wId) => {
      this.magAmmo[wId] = WEAPONS[wId].magSize;
      this.reserveAmmo[wId] = WEAPONS[wId].reserveAmmo;
    });
    this.isScoped = false;
    this.isAds = false;
    this.scopeZoomLevel = 1;
    this.isReloading = false;
    this.consecutiveShots = 0;
    this.recoilSpread = 0;
    this.recoilPitchKick = 0;
    this.recoilYawKick = 0;
    this.cameraRecoilRoll = 0;
    this.updateCameraFov();
    if (this.primaryWeapon) this.equipSlot(1);
    else this.equipSlot(2);
  }

  private getEffectiveHorizontalFov(): number {
    const baseH = this.settings.horizontalFov || VALORANT_HORIZONTAL_FOV_DEG;
    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];
    if (this.isScoped && cfg?.hasScope) {
      const zoom = this.scopeZoomLevel > 1 ? this.scopeZoomLevel : cfg.scopeZoomMult || 2.5;
      return baseH / zoom;
    }
    if (this.isAds && cfg?.adsZoomMult) {
      return baseH / cfg.adsZoomMult;
    }
    return baseH;
  }

  private updateCameraFov() {
    if (!this.camera) return;
    const effectiveH = this.getEffectiveHorizontalFov();
    this.camera.fov = computeVerticalFovFromHorizontal(effectiveH, this.camera.aspect);
    this.camera.updateProjectionMatrix();
    if (this.viewModelCamera) {
      this.viewModelCamera.aspect = this.camera.aspect;
      // Independent 1P Model FOV (60..85°, default 70°), tightening smoothly on ADS
      const vmHFov = this.getTargetViewModelHFov();
      this.currentVmHFov = vmHFov;
      this.viewModelCamera.fov = computeVerticalFovFromHorizontal(vmHFov, this.viewModelCamera.aspect);
      this.viewModelCamera.updateProjectionMatrix();
    }
  }

  public resumeGame() {
    this.running = true;
    audioEngine.unlock();
    this.lockPointer();
  }

  public lockPointer() {
    const canvas = this.renderer?.domElement;
    if (!canvas || document.pointerLockElement === canvas) return;

    // Browsers require an active user gesture to enter Pointer Lock; skip silently when
    // triggered from timers, async callbacks, or non-gesture transitions.
    const navWithActivation = navigator as Navigator & {
      userActivation?: { isActive?: boolean };
    };
    if (navWithActivation.userActivation && !navWithActivation.userActivation.isActive) {
      return;
    }

    const el = canvas as HTMLCanvasElement & {
      requestPointerLock: (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    };

    const requestPlainLock = () => {
      try {
        const fallbackRes = el.requestPointerLock();
        if (fallbackRes && typeof (fallbackRes as Promise<void>).catch === 'function') {
          (fallbackRes as Promise<void>).catch(() => {
            // Silently ignore SecurityError / NotAllowedError (e.g. post-ESC cooldown)
          });
        }
      } catch {
        // Ignore synchronous errors if not triggered by a valid user gesture
      }
    };

    const useRaw = this.settings.rawInput !== false;
    if (!useRaw) {
      requestPlainLock();
      return;
    }

    try {
      const res = el.requestPointerLock({ unadjustedMovement: true });
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch((err: unknown) => {
          const errName = (err as { name?: string } | null)?.name;
          // Only retry without unadjustedMovement if the OS/browser does not support the option
          if (errName === 'NotSupportedError' || errName === 'TypeError') {
            requestPlainLock();
          }
        });
      }
    } catch {
      requestPlainLock();
    }
  }

  public unlockPointer() {
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock();
    }
  }

  public skipBuyPhase() {
    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'room:skipBuy' });
      return;
    }
    if (this.mode === 'tactical' && this.phase === 'buy') {
      this.phaseTimer = 0.05;
    }
  }

  public buyWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    const cfg = WEAPONS[weaponId];
    if (!cfg) return { ok: false };
    const unrestricted =
      this.mode === 'practice' ||
      this.mode === 'deathmatch' ||
      Boolean(this.customMatchConfig?.unrestrictedBuy);
    if (this.mode === 'tactical' && this.phase !== 'buy' && !unrestricted) {
      return { ok: false, reason: '購入フェーズ中のみ購入可能です' };
    }
    const freeCredits = Boolean(
      this.customMatchConfig?.infiniteCredits && this.customMatchConfig?.allowCheats
    );
    const cost = unrestricted || freeCredits ? 0 : cfg.cost;
    if (this.credits < cost) {
      audioEngine.playUiClick(false);
      return { ok: false, reason: 'クレジットが不足しています' };
    }

    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'player:buy', kind: 'weapon', itemId: weaponId });
    }

    this.credits -= cost;
    if (cfg.slot === 1) {
      if (this.phase === 'buy' && !unrestricted) {
        if (this.roundPurchases.primary) {
          this.credits = Math.min(ECONOMY.maxCredits, this.credits + this.roundPurchases.primary.paid);
          this.roundPurchases.primary = {
            weaponId,
            paid: cost,
            prevWeapon: this.roundPurchases.primary.prevWeapon,
          };
        } else {
          this.roundPurchases.primary = {
            weaponId,
            paid: cost,
            prevWeapon: this.primaryWeapon,
          };
        }
      }
      this.primaryWeapon = weaponId;
      this.ensureViewModel(weaponId, AssetPriority.CRITICAL);
      this.equipSlot(1);
    } else if (cfg.slot === 2) {
      if (this.phase === 'buy' && !unrestricted) {
        if (this.roundPurchases.secondary) {
          this.credits = Math.min(ECONOMY.maxCredits, this.credits + this.roundPurchases.secondary.paid);
          this.roundPurchases.secondary = {
            weaponId,
            paid: cost,
            prevWeapon: this.roundPurchases.secondary.prevWeapon,
          };
        } else {
          this.roundPurchases.secondary = {
            weaponId,
            paid: cost,
            prevWeapon: this.secondaryWeapon,
          };
        }
      }
      this.secondaryWeapon = weaponId;
      this.ensureViewModel(weaponId, AssetPriority.CRITICAL);
      this.equipSlot(2);
    }
    this.prefetchLoadoutWeapons();
    this.magAmmo[weaponId] = cfg.magSize;
    this.reserveAmmo[weaponId] = cfg.reserveAmmo;
    this.isReloading = false;
    audioEngine.playBuySound();
    this.emitHud();
    return { ok: true };
  }

  public buyShield(tier: 'light' | 'heavy'): { ok: boolean; reason?: string } {
    const unrestricted =
      this.mode === 'practice' ||
      this.mode === 'deathmatch' ||
      Boolean(this.customMatchConfig?.unrestrictedBuy);
    if (this.mode === 'tactical' && this.phase !== 'buy' && !unrestricted) {
      return { ok: false, reason: '購入フェーズ中のみ購入可能です' };
    }
    const opt = SHIELD_OPTIONS.find((s) => s.id === tier)!;
    const freeCredits = Boolean(
      this.customMatchConfig?.infiniteCredits && this.customMatchConfig?.allowCheats
    );
    const cost = unrestricted || freeCredits ? 0 : opt.cost;
    if (this.shield >= opt.shield) {
      return { ok: false, reason: '既に同等以上のシールドを装備しています' };
    }
    if (this.credits < cost) {
      audioEngine.playUiClick(false);
      return { ok: false, reason: 'クレジットが不足しています' };
    }

    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'player:buy', kind: 'shield', itemId: tier });
    }

    if (this.phase === 'buy' && !unrestricted) {
      if (this.roundPurchases.shield) {
        this.credits = Math.min(ECONOMY.maxCredits, this.credits + this.roundPurchases.shield.paid);
        this.roundPurchases.shield = {
          tier,
          paid: cost,
          prevShield: this.roundPurchases.shield.prevShield,
          prevMaxShield: this.roundPurchases.shield.prevMaxShield,
        };
      } else {
        this.roundPurchases.shield = {
          tier,
          paid: cost,
          prevShield: this.shield,
          prevMaxShield: this.maxShield,
        };
      }
    }

    this.credits -= cost;
    this.shield = opt.shield;
    this.maxShield = opt.shield;
    audioEngine.playBuySound();
    this.emitHud();
    return { ok: true };
  }

  public refundWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    if (this.phase !== 'buy') {
      audioEngine.playUiClick(false);
      return { ok: false, reason: '購入フェーズ終了後は売却できません' };
    }
    if (this.roundPurchases.primary && this.roundPurchases.primary.weaponId === weaponId) {
      const rec = this.roundPurchases.primary;
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + rec.paid);
      this.primaryWeapon = rec.prevWeapon;
      this.roundPurchases.primary = null;
      if (this.primaryWeapon) {
        this.ensureViewModel(this.primaryWeapon, AssetPriority.CRITICAL);
        this.equipSlot(1);
      } else {
        this.equipSlot(2);
      }
      audioEngine.playUiClick(true);
      this.emitHud();
      return { ok: true };
    }
    if (this.roundPurchases.secondary && this.roundPurchases.secondary.weaponId === weaponId) {
      const rec = this.roundPurchases.secondary;
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + rec.paid);
      this.secondaryWeapon = rec.prevWeapon || 'classic';
      this.roundPurchases.secondary = null;
      this.ensureViewModel(this.secondaryWeapon, AssetPriority.CRITICAL);
      if (this.activeSlot === 2) this.equipSlot(2);
      audioEngine.playUiClick(true);
      this.emitHud();
      return { ok: true };
    }
    return { ok: false, reason: 'このラウンドで購入した装備のみ売却可能です' };
  }

  public refundShield(): { ok: boolean; reason?: string } {
    if (this.phase !== 'buy') {
      audioEngine.playUiClick(false);
      return { ok: false, reason: '購入フェーズ終了後は売却できません' };
    }
    const rec = this.roundPurchases.shield;
    if (!rec) {
      return { ok: false, reason: 'このラウンドで購入したシールドがありません' };
    }
    this.credits = Math.min(ECONOMY.maxCredits, this.credits + rec.paid);
    this.shield = rec.prevShield;
    this.maxShield = rec.prevMaxShield;
    this.roundPurchases.shield = null;
    audioEngine.playUiClick(true);
    this.emitHud();
    return { ok: true };
  }

  public buyAbilityCharge(key: AbilityKey): { ok: boolean; reason?: string } {
    if (key === 'X') {
      return { ok: false, reason: 'アルティメットはキル・設置・解除でチャージされます' };
    }
    const unrestricted =
      this.mode === 'practice' ||
      this.mode === 'deathmatch' ||
      Boolean(this.customMatchConfig?.unrestrictedBuy) ||
      Boolean(this.customMatchConfig?.infiniteAbilities);
    if (this.mode === 'tactical' && this.phase !== 'buy' && !unrestricted) {
      return { ok: false, reason: '購入フェーズ中のみ購入可能です' };
    }
    const agentCfg = AGENTS[this.playerAgent];
    const abDef = agentCfg.abilities.find((a) => a.key === key);
    const abState = this.abilities.find((a) => a.key === key);
    if (!abDef || !abState) return { ok: false };
    if (abState.charges >= abState.maxCharges) {
      return { ok: false, reason: '既に最大チャージ数です' };
    }
    const cost = unrestricted ? 0 : getAbilityCreditCost(key, abDef.effect, abDef.creditCost);
    if (this.credits < cost) {
      audioEngine.playUiClick(false);
      return { ok: false, reason: 'クレジットが不足しています' };
    }
    this.credits -= cost;
    abState.charges += 1;
    // Reyna Q & E share the same max-2 soul-orb pool
    if (abDef.sharedPoolKey === 'QE') {
      const peerKey: AbilityKey = key === 'Q' ? 'E' : 'Q';
      const peerState = this.abilities.find((a) => a.key === peerKey);
      if (peerState) peerState.charges = abState.charges;
    }
    if (this.phase === 'buy' && !unrestricted) {
      const prev = this.roundPurchases.abilities[key] || { count: 0, totalCost: 0 };
      this.roundPurchases.abilities[key] = {
        count: prev.count + 1,
        totalCost: prev.totalCost + cost,
      };
    }
    audioEngine.playBuySound();
    this.emitHud();
    return { ok: true };
  }

  public refundAbilityCharge(key: AbilityKey): { ok: boolean; reason?: string } {
    if (this.phase !== 'buy') {
      audioEngine.playUiClick(false);
      return { ok: false, reason: '購入フェーズ終了後は売却できません' };
    }
    const rec = this.roundPurchases.abilities[key];
    const abState = this.abilities.find((a) => a.key === key);
    if (!rec || rec.count <= 0 || !abState || abState.charges <= 0) {
      return { ok: false, reason: 'このラウンドで購入したチャージがありません' };
    }
    const unitRefund = Math.round(rec.totalCost / rec.count);
    this.credits = Math.min(ECONOMY.maxCredits, this.credits + unitRefund);
    abState.charges = Math.max(0, abState.charges - 1);
    const abDef = AGENTS[this.playerAgent].abilities.find((a) => a.key === key);
    if (abDef?.sharedPoolKey === 'QE') {
      const peerKey: AbilityKey = key === 'Q' ? 'E' : 'Q';
      const peerState = this.abilities.find((a) => a.key === peerKey);
      if (peerState) peerState.charges = abState.charges;
    }
    rec.count -= 1;
    rec.totalCost = Math.max(0, rec.totalCost - unitRefund);
    if (rec.count <= 0) {
      delete this.roundPurchases.abilities[key];
    }
    audioEngine.playUiClick(true);
    this.emitHud();
    return { ok: true };
  }

  public requestWeapon(weaponId: WeaponId): { ok: boolean; reason?: string } {
    if (this.mode !== 'tactical' || this.phase !== 'buy') {
      return { ok: false, reason: '購入フェーズ中のみリクエスト可能です' };
    }
    const cfg = WEAPONS[weaponId];
    if (!cfg || cfg.cost <= 0) return { ok: false, reason: 'この武器はリクエストできません' };

    const myId = this.myClientId || 'player';
    const myName = this.isMultiplayer
      ? this.remotePlayersMeta.find((p) => p.id === this.myClientId)?.name || 'YOU'
      : 'YOU';
    this.weaponRequests = this.weaponRequests.filter((r) => r.requesterId !== myId);
    this.weaponRequests.unshift({
      requesterId: myId,
      requesterName: myName,
      requesterAgent: this.playerAgent,
      requesterCredits: this.credits,
      weaponId,
      cost: cfg.cost,
      createdAt: Date.now(),
    });
    this.allyRequestFulfillTimer = 1.15;
    audioEngine.playUiClick(true);
    this.sendChat(`[WEAPON REQUEST] ${cfg.name} (¤${cfg.cost}) をリクエストしました`, 'team');
    this.emitHud();
    return { ok: true };
  }

  public cancelWeaponRequest(): void {
    const myId = this.myClientId || 'player';
    this.weaponRequests = this.weaponRequests.filter((r) => r.requesterId !== myId);
    this.allyRequestFulfillTimer = 0;
    this.emitHud();
  }

  public buyWeaponForAlly(requesterId: string): { ok: boolean; reason?: string } {
    if (this.mode !== 'tactical' || this.phase !== 'buy') {
      return { ok: false, reason: '購入フェーズ中のみ購入可能です' };
    }
    const reqIdx = this.weaponRequests.findIndex((r) => r.requesterId === requesterId);
    if (reqIdx < 0) return { ok: false, reason: '該当するリクエストが見つかりません' };
    const req = this.weaponRequests[reqIdx];
    const cfg = WEAPONS[req.weaponId];
    if (!cfg) return { ok: false };
    if (this.credits < cfg.cost) {
      audioEngine.playUiClick(false);
      return { ok: false, reason: 'クレジットが不足しています' };
    }
    this.credits -= cfg.cost;
    this.weaponRequests.splice(reqIdx, 1);

    const ally = this.actors.find((a) => a.id === requesterId && a.team === this.playerTeam);
    if (ally) {
      ally.weaponId = req.weaponId;
      ally.model.setWeapon?.(req.weaponId);
    }
    audioEngine.playBuySound();
    this.sendChat(`${req.requesterName} に ${cfg.name} (¤${cfg.cost}) を購入しました！`, 'team');
    this.emitHud();
    return { ok: true };
  }

  private generateSoloAllyWeaponRequests() {
    this.weaponRequests = [];
    this.allyRequestFulfillTimer = 0;
    if (this.isMultiplayer || this.mode !== 'tactical' || this.roundNumber <= 1) return;
    if (this.credits < 2400) return;

    const brokeAllies = this.actors.filter(
      (b) =>
        b.team === this.playerTeam &&
        b.weaponId !== 'vandal' &&
        b.weaponId !== 'phantom' &&
        b.weaponId !== 'operator' &&
        b.credits < 2600
    );
    if (brokeAllies.length === 0) return;
    const candidate = brokeAllies[Math.floor(Math.random() * brokeAllies.length)];
    const desired: WeaponId =
      this.credits >= 5800
        ? Math.random() < 0.5
          ? 'vandal'
          : 'phantom'
        : this.credits >= 3600
        ? 'spectre'
        : 'sheriff';
    this.weaponRequests.push({
      requesterId: candidate.id,
      requesterName: candidate.name,
      requesterAgent: candidate.agentId,
      requesterCredits: candidate.credits,
      weaponId: desired,
      cost: WEAPONS[desired].cost,
      createdAt: Date.now(),
    });
  }

  private tryAutoFulfillPlayerWeaponRequest(dt: number) {
    if (this.isMultiplayer || this.mode !== 'tactical' || this.phase !== 'buy') return;
    if (this.allyRequestFulfillTimer <= 0) return;
    this.allyRequestFulfillTimer -= dt;
    if (this.allyRequestFulfillTimer > 0) return;

    const myId = this.myClientId || 'player';
    const reqIdx = this.weaponRequests.findIndex((r) => r.requesterId === myId);
    if (reqIdx < 0) return;
    const req = this.weaponRequests[reqIdx];
    const cfg = WEAPONS[req.weaponId];
    if (!cfg) return;

    const richAlly = this.actors
      .filter((b) => b.team === this.playerTeam && b.credits >= cfg.cost + 400)
      .sort((a, b) => b.credits - a.credits)[0];
    if (!richAlly) return;

    richAlly.credits -= cfg.cost;
    this.weaponRequests.splice(reqIdx, 1);

    if (cfg.slot === 1) {
      this.primaryWeapon = req.weaponId;
      this.ensureViewModel(req.weaponId, AssetPriority.CRITICAL);
      this.equipSlot(1);
    } else if (cfg.slot === 2) {
      this.secondaryWeapon = req.weaponId;
      this.ensureViewModel(req.weaponId, AssetPriority.CRITICAL);
      this.equipSlot(2);
    }
    this.magAmmo[req.weaponId] = cfg.magSize;
    this.reserveAmmo[req.weaponId] = cfg.reserveAmmo;
    this.isReloading = false;
    audioEngine.playBuySound();
    this.onChatCallback?.({
      id: `ally_buy_${Date.now()}`,
      senderName: richAlly.name,
      senderRole: 'player',
      senderTeam: richAlly.team,
      channel: 'team',
      text: `${cfg.name} を買っておいたぞ！`,
      timestamp: Date.now(),
    });
    this.emitHud();
  }

  public setupSoloMatch(
    mode: GameMode,
    agent: AgentId,
    team: TeamPreference,
    skipAgentSelect = false
  ) {
    const resolvedTeam: Team =
      team === 'random' ? (Math.random() < 0.5 ? 'attackers' : 'defenders') : team;
    this.mode = mode;
    this.playerAgent = agent;
    if (agent !== this.viewModelAgentId) {
      this.rebuildViewModels(agent);
    }
    this.playerAgentLocked = skipAgentSelect;
    this.playerTeam = resolvedTeam;
    this.roundNumber = 1;
    this.maxRoundsToWin = this.customMatchConfig
      ? this.customMatchConfig.maxRoundsToWin
      : this.soloMatchRules.maxRoundsToWin;
    this.deathmatchTarget = this.customMatchConfig ? this.customMatchConfig.deathmatchTarget : 20;
    this.attackersScore = 0;
    this.defendersScore = 0;
    this.attackersLossStreak = 0;
    this.defendersLossStreak = 0;
    this.credits =
      mode === 'deathmatch'
        ? 9000
        : this.customMatchConfig
        ? this.customMatchConfig.startCredits
        : ECONOMY.startCredits;
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerAssists = 0;
    this.deathmatchKills = 0;
    this.primaryWeapon = mode === 'deathmatch' ? 'vandal' : null;
    this.secondaryWeapon = 'classic';
    this.shield = mode === 'deathmatch' ? 50 : 0;
    this.maxShield = mode === 'deathmatch' ? 50 : 0;
    this.killFeed = [];
    this.weaponRequests = [];
    this.ultPoints = 0;
    this.ultMaxPoints = this.getAgentUltMax(agent);
    this.resetCareerMatchTracking();

    this.introHold = false;
    this.roomLoadingHold = false;
    this.clearActors();
    // During Agent Select, load bot 3D meshes at LOW priority so they never starve the player's selected agent preview
    this.createSoloBots(skipAgentSelect ? AssetPriority.HIGH : AssetPriority.LOW);
    this.ensureUniqueSoloAllyAgents(skipAgentSelect);

    if (skipAgentSelect) {
      this.startSoloRound();
    } else {
      this.lastTime = performance.now();
      this.phase = 'agentSelect';
      this.phaseTimer = 75;
      this.roundBanner = null;
      this.emitHud();
    }
  }

  private getAgentUltMax(agent: AgentId): number {
    if (agent === 'ito') return CUSTOM_ABILITY_CONFIG.ito.ultMaxPoints;
    if (agent === 'oishi') return CUSTOM_ABILITY_CONFIG.oishi.ultMaxPoints;
    if (agent === 'ube') return CUSTOM_ABILITY_CONFIG.ube.ultMaxPoints;
    return AGENTS[agent]?.ultPoints ?? 7;
  }

  private resetCareerMatchTracking() {
    this.matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.matchStartMs = Date.now();
    this.matchShotsFired = 0;
    this.matchShotsHit = 0;
    this.matchHeadshots = 0;
    this.matchDamageDealt = 0;
    this.matchFirstKills = 0;
    this.matchFirstDeaths = 0;
    this.matchSpikePlants = 0;
    this.matchSpikeDefuses = 0;
    this.matchHitZones = { head: 0, body: 0, leg: 0 };
    this.matchAbilityUsage = { C: 0, Q: 0, E: 0, X: 0 };
    this.matchWeaponKills = {};
    this.matchRoundResults = [];
    this.currentRoundPlayerDamage = 0;
    this.currentRoundPlayerDied = false;
    this.currentRoundSpikePlanted = false;
    this.currentRoundSpikeDefused = false;
    this.currentRoundEvents = [];
    this.hudRoundHistory = [];
    this.matchSaved = false;
  }

  private ensureUniqueSoloAllyAgents(lockBots = false) {
    const usedAllies = new Set<AgentId>([this.playerAgent]);
    for (const bot of this.actors) {
      if (bot.team === this.playerTeam) {
        if (usedAllies.has(bot.agentId)) {
          const next = AGENT_IDS.find((a) => !usedAllies.has(a)) || 'sova';
          usedAllies.add(next);
          bot.agentId = next;
          if (bot.isBot) bot.name = AGENTS[next]?.nameJa || bot.name;
          this.scene.remove(bot.model.root);
          disposeObject3D(bot.model.root);
          bot.model = buildAgentModel(bot.team, next, this.textures, {
            textureScope: 'match',
            priority: AssetPriority.HIGH,
            initialWeaponId: bot.weaponId,
            enemyHighlightConfig: this.buildEnemyHighlightConfig(),
            useTrainingBot: this.isTrainingBotModelEnabled(),
          });
          this.tintActorByPerspective(bot.model, bot.team);
          this.scene.add(bot.model.root);
        } else {
          usedAllies.add(bot.agentId);
          if (bot.isBot) bot.name = AGENTS[bot.agentId]?.nameJa || bot.name;
        }
        bot.agentLocked = lockBots;
      }
    }
  }

  private randomizeSoloBotAgentsAfterLock() {
    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    };

    const usedAllies = new Set<AgentId>([this.playerAgent]);
    const usedEnemies = new Set<AgentId>();
    const allyCandidates = shuffle(AGENT_IDS.filter((id) => !usedAllies.has(id)));
    const enemyCandidates = shuffle(AGENT_IDS.slice());
    let allyCursor = 0;
    let enemyCursor = 0;

    for (const bot of this.actors) {
      if (!bot.isBot) continue;
      let nextAgent: AgentId = bot.agentId;
      if (bot.team === this.playerTeam) {
        while (allyCursor < allyCandidates.length && usedAllies.has(allyCandidates[allyCursor])) {
          allyCursor++;
        }
        nextAgent =
          allyCandidates[allyCursor++] ||
          AGENT_IDS.find((id) => !usedAllies.has(id)) ||
          'sova';
        usedAllies.add(nextAgent);
      } else {
        while (enemyCursor < enemyCandidates.length && usedEnemies.has(enemyCandidates[enemyCursor])) {
          enemyCursor++;
        }
        nextAgent =
          enemyCandidates[enemyCursor++] ||
          AGENT_IDS.find((id) => !usedEnemies.has(id)) ||
          'reyna';
        usedEnemies.add(nextAgent);
      }

      if (bot.agentId !== nextAgent) {
        bot.agentId = nextAgent;
        this.scene.remove(bot.model.root);
        disposeObject3D(bot.model.root);
        bot.model = buildAgentModel(bot.team, nextAgent, this.textures, {
          textureScope: 'match',
          priority: AssetPriority.HIGH,
          initialWeaponId: bot.weaponId,
          enemyHighlightConfig: this.buildEnemyHighlightConfig(),
          useTrainingBot: this.isTrainingBotModelEnabled(),
        });
        this.tintActorByPerspective(bot.model, bot.team);
        this.scene.add(bot.model.root);
      }
      bot.name = AGENTS[bot.agentId]?.nameJa || bot.name;
      bot.agentLocked = true;
    }
  }

  private clearActors() {
    this.actors.forEach((b) => {
      this.scene?.remove(b.model.root);
      disposeObject3D(b.model.root);
    });
    this.actors = [];
  }

  private createSoloBots(botPriority: AssetPriority = AssetPriority.HIGH) {
    const allyPool: AgentId[] = ['sova', 'sage', 'omen', 'clove', 'fade', 'killjoy'];
    const enemyPool: AgentId[] = ['reyna', 'phoenix', 'omen', 'viper', 'raze', 'cypher', 'chamber', 'jett', 'sova'];
    const enemyTeam: Team = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';

    // Authentic VALORANT 5v5 default for tactical mode (4 ally bots + player vs 5 enemy bots)
    let allyCount = this.mode === 'tactical' ? 4 : 0;
    let enemyCount = this.mode === 'deathmatch' ? 7 : 5;

    if (this.customMatchConfig) {
      const totalBots = Math.max(0, Math.min(9, this.customMatchConfig.botCount));
      if (this.mode === 'tactical') {
        const maxAllies = Math.max(0, Math.min(4, this.customMatchConfig.teamSize - 1));
        const maxEnemies = Math.max(1, Math.min(5, this.customMatchConfig.teamSize));
        allyCount = Math.min(maxAllies, Math.floor(totalBots / 2));
        enemyCount = Math.min(maxEnemies, totalBots - allyCount);
      } else {
        allyCount = 0;
        enemyCount = totalBots;
      }
    }

    const hlCfg = this.buildEnemyHighlightConfig();
    const usedAllyAgents = new Set<AgentId>([this.playerAgent]);
    for (let idx = 0; idx < allyCount; idx++) {
      const ag =
        allyPool.find((candidate) => !usedAllyAgents.has(candidate)) ||
        AGENT_IDS.find((candidate) => !usedAllyAgents.has(candidate)) ||
        'sova';
      usedAllyAgents.add(ag);
      const name = AGENTS[ag]?.nameJa || 'エージェント';
      const model = buildAgentModel(this.playerTeam, ag, this.textures, {
        textureScope: 'match',
        priority: botPriority,
        enemyHighlightConfig: hlCfg,
        useTrainingBot: this.isTrainingBotModelEnabled(),
      });
      this.tintActorByPerspective(model, this.playerTeam);
      this.scene.add(model.root);
      const entity = this.makeActorEntity(`ally_${idx}`, name, this.playerTeam, ag, true, model);
      // Do NOT pre-lock bots before the player locks in during Character Select
      entity.agentLocked = false;
      this.actors.push(entity);
    }

    for (let idx = 0; idx < enemyCount; idx++) {
      const ag = enemyPool[idx % enemyPool.length];
      const name = AGENTS[ag]?.nameJa || 'エージェント';
      const model = buildAgentModel(enemyTeam, ag, this.textures, {
        textureScope: 'match',
        priority: botPriority,
        enemyHighlightConfig: hlCfg,
        useTrainingBot: this.isTrainingBotModelEnabled(),
      });
      this.tintActorByPerspective(model, enemyTeam);
      this.scene.add(model.root);
      const enemyEntity = this.makeActorEntity(`enemy_${idx}`, name, enemyTeam, ag, true, model);
      enemyEntity.agentLocked = false;
      this.actors.push(enemyEntity);
    }
  }

  private makeActorEntity(
    id: string,
    name: string,
    team: Team,
    agentId: AgentId,
    isBot: boolean,
    model: AgentModelBundle
  ): ActorEntity {
    return {
      id,
      name,
      team,
      agentId,
      isBot,
      alive: true,
      hp: 100,
      maxHp: 100,
      shield: 0,
      pos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      yaw: 0,
      targetYaw: 0,
      pitch: 0,
      crouching: false,
      weaponId: 'classic',
      kills: 0,
      deaths: 0,
      assists: 0,
      credits: ECONOMY.startCredits,
      model,
      waypointTarget: null,
      lastWaypointId: null,
      navLastCheckPos: new THREE.Vector3(),
      navCheckTimer: 0,
      navStuckCount: 0,
      blockedWaypoints: new Map(),
      steerAvoidYaw: 0,
      steerAvoidTimer: 0,
      fireCooldown: 0,
      burstShotsLeft: 0,
      burstPause: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1 + Math.random(),
      reactionTimer: 0.65,
      alertTimer: 0,
      duelShotsFired: 0,
      idleOffset: Math.random() * 12,
      blindTimer: 0,
      reconTimer: 0,
      spottedByPlayer: false,
      walkPhase: Math.random() * Math.PI * 2,
      respawnTimer: 0,
      plantingProgress: 0,
      defusingProgress: 0,
      agentLocked: !isBot,
      botRole: 'entry',
      combatStyle: 'strafe',
      assignedSiteIdx: 0,
      laneBias: 0,
      speedMult: 1.0,
      startDelayTimer: 0,
      holdTimer: 0,
      scanBaseYaw: 0,
      scanPhase: Math.random() * Math.PI * 2,
      wpOffsetX: 0,
      wpOffsetZ: 0,
      tacticalState: BotTacticalState.BUY_PHASE,
      isWalking: false,
      velX: 0,
      velZ: 0,
      isStoppingForShot: false,
      utility: { smoke: 1, flash: 1, recon: 0, delay: 0 },
      utilityCooldown: 0,
      survivedLastRound: false,
      lastDefuseSoundSec: -999,
      tacticalGoalPos: null,
      tacticalLookPos: null,
    };
  }

  private disposeObj(obj: THREE.Object3D) {
    this.scene?.remove(obj);
    disposeObject3D(obj);
  }

  private releaseTracerMesh(mesh: THREE.Mesh) {
    mesh.visible = false;
    if (this.tracerPool.length < this.maxActiveTracers + 16) {
      this.tracerPool.push(mesh);
    } else {
      this.scene?.remove(mesh);
      (mesh.material as THREE.Material).dispose();
    }
  }

  private releaseImpactMesh(mesh: THREE.Mesh) {
    mesh.visible = false;
    if (this.impactPool.length < this.maxActiveImpacts + 16) {
      this.impactPool.push(mesh);
    } else {
      this.scene?.remove(mesh);
      (mesh.material as THREE.Material).dispose();
    }
  }

  private clearDynamicRoundEffects() {
    this.tracers.forEach((t) => this.releaseTracerMesh(t.mesh));
    this.tracers = [];
    this.impacts.forEach((i) => this.releaseImpactMesh(i.mesh));
    this.impacts = [];
    this.smokes.forEach((s) => {
      this.disposeObj(s.mesh);
      if (s.innerMesh) this.disposeObj(s.innerMesh);
    });
    this.smokes = [];
    this.projectiles.forEach((p) => this.disposeObj(p.mesh));
    this.projectiles = [];
    this.slowFields.forEach((f) => this.disposeObj(f.mesh));
    this.slowFields = [];
    this.dotPools.forEach((d) => this.disposeObj(d.mesh));
    this.dotPools = [];
    this.turrets.forEach((t) => this.disposeObj(t.mesh));
    this.turrets = [];
    this.seekers.forEach((s) => this.disposeObj(s.mesh));
    this.seekers = [];
    this.curtainWalls.forEach((w) => this.disposeObj(w.mesh));
    this.curtainWalls = [];
    this.levitateTimers.clear();
    this.playerLevitateTimer = 0;
    this.harborCoveSmokeId = null;
    this.harborCoveShieldActive = false;
    this.sprintTimer = 0;
    this.healMaxCap = 100;
    this.teleporterCooldown = 0;
    this.activeRope = null;
    this.ropeCooldown = 0;
    this.signatureKillProgress = 0;
    this.reynaSoulOrbTimer = 0;
    this.isoDoubleTapShield = false;
    this.playerInvulnTimer = 0;
    this.playerAbilityImmuneTimer = 0;
    this.playerStunTimer = 0;
    this.playerSuppressTimer = 0;
    this.playerHinderTimer = 0;
    this.playerVulnerableTimer = 0;
    this.playerDisarmPrimaryTimer = 0;
    this.playerNearsightTimer = 0;
    this.playerDeafenTimer = 0;
    this.playerDetainTimer = 0;
    this.playerDecayTimer = 0;
    this.playerDecayAmount = 0;
    this.viperFuel = 100;
    this.isoDuelTimer = 0;
    this.isoDuelSavedPlayerPos = null;
    this.isoDuelTargetBotId = null;
    this.isoDuelSavedBotPos = null;
    if (this.isoDuelArenaMesh) {
      this.disposeObj(this.isoDuelArenaMesh);
      this.isoDuelArenaMesh = null;
    }
    this.deployables.forEach((d) => this.disposeObj(d.mesh));
    this.deployables = [];
    this.cloveReviveTimer = 0;
    this.kayoCommandTimer = 0;
    this.kayoPulseAccum = 0;
    this.miksHarmonizeTimer = 0;
    this.hushTelekinesisCd = 0;
    if (this.phoenixReturnAnchor) {
      this.disposeObj(this.phoenixReturnAnchor.mesh);
      this.phoenixReturnAnchor = null;
    }
    this.anchorBeacons.forEach((b) => this.disposeObj(b.mesh));
    this.anchorBeacons.clear();
    this.gekkoOrbs.forEach((o) => this.disposeObj(o.mesh));
    this.gekkoOrbs = [];
    this.armedAbility = null;
    this.phoenixResidualHealTimer = 0;
    this.jettTailwindWindowTimer = 0;
    this.jettKnivesRemaining = 0;
    this.jettKnivesEquipped = false;
    this.razeRocketTimer = 0;
    this.razeRocketEquipped = false;
    this.reynaSoulOrbs.forEach((o) => this.disposeObj(o.mesh));
    this.reynaSoulOrbs = [];
    if (this.reynaDevourTether) {
      this.disposeObj(this.reynaDevourTether.mesh);
      this.reynaDevourTether = null;
    }
    this.reynaOverhealDecayDelay = 0;
    this.reynaDismissTimer = 0;
    this.reynaEmpressTimer = 0;
    this.reynaLeerEyes.forEach((e) => this.disposeObj(e.mesh));
    this.reynaLeerEyes = [];
    if (this.yoruGatecrashOrb) {
      this.disposeObj(this.yoruGatecrashOrb.mesh);
      this.yoruGatecrashOrb = null;
    }
    this.yoruDriftTimer = 0;
    this.neonBattery = 100;
    this.neonHighGearActive = false;
    this.neonSlideCharges = 1;
    this.neonSlideKillProgress = 0;
    this.neonSlideTimer = 0;
    this.neonOverdriveTimer = 0;
    this.neonOverdriveBeamCooldown = 0;
    this.isoFocusTimer = 0;
    this.isoFlowTimer = 0;
    this.isoEnergyOrbs.forEach((o) => this.disposeObj(o.mesh));
    this.isoEnergyOrbs = [];
    this.waylaySecondDashPending = null;
    this.waylaySpeedBoostTimer = 0;
    this.hushFlowHover = null;
    this.hushFlowLeapTimer = 0;
    if (this.hushStandbyOrbs.Q) {
      this.disposeObj(this.hushStandbyOrbs.Q.mesh);
      delete this.hushStandbyOrbs.Q;
    }
    if (this.hushStandbyOrbs.E) {
      this.disposeObj(this.hushStandbyOrbs.E.mesh);
      delete this.hushStandbyOrbs.E;
    }
    this.delayedExplosions.forEach((ex) => {
      if (ex.ringMesh) this.disposeObj(ex.ringMesh);
    });
    this.delayedExplosions = [];
    this.hushTelekinesisTargetLabel = null;
    this.initiatorChargeState = null;
    this.sovaBoltBounces = 0;
    this.sovaFuryTimer = 0;
    this.sovaFuryShotsLeft = 0;
    this.sovaFuryShotCd = 0;
    this.skyeRegrowthPool = INITIATOR_CONSTANTS.skye.regrowthMaxPool;
    this.skyeRegrowthActive = false;
    this.initiatorIntelAlert = null;
    this.kayoDownedTimer = 0;
    this.kayoReviveProgress = 0;
    this.gekkoOrbPickupProgress = 0;
    this.gekkoThrashRecoveredThisRound = false;
    this.fadeTrailTimers.clear();
    if (this.controlledDrone) {
      this.disposeObj(this.controlledDrone.mesh);
      this.controlledDrone = null;
    }
    this.tejoMapState = null;
    this.initiatorBeacons.forEach((b) => this.disposeObj(b.mesh));
    this.initiatorBeacons = [];

    // Reset Controller dynamic states
    this.mouseDownRight = false;
    this.controllerIntelAlert = null;
    this.brimstoneStimTimer = 0;
    this.omenShroudCastTimer = 0;
    this.omenShroudTargetPos = null;
    if (this.omenShadowState) {
      this.disposeObj(this.omenShadowState.mesh);
      this.omenShadowState = null;
    }
    if (this.smoke3dPlacementState) {
      this.disposeObj(this.smoke3dPlacementState.markerMesh);
      this.smoke3dPlacementState = null;
    }
    if (this.controllerMarkerMesh) {
      this.disposeObj(this.controllerMarkerMesh);
      this.controllerMarkerMesh = null;
    }
    if (this.viperOrbState) {
      this.disposeObj(this.viperOrbState.mesh);
      this.viperOrbState = null;
    }
    if (this.viperWallState) {
      this.viperWallState.wallMeshes.forEach((wm) => this.disposeObj(wm));
      this.disposeObj(this.viperWallState.emitterMesh);
      this.viperWallState = null;
    }
    if (this.viperPitState) {
      this.disposeObj(this.viperPitState.ringMesh);
      this.viperPitState = null;
    }
    this.astraAstralForm = false;
    this.astraDivideMode = false;
    this.astraDivideStart = null;
    this.astraPlacedStars.forEach((st) => this.disposeObj(st.mesh));
    this.astraPlacedStars = [];
    if (this.playerAgent === 'astra') {
      const eSt = this.abilities.find((a) => a.key === 'E');
      this.astraStarsRemaining = Math.max(1, eSt?.charges ?? 1);
    }
    this.clovePickMeUpWindowTimer = 0;
    this.cloveOverhealTimer = 0;
    this.cloveDeadUltGraceTimer = 0;
    this.cloveGhostTimer = 0;
    this.cloveDeadSmokeUsed = false;
    this.miksHarmonizeSharedAllyId = null;
    this.miksHarmonizeSharedAllyName = null;
    this.playerBassQuakeSlowTimer = 0;
    this.controllerMapState = null;
    this.controllerBeacons.forEach((cb) => this.disposeObj(cb.mesh));
    this.controllerBeacons = [];

    // Cleanup Sentinel round state & deployables
    this.disposeSageWallPreview();
    this.sageActiveWalls.forEach((w) => {
      this.disposeObj(w.mesh);
      if (this.map) {
        const rIdx = this.map.raycastMeshes.indexOf(w.mesh as THREE.Mesh);
        if (rIdx >= 0) this.map.raycastMeshes.splice(rIdx, 1);
      }
    });
    this.sageActiveWalls = [];
    this.sageHealOverTimeTimer = 0;
    this.sageHealOverTimeRate = 0;
    this.sageResurrectChannel = null;
    if (this.cypherSpycamState) {
      this.disposeObj(this.cypherSpycamState.mesh);
      this.cypherSpycamState = null;
    }
    this.cypherTaggedEnemies = [];
    this.playerCypherDartTagged = false;
    this.playerCypherDartRemoveProgress = 0;
    this.cypherNeuralTheftPulseTimer = 0;
    this.cypherNeuralTheftPulsesLeft = 0;
    if (this.killjoyTurretState) {
      this.disposeObj(this.killjoyTurretState.mesh);
      this.killjoyTurretState = null;
    }
    if (this.killjoyAlarmbotState) {
      this.disposeObj(this.killjoyAlarmbotState.mesh);
      this.killjoyAlarmbotState = null;
    }
    if (this.killjoyLockdownState) {
      this.disposeObj(this.killjoyLockdownState.mesh);
      this.killjoyLockdownState = null;
    }
    this.chamberWeaponEquipped = null;
    this.chamberTourDeForceBullets = 0;
    this.chamberFireCooldown = 0;
    if (this.chamberTrademarkState) {
      this.disposeObj(this.chamberTrademarkState.mesh);
      this.chamberTrademarkState = null;
    }
    if (this.chamberRendezvousAnchor) {
      this.disposeObj(this.chamberRendezvousAnchor.mesh);
      this.chamberRendezvousAnchor = null;
    }
    this.deadlockGravNetTrapped = false;
    this.deadlockGravNetRemoveProgress = 0;
    this.deadlockSonicSensors.forEach((s) => this.disposeObj(s.mesh));
    this.deadlockSonicSensors = [];
    this.deadlockBarrierMeshes.forEach((b) => this.disposeObj(b.mesh));
    this.deadlockBarrierMeshes = [];
    if (this.deadlockCocoonState) {
      this.disposeObj(this.deadlockCocoonState.mesh);
      this.deadlockCocoonState = null;
    }
    if (this.vyseArcRoseState) {
      this.disposeObj(this.vyseArcRoseState.mesh);
      this.vyseArcRoseState = null;
    }
    this.vyseShearTraps.forEach((t) => this.disposeObj(t.mesh));
    this.vyseShearTraps = [];
    this.vyseSteelGardenTimer = 0;
    this.vetoCrosscutVortices.forEach((v) => this.disposeObj(v.mesh));
    this.vetoCrosscutVortices = [];
    this.vetoChokeholdTraps.forEach((t) => this.disposeObj(t.mesh));
    this.vetoChokeholdTraps = [];
    if (this.vetoInterceptorState) {
      this.disposeObj(this.vetoInterceptorState.mesh);
      this.vetoInterceptorState = null;
    }
    this.vetoEvolutionActive = false;
    this.vetoLastCombatTimer = 0;
    this.sentinelRemoteDeployables.forEach((d) => this.disposeObj(d.mesh));
    this.sentinelRemoteDeployables = [];

    if (this.reconWaveMesh) {
      this.disposeObj(this.reconWaveMesh);
      this.reconWaveMesh = null;
    }
    this.ballisticFx?.clearRound();
    this.deathMarkers?.clearAll();
    this.clearPracticePeekCovers();
    this.customAbilities?.clear();
    this.clearAllPingMeshes();
    if (this.map) {
      for (let i = this.map.staticColliders.length - 1; i >= 0; i--) {
        if (this.map.staticColliders[i].isDynamicWall) {
          const col = this.map.staticColliders[i];
          if (col.mesh) {
            this.disposeObj(col.mesh);
            const idx = this.map.raycastMeshes.indexOf(col.mesh);
            if (idx >= 0) this.map.raycastMeshes.splice(idx, 1);
          }
          this.map.staticColliders.splice(i, 1);
        }
      }
    }
  }

  private startSoloRound() {
    if (this.playerAgent !== this.viewModelAgentId) {
      this.rebuildViewModels(this.playerAgent);
    }
    const halftimeAfter = this.getEffectiveHalftimeRounds();
    let isHalftime = false;
    if (this.mode === 'tactical' && this.roundNumber === halftimeAfter + 1) {
      isHalftime = true;
      const prevAtt = this.attackersScore;
      this.attackersScore = this.defendersScore;
      this.defendersScore = prevAtt;
      this.attackersLossStreak = 0;
      this.defendersLossStreak = 0;
      this.playerTeam = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
      this.credits = ECONOMY.startCredits;
      this.primaryWeapon = null;
      this.secondaryWeapon = 'classic';
      this.shield = 0;
      this.maxShield = 0;
      this.actors.forEach((b) => {
        b.team = b.team === 'attackers' ? 'defenders' : 'attackers';
        b.credits = ECONOMY.startCredits;
        b.weaponId = 'classic';
        b.shield = 0;
        this.tintActorByPerspective(b.model, b.team);
      });
    }

    const otEnabled = this.isOvertimeWinByTwoEnabled();
    const otThreshold = Math.max(1, this.maxRoundsToWin - 1);
    const isOvertimeWinByTwo =
      this.mode === 'tactical' &&
      otEnabled &&
      this.attackersScore >= otThreshold &&
      this.defendersScore >= otThreshold;

    if (isOvertimeWinByTwo && !isHalftime) {
      const prevAtt = this.attackersScore;
      this.attackersScore = this.defendersScore;
      this.defendersScore = prevAtt;
      this.playerTeam = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
      this.credits = this.customMatchConfig?.infiniteCredits
        ? ECONOMY.maxCredits
        : ECONOMY.suddenDeathCredits;
      this.primaryWeapon = null;
      this.secondaryWeapon = 'classic';
      this.shield = 0;
      this.maxShield = 0;
      this.actors.forEach((b) => {
        b.team = b.team === 'attackers' ? 'defenders' : 'attackers';
        b.credits = ECONOMY.suddenDeathCredits;
        b.weaponId = 'classic';
        b.shield = 0;
        this.tintActorByPerspective(b.model, b.team);
      });
    }

    const isSuddenDeath =
      this.mode === 'tactical' &&
      !otEnabled &&
      this.attackersScore === this.maxRoundsToWin - 1 &&
      this.defendersScore === this.maxRoundsToWin - 1;

    if (isSuddenDeath) {
      this.credits = Math.min(ECONOMY.maxCredits, Math.max(ECONOMY.suddenDeathCredits, this.credits));
      this.actors.forEach((b) => {
        b.credits = Math.min(ECONOMY.maxCredits, Math.max(ECONOMY.suddenDeathCredits, b.credits));
      });
    }

    if (this.customMatchConfig?.infiniteCredits && this.customMatchConfig?.allowCheats) {
      this.credits = ECONOMY.maxCredits;
    }

    this.resetLocalLoadoutForRound(this.roundNumber === 1 || isHalftime);

    if (this.mode === 'deathmatch') {
      this.phase = 'combat';
      this.phaseTimer = 300;
      this.setBarriersVisible(false);
    } else {
      this.phase = 'buy';
      this.phaseTimer = this.customMatchConfig
        ? this.customMatchConfig.buyTimeSec
        : this.soloMatchRules.buyTimeSec;
      this.setBarriersVisible(true);
      const isMatchPointRound =
        this.attackersScore === this.maxRoundsToWin - 1 ||
        this.defendersScore === this.maxRoundsToWin - 1;
      const buyBadge = isHalftime
        ? 'SIDE SWAP'
        : isOvertimeWinByTwo
        ? 'OVERTIME'
        : isMatchPointRound
        ? 'MATCH POINT'
        : 'BUY PHASE';
      const sideJa = this.playerTeam === 'attackers' ? '攻撃側 (ATTACKERS)' : '防衛側 (DEFENDERS)';
      this.roundBanner = {
        eventId: this.bannerEventSeq++,
        title:
          isHalftime
            ? 'SIDE SWAP'
            : isOvertimeWinByTwo
            ? 'OVERTIME'
            : isMatchPointRound
            ? 'MATCH POINT'
            : `ROUND ${this.roundNumber}`,
        subtitle: `${sideJa} — [B] 装備購入 / [F] 準備完了`,
        badge: buyBadge,
        tone: this.playerTeam,
      };
      this.roundBannerTimer = 2.6;
    }

    this.playerAlive = true;
    this.hp = 100;
    this.playerVel.set(0, 0, 0);
    this.dashTimer = 0;
    this.overclockTimer = 0;
    this.healRemaining = 0;
    this.reconActiveTimer = 0;
    this.roundKillStreak = 0;
    this.firstBloodTakenThisRound = false;
    this.playerEnteredClutchThisRound = false;
    this.currentRoundPlayerDamage = 0;
    this.currentRoundPlayerDied = false;
    this.currentRoundSpikePlanted = false;
    this.currentRoundSpikeDefused = false;
    this.currentRoundEvents = [];
    this.recentDamageByVictim.clear();
    this.damageIndicators = [];
    this.clearDroppedWeapons();
    if (this.replayActive) this.exitReplay();
    this.combatReport.clear();
    this.inspectTimer = 0;
    this.isAds = false;
    this.damageFlash = 0;
    this.clearPlayerBlindFlash();
    this.healFlash = 0;
    this.inSmokeIntensity = 0;
    this.dashSpeedEffect = 0;
    this.roundPurchases = { primary: null, secondary: null, shield: null, abilities: {} };
    this.actionProgress = 0;
    this.actionLabel = null;
    this.spectateTargetId = null;

    this.replayRecorder.startRound(
      this.roundNumber,
      this.actors.map((a) => ({
        id: a.id,
        name: a.name,
        team: a.team,
        agentId: a.agentId,
        isBot: a.isBot,
      }))
    );

    const attSpawns = this.map.attackerSpawns;
    const defSpawns = this.map.defenderSpawns;
    const occupiedSpawns: Array<{ x: number; y: number; z: number }> = [];

    if (this.mode === 'deathmatch') {
      const safe = this.resolveSafeArenaSpawn(this.map.deathmatchSpawns[0], occupiedSpawns, 1.8);
      this.playerPos.copy(safe);
      this.playerYaw = 0;
      this.playerPitch = 0;
    } else if (this.playerTeam === 'attackers') {
      const safe = this.resolveSafeArenaSpawn(attSpawns[Math.min(1, attSpawns.length - 1)], occupiedSpawns, 1.6);
      this.playerPos.copy(safe);
      const defRef = defSpawns[0] || new THREE.Vector3(0, 0, 0);
      this.playerYaw = this.driveArena
        ? Math.atan2(-(defRef.x - safe.x), -(defRef.z - safe.z))
        : 0;
      this.playerPitch = 0;
    } else {
      const safe = this.resolveSafeArenaSpawn(defSpawns[Math.min(1, defSpawns.length - 1)], occupiedSpawns, 1.6);
      this.playerPos.copy(safe);
      const atkRef = attSpawns[0] || new THREE.Vector3(0, 0, 0);
      this.playerYaw = this.driveArena
        ? Math.atan2(-(atkRef.x - safe.x), -(atkRef.z - safe.z))
        : Math.PI;
      this.playerPitch = 0;
    }
    occupiedSpawns.push({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z });
    this.lastSafePlayerPos.copy(this.playerPos);
    this.hasLastSafePlayerPos = true;

    this.spikeState = 'carried';
    this.spikeSite = null;
    this.spikeFuseRemaining = 45;
    this.spikeHalfDefused = false;
    this.spikeMesh.visible = false;
    if (this.mode === 'tactical') {
      this.spikeCarrierId =
        this.playerTeam === 'attackers'
          ? 'player'
          : this.actors.find((b) => b.team === 'attackers')?.id || null;
    } else {
      this.spikeCarrierId = null;
    }

    // Reset spatial sound memory & per-team tactical blackboards for the new round
    const roundNowSec = performance.now() * 0.001;
    this.botSoundSystem.clear();
    this.teamBlackboards = {
      attackers: createInitialTeamBlackboard(Math.max(1, this.map.sites.length), roundNowSec),
      defenders: createInitialTeamBlackboard(Math.max(1, this.map.sites.length), roundNowSec),
    };

    // Assign tactical roles BEFORE economy purchase so Entry/Anchor/Lurker buy appropriately
    this.assignUniqueBotPersonalitiesForRound();

    // Evaluate team-wide VALORANT buy policies (Pistol / Full Buy / Force Buy / Eco Save)
    const attackerCredits: number[] = this.actors
      .filter((b) => b.team === 'attackers')
      .map((b) => b.credits);
    const defenderCredits: number[] = this.actors
      .filter((b) => b.team === 'defenders')
      .map((b) => b.credits);
    if (this.playerTeam === 'attackers') attackerCredits.push(this.credits);
    else defenderCredits.push(this.credits);

    const attackerEco = BotEconomyManager.evaluateTeamBuyPolicy({
      team: 'attackers',
      roundNumber: this.roundNumber,
      isHalftime,
      isOvertime: isOvertimeWinByTwo,
      isSuddenDeath,
      ownScore: this.attackersScore,
      opponentScore: this.defendersScore,
      maxRoundsToWin: this.maxRoundsToWin,
      lossStreak: this.attackersLossStreak,
      memberCredits: attackerCredits,
    });
    const defenderEco = BotEconomyManager.evaluateTeamBuyPolicy({
      team: 'defenders',
      roundNumber: this.roundNumber,
      isHalftime,
      isOvertime: isOvertimeWinByTwo,
      isSuddenDeath,
      ownScore: this.defendersScore,
      opponentScore: this.attackersScore,
      maxRoundsToWin: this.maxRoundsToWin,
      lossStreak: this.defendersLossStreak,
      memberCredits: defenderCredits,
    });

    let attIdx = 0;
    let defIdx = 0;
    this.actors.forEach((bot, idx) => {
      bot.alive = true;
      bot.hp = 100;
      bot.blindTimer = 0;
      bot.reconTimer = 0;
      bot.stunTimer = 0;
      bot.suppressTimer = 0;
      bot.vulnerableTimer = 0;
      bot.nearsightTimer = 0;
      bot.deafenTimer = 0;
      bot.detainTimer = 0;
      bot.decayTimer = 0;
      bot.decayAmount = 0;
      bot.dashTimer = 0;
      bot.dashVelX = 0;
      bot.dashVelZ = 0;
      bot.spottedByPlayer = false;
      bot.model.reconShell.visible = false;
      bot.model.root.visible = true;
      bot.plantingProgress = 0;
      bot.defusingProgress = 0;
      bot.waypointTarget = null;
      bot.lastWaypointId = null;
      bot.crouching = false;
      bot.holdTimer = 0;
      bot.alertTimer = 0;
      bot.duelShotsFired = 0;
      bot.blockedWaypoints.clear();
      bot.tacticalState =
        this.mode === 'deathmatch' ? BotTacticalState.DEATHMATCH_ROAM : BotTacticalState.BUY_PHASE;
      bot.isWalking = false;
      bot.velX = 0;
      bot.velZ = 0;
      bot.isStoppingForShot = false;
      bot.utilityCooldown = 0;
      bot.lastDefuseSoundSec = -999;
      bot.tacticalGoalPos = null;
      bot.tacticalLookPos = null;
      // Golden-angle phase desync per bot on round start so squads never stride in unison
      bot.walkPhase = (idx * 2.39996 + Math.random() * 1.4) % (Math.PI * 2);
      bot.idleOffset = idx * 1.37 + Math.random() * 2.0;

      if (this.mode === 'deathmatch') {
        const sp = this.map.deathmatchSpawns[(idx + 1) % this.map.deathmatchSpawns.length];
        const safe = this.resolveSafeArenaSpawn(sp, occupiedSpawns, 1.8);
        bot.pos.copy(safe);
        occupiedSpawns.push({ x: safe.x, y: safe.y, z: safe.z });
        const dmPool: WeaponId[] = ['vandal', 'phantom', 'guardian', 'sheriff', 'operator', 'bulldog'];
        bot.weaponId = dmPool[idx % dmPool.length];
        bot.shield = 25;
        bot.yaw = Math.random() * Math.PI * 2;
      } else {
        if (bot.team === 'attackers') {
          const s =
            attSpawns[
              attIdx === 1 && this.playerTeam === 'attackers' ? 0 : attIdx % attSpawns.length
            ];
          attIdx++;
          const safe = this.resolveSafeArenaSpawn(s, occupiedSpawns, 1.6);
          bot.pos.copy(safe);
          occupiedSpawns.push({ x: safe.x, y: safe.y, z: safe.z });
          bot.yaw = (Math.random() - 0.5) * 0.45;
        } else {
          const s =
            defSpawns[
              defIdx === 1 && this.playerTeam === 'defenders' ? 2 % defSpawns.length : defIdx % defSpawns.length
            ];
          defIdx++;
          const safe = this.resolveSafeArenaSpawn(s, occupiedSpawns, 1.6);
          bot.pos.copy(safe);
          occupiedSpawns.push({ x: safe.x, y: safe.y, z: safe.z });
          bot.yaw = Math.PI + (Math.random() - 0.5) * 0.45;
        }

        const teamEco = bot.team === 'attackers' ? attackerEco : defenderEco;
        const isPistol = this.roundNumber === 1 || isHalftime;
        const buyResult = BotEconomyManager.decideBotPurchase(
          {
            agentId: bot.agentId,
            botRole: bot.botRole,
            credits: bot.credits,
            currentWeaponId: bot.weaponId,
            currentShield: bot.shield,
            survivedLastRound: bot.survivedLastRound && !isPistol && !isOvertimeWinByTwo,
            isPistolRound: isPistol,
          },
          teamEco.policy,
          teamEco.minSaveTarget
        );
        bot.weaponId = buyResult.weaponId;
        bot.shield = buyResult.shield;
        bot.credits = buyResult.remainingCredits;
        bot.utility = buyResult.utility;
      }
      bot.targetPos.copy(bot.pos);
      bot.targetYaw = bot.yaw;
      bot.scanBaseYaw = bot.yaw;
      bot.flinchTimer = 0;
      bot.deathAnimTimer = 0;
      bot.model.root.position.copy(bot.pos);
      bot.model.root.rotation.set(0, bot.yaw, 0);
      bot.model.setWeapon?.(bot.weaponId);
      bot.model.updateLocomotion?.({
        walkPhase: bot.walkPhase,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: bot.idleOffset,
        dt: 0.016,
        isDead: false,
        weaponCategory: getWeaponAnimCategory(bot.weaponId),
      });
    });

    this.generateSoloAllyWeaponRequests();

    const tieScore = this.maxRoundsToWin - 1;
    this.roundBanner =
      this.mode === 'deathmatch'
        ? { title: 'DEATHMATCH', subtitle: `${this.deathmatchTarget}キル先取で勝利 — [B] 武器変更自由`, tone: 'neutral' }
        : isSuddenDeath
        ? {
            title: 'OVERTIME — 最終決戦',
            subtitle: `${tieScore}-${tieScore} 同点！勝利した陣営がマッチを制覇 (¤5,000支給)`,
            tone: this.playerTeam,
          }
        : isHalftime
        ? {
            title: 'HALF TIME — 攻守交代',
            subtitle:
              this.playerTeam === 'attackers'
                ? '攻守交代（攻撃側）— ピストルラウンド ¤800 [B]で購入'
                : '攻守交代（防衛側）— ピストルラウンド ¤800 [B]で購入',
            tone: this.playerTeam,
          }
        : {
            title: `ROUND ${this.roundNumber}`,
            subtitle:
              this.playerTeam === 'attackers'
                ? `${this.map.definition.nameJa} (${this.map.sites.map((s) => s.id).join('/')}サイト) — スパイクを設置せよ`
                : `${this.map.definition.nameJa} (${this.map.sites.map((s) => s.id).join('/')}サイト) — サイトを防衛せよ`,
            tone: this.playerTeam,
          };
    this.roundBannerTimer = 3.2;
    this.emitHud();
  }

  private setBarriersVisible(visible: boolean) {
    this.map.barrierColliders.forEach((b) => {
      if (b.mesh) b.mesh.visible = visible;
    });
    if (this.driveArena?.buyBarriersGroup) {
      this.driveArena.buyBarriersGroup.visible = visible;
    }
  }

  private getCurrentWeaponId(): WeaponId {
    if (this.activeSlot === 1 && this.primaryWeapon) return this.primaryWeapon;
    if (this.activeSlot === 2) return this.secondaryWeapon;
    return 'knife';
  }

  private equipSlot(slot: 1 | 2 | 3) {
    if (slot === 1 && !this.primaryWeapon) return;
    if (this.isReloading) {
      this.resetViewModelReloadPose(this.activeViewModel);
    }
    // Equipping a weapon cancels armed abilities, stows Jett X knives / Raze X rocket, exits Neon High Gear / Initiator modes
    this.armedAbility = null;
    this.jettKnivesEquipped = false;
    this.razeRocketEquipped = false;
    this.neonHighGearActive = false;
    this.initiatorChargeState = null;
    this.skyeRegrowthActive = false;
    this.tejoMapState = null;
    this.controllerMapState = null;
    this.astraAstralForm = false;
    this.astraDivideMode = false;
    this.astraDivideStart = null;
    if (this.smoke3dPlacementState) {
      this.disposeObj(this.smoke3dPlacementState.markerMesh);
      this.smoke3dPlacementState = null;
    }
    if (this.controllerMarkerMesh) {
      this.disposeObj(this.controllerMarkerMesh);
      this.controllerMarkerMesh = null;
    }
    if (this.controlledDrone) {
      this.exitControlledDrone(false);
    }
    if (this.cypherSpycamState?.viewing) {
      this.exitCypherSpycam();
    }
    this.disposeSageWallPreview();
    this.chamberWeaponEquipped = null;
    this.activeSlot = slot;
    this.isReloading = false;
    this.prevReloading = false;
    this.isScoped = false;
    this.isAds = false;
    this.scopeZoomLevel = 1;
    this.consecutiveShots = 0;
    this.recoilSpread = 0;
    this.vmKickZPos = 0;
    this.vmKickZVel = 0;
    this.vmKickPitchPos = 0;
    this.vmKickPitchVel = 0;
    this.vmKickRollPos = 0;
    this.vmKickRollVel = 0;
    this.updateCameraFov();

    const wId = this.getCurrentWeaponId();
    const empressEquipMult =
      this.reynaEmpressTimer > 0
        ? DUELIST_CONSTANTS.reyna.empressHandlingMult
        : this.kayoCommandTimer > 0
        ? INITIATOR_CONSTANTS.kayo.nullCmdHandlingMult
        : this.brimstoneStimTimer > 0
        ? CONTROLLER_CONSTANTS.brimstone.stimHandlingMult
        : 1.0;
    this.equipTimer = WEAPONS[wId].equipTime * empressEquipMult;
    if (this.mode === 'practice') {
      this.practiceController.setWeaponUsed(wId);
    }

    const ensured = this.ensureViewModel(wId, AssetPriority.CRITICAL);
    this.resetViewModelReloadPose(ensured);
    ensured?.playGlbClip?.('draw', WEAPONS[wId].equipTime);
    const vmEnabled = this.isViewModelEnabled();
    (Object.keys(this.viewModels) as WeaponId[]).forEach((k) => {
      const vm = this.viewModels[k];
      if (vm) vm.group.visible = k === wId && !this.isScoped && vmEnabled;
    });
    this.activeViewModel = ensured;
    this.prefetchLoadoutWeapons();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('auxclick', this.onAuxClick);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onWheel = (e: WheelEvent) => {
    if (!this.running || !this.pointerLocked || isKeybindCaptureActive()) return;
    if (this.settings.mouseWheelWeaponSwitch === false) return;
    if (this.isSpectating() || !this.playerAlive || this.myRole !== 'player') return;
    if (this.phase === 'lobby' || this.phase === 'agentSelect') return;
    if (Math.abs(e.deltaY) < 4) return;

    e.preventDefault();
    const now = performance.now();
    if (now - this.lastWheelSwitchMs < 85) return;
    this.lastWheelSwitchMs = now;

    // Build available slots list (Primary if owned + Secondary + Knife)
    const slots: Array<1 | 2 | 3> = this.primaryWeapon ? [1, 2, 3] : [2, 3];
    const curIdx = slots.indexOf(this.activeSlot);
    const step = e.deltaY > 0 ? 1 : -1;
    const nextIdx = ((curIdx < 0 ? 0 : curIdx) + step + slots.length) % slots.length;
    const nextSlot = slots[nextIdx];
    if (nextSlot !== this.activeSlot) {
      this.equipSlot(nextSlot);
      audioEngine.playUiClick(true);
    }
  };

  private onAuxClick = (e: MouseEvent) => {
    if (this.pointerLocked) e.preventDefault();
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.pointerLocked) e.preventDefault();
  };

  private isActionHeld(action: KeybindActionId): boolean {
    const code = this.keybinds[action] || DEFAULT_KEYBINDS[action];
    if (!code) return false;
    if (this.keys[code]) return true;
    // Convenience fallback: allow Right Ctrl/Shift when default Left Ctrl/Shift is still bound
    if (code === 'ControlLeft' && this.keys['ControlRight']) return true;
    if (code === 'ShiftLeft' && this.keys['ShiftRight']) return true;
    return false;
  }

  private matchesAction(code: string, action: KeybindActionId): boolean {
    const bound = this.keybinds[action];
    if (!bound) return false;
    if (code === bound) return true;
    if (bound === 'ControlLeft' && code === 'ControlRight') return true;
    if (bound === 'ShiftLeft' && code === 'ShiftRight') return true;
    return false;
  }

  private clearDroppedWeapons() {
    for (const dw of this.droppedWeapons) {
      this.disposeObj(dw.mesh);
    }
    this.droppedWeapons = [];
  }

  private spawnDroppedWeapon(
    weaponId: WeaponId,
    pos: THREE.Vector3,
    ammoInMag: number,
    ammoReserve: number
  ) {
    if (weaponId === 'knife' || weaponId === 'classic') return;
    if (this.droppedWeapons.length >= 16) {
      const oldest = this.droppedWeapons.shift();
      if (oldest) this.disposeObj(oldest.mesh);
    }
    const cfg = WEAPONS[weaponId];
    const group = new THREE.Group();
    const isSidearm = cfg.category === 'sidearm';
    const bodyGeo = new THREE.BoxGeometry(isSidearm ? 0.08 : 0.1, isSidearm ? 0.14 : 0.14, isSidearm ? 0.28 : 0.72);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: cfg.accentColor,
      roughness: 0.42,
      metalness: 0.65,
      emissive: 0x18e6b8,
      emissiveIntensity: 0.14,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = 0.08;
    group.add(bodyMesh);

    const ringGeo = new THREE.RingGeometry(0.24, 0.31, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x18e6b8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);

    const groundY = this.resolveSpikeGroundY(pos.x, pos.y, pos.z);
    group.position.set(pos.x, groundY, pos.z);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(group);
    this.droppedWeapons.push({
      id: this.droppedWeaponSeq++,
      weaponId,
      ammoInMag,
      ammoReserve,
      pos: new THREE.Vector3(pos.x, groundY, pos.z),
      mesh: group,
    });
  }

  private findNearbyDroppedWeapon(): NearbyDroppedWeaponInfo | null {
    if (!this.playerAlive || this.droppedWeapons.length === 0) return null;
    let best: (typeof this.droppedWeapons)[number] | null = null;
    let bestDistSq = 2.6 * 2.6;
    for (const dw of this.droppedWeapons) {
      const dx = dw.pos.x - this.playerPos.x;
      const dz = dw.pos.z - this.playerPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = dw;
      }
    }
    if (!best) return null;
    const cfg = WEAPONS[best.weaponId];
    return {
      id: best.id,
      weaponId: best.weaponId,
      ammoInMag: best.ammoInMag,
      ammoReserve: best.ammoReserve,
      slot: cfg.category === 'sidearm' ? 2 : 1,
    };
  }

  private tryPickupNearbyWeapon(): boolean {
    const info = this.findNearbyDroppedWeapon();
    if (!info) return false;
    const idx = this.droppedWeapons.findIndex((d) => d.id === info.id);
    if (idx < 0) return false;
    const picked = this.droppedWeapons[idx];
    this.droppedWeapons.splice(idx, 1);
    this.disposeObj(picked.mesh);

    const dropPos = this.playerPos.clone().add(
      new THREE.Vector3(-Math.sin(this.playerYaw) * 0.75, 0, -Math.cos(this.playerYaw) * 0.75)
    );
    if (info.slot === 1) {
      if (this.primaryWeapon) {
        this.spawnDroppedWeapon(
          this.primaryWeapon,
          dropPos,
          this.magAmmo[this.primaryWeapon],
          this.reserveAmmo[this.primaryWeapon]
        );
      }
      this.primaryWeapon = picked.weaponId;
      this.magAmmo[picked.weaponId] = picked.ammoInMag;
      this.reserveAmmo[picked.weaponId] = picked.ammoReserve;
      this.equipSlot(1);
    } else {
      if (this.secondaryWeapon !== 'classic') {
        this.spawnDroppedWeapon(
          this.secondaryWeapon,
          dropPos,
          this.magAmmo[this.secondaryWeapon],
          this.reserveAmmo[this.secondaryWeapon]
        );
      }
      this.secondaryWeapon = picked.weaponId;
      this.magAmmo[picked.weaponId] = picked.ammoInMag;
      this.reserveAmmo[picked.weaponId] = picked.ammoReserve;
      this.equipSlot(2);
    }
    audioEngine.playWeaponPickup();
    this.emitHud();
    return true;
  }

  private dropCurrentWeapon() {
    if (!this.playerAlive) return;
    const dropPos = this.playerPos.clone().add(
      new THREE.Vector3(-Math.sin(this.playerYaw) * 1.05, 0, -Math.cos(this.playerYaw) * 1.05)
    );
    if (this.activeSlot === 1 && this.primaryWeapon) {
      const droppedId = this.primaryWeapon;
      this.spawnDroppedWeapon(
        droppedId,
        dropPos,
        this.magAmmo[droppedId],
        this.reserveAmmo[droppedId]
      );
      this.primaryWeapon = null;
      this.isReloading = false;
      this.isScoped = false;
      this.isAds = false;
      this.scopeZoomLevel = 1;
      this.updateCameraFov();
      this.equipSlot(2);
      audioEngine.playUiClick(false);
      this.emitHud();
    } else if (this.activeSlot === 2 && this.secondaryWeapon !== 'classic') {
      const droppedId = this.secondaryWeapon;
      this.spawnDroppedWeapon(
        droppedId,
        dropPos,
        this.magAmmo[droppedId],
        this.reserveAmmo[droppedId]
      );
      this.secondaryWeapon = 'classic';
      this.magAmmo.classic = WEAPONS.classic.magSize;
      this.reserveAmmo.classic = WEAPONS.classic.reserveAmmo;
      this.isReloading = false;
      this.isScoped = false;
      this.isAds = false;
      this.scopeZoomLevel = 1;
      this.updateCameraFov();
      this.equipSlot(this.primaryWeapon ? 1 : 2);
      audioEngine.playUiClick(false);
      this.emitHud();
    }
  }

  private triggerPrimaryFirePress() {
    this.mouseDownLeft = true;
    this.inspectTimer = 0;
    // Allow dead Clove to click inside Ruse tactical map
    if ((!this.playerAlive && !this.controllerMapState) || this.kayoDownedTimer > 0) return;

    // 0. Controlled Initiator Drone / Creature POV -> LMB triggers drone action (dart / lunge / pulse)
    if (this.controlledDrone) {
      this.triggerControlledDroneAction();
      return;
    }

    // 0b. Tejo AR Target / Tactical Map Overlay -> LMB pins target or sets Start/End point
    if (this.tejoMapState) {
      this.handleTejoMapClick('primary');
      return;
    }

    // 0c. Controller Tactical Map Overlay (Brimstone E/X, Omen X, Clove E, Miks E)
    if (this.controllerMapState) {
      this.handleControllerMapClick('primary');
      return;
    }

    // 0d. Astra Astral Form -> LMB places Star on ground OR sets Cosmic Divide wall points
    if (this.astraAstralForm) {
      this.handleAstraAstralClick('primary');
      return;
    }

    // 0e. Sova X Hunter's Fury active window -> LMB fires wall-piercing laser (up to 3 shots)
    if (this.sovaFuryTimer > 0 && this.sovaFuryShotsLeft > 0) {
      this.fireSovaHuntersFury();
      return;
    }

    // 0f. Omen E / Harbor E 3D smoke placement -> holding LMB pushes smoke marker farther (handled in updateControllerStates)
    if (this.smoke3dPlacementState) {
      return;
    }

    // 0g. Cypher Spycam POV -> LMB fires tracking dart
    if (this.cypherSpycamState?.viewing) {
      this.fireCypherSpycamDart();
      return;
    }

    // 1. Hush X (Suspension) orb in flight -> LMB detonates immediately
    if (this.playerAgent === 'hush') {
      const flyingOrb = this.projectiles.find((p) => p.kind === 'levitate_orb' && p.ownerIsLocal);
      if (flyingOrb) {
        flyingOrb.life = 0;
        return;
      }
    }

    // 2. Armed ability -> LMB executes primary cast (Duelist, Initiator, Controller, or Sentinel)
    if (this.armedAbility) {
      if (isInitiatorAgent(this.playerAgent)) {
        this.handleArmedInitiatorFire('primary');
      } else if (isControllerAgent(this.playerAgent)) {
        this.handleArmedControllerFire('primary');
      } else if (isSentinelAgent(this.playerAgent)) {
        this.handleArmedSentinelFire('primary');
      } else {
        this.handleArmedAbilityFire('primary');
      }
      return;
    }

    // 2b. Chamber Q Headhunter / X Tour De Force custom weapon fire
    if (this.chamberWeaponEquipped) {
      this.fireChamberCustomWeapon();
      return;
    }

    // 3. Active Duelist ultimate weapon modes
    if (this.jettKnivesEquipped && this.jettKnivesRemaining > 0) {
      this.fireJettBladeStorm(false);
      return;
    }
    if (this.razeRocketEquipped && this.razeRocketTimer > 0) {
      this.fireRazeShowstopper();
      return;
    }
    if (this.neonOverdriveTimer > 0) {
      this.fireNeonOverdriveBeam();
      return;
    }

    // 4. Cannot fire normal weapons during Reyna Dismiss, Yoru Dimensional Drift, Neon High Gear, Levitation, Omen Shadow, or Clove Ghost
    if (
      this.reynaDismissTimer > 0 ||
      this.yoruDriftTimer > 0 ||
      this.neonHighGearActive ||
      this.playerLevitateTimer > 0 ||
      this.omenShadowState !== null ||
      this.cloveGhostTimer > 0
    ) {
      return;
    }

    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];
    const adsBurst = this.isAds && (cfg.altFireMode === 'burst3' || cfg.altFireMode === 'burst4');
    this.tryPlayerFire(adsBurst, false);
  }

  private triggerAdsOrAltFirePress() {
    this.mouseDownRight = true;
    this.inspectTimer = 0;
    if ((!this.playerAlive && !this.controllerMapState) || this.kayoDownedTimer > 0) return;

    // 0. Controlled Initiator Drone POV -> ignore ADS
    if (this.controlledDrone) return;

    // 0b. Tejo Map Overlay -> RMB launches Salvo or cancels Armageddon start point
    if (this.tejoMapState) {
      this.handleTejoMapClick('secondary');
      return;
    }

    // 0c. Controller Tactical Map Overlay -> RMB deploys pinned smokes
    if (this.controllerMapState) {
      this.handleControllerMapClick('secondary');
      return;
    }

    // 0d. Astra Astral Form -> RMB toggles Cosmic Divide ULT wall mode
    if (this.astraAstralForm) {
      this.handleAstraAstralClick('secondary');
      return;
    }

    // 0e. Harbor Q High Tide water wall builder in flight -> RMB stops the wall early!
    if (this.playerAgent === 'harbor') {
      const builder = this.projectiles.find((p) => p.isHighTideWallBuilder && p.ownerIsLocal);
      if (builder) {
        builder.highTideSegmentsLeft = 0;
        builder.life = 0;
        audioEngine.playUiClick(true);
        return;
      }
    }

    // 0f. Omen E / Harbor E 3D smoke placement -> holding RMB pulls smoke marker closer (handled in updateControllerStates)
    if (this.smoke3dPlacementState) {
      return;
    }

    // 1. Armed ability -> RMB executes alt cast (underhand, right curve, bounce toggle, wingman plant/defuse, Miks C mode toggle, Sage wall rotate, etc.)
    if (this.armedAbility) {
      if (isInitiatorAgent(this.playerAgent)) {
        this.handleArmedInitiatorFire('secondary');
      } else if (isControllerAgent(this.playerAgent)) {
        this.handleArmedControllerFire('secondary');
      } else if (isSentinelAgent(this.playerAgent)) {
        this.handleArmedSentinelFire('secondary');
      } else {
        this.handleArmedAbilityFire('secondary');
      }
      return;
    }

    // 1b. Chamber Q Headhunter ADS / X Tour De Force 2-level zoom scope
    if (this.chamberWeaponEquipped === 'headhunter') {
      this.isAds = !this.isAds;
      this.updateCameraFov();
      return;
    }
    if (this.chamberWeaponEquipped === 'tour_de_force') {
      if (!this.isScoped) {
        this.isScoped = true;
        this.scopeZoomLevel = SENTINEL_CONSTANTS.chamber.tourDeForceZoom1;
      } else if (this.scopeZoomLevel < SENTINEL_CONSTANTS.chamber.tourDeForceZoom2) {
        this.scopeZoomLevel = SENTINEL_CONSTANTS.chamber.tourDeForceZoom2;
      } else {
        this.isScoped = false;
        this.scopeZoomLevel = 1;
      }
      this.updateCameraFov();
      return;
    }

    // 2. Jett X Blade Storm -> RMB fires all remaining knives simultaneously with spread
    if (this.jettKnivesEquipped && this.jettKnivesRemaining > 0) {
      this.fireJettBladeStorm(true);
      return;
    }

    // 3. Neon High Gear / Overdrive -> RMB directional Slide
    if (this.playerAgent === 'neon' && (this.neonHighGearActive || this.neonOverdriveTimer > 0)) {
      this.tryNeonSlide();
      return;
    }

    if (
      this.reynaDismissTimer > 0 ||
      this.yoruDriftTimer > 0 ||
      this.razeRocketEquipped ||
      this.sovaFuryTimer > 0 ||
      this.playerLevitateTimer > 0
    ) {
      return;
    }

    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];

    if (cfg.hasScope) {
      if (!this.isScoped) {
        this.isScoped = true;
        this.scopeZoomLevel = cfg.scopeZoomMult || 2.5;
      } else if (
        cfg.scopeZoomMultSecondary &&
        this.scopeZoomLevel < cfg.scopeZoomMultSecondary
      ) {
        this.scopeZoomLevel = cfg.scopeZoomMultSecondary;
      } else {
        this.isScoped = false;
        this.scopeZoomLevel = 1;
      }
      this.isAds = false;
      this.updateCameraFov();
      audioEngine.playUiClick(true);
    } else if (cfg.adsZoomMult || cfg.adsZoomFov) {
      this.isAds = !this.isAds;
      this.isScoped = false;
      this.scopeZoomLevel = 1;
      this.updateCameraFov();
      audioEngine.playUiClick(true);
    } else if (cfg.altFireMode === 'burst3' || cfg.hasBurst) {
      this.tryPlayerFire(true, false);
    } else if (cfg.altFireMode === 'airburst') {
      this.tryPlayerFire(false, true);
    } else if (cfg.altFireMode === 'heavyMelee') {
      this.tryPlayerFire(false, true);
    }
  }

  private dispatchBoundInputPress(code: string) {
    if (this.matchesAction(code, 'fire')) {
      this.triggerPrimaryFirePress();
    }
    if (this.matchesAction(code, 'ads')) {
      this.triggerAdsOrAltFirePress();
    }
    if (this.matchesAction(code, 'equipPrimary')) this.equipSlot(1);
    if (this.matchesAction(code, 'equipSecondary')) this.equipSlot(2);
    if (this.matchesAction(code, 'equipMelee')) this.equipSlot(3);
    if (this.matchesAction(code, 'equipSpike')) {
      // Equip spike context: plays click feedback when carrying spike; holding plants/defuses in updateSpikeInteraction
      if (this.spikeCarrierId === 'player' && this.spikeState === 'carried') {
        audioEngine.playUiClick(true);
      }
    }
    if (this.matchesAction(code, 'reload')) this.startReload();
    if (this.matchesAction(code, 'dropWeapon')) this.dropCurrentWeapon();
    if (this.matchesAction(code, 'ability1')) this.triggerAbility('C');
    if (this.matchesAction(code, 'ability2')) this.triggerAbility('Q');
    if (this.matchesAction(code, 'signatureAbility')) {
      if (!this.canPlayerDefuse() && !this.canPlayerPlant()) {
        this.triggerAbility('E');
      }
    }
    if (this.matchesAction(code, 'ultimate')) this.triggerAbility('X');
    if (this.matchesAction(code, 'jump') && this.playerAlive) {
      if (this.activeRope) {
        this.detachFromRope(true);
        return;
      }
      if (this.playerGrounded) {
        let inSlow = false;
        for (const f of this.slowFields) {
          if (Math.hypot(this.playerPos.x - f.pos.x, this.playerPos.z - f.pos.z) <= f.radius) {
            inSlow = true;
            break;
          }
        }
        // Task 1: Slow field reduces jump apex height by -70% (0.30x height -> sqrt(0.30) velocity)
        const jumpMult =
          inSlow && this.playerAbilityImmuneTimer <= 0
            ? Math.sqrt(STATUS_CONSTANTS.SLOW_JUMP_HEIGHT_MULT)
            : 1.0;
        this.playerVel.y = JUMP_VELOCITY * jumpMult;
        this.playerGrounded = false;
      }
    }
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    if (!this.pointerLocked) {
      this.mouseDownLeft = false;
      this.keys = {};
    }
    this.emitHud();
  };

  private onResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.updateCameraFov();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.running || isKeybindCaptureActive() || this.uiInputBlocked) return;
    // Ignore hotkeys when typing in chat input
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    const alreadyDown = Boolean(this.keys[e.code]);
    this.keys[e.code] = true;

    // Spectator hotkeys work even without pointer lock
    if (this.isSpectating()) {
      if (e.code === 'ArrowLeft') this.cycleSpectateTarget(-1);
      if (e.code === 'ArrowRight') this.cycleSpectateTarget(1);
      if (e.code === 'KeyX' && this.myRole === 'spectator') this.toggleSpectateXray();
      if (e.code === 'KeyV') {
        if (this.myRole === 'spectator') {
          const hasC = this.map.sites.some((s) => s.id === 'C');
          const order: SpectatorCameraMode[] = hasC
            ? ['pov', 'third', 'free', 'siteA', 'mid', 'siteB', 'siteC']
            : ['pov', 'third', 'free', 'siteA', 'mid', 'siteB'];
          const next = order[(order.indexOf(this.spectateCameraMode) + 1) % order.length];
          this.setSpectateCameraMode(next);
        } else {
          this.setSpectateCameraMode(this.spectateCameraMode === 'pov' ? 'third' : 'pov');
        }
      }
      if (/^Digit[1-9]$/.test(e.code)) {
        const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        const list = this.getSpectatableActors();
        if (list[idx]) this.selectSpectateTarget(list[idx].id);
      }
      return;
    }

    if (!this.pointerLocked) return;

    if (!alreadyDown) {
      this.dispatchBoundInputPress(e.code);
    }

    if (e.code === 'KeyY' && this.playerAlive && !this.isReloading) {
      this.inspectTimer = 2.6;
      this.activeViewModel?.playGlbClip?.('inspect', 2.6);
      audioEngine.playUiClick(true);
    }
    // Omen E / Harbor E 3D smoke placement: R key toggles Normal vs Phased wall-through view; Space confirms placement
    if (this.smoke3dPlacementState && this.playerAlive) {
      if (e.code === 'KeyR') {
        this.smoke3dPlacementState.phasedView = !this.smoke3dPlacementState.phasedView;
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      if (e.code === 'Space') {
        this.confirm3dSmokePlacement();
        return;
      }
    }
    if (!alreadyDown && (e.code === 'KeyF' || this.matchesAction(e.code, 'interact'))) {
      // Highest priority: pressing F while on a yellow rope/zipline releases cleanly
      if (this.playerAlive && this.activeRope) {
        this.detachFromRope(false);
        return;
      }
      // Yoru C (dormant Fakeout orb) & Yoru E (Gatecrash fake warp) F-key interactions
      if (this.playerAlive && this.playerAgent === 'yoru') {
        if (this.tryYoruInteractF()) {
          return;
        }
      }
      // Viper Q (Poison Cloud orb pickup) & Astra (Star recall with 2s fake smoke) F-key interactions
      if (this.playerAlive && (this.playerAgent === 'viper' || this.playerAgent === 'astra')) {
        if (this.tryControllerInteractF()) {
          return;
        }
      }
      // Sentinel remote activation / recall / Veto Crosscut TP / gadget pickup F-key interactions
      if (this.playerAlive && isSentinelAgent(this.playerAgent)) {
        if (this.trySentinelInteractF()) {
          return;
        }
      }
      // Grab nearby yellow ascender rope or Fracture/Icebox zipline with F
      if (this.playerAlive && this.ropeCooldown <= 0 && this.tryGrabNearestRope()) {
        return;
      }
      if (this.tryPickupNearbyWeapon()) {
        return;
      }
      if (this.phase === 'buy') {
        this.skipBuyPhase();
        return;
      }
    }
    // Hush Passive (Telekinesis): Remote Spike or Dropped Weapon pickup up to 37m away with LoS (CD 30s)
    if (
      e.code === 'KeyF' &&
      this.phase !== 'buy' &&
      this.playerAlive &&
      this.playerAgent === 'hush' &&
      this.hushTelekinesisCd <= 0
    ) {
      let usedTelekinesis = false;
      if (
        this.mode === 'tactical' &&
        this.playerTeam === 'attackers' &&
        this.spikeState === 'dropped'
      ) {
        const distToSpike = this.playerPos.distanceTo(this.spikePos);
        if (distToSpike <= 37.0 && this.hasLineOfSight(this.playerPos, this.spikePos)) {
          this.hushTelekinesisCd = 30.0;
          usedTelekinesis = true;
          if (this.isMultiplayer) {
            this.netClient?.send({
              type: 'spike:action',
              action: 'pickup',
              pos: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
            });
          } else {
            this.spikeState = 'carried';
            this.spikeCarrierId = 'player';
            this.spikeMesh.visible = false;
          }
          this.spawnTracer(
            this.spikePos.clone().setY(0.5),
            this.playerPos.clone().setY(1.2),
            0xf472b6
          );
          audioEngine.playAbility('dash');
        }
      }
      if (!usedTelekinesis && this.droppedWeapons.length > 0) {
        _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
        _dir.set(0, 0, -1).applyEuler(_euler).normalize();
        let bestIdx = -1;
        let bestDot = 0.94;
        for (let i = 0; i < this.droppedWeapons.length; i++) {
          const dw = this.droppedWeapons[i];
          const dist = this.playerPos.distanceTo(dw.pos);
          if (dist > 37.0) continue;
          const toW = dw.pos.clone().sub(this.playerPos).normalize();
          const dot = toW.dot(_dir);
          if (dot > bestDot && this.hasLineOfSight(this.playerPos, dw.pos)) {
            bestDot = dot;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          const picked = this.droppedWeapons[bestIdx];
          const cfg = WEAPONS[picked.weaponId];
          this.droppedWeapons.splice(bestIdx, 1);
          this.disposeObj(picked.mesh);
          const dropPos = this.playerPos.clone().add(
            new THREE.Vector3(-Math.sin(this.playerYaw) * 0.75, 0, -Math.cos(this.playerYaw) * 0.75)
          );
          if (cfg.slot === 1) {
            if (this.primaryWeapon) {
              this.spawnDroppedWeapon(
                this.primaryWeapon,
                dropPos,
                this.magAmmo[this.primaryWeapon],
                this.reserveAmmo[this.primaryWeapon]
              );
            }
            this.primaryWeapon = picked.weaponId;
            this.magAmmo[picked.weaponId] = picked.ammoInMag;
            this.reserveAmmo[picked.weaponId] = picked.ammoReserve;
            this.equipSlot(1);
          } else {
            if (this.secondaryWeapon !== 'classic') {
              this.spawnDroppedWeapon(
                this.secondaryWeapon,
                dropPos,
                this.magAmmo[this.secondaryWeapon],
                this.reserveAmmo[this.secondaryWeapon]
              );
            }
            this.secondaryWeapon = picked.weaponId;
            this.magAmmo[picked.weaponId] = picked.ammoInMag;
            this.reserveAmmo[picked.weaponId] = picked.ammoReserve;
            this.equipSlot(2);
          }
          this.hushTelekinesisCd = 30.0;
          this.spawnTracer(
            picked.pos.clone().setY(0.45),
            this.playerPos.clone().setY(1.2),
            0xf472b6
          );
          audioEngine.playWeaponPickup();
          this.emitHud();
        }
      }
    }
    if (e.code === 'KeyZ') {
      this.placeTacticalPing('caution');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    if (this.matchesAction(e.code, 'fire')) {
      this.mouseDownLeft = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked) return;
    // Exact VALORANT sensitivity formula: rotationDeg = movementPx * inGameSens * 0.07
    // Automatically migrate any legacy raw-radian sensitivity (< 0.02) to 0.300
    const rawSens = this.settings.sensitivity;
    const valSens = rawSens > 0 && rawSens < 0.02 ? 0.3 : THREE.MathUtils.clamp(rawSens || 0.3, 0.01, 10.0);
    const degToRad = Math.PI / 180;

    if (this.isSpectating()) {
      if (this.spectateCameraMode === 'free') {
        const radPerPx = valSens * 0.07 * degToRad;
        this.freeCamYaw -= e.movementX * radPerPx;
        this.freeCamPitch = THREE.MathUtils.clamp(
          this.freeCamPitch - e.movementY * radPerPx,
          -Math.PI * 0.48,
          Math.PI * 0.48
        );
      }
      return;
    }
    if (!this.playerAlive && !this.controllerMapState) return;

    // Tejo AR Target / Tactical Map cursor movement while pointer-locked
    if (this.tejoMapState) {
      const m = this.tejoMapState;
      const moveScale = 0.085;
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const dxScreen = e.movementX * moveScale;
      const dyScreen = -e.movementY * moveScale;
      m.cursorX += rightX * dxScreen + fwdX * dyScreen;
      m.cursorZ += rightZ * dxScreen + fwdZ * dyScreen;
      const relX = m.cursorX - this.playerPos.x;
      const relZ = m.cursorZ - this.playerPos.z;
      const dist = Math.hypot(relX, relZ);
      if (dist > m.rangeMeters) {
        m.cursorX = this.playerPos.x + (relX / dist) * m.rangeMeters;
        m.cursorZ = this.playerPos.z + (relZ / dist) * m.rangeMeters;
      }
      const activeBounds = this.getActiveMapBounds();
      m.cursorX = THREE.MathUtils.clamp(m.cursorX, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
      m.cursorZ = THREE.MathUtils.clamp(m.cursorZ, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
      return;
    }

    // Controller Tactical Map cursor movement (works both alive and dead for Clove E Ruse!)
    if (this.controllerMapState) {
      const m = this.controllerMapState;
      const moveScale = m.fullMap ? 0.12 : 0.088;
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const dxScreen = e.movementX * moveScale;
      const dyScreen = -e.movementY * moveScale;
      m.cursorX += rightX * dxScreen + fwdX * dyScreen;
      m.cursorZ += rightZ * dxScreen + fwdZ * dyScreen;
      if (!m.fullMap) {
        const originX = this.playerAlive ? this.playerPos.x : this.cloveDeathPos.x;
        const originZ = this.playerAlive ? this.playerPos.z : this.cloveDeathPos.z;
        const relX = m.cursorX - originX;
        const relZ = m.cursorZ - originZ;
        const dist = Math.hypot(relX, relZ);
        if (dist > m.rangeMeters) {
          m.cursorX = originX + (relX / dist) * m.rangeMeters;
          m.cursorZ = originZ + (relZ / dist) * m.rangeMeters;
        }
      }
      const activeBounds = this.getActiveMapBounds();
      m.cursorX = THREE.MathUtils.clamp(m.cursorX, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
      m.cursorZ = THREE.MathUtils.clamp(m.cursorZ, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
      return;
    }

    // Controlled Initiator Drone / Creature mouse steering
    if (this.controlledDrone) {
      const drRadPerPx = valSens * 0.07 * degToRad;
      const ySignDr = this.settings.invertY ? -1 : 1;
      this.controlledDrone.yaw -= e.movementX * drRadPerPx;
      this.controlledDrone.pitch = THREE.MathUtils.clamp(
        this.controlledDrone.pitch - e.movementY * drRadPerPx * ySignDr,
        -Math.PI * 0.36,
        Math.PI * 0.36
      );
      return;
    }

    // Cypher E Spycam POV mouse steering
    if (this.cypherSpycamState?.viewing) {
      const camRadPerPx = valSens * 0.07 * degToRad;
      const ySignCam = this.settings.invertY ? -1 : 1;
      this.cypherSpycamState.yaw -= e.movementX * camRadPerPx;
      this.cypherSpycamState.pitch = THREE.MathUtils.clamp(
        this.cypherSpycamState.pitch - e.movementY * camRadPerPx * ySignCam,
        -Math.PI * 0.42,
        Math.PI * 0.42
      );
      return;
    }

    // Sage C Barrier Orb: Holding C + moving mouse fine-adjusts wall rotation angle instead of camera yaw!
    if (
      this.armedAbility?.abilityId === 'sage_c' &&
      (this.keys['KeyC'] || this.isActionHeld('ability1'))
    ) {
      this.sageWallYawOffset -= e.movementX * 0.0045;
      return;
    }

    const adsMult = THREE.MathUtils.clamp(this.settings.adsSensitivityMultiplier ?? 1.0, 0.1, 3.0);
    const scopeMult = THREE.MathUtils.clamp(
      this.settings.scopeSensitivityMultiplier ?? 1.0,
      0.1,
      3.0
    );
    const baseHFov = this.settings.horizontalFov || VALORANT_HORIZONTAL_FOV_DEG;
    const effHFov = this.getEffectiveHorizontalFov();
    const zoomRatio = this.isScoped
      ? (effHFov / baseHFov) * scopeMult
      : this.isAds
        ? (effHFov / baseHFov) * adsMult
        : 1.0;
    const radPerPx = valSens * 0.07 * zoomRatio * degToRad;
    const ySign = this.settings.invertY ? -1 : 1;

    this.playerYaw -= e.movementX * radPerPx;
    this.playerPitch = THREE.MathUtils.clamp(
      this.playerPitch - e.movementY * radPerPx * ySign,
      -Math.PI * 0.48,
      Math.PI * 0.48
    );

    if (this.mode === 'practice') {
      this.practiceController.recordAimPose(this.playerYaw, this.playerPitch);
    }

    // Feed RK4 spring mouse-look lag (suppressed cleanly during ADS for rock-steady sight alignment)
    const dYawDeg = THREE.MathUtils.radToDeg(e.movementX * radPerPx);
    const dPitchDeg = THREE.MathUtils.radToDeg(e.movementY * radPerPx);
    const springGain = this.isAds ? 0.18 : 1.15;
    this.vmSpringPrimary.addTarget(-dYawDeg * springGain, dPitchDeg * springGain);
    this.vmSpringSecondary.addTarget(-dYawDeg * springGain * 0.72, dPitchDeg * springGain * 0.72);

    // Weighted FPS weapon inertia sway driven by mouse look (damped heavily during ADS)
    const swayScale = this.isAds ? 0.16 : 1.0;
    this.mouseSwayX = THREE.MathUtils.clamp(
      this.mouseSwayX - e.movementX * 0.00022 * swayScale,
      -0.032,
      0.032
    );
    this.mouseSwayY = THREE.MathUtils.clamp(
      this.mouseSwayY + e.movementY * 0.00018 * swayScale,
      -0.025,
      0.025
    );
    this.mouseSwayRoll = THREE.MathUtils.clamp(
      this.mouseSwayRoll - e.movementX * 0.00095 * swayScale,
      -0.098,
      0.098
    );
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.pointerLocked || isKeybindCaptureActive() || this.uiInputBlocked) return;
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
    }
    audioEngine.unlock();

    if (this.isSpectating()) {
      if (this.spectateCameraMode !== 'free') {
        if (e.button === 0) this.cycleSpectateTarget(1);
        else if (e.button === 2) this.cycleSpectateTarget(-1);
      }
      return;
    }

    const mouseCode = mouseButtonToCode(e.button);
    if (!mouseCode) return;
    this.keys[mouseCode] = true;
    this.dispatchBoundInputPress(mouseCode);
  };

  private onMouseUp = (e: MouseEvent) => {
    const mouseCode = mouseButtonToCode(e.button);
    let releasedFire = false;
    if (mouseCode) {
      this.keys[mouseCode] = false;
      if (this.matchesAction(mouseCode, 'fire')) {
        this.mouseDownLeft = false;
        releasedFire = true;
      }
    }
    if (e.button === 0 && !this.isActionHeld('fire')) {
      this.mouseDownLeft = false;
      releasedFire = true;
    }
    if (e.button === 2 || (mouseCode && this.matchesAction(mouseCode, 'ads'))) {
      this.mouseDownRight = false;
    }
    if (releasedFire) {
      if (this.initiatorChargeState) {
        this.releaseChargedInitiatorAbility();
      }
      if (this.skyeRegrowthActive) {
        this.skyeRegrowthActive = false;
        this.emitHud();
      }
    }
  };

  private startReload() {
    if (!this.playerAlive || this.isReloading || this.controlledDrone || this.kayoDownedTimer > 0) return;
    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];
    if (cfg.magSize === 0) return;
    if (this.magAmmo[wId] >= cfg.magSize || this.reserveAmmo[wId] <= 0) return;
    this.isReloading = true;
    this.inspectTimer = 0;
    const baseReload =
      this.reynaEmpressTimer > 0
        ? cfg.reloadTime * DUELIST_CONSTANTS.reyna.empressHandlingMult
        : this.kayoCommandTimer > 0
        ? cfg.reloadTime * INITIATOR_CONSTANTS.kayo.nullCmdHandlingMult
        : this.miksHarmonizeTimer > 0
        ? cfg.reloadTime * CONTROLLER_CONSTANTS.miks.harmonizeReloadMult
        : this.brimstoneStimTimer > 0
        ? cfg.reloadTime * CONTROLLER_CONSTANTS.brimstone.stimHandlingMult
        : this.vetoEvolutionActive
        ? cfg.reloadTime * SENTINEL_CONSTANTS.veto.evolutionReloadMult
        : this.overclockTimer > 0
        ? cfg.reloadTime * 0.68
        : cfg.reloadTime;
    this.reloadTimer = baseReload * this.customModsCache.reloadMult;
    this.reloadTotalDuration = Math.max(0.4, this.reloadTimer);
    this.activeViewModel?.playGlbClip?.('reload', this.reloadTotalDuration);
    this.isScoped = false;
    this.isAds = false;
    this.scopeZoomLevel = 1;
    this.updateCameraFov();
    audioEngine.playReload(wId);
    if (this.isMultiplayer) {
      this.netClient?.send({ type: 'player:reload', weaponId: wId });
    }
  }

  private triggerAbility(key: AbilityKey) {
    if (this.myRole !== 'player') return;
    if (
      (this.playerSuppressTimer > 0 || this.playerDetainTimer > 0) &&
      this.playerAbilityImmuneTimer <= 0
    ) {
      audioEngine.playUiClick(false);
      return;
    }

    const agentCfg = AGENTS[this.playerAgent];
    const def = agentCfg.abilities.find((a) => a.key === key);
    if (!def) return;

    // Clove E (Ruse) and X (Not Dead Yet) can be used even after death
    if (!this.playerAlive && !def.usableWhenDead) return;

    const state = this.abilities.find((a) => a.key === key);
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);
    if (!state) return;

    // Exact Patch 13.11 Duelist, Initiator & Controller activation, equip/arm, charge, drone & map controls
    if (isDuelistAgent(this.playerAgent)) {
      this.triggerDuelistAbility(key, def, state, infiniteAbil);
      return;
    }
    if (isInitiatorAgent(this.playerAgent)) {
      this.triggerInitiatorAbility(key, def, state, infiniteAbil);
      return;
    }
    if (isControllerAgent(this.playerAgent)) {
      this.triggerControllerAbility(key, def, state, infiniteAbil);
      return;
    }
    if (isSentinelAgent(this.playerAgent)) {
      this.triggerSentinelAbility(key, def, state, infiniteAbil);
      return;
    }

    // Hush X (Suspension) early recast detonation while guided orb is in flight
    if (def.id === 'hush_x' && this.playerAlive) {
      const flyingOrb = this.projectiles.find((p) => p.kind === 'levitate_orb' && p.ownerIsLocal);
      if (flyingOrb) {
        flyingOrb.life = 0;
        return;
      }
    }

    // Harbor Rework E (Cove): Recast E while Cove water smoke is active to harden it into a destructible 500HP bulletproof shield!
    if (def.id === 'harbor_e' && this.playerAlive && this.harborCoveSmokeId && !this.harborCoveShieldActive) {
      const coveSmoke = this.smokes.find((s) => s.id === this.harborCoveSmokeId && s.life > 0);
      if (coveSmoke) {
        this.harborCoveShieldActive = true;
        const depId = `dep_harbor_cove_shield_${Date.now()}`;
        const shieldMesh = buildDeployableModel('harbor_cove_shield', 0x5eead4, 0x0d9488, depId, {
          radius: coveSmoke.baseRadius * 1.03,
        });
        shieldMesh.position.copy(coveSmoke.pos);
        this.scene.add(shieldMesh);
        this.deployables.push({
          id: depId,
          abilityId: 'harbor_e',
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          pos: coveSmoke.pos.clone(),
          hp: 500,
          maxHp: 500,
          life: coveSmoke.life,
          mesh: shieldMesh,
        });
        this.spawnImpact(coveSmoke.pos.clone(), 0x5eead4);
        audioEngine.playAbility('wall');
        this.emitHud();
        return;
      } else {
        this.harborCoveSmokeId = null;
      }
    }

    // Second-stage recall for Anchor Teleport (Chamber E, Waylay E, Yoru E, Veto C) works without consuming extra charge
    const existingAnchor = this.anchorBeacons.get(def.id);
    if (existingAnchor && this.playerAlive) {
      this.playerPos.set(
        existingAnchor.pos.x,
        this.getSupportHeight(existingAnchor.pos.x, existingAnchor.pos.z, existingAnchor.pos.y + 2, PLAYER_RADIUS),
        existingAnchor.pos.z
      );
      this.playerVel.set(0, 0, 0);
      this.dashSpeedEffect = 0.95;
      if (existingAnchor.invulnDuration) {
        this.playerInvulnTimer = Math.max(this.playerInvulnTimer, existingAnchor.invulnDuration);
      }
      this.disposeObj(existingAnchor.mesh);
      this.anchorBeacons.delete(def.id);
      this.spawnImpact(this.playerPos.clone().setY(1.1), 0x38bdf8);
      audioEngine.playAbility('dash');
      return;
    }

    if (!infiniteAbil && (state.charges <= 0 || state.cooldownRemaining > 0)) return;

    if (!infiniteAbil) {
      state.charges -= 1;
      state.cooldownRemaining = def.cooldown;
      // Reyna Q (Devour) & E (Dismiss) share charges
      if (def.sharedPoolKey === 'QE') {
        const peerKey: AbilityKey = key === 'Q' ? 'E' : 'Q';
        const peer = this.abilities.find((a) => a.key === peerKey);
        if (peer) {
          peer.charges = state.charges;
        }
      }
      if (key === 'X') {
        this.ultPoints = 0;
      }
    }

    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();

    if (this.isMultiplayer) {
      this.netClient?.send({
        type: 'player:ability',
        abilityId: def.id,
        effect: def.effect,
        pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        dir: { x: _dir.x, y: _dir.y, z: _dir.z },
        yaw: this.playerYaw,
      });
    }

    if (this.mode !== 'practice') {
      this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
    }

    this.executeAbilityEffect(
      def.id,
      this.playerPos,
      _dir,
      this.playerYaw,
      this.playerTeam,
      'YOU',
      true,
      def.effect,
      key
    );
  }

  private consumeAbilityCharge(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ): boolean {
    if (!infiniteAbil && (state.charges <= 0 || state.cooldownRemaining > 0)) {
      audioEngine.playUiClick(false);
      return false;
    }
    if (!infiniteAbil) {
      state.charges = Math.max(0, state.charges - 1);
      state.cooldownRemaining = def.cooldown;
      if (def.sharedPoolKey === 'QE') {
        const peerKey: AbilityKey = key === 'Q' ? 'E' : 'Q';
        const peer = this.abilities.find((a) => a.key === peerKey);
        if (peer) peer.charges = state.charges;
      }
      if (key === 'X') {
        this.ultPoints = 0;
      }
    }
    if (this.mode !== 'practice') {
      this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
    }
    if (this.isMultiplayer) {
      _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
      _dir.set(0, 0, -1).applyEuler(_euler).normalize();
      this.netClient?.send({
        type: 'player:ability',
        abilityId: def.id,
        effect: def.effect,
        pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        dir: { x: _dir.x, y: _dir.y, z: _dir.z },
        yaw: this.playerYaw,
      });
    }
    return true;
  }

  private getPlayerLookDir(): THREE.Vector3 {
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    return new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
  }

  private triggerDuelistAbility(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ) {
    if (!this.playerAlive) return;
    const ctrl = getDuelistControlConfig(def.id);
    const spec = getAbilitySpec(def.id, def.effect);
    const lookDir = this.getPlayerLookDir();

    // --- 1. ACTIVE RECAST / SECOND-STAGE / TOGGLE ACTIONS (no extra charge consumed) ---

    // Jett E (Tailwind): 2nd E during 12s window -> instant high-speed horizontal dash!
    if (def.id === 'jett_e' && this.jettTailwindWindowTimer > 0) {
      this.jettTailwindWindowTimer = 0;
      const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
      const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);
      _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      this.dashVel.set(0, 0, 0);
      if (moveX === 0 && moveZ === 0) this.dashVel.copy(_forward);
      else this.dashVel.addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX).normalize();
      this.dashVel.multiplyScalar(DUELIST_CONSTANTS.jett.tailwindDashSpeed);
      this.dashTimer = DUELIST_CONSTANTS.jett.tailwindDashDurationSec;
      this.dashSpeedEffect = 1.0;
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Jett X (Blade Storm): Re-equip remaining knives if already activated this round
    if (def.id === 'jett_x' && this.jettKnivesRemaining > 0) {
      this.armedAbility = null;
      this.jettKnivesEquipped = true;
      this.isScoped = false;
      this.isAds = false;
      this.updateCameraFov();
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // Raze Q (Blast Pack): Recast Q while a satchel is in flight or stuck -> instant detonation!
    if (def.id === 'raze_q') {
      const satchelIdx = this.projectiles.findIndex(
        (p) => p.stickySatchel && p.ownerIsLocal && p.abilityId === 'raze_q'
      );
      if (satchelIdx >= 0) {
        const sat = this.projectiles[satchelIdx];
        this.detonateRazeBlastPack(sat.pos.clone(), sat.ownerTeam, sat.ownerName, sat.spec, true);
        this.disposeObj(sat.mesh);
        this.projectiles.splice(satchelIdx, 1);
        this.emitHud();
        return;
      }
    }

    // Raze X (Showstopper): Re-equip rocket launcher if timer still active
    if (def.id === 'raze_x' && this.razeRocketTimer > 0) {
      this.armedAbility = null;
      this.razeRocketEquipped = true;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // Yoru E (Gatecrash): Recast E while portal orb is active -> short recovery then warp!
    if (def.id === 'yoru_e' && this.yoruGatecrashOrb) {
      const orb = this.yoruGatecrashOrb;
      this.playerPos.set(
        orb.pos.x,
        this.getSupportHeight(orb.pos.x, orb.pos.z, orb.pos.y + 2.0, PLAYER_RADIUS),
        orb.pos.z
      );
      this.playerVel.set(0, 0, 0);
      this.dashSpeedEffect = 0.95;
      this.equipTimer = Math.max(this.equipTimer, DUELIST_CONSTANTS.yoru.gatecrashWarpRecoverySec);
      this.spawnImpact(this.playerPos.clone().setY(1.1), 0x3b82f6);
      this.disposeObj(orb.mesh);
      this.yoruGatecrashOrb = null;
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Yoru X (Dimensional Drift): Recast X while in Drift -> early cancel!
    if (def.id === 'yoru_x' && this.yoruDriftTimer > 0) {
      this.yoruDriftTimer = 0;
      this.playerInvulnTimer = 0;
      this.equipTimer = Math.max(this.equipTimer, DUELIST_CONSTANTS.yoru.driftExitRecoverySec);
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0x3b82f6);
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Neon E (High Gear): Free toggle using 16s battery gauge (no charge consumption!)
    if (def.id === 'neon_e') {
      if (this.neonOverdriveTimer > 0) return;
      if (this.neonHighGearActive) {
        this.neonHighGearActive = false;
        this.equipSlot(this.activeSlot);
        audioEngine.playUiClick(true);
      } else if (this.neonBattery > 5) {
        this.armedAbility = null;
        this.isScoped = false;
        this.isAds = false;
        this.updateCameraFov();
        this.neonHighGearActive = true;
        audioEngine.playAbility('dash');
      } else {
        audioEngine.playUiClick(false);
      }
      this.emitHud();
      return;
    }

    // Waylay E (Refract): 2nd E during 9s beacon -> invulnerable rewind back to beacon!
    if (def.id === 'waylay_e') {
      const existingBeacon = this.anchorBeacons.get('waylay_e');
      if (existingBeacon) {
        this.spawnTracer(
          this.playerPos.clone().setY(1.1),
          existingBeacon.pos.clone().setY(1.1),
          0x22d3ee,
          { isAbilityBeam: true }
        );
        this.playerPos.set(
          existingBeacon.pos.x,
          this.getSupportHeight(existingBeacon.pos.x, existingBeacon.pos.z, existingBeacon.pos.y + 2, PLAYER_RADIUS),
          existingBeacon.pos.z
        );
        this.playerVel.set(0, 0, 0);
        this.dashSpeedEffect = 1.0;
        this.playerInvulnTimer = Math.max(
          this.playerInvulnTimer,
          DUELIST_CONSTANTS.waylay.refractRewindInvulnSec
        );
        this.disposeObj(existingBeacon.mesh);
        this.anchorBeacons.delete('waylay_e');
        this.spawnImpact(this.playerPos.clone().setY(1.1), 0x22d3ee);
        audioEngine.playAbility('dash');
        this.emitHud();
        return;
      }
    }

    // Hush Q (Flash Valve) & E (Displacement): Recast while flying steers toward crosshair; recast while in 8s standby launches & steers!
    if (def.id === 'hush_q' || def.id === 'hush_e') {
      const slotKey = def.id === 'hush_q' ? 'Q' : 'E';
      const flying = this.projectiles.find(
        (p) => p.ownerIsLocal && p.abilityId === def.id
      );
      if (flying) {
        flying.recastGuided = true;
        const spd = Math.max(16, flying.vel.length());
        flying.vel.copy(lookDir).multiplyScalar(spd);
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      const standby = this.hushStandbyOrbs[slotKey];
      if (standby) {
        this.disposeObj(standby.mesh);
        delete this.hushStandbyOrbs[slotKey];
        this.launchHushOrb(def.id, lookDir, true);
        this.emitHud();
        return;
      }
    }

    // Hush X (Suspension): Recast while guided orb is in flight -> immediate detonation!
    if (def.id === 'hush_x') {
      const flyingOrb = this.projectiles.find((p) => p.kind === 'levitate_orb' && p.ownerIsLocal);
      if (flyingOrb) {
        flyingOrb.life = 0;
        return;
      }
    }

    // --- 2. RESTRICTIONS DURING INVULNERABLE STATES ---
    // Reyna Dismiss forbids other abilities; Yoru Drift ALLOWS C/Q/E (already handled X cancel above)
    if (this.reynaDismissTimer > 0) {
      audioEngine.playUiClick(false);
      return;
    }

    // --- 3. INSTANT / TWO-STAGE INSTANT / ULT WEAPON ACTIVATIONS ---

    // Phoenix X (Run It Back): Instant flame anchor, 10s duration
    if (def.id === 'phoenix_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      if (this.phoenixReturnAnchor) this.disposeObj(this.phoenixReturnAnchor.mesh);
      const marker = buildDeployableModel('phoenix_return', 0xf97316, 0xfef08a);
      marker.position.set(this.playerPos.x, this.playerPos.y + 0.04, this.playerPos.z);
      this.scene.add(marker);
      this.phoenixReturnAnchor = {
        pos: this.playerPos.clone(),
        yaw: this.playerYaw,
        timer: DUELIST_CONSTANTS.phoenix.runItBackDurationSec,
        initialShield: this.shield,
        mesh: marker,
      };
      this.healFlash = 0.8;
      this.spawnImpact(this.playerPos.clone().setY(1.0), 0xf97316);
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // Jett C (Cloudburst): Instant throw, curve ONLY while C key is held!
    if (def.id === 'jett_c') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.spawnProjectile('smoke', this.playerPos, lookDir, 25, this.playerTeam, 'YOU', spec, 6.2, true, 'C', 'jett');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'jett_c';
        proj.guided = false;
        proj.holdKeyToGuide = 'ability1';
        proj.life = 2.6;
      }
      audioEngine.playAbility('smoke');
      this.emitHud();
      return;
    }

    // Jett Q (Updraft): Instant upward leap while keeping weapon equipped!
    if (def.id === 'jett_q') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.playerVel.y = DUELIST_CONSTANTS.jett.updraftVelocityY;
      this.playerGrounded = false;
      this.spawnImpact(this.playerPos.clone().setY(0.45), 0x7dd3fc);
      audioEngine.playAbility('updraft');
      this.emitHud();
      return;
    }

    // Jett E (Tailwind): 1st E -> consume charge and enter 12s ready window
    if (def.id === 'jett_e') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.jettTailwindWindowTimer = DUELIST_CONSTANTS.jett.tailwindWindowSec;
      this.spawnImpact(this.playerPos.clone().setY(1.0), 0x38bdf8);
      audioEngine.playAbility('updraft');
      this.emitHud();
      return;
    }

    // Jett X (Blade Storm): Equip 5 knives lasting until round end
    if (def.id === 'jett_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      this.jettKnivesRemaining = DUELIST_CONSTANTS.jett.bladeStormMaxKnives;
      this.jettKnivesEquipped = true;
      this.isScoped = false;
      this.isAds = false;
      this.updateCameraFov();
      audioEngine.playAbility('updraft');
      this.emitHud();
      return;
    }

    // Raze X (Showstopper): Equip 10s rocket launcher
    if (def.id === 'raze_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      this.razeRocketTimer = DUELIST_CONSTANTS.raze.showstopperDurationSec;
      this.razeRocketEquipped = true;
      this.isScoped = false;
      this.isAds = false;
      this.updateCameraFov();
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // Reyna Q (Devour): Requires looking at an active Soul Orb (within 26m + LoS)
    if (def.id === 'reyna_q') {
      const orbIdx = this.findVisibleReynaSoulOrb(true);
      if (orbIdx < 0) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      const orb = this.reynaSoulOrbs[orbIdx];
      this.startReynaDevour(orb.pos.clone());
      this.disposeObj(orb.mesh);
      this.reynaSoulOrbs.splice(orbIdx, 1);
      this.emitHud();
      return;
    }

    // Reyna E (Dismiss): Requires an active Soul Orb nearby/visible; 2s invuln + speed (invisible in Empress)
    if (def.id === 'reyna_e') {
      const orbIdx = this.findVisibleReynaSoulOrb(false);
      if (orbIdx < 0) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      const orb = this.reynaSoulOrbs[orbIdx];
      this.disposeObj(orb.mesh);
      this.reynaSoulOrbs.splice(orbIdx, 1);
      this.armedAbility = null;
      this.reynaDismissTimer = DUELIST_CONSTANTS.reyna.dismissDurationSec;
      this.playerInvulnTimer = Math.max(this.playerInvulnTimer, DUELIST_CONSTANTS.reyna.dismissDurationSec);
      this.dashSpeedEffect = 0.85;
      this.spawnImpact(this.playerPos.clone().setY(1.1), 0xa855f7);
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Reyna X (Empress): Instant 30s frenzy (+10% fire rate, 90% reload/equip time, auto-Devour & 30s reset on kill)
    if (def.id === 'reyna_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.reynaEmpressTimer = DUELIST_CONSTANTS.reyna.empressDurationSec;
      this.healFlash = 0.75;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0xc026d3);
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // Neon C (Fast Lane): Instant twin non-curving blue walls along ground stopping at obstacles (4s + 2s fade)
    if (def.id === 'neon_c') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.spawnNeonFastLaneWalls(this.playerPos, this.playerYaw, this.playerTeam, 'YOU', spec, true);
      audioEngine.playAbility('wall');
      this.emitHud();
      return;
    }

    // Neon Q (Relay Bolt): Instant throw, 1 bounce, 1.1s delayed wall-piercing 2.5s stun at BOTH bounce & land points!
    if (def.id === 'neon_q') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.spawnProjectile('shock', this.playerPos, lookDir, 34, this.playerTeam, 'YOU', spec, 2.2, true, 'Q', 'neon');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'neon_q';
        proj.isNeonRelay = true;
        proj.bouncesLeft = 1;
        proj.life = 2.8;
      }
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // Neon X (Overdrive): Instant 10s sprint + lightning beam, resets battery to 100% & slide charge!
    if (def.id === 'neon_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      this.neonBattery = 100;
      this.neonSlideCharges = 1;
      this.neonHighGearActive = false;
      this.neonOverdriveTimer = DUELIST_CONSTANTS.neon.overdriveDurationSec;
      this.neonOverdriveBeamCooldown = 0;
      this.isScoped = false;
      this.isAds = false;
      this.updateCameraFov();
      this.dashSpeedEffect = 0.85;
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // Iso C (Double Tap): Instant 1s focus -> 12s flow -> shootable orb above damaged/killed enemy -> 1-hit shield
    if (def.id === 'iso_c') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.isoFocusTimer = DUELIST_CONSTANTS.iso.doubleTapFocusSec;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0xa5b4fc);
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // Waylay E (Refract): 1st E drops 9s light beacon at feet
    if (def.id === 'waylay_e') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      const prev = this.anchorBeacons.get('waylay_e');
      if (prev) this.disposeObj(prev.mesh);
      const beaconMesh = buildDeployableModel('anchor_beacon', 0x22d3ee, 0x0284c7);
      beaconMesh.position.set(this.playerPos.x, this.playerPos.y + 0.04, this.playerPos.z);
      this.scene.add(beaconMesh);
      this.anchorBeacons.set('waylay_e', {
        pos: this.playerPos.clone(),
        timer: DUELIST_CONSTANTS.waylay.refractBeaconSec,
        mesh: beaconMesh,
        invulnDuration: DUELIST_CONSTANTS.waylay.refractRewindInvulnSec,
      });
      this.spawnImpact(this.playerPos.clone().setY(0.6), 0x22d3ee);
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Hush C (Flow): Instant anchor at aimed point (floor/wall/air) -> brief hover if airborne -> leap with WASD air steering!
    if (def.id === 'hush_c') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      const eyeOrigin = this.playerPos.clone().setY(this.playerPos.y + 1.5);
      const maxRange = DUELIST_CONSTANTS.hush.flowRange;
      let dist: number = maxRange;
      if (this.driveArena) {
        const dHit = this.driveArena.physics.raycast(eyeOrigin, lookDir, maxRange);
        if (dHit) dist = Math.max(2.2, dHit.dist - 0.6);
      } else {
        _raycaster.set(eyeOrigin, lookDir);
        _raycaster.far = maxRange;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length > 0) dist = Math.max(2.2, hits[0].distance - 0.6);
      }
      const anchorPos = eyeOrigin.clone().addScaledVector(lookDir, dist);
      this.spawnTracer(eyeOrigin, anchorPos, 0xf472b6, { isAbilityBeam: true });
      this.spawnImpact(anchorPos, 0xf472b6);
      if (!this.playerGrounded) {
        // Airborne cast: brief hover before launching toward anchor
        this.playerVel.y = Math.max(0, this.playerVel.y * 0.15);
        this.hushFlowHover = { timer: DUELIST_CONSTANTS.hush.flowAirHoverSec, anchorPos };
      } else {
        this.launchHushFlowToward(anchorPos);
      }
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // --- 4. EQUIP / ARM MODE ABILITIES (C/Q/E/X arms -> LMB / RMB executes; pressing same key again cancels) ---
    if (!infiniteAbil && (state.charges <= 0 || state.cooldownRemaining > 0)) {
      audioEngine.playUiClick(false);
      return;
    }
    if (this.armedAbility && this.armedAbility.abilityId === def.id) {
      // Pressing the same key again puts the ability away cleanly
      this.armedAbility = null;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }
    this.isScoped = false;
    this.isAds = false;
    this.jettKnivesEquipped = false;
    this.razeRocketEquipped = false;
    this.neonHighGearActive = false;
    this.updateCameraFov();
    this.armedAbility = {
      key,
      abilityId: def.id,
      nameJa: def.nameJa,
      hintJa: ctrl?.hintJa || '左クリックで発動 / 武器キーでキャンセル',
    };
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private handleArmedAbilityFire(button: 'primary' | 'secondary') {
    if (!this.armedAbility || !this.playerAlive) return;
    const { key, abilityId } = this.armedAbility;
    const agentCfg = AGENTS[this.playerAgent];
    const def = agentCfg.abilities.find((a) => a.key === key);
    const state = this.abilities.find((a) => a.key === key);
    if (!def || !state) {
      this.armedAbility = null;
      return;
    }
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);

    // Some armed abilities only respond to LMB (primary)
    const primaryOnlyIds = new Set([
      'phoenix_c',
      'raze_c',
      'raze_q',
      'reyna_c',
      'yoru_x',
      'iso_e',
      'iso_x',
      'waylay_c',
      'waylay_x',
      'hush_x',
    ]);
    if (button === 'secondary' && primaryOnlyIds.has(abilityId)) {
      return;
    }

    if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) {
      this.armedAbility = null;
      this.emitHud();
      return;
    }

    const spec = getAbilitySpec(abilityId, def.effect);
    const lookDir = this.getPlayerLookDir();
    this.armedAbility = null;

    // --- PHOENIX ---
    if (abilityId === 'phoenix_c') {
      // Wall-piercing builder orb: LMB short goes straight, LMB hold curves toward crosshair!
      const horizDir = new THREE.Vector3(lookDir.x, 0, lookDir.z);
      if (horizDir.lengthSq() < 0.001) horizDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      horizDir.normalize();
      this.spawnProjectile('molotov', this.playerPos, horizDir, 18.0, this.playerTeam, 'YOU', spec, 0.0, true, 'C', 'phoenix');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'phoenix_c';
        proj.pos.y = this.playerPos.y + 0.9;
        proj.vel.copy(horizDir).multiplyScalar(18.0);
        proj.gravity = 0;
        proj.life = 1.05;
        proj.piercesWalls = true;
        proj.isBlazeWallBuilder = true;
        proj.blazeSegmentsLeft = 10;
        proj.blazeSegAccum = 0.02;
        proj.holdKeyToGuide = 'fire';
        proj.guided = false;
      }
      audioEngine.playAbility('wall');
    } else if (abilityId === 'phoenix_q') {
      // LMB lob / RMB underhand, wall bounce, straight midair drop after 1.15s -> 3.25s 60 DPS red fire pool + owner heal
      const spd = button === 'primary' ? 25.0 : 12.5;
      this.spawnProjectile('molotov', this.playerPos, lookDir, spd, this.playerTeam, 'YOU', spec, 10.5, true, 'Q', 'phoenix');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'phoenix_q';
        if (button === 'secondary') proj.vel.y = Math.min(proj.vel.y, 1.4);
        proj.bouncesLeft = 2;
        proj.maxAirTimeBeforeDrop = DUELIST_CONSTANTS.phoenix.hotHandsAirDropSec;
        proj.airTime = 0;
        proj.life = 3.5;
      }
      audioEngine.playAbility('shock');
    } else if (abilityId === 'phoenix_e') {
      // LMB left curve / RMB right curve, wall non-piercing, 0.6s fuse -> 1.5s red flash
      const curveSign: -1 | 1 = button === 'primary' ? -1 : 1;
      const baseForwardX = -Math.sin(this.playerYaw);
      const baseForwardZ = -Math.cos(this.playerYaw);
      const baseVelY = THREE.MathUtils.clamp(lookDir.y, -0.42, 0.42) * 12.0;
      const initCurve = computePhoenixCurveballVelocity({
        curveSign,
        elapsedSec: 0,
        baseForwardX,
        baseForwardZ,
        baseVelY,
      });
      const horizDir = new THREE.Vector3(baseForwardX, 0, baseForwardZ).normalize();
      this.spawnProjectile('flash', this.playerPos, horizDir, 17.5, this.playerTeam, 'YOU', spec, 0.0, true, 'E', 'phoenix');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'phoenix_e';
        proj.pos.copy(this.camera.position).addScaledVector(horizDir, 0.55);
        proj.mesh.position.copy(proj.pos);
        proj.vel.set(initCurve.vx, initCurve.vy, initCurve.vz);
        proj.gravity = 0;
        proj.life = DUELIST_CONSTANTS.phoenix.curveballFuseSec;
        proj.curveLateral = curveSign;
        proj.curveAge = 0;
        proj.curveBaseForwardX = baseForwardX;
        proj.curveBaseForwardZ = baseForwardZ;
        proj.curveBaseVelY = baseVelY;
        proj.bouncesLeft = 0;
        proj.guided = false;
      }
      audioEngine.playAbility('flash');

    // --- RAZE ---
    } else if (abilityId === 'raze_c') {
      // Boom Bot: 5s floor patrol, bounces off walls, cone scan -> lock-on accelerate -> warning -> 80 dmg, 60 HP destructible
      this.spawnRazeBoomBot(this.playerPos, this.playerYaw, this.playerTeam, 'YOU', spec, true);
      audioEngine.playAbility('recon');
    } else if (abilityId === 'raze_q') {
      // Blast Pack: sticky satchel, Q recast detonates immediately or 5s auto-detonate
      this.spawnProjectile('shock', this.playerPos, lookDir, 19.5, this.playerTeam, 'YOU', spec, 14.5, true, 'Q', 'raze');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'raze_q';
        proj.stickySatchel = true;
        proj.stuckToSurface = false;
        proj.bouncesLeft = 0;
        proj.life = DUELIST_CONSTANTS.raze.blastPackAutoDetonateSec;
      }
      audioEngine.playAbility('shock');
    } else if (abilityId === 'raze_e') {
      // Paint Shells: LMB lob / RMB underhand, bounces, 1.1s primary + 4 delayed 0.8s sub-clusters!
      const spd = button === 'primary' ? 24.5 : 12.0;
      this.spawnProjectile('cluster', this.playerPos, lookDir, spd, this.playerTeam, 'YOU', spec, 11.5, true, 'E', 'raze');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'raze_e';
        if (button === 'secondary') proj.vel.y = Math.min(proj.vel.y, 1.2);
        proj.bouncesLeft = 2;
        proj.delayedSubCluster = true;
        proj.life = 2.8;
      }
      audioEngine.playAbility('shock');

    // --- REYNA ---
    } else if (abilityId === 'reyna_c') {
      // Leer: wall-piercing purple eye travels 7.5m forward then hovers 2s (80 HP destructible), 7m Nearsight for enemies looking at it
      this.spawnProjectile('wave_blind', this.playerPos, lookDir, 18.0, this.playerTeam, 'YOU', spec, 0.0, true, 'C', 'reyna');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'reyna_c';
        proj.isReynaLeer = true;
        proj.piercesWalls = true;
        proj.vel.copy(lookDir).multiplyScalar(18.0);
        proj.gravity = 0;
        proj.maxRange = 7.5;
        proj.traveledDist = 0;
        proj.life = 0.45;
      }
      audioEngine.playAbility('flash');

    // --- YORU ---
    } else if (abilityId === 'yoru_c') {
      // Fakeout: LMB walking decoy (10s) / RMB dormant orb on floor (F activates walk). Destroyed -> 0.5s delayed 1.75s blue flash!
      this.spawnYoruDecoy(this.playerPos, this.playerYaw, this.playerTeam, 'YOU', spec, button === 'secondary', true);
      audioEngine.playAbility('recon');
    } else if (abilityId === 'yoru_q') {
      // Blindside: LMB lob / RMB underhand, MUST bounce once -> 0.6s fuse -> 1.75s blue flash (no flash if never bounced!)
      const spd = button === 'primary' ? 26.0 : 13.5;
      this.spawnProjectile('flash', this.playerPos, lookDir, spd, this.playerTeam, 'YOU', spec, 9.2, true, 'Q', 'yoru');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'yoru_q';
        if (button === 'secondary') proj.vel.y = Math.min(proj.vel.y, 1.4);
        proj.bouncesLeft = 1;
        proj.bouncedCount = 0;
        proj.requireBounceToFlash = true;
        proj.postBounceFuseSec = DUELIST_CONSTANTS.yoru.blindsidePostBounceFuseSec;
        proj.life = 2.4;
      }
      audioEngine.playAbility('flash');
    } else if (abilityId === 'yoru_e') {
      // Gatecrash: LMB moving floor portal (stops at wall) / RMB stationary portal at feet; 20s duration
      this.spawnYoruGatecrashOrb(button === 'primary');
      audioEngine.playAbility('dash');
    } else if (abilityId === 'yoru_x') {
      // Dimensional Drift: LMB equips mask -> 10s invuln + invisible (X recast early cancel, abilities allowed, no gun fire)
      this.yoruDriftTimer = DUELIST_CONSTANTS.yoru.driftDurationSec;
      this.playerInvulnTimer = Math.max(this.playerInvulnTimer, DUELIST_CONSTANTS.yoru.driftDurationSec);
      this.dashSpeedEffect = 0.85;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0x3b82f6);
      audioEngine.playAbility('dash');

    // --- ISO ---
    } else if (abilityId === 'iso_q') {
      // Contingency: LMB normal speed (5.8m/s) / RMB slow speed (2.8m/s) moving indestructible bulletproof purple wall!
      const wallSpec: AbilitySpec = {
        ...spec,
        speed:
          button === 'primary'
            ? DUELIST_CONSTANTS.iso.contingencyNormalSpeed
            : DUELIST_CONSTANTS.iso.contingencySlowSpeed,
        duration: DUELIST_CONSTANTS.iso.contingencyDurationSec,
        blocksBullets: true,
      };
      this.spawnCurtainWall(this.playerPos, this.playerYaw, this.playerTeam, 'YOU', wallSpec, true, true);
      audioEngine.playAbility('wall');
    } else if (abilityId === 'iso_e') {
      // Undercut: straight wall-piercing molecular bolt applying Vulnerable (2x dmg) to all players touched
      this.spawnProjectile('wave_blind', this.playerPos, lookDir, 26.0, this.playerTeam, 'YOU', spec, 0.0, true, 'E', 'iso');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'iso_e';
        proj.vel.copy(lookDir).multiplyScalar(26.0);
        proj.gravity = 0;
        proj.piercesWalls = true;
        proj.life = 1.6;
      }
      audioEngine.playAbility('flash');
    } else if (abilityId === 'iso_x') {
      // Kill Contract: project wide wall-piercing energy corridor forward; first enemy inside corridor pulled into 15s 1v1!
      this.startIsoKillContractDuel(DUELIST_CONSTANTS.iso.killContractDurationSec, lookDir);
      audioEngine.playAbility('recon');

    // --- WAYLAY ---
    } else if (abilityId === 'waylay_c') {
      // Saturate: bouncing light orb -> drops straight down after 0.9s -> 0.45s land fuse -> 3s Hinder!
      this.spawnProjectile('slow_orb', this.playerPos, lookDir, 24.0, this.playerTeam, 'YOU', spec, 8.8, true, 'C', 'waylay');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'waylay_c';
        proj.isWaylaySaturate = true;
        proj.bouncesLeft = 1;
        proj.maxAirTimeBeforeDrop = DUELIST_CONSTANTS.waylay.saturateAirDropSec;
        proj.airTime = 0;
        proj.life = 3.0;
      }
      audioEngine.playAbility('smoke');
    } else if (abilityId === 'waylay_q') {
      // Lightspeed: LMB 2-stage dash (with mid mouse-turn window, ~18m total); RMB single dash (high upward jump if looking up!)
      const horiz = new THREE.Vector3(lookDir.x, 0, lookDir.z);
      if (horiz.lengthSq() < 0.001) horiz.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      horiz.normalize();
      this.dashVel.copy(horiz).multiplyScalar(DUELIST_CONSTANTS.waylay.lightspeedDash1Speed);
      this.dashTimer = DUELIST_CONSTANTS.waylay.lightspeedDash1Sec;
      this.dashSpeedEffect = 1.0;
      if (lookDir.y > 0.2) {
        this.playerVel.y = Math.max(this.playerVel.y, 9.6 + lookDir.y * 4.5);
        this.playerGrounded = false;
      }
      if (button === 'primary') {
        this.waylaySecondDashPending = {
          delay: DUELIST_CONSTANTS.waylay.lightspeedDash1Sec + DUELIST_CONSTANTS.waylay.lightspeedPivotSec,
          speed: DUELIST_CONSTANTS.waylay.lightspeedDash2Speed,
          duration: DUELIST_CONSTANTS.waylay.lightspeedDash2Sec,
        };
      }
      audioEngine.playAbility('dash');
    } else if (abilityId === 'waylay_x') {
      // Convergent Paths: 1s windup -> 13.5m wide beam -> 6s Hinder to enemies + 10% self speed boost for 6s!
      const fwd = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.waylaySpeedBoostTimer = DUELIST_CONSTANTS.waylay.convergentSelfSpeedSec;
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(DUELIST_CONSTANTS.waylay.convergentWidth, DUELIST_CONSTANTS.waylay.convergentLength),
        new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = this.playerYaw;
      const center = this.playerPos.clone().addScaledVector(fwd, DUELIST_CONSTANTS.waylay.convergentLength * 0.5);
      ring.position.set(center.x, this.playerPos.y + 0.1, center.z);
      this.scene.add(ring);
      this.delayedExplosions.push({
        timer: DUELIST_CONSTANTS.waylay.convergentWindupSec,
        pos: this.playerPos.clone(),
        kind: 'waylay_x',
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        yaw: this.playerYaw,
        dir: fwd,
        spec,
        casterAgentId: 'waylay',
        ringMesh: ring,
      });
      audioEngine.playAbility('recon');

    // --- HUSH ---
    } else if (abilityId === 'hush_q' || abilityId === 'hush_e') {
      // LMB throw (2.5s max flight, bouncing) / RMB 8s Standby (weapons usable, key recast launches & guides!)
      if (button === 'primary') {
        this.launchHushOrb(abilityId, lookDir, false);
      } else {
        this.spawnHushStandbyOrb(abilityId === 'hush_q' ? 'Q' : 'E');
      }
    } else if (abilityId === 'hush_x') {
      // Suspension: launch large crosshair-guided pink orb (max 6s / 50m; X or LMB recast detonates!)
      this.spawnProjectile('levitate_orb', this.playerPos, lookDir, DUELIST_CONSTANTS.hush.suspensionMaxRange / DUELIST_CONSTANTS.hush.suspensionMaxFlightSec + 5.5, this.playerTeam, 'YOU', spec, 0.0, true, 'X', 'hush');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'hush_x';
        proj.guided = true;
        proj.life = DUELIST_CONSTANTS.hush.suspensionMaxFlightSec;
        proj.traveledDist = 0;
        proj.maxRange = DUELIST_CONSTANTS.hush.suspensionMaxRange;
        proj.bouncesLeft = 0;
      }
      audioEngine.playAbility('recon');
    }

    this.emitHud();
  }

  private fireJettBladeStorm(rightClickBurst: boolean) {
    if (this.jettKnivesRemaining <= 0 || this.fireCooldown > 0) return;
    const count = rightClickBurst ? this.jettKnivesRemaining : 1;
    this.jettKnivesRemaining = Math.max(0, this.jettKnivesRemaining - count);
    this.fireCooldown = rightClickBurst ? 0.45 : 0.14;

    const baseDir = this.getPlayerLookDir();
    const start = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(_euler).normalize();
    const upVec = new THREE.Vector3(0, 1, 0).applyEuler(_euler).normalize();

    for (let i = 0; i < count; i++) {
      const d = baseDir.clone();
      if (rightClickBurst) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const rad = 0.032 + Math.random() * 0.048;
        d.addScaledVector(rightVec, Math.cos(ang) * rad)
          .addScaledVector(upVec, Math.sin(ang) * rad)
          .normalize();
      }
      // Single LMB knife has STRICT ZERO spread even while moving or airborne!
      this.firePreciseDuelistRay(start, d, 75, 0x38bdf8, (zone) => getJettKnifeDamage(zone));
    }

    audioEngine.playGunshot('sheriff');
    if (this.jettKnivesRemaining <= 0) {
      this.jettKnivesEquipped = false;
      this.equipSlot(this.activeSlot);
    }
    this.emitHud();
  }

  private fireRazeShowstopper() {
    if (!this.razeRocketEquipped || this.razeRocketTimer <= 0) return;
    const spec = getAbilitySpec('raze_x', 'damage');
    const lookDir = this.getPlayerLookDir();
    this.razeRocketTimer = 0;
    this.razeRocketEquipped = false;
    this.spawnProjectile(
      'rocket',
      this.playerPos,
      lookDir,
      DUELIST_CONSTANTS.raze.showstopperRecoilSpeed * 4.8,
      this.playerTeam,
      'YOU',
      spec,
      0.0,
      true,
      'X',
      'raze'
    );
    const proj = this.projectiles[this.projectiles.length - 1];
    if (proj) {
      proj.abilityId = 'raze_x';
      proj.vel.copy(lookDir).multiplyScalar(36.0);
      proj.gravity = 0;
      proj.life = 4.0;
    }
    // Recoil pushback on Raze
    const horizBack = new THREE.Vector3(-lookDir.x, 0, -lookDir.z);
    if (horizBack.lengthSq() > 0.001) horizBack.normalize();
    this.dashVel.copy(horizBack).multiplyScalar(DUELIST_CONSTANTS.raze.showstopperRecoilSpeed);
    this.dashTimer = 0.16;
    if (lookDir.y < -0.25) {
      this.playerVel.y = Math.max(this.playerVel.y, 6.2);
      this.playerGrounded = false;
    }
    audioEngine.playAbility('shock');
    this.equipSlot(this.activeSlot);
    this.emitHud();
  }

  private tryNeonSlide() {
    if (this.neonSlideTimer > 0 || this.neonSlideCharges <= 0 || !this.playerGrounded) {
      audioEngine.playUiClick(false);
      return;
    }
    this.neonSlideCharges -= 1;
    const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
    const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);
    _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    this.neonSlideDir.set(0, 0, 0);
    if (moveX === 0 && moveZ === 0) this.neonSlideDir.copy(_forward);
    else this.neonSlideDir.addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX).normalize();
    this.neonSlideTimer = DUELIST_CONSTANTS.neon.slideDurationSec;
    this.dashSpeedEffect = 0.95;
    if (this.neonHighGearActive) {
      // Sliding out of High Gear draws weapon in 0.2s with full stopped accuracy during slide!
      this.neonHighGearActive = false;
      this.equipTimer = DUELIST_CONSTANTS.neon.slideWeaponDrawSec;
    }
    audioEngine.playAbility('dash');
    this.emitHud();
  }

  private fireNeonOverdriveBeam() {
    if (this.neonOverdriveTimer <= 0 || this.neonOverdriveBeamCooldown > 0) return;
    this.neonOverdriveBeamCooldown = DUELIST_CONSTANTS.neon.overdriveFireIntervalSec;

    const d = this.getPlayerLookDir();
    // Running & sliding have ZERO spread; jumping has large spread!
    if (!this.playerGrounded) {
      _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
      const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(_euler).normalize();
      const upVec = new THREE.Vector3(0, 1, 0).applyEuler(_euler).normalize();
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * DUELIST_CONSTANTS.neon.overdriveJumpSpreadRad;
      d.addScaledVector(rightVec, Math.cos(ang) * rad)
        .addScaledVector(upVec, Math.sin(ang) * rad)
        .normalize();
    }
    const start = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    this.firePreciseDuelistRay(start, d, 48, 0x38bdf8, (zone) => getNeonOverdriveDamage(zone));
    audioEngine.playAbility('shock');
  }

  private firePreciseDuelistRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number,
    beamColor: number,
    damageByZone: (zone: 'head' | 'body' | 'limb') => number
  ) {
    let maxDist = maxRange;
    if (this.driveArena) {
      const dHit = this.driveArena.physics.raycast(origin, dir, maxRange);
      if (dHit) maxDist = dHit.dist;
    } else {
      _raycaster.set(origin, dir);
      _raycaster.far = maxRange;
      const worldHits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
      if (worldHits.length > 0) maxDist = worldHits[0].distance;
    }
    // Check Iso Q Contingency bulletproof walls
    const wallHit = this.checkBulletAgainstIsoWalls(origin, dir, maxDist);
    if (wallHit && wallHit.dist < maxDist) {
      maxDist = wallHit.dist;
      this.spawnTracer(origin, wallHit.point, beamColor, { isAbilityBeam: true });
      this.spawnImpact(wallHit.point, 0x818cf8);
      return;
    }

    // Raycast actors with real head/body/limb hitboxes
    const enemyMeshes: THREE.Object3D[] = [];
    this.actors.forEach((b) => {
      if (b.alive && b.team !== this.playerTeam) enemyMeshes.push(b.model.root);
    });
    _raycaster.set(origin, dir);
    _raycaster.far = maxDist;
    const hits = _raycaster.intersectObjects(enemyMeshes, true);
    if (hits.length > 0) {
      const hit = hits[0];
      const hitActor = this.findActorFromObject(hit.object);
      const end = hit.point.clone();
      this.spawnTracer(origin, end, beamColor, { isAbilityBeam: true });
      if (hitActor) {
        const hitZone = (hit.object.userData.hitZone as 'head' | 'body' | 'limb') || 'body';
        const isHead = hitZone === 'head';
        this.applyDamageToActor(hitActor, damageByZone(hitZone), isHead, 'YOU', this.playerTeam, 'ability', hitZone);
        this.spawnImpact(end, isHead ? 0xff4655 : beamColor, isHead ? 1.25 : 0.9);
        return;
      }
    }
    const end = origin.clone().addScaledVector(dir, maxDist);
    this.spawnTracer(origin, end, beamColor, { isAbilityBeam: true });
    this.spawnImpact(end, beamColor, 0.7);
  }

  private checkBulletAgainstIsoWalls(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { point: THREE.Vector3; dist: number } | null {
    const bulletWalls = this.curtainWalls.filter((cw) => cw.blocksBullets);
    if (bulletWalls.length === 0) return null;
    _raycaster.set(origin, dir);
    _raycaster.far = maxDist;
    const hits = _raycaster.intersectObjects(
      bulletWalls.map((cw) => cw.mesh),
      false
    );
    if (hits.length > 0) {
      return { point: hits[0].point.clone(), dist: hits[0].distance };
    }
    return null;
  }

  private detonateRazeBlastPack(
    satPos: THREE.Vector3,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    ownerIsLocal: boolean
  ) {
    this.detonateShock(
      satPos,
      ownerTeam,
      ownerName,
      DUELIST_CONSTANTS.raze.blastPackDamage,
      DUELIST_CONSTANTS.raze.blastPackRadius,
      spec.color,
      spec
    );
    // Raze self-launch: ZERO self-damage, strong directional leap away from pack + upward boost!
    if (ownerIsLocal && this.playerAlive) {
      const toPlayer = this.playerPos.clone().setY(this.playerPos.y + 0.9).sub(satPos);
      const dist = toPlayer.length();
      if (dist <= DUELIST_CONSTANTS.raze.blastPackRadius + 1.2) {
        const horiz = new THREE.Vector3(toPlayer.x, 0, toPlayer.z);
        if (horiz.lengthSq() < 0.04) {
          horiz.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
        } else {
          horiz.normalize();
        }
        const falloff = THREE.MathUtils.clamp(1.15 - dist / 6.5, 0.55, 1.0);
        this.dashVel.copy(horiz).multiplyScalar(19.5 * falloff);
        this.dashTimer = 0.30;
        this.playerVel.y = Math.max(this.playerVel.y, 11.4 * falloff);
        this.playerGrounded = false;
        this.dashSpeedEffect = 1.0;
      }
    }
    audioEngine.playAbility('shock');
  }

  private spawnRazeBoomBot(
    originPos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    ownerIsLocal: boolean
  ) {
    const depId = `seeker_boombot_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const root = buildSeekerModel('raze_boombot', 0xf97316, depId);
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    const start = originPos.clone().addScaledVector(fwd, 1.2);
    start.y = this.getSupportHeight(start.x, start.z, originPos.y + 1.5, 0.35);
    root.position.copy(start);
    root.rotation.y = yaw;
    this.scene.add(root);
    this.seekers.push({
      mesh: root,
      pos: start,
      vel: fwd.multiplyScalar(DUELIST_CONSTANTS.raze.boomBotPatrolSpeed),
      life: DUELIST_CONSTANTS.raze.boomBotDurationSec,
      radius: spec.radius || 3.8,
      damage: DUELIST_CONSTANTS.raze.boomBotDamage,
      ownerTeam,
      ownerName,
      ownerIsLocal,
      abilityId: 'raze_c',
      isBoomBot: true,
      lockedTargetId: null,
      warnTimer: 0,
      hp: DUELIST_CONSTANTS.raze.boomBotHp,
      maxHp: DUELIST_CONSTANTS.raze.boomBotHp,
      deployableId: depId,
    });
  }

  private spawnReynaSoulOrb(pos: THREE.Vector3) {
    const mesh = buildDeployableModel('reyna_soul_orb', 0xc084fc, 0x7e22ce);
    const orbPos = pos.clone().setY(pos.y + 1.45);
    mesh.position.copy(orbPos);
    this.scene.add(mesh);
    this.reynaSoulOrbs.push({
      id: `soul_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      pos: orbPos,
      life: DUELIST_CONSTANTS.reyna.soulOrbLifetimeSec,
      mesh,
    });
    this.reynaSoulOrbTimer = Math.max(this.reynaSoulOrbTimer, DUELIST_CONSTANTS.reyna.soulOrbLifetimeSec);
  }

  private findVisibleReynaSoulOrb(requireLooking: boolean): number {
    if (this.reynaSoulOrbs.length === 0) return -1;
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const look = this.getPlayerLookDir();
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < this.reynaSoulOrbs.length; i++) {
      const orb = this.reynaSoulOrbs[i];
      const dist = eye.distanceTo(orb.pos);
      if (dist > DUELIST_CONSTANTS.reyna.soulOrbUseRange) continue;
      if (!this.hasLineOfSight(this.playerPos, orb.pos)) continue;
      const toOrb = orb.pos.clone().sub(eye).normalize();
      const dot = toOrb.dot(look);
      if (requireLooking && dot < 0.72) continue;
      if (dot > bestScore) {
        bestScore = dot;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private startReynaDevour(orbPos: THREE.Vector3) {
    if (this.reynaDevourTether) this.disposeObj(this.reynaDevourTether.mesh);
    const mat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.82 });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), mat);
    this.scene.add(mesh);
    this.reynaDevourTether = {
      orbPos: orbPos.clone(),
      timer: DUELIST_CONSTANTS.reyna.devourDurationSec,
      mesh,
    };
    this.healMaxCap = DUELIST_CONSTANTS.reyna.devourMaxHp;
    this.healRemaining = Math.max(this.healRemaining, 100);
    this.reynaOverhealDecayDelay = 5.0;
    this.healFlash = 0.9;
    audioEngine.playAbility('heal');
  }

  private spawnReynaLeerEye(pos: THREE.Vector3, ownerTeam: Team) {
    const id = `leer_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const eyeMesh = buildDeployableModel('reyna_leer', 0xc084fc, 0x9333ea);
    eyeMesh.position.copy(pos);
    tagDeployableId(eyeMesh, 'reynaLeerId', id);
    this.scene.add(eyeMesh);
    this.reynaLeerEyes.push({
      id,
      pos: pos.clone(),
      life: DUELIST_CONSTANTS.reyna.leerDurationSec,
      hp: DUELIST_CONSTANTS.reyna.leerHp,
      ownerTeam,
      mesh: eyeMesh,
    });
  }

  // ============================================================================
  // Patch 13.11 Controller Activation Controls, Tactical Maps, 3D Smokes & Effects
  // ============================================================================

  private triggerControllerAbility(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ) {
    const cfg = getControllerControlConfig(def.id);
    if (!cfg) return;

    // 1. Omen X From the Shadows active channel -> pressing X again cancels the teleport and returns Omen safely!
    if (def.id === 'omen_x' && this.omenShadowState) {
      this.cancelOmenShadowTeleport(false);
      return;
    }

    // 2. Omen E / Harbor E 3D smoke placement active -> pressing E confirms and launches the smoke!
    if ((def.id === 'omen_e' || def.id === 'harbor_e') && this.smoke3dPlacementState) {
      this.confirm3dSmokePlacement();
      return;
    }

    // 3. Harbor E (Cove) active smoke on map -> pressing E again hardens it into a destructible 500HP bulletproof shield!
    if (
      def.id === 'harbor_e' &&
      this.playerAlive &&
      this.harborCoveSmokeId &&
      !this.harborCoveShieldActive
    ) {
      const coveSmoke = this.smokes.find((s) => s.id === this.harborCoveSmokeId && s.life > 0);
      if (coveSmoke) {
        this.harborCoveShieldActive = true;
        const depId = `dep_harbor_cove_shield_${Date.now()}`;
        const shieldMesh = buildDeployableModel('harbor_cove_shield', 0x5eead4, 0x0d9488, depId, {
          radius: coveSmoke.baseRadius * 1.03,
        });
        shieldMesh.position.copy(coveSmoke.pos);
        this.scene.add(shieldMesh);
        this.deployables.push({
          id: depId,
          abilityId: 'harbor_e',
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          pos: coveSmoke.pos.clone(),
          hp: CONTROLLER_CONSTANTS.harbor.coveShieldHp,
          maxHp: CONTROLLER_CONSTANTS.harbor.coveShieldHp,
          life: coveSmoke.life,
          mesh: shieldMesh,
        });
        this.harborCoveSmokeId = null;
        audioEngine.playAbility('wall');
        this.controllerIntelAlert = {
          textJa: 'コーヴ: 表面を硬質化し防弾シールド(500HP)を展開！',
          timer: 2.6,
        };
        this.emitHud();
        return;
      }
    }

    // 4. Harbor X (Reckoning) wave advancing -> pressing X again stops the wave in place!
    if (def.id === 'harbor_x' && this.playerAlive) {
      const wave = this.controllerBeacons.find(
        (cb) => cb.kind === 'harbor_reckoning' && cb.ownerIsLocal && !cb.stopped
      );
      if (wave) {
        wave.stopped = true;
        audioEngine.playUiClick(true);
        this.controllerIntelAlert = {
          textJa: 'レコニング: 水の奔流を現在地に停止',
          timer: 2.2,
        };
        this.emitHud();
        return;
      }
    }

    // 5. Viper Q (Poison Cloud) & E (Toxic Screen): once emitter is deployed, pressing Q/E toggles gas ON/OFF!
    if (def.id === 'viper_q' && this.viperOrbState) {
      const orb = this.viperOrbState;
      if (!orb.active && this.viperFuel < 5) {
        audioEngine.playUiClick(false);
        return;
      }
      orb.active = !orb.active;
      if (orb.active) {
        const sid = this.spawnSmokeSphere(
          orb.pos,
          CONTROLLER_CONSTANTS.viper.orbRadius,
          15.0,
          0x22c55e,
          0x14532d
        );
        orb.smokeId = sid;
        audioEngine.playAbility('smoke');
      } else if (orb.smokeId) {
        const sm = this.smokes.find((s) => s.id === orb.smokeId);
        if (sm) sm.life = Math.min(sm.life, 0.35);
        orb.smokeId = null;
        audioEngine.playUiClick(true);
      }
      this.emitHud();
      return;
    }
    if (def.id === 'viper_e' && this.viperWallState) {
      if (!this.viperWallState.active && this.viperFuel < 5) {
        audioEngine.playUiClick(false);
        return;
      }
      this.viperWallState.active = !this.viperWallState.active;
      this.setViperWallActiveMeshes(this.viperWallState.active);
      audioEngine.playAbility(this.viperWallState.active ? 'wall' : 'smoke');
      this.emitHud();
      return;
    }

    // 6. Astra X (Astral Form): toggles top-down free-flight Astral Form at any time!
    if (def.id === 'astra_x') {
      if (!this.playerAlive) return;
      this.astraAstralForm = !this.astraAstralForm;
      this.astraDivideMode = false;
      this.astraDivideStart = null;
      this.armedAbility = null;
      if (this.astraAstralForm) {
        this.astraCamPos.set(this.playerPos.x, 19.5, this.playerPos.z);
        const eSt = this.abilities.find((a) => a.key === 'E');
        this.astraStarsRemaining = Math.max(this.astraStarsRemaining, eSt?.charges ?? 0);
      }
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 7. Astra C (Gravity Well), Q (Nova Pulse), E (Nebula): remote activation on targeted placed Star!
    if (cfg.mode === 'star_remote') {
      if (!this.playerAlive) return;
      const starIdx = this.findTargetedAstraStar();
      if (starIdx < 0) {
        this.controllerIntelAlert = {
          textJa: 'アストラ: 配置済みの「星」にクロスヘアを合わせて発動してください（[X]で星を配置）',
          timer: 2.5,
        };
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      const star = this.astraPlacedStars[starIdx];
      if (star.armTimer > 0) {
        this.controllerIntelAlert = {
          textJa: `アストラ: 星の起動準備中 (${star.armTimer.toFixed(1)}s)`,
          timer: 1.5,
        };
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!infiniteAbil && (state.charges <= 0 || state.cooldownRemaining > 0)) {
        audioEngine.playUiClick(false);
        return;
      }
      const starPos = star.pos.clone();
      this.disposeObj(star.mesh);
      this.astraPlacedStars.splice(starIdx, 1);
      if (!infiniteAbil) {
        state.charges = Math.max(0, state.charges - 1);
        if (def.cooldown && state.charges === 0) state.cooldownRemaining = def.cooldown;
      }
      this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;

      if (def.id === 'astra_c') {
        // Gravity Well: 2.75s inward pull -> bursts applying 5s Vulnerable (2x)
        this.spawnControllerBeacon({
          kind: 'astra_gravity',
          pos: starPos,
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          ownerIsLocal: true,
          warmupTimer: 0,
          pulseTimer: 0,
          pulsesLeft: 1,
          activeTimer: CONTROLLER_CONSTANTS.astra.gravityPullSec,
          radius: CONTROLLER_CONSTANTS.astra.gravityRadius,
          damage: 0,
          color: 0xa855f7,
        });
        audioEngine.playAbility('recon');
      } else if (def.id === 'astra_q') {
        // Nova Pulse: 1.25s charge -> 2.5s stun
        this.spawnControllerBeacon({
          kind: 'astra_nova',
          pos: starPos,
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          ownerIsLocal: true,
          warmupTimer: CONTROLLER_CONSTANTS.astra.novaChargeSec,
          pulseTimer: 0,
          pulsesLeft: 1,
          activeTimer: 0.5,
          radius: CONTROLLER_CONSTANTS.astra.novaRadius,
          damage: 0,
          color: 0xc084fc,
        });
        audioEngine.playAbility('shock');
      } else if (def.id === 'astra_e') {
        // Nebula: 14.25s purple hollow smoke
        this.spawnSmokeSphere(
          starPos,
          CONTROLLER_CONSTANTS.astra.nebulaRadius,
          CONTROLLER_CONSTANTS.astra.nebulaDurationSec,
          0x9333ea,
          0x3b0764
        );
        audioEngine.playAbility('smoke');
      }
      this.emitHud();
      return;
    }

    // 8. Clove C (Pick-Me-Up): instant cast ONLY after scoring a kill or damage assist!
    if (cfg.mode === 'instant_kill_window') {
      if (!this.playerAlive) return;
      if (this.clovePickMeUpWindowTimer <= 0 && !infiniteAbil) {
        this.controllerIntelAlert = {
          textJa: 'ピック・ミー・アップ: キルまたはダメージアシスト獲得後に発動可能',
          timer: 2.4,
        };
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!infiniteAbil && state.charges <= 0) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!infiniteAbil) state.charges = Math.max(0, state.charges - 1);
      this.clovePickMeUpWindowTimer = 0;
      this.cloveOverhealTimer = CONTROLLER_CONSTANTS.clove.pickMeUpDurationSec;
      this.hp = Math.min(100 + CONTROLLER_CONSTANTS.clove.pickMeUpOverheal, this.hp + CONTROLLER_CONSTANTS.clove.pickMeUpOverheal);
      this.healFlash = 0.85;
      this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // 9. Clove X (Not Dead Yet): instant cast ONLY while dead during the post-death grace window!
    if (cfg.mode === 'dead_instant') {
      if (this.playerAlive || this.cloveDeadUltGraceTimer <= 0) {
        this.controllerIntelAlert = {
          textJa: 'ノット・デッド・イェット: デス直後の猶予時間内に[X]で自己蘇生',
          timer: 2.4,
        };
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!infiniteAbil && (state.charges <= 0 || this.ultPoints < this.ultMaxPoints)) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!infiniteAbil) {
        state.charges = 0;
        this.ultPoints = 0;
      }
      this.cloveDeadUltGraceTimer = 0;
      this.playerAlive = true;
      this.hp = 100;
      this.shield = Math.max(this.shield, 50);
      this.maxShield = Math.max(this.maxShield, 50);
      this.cloveGhostTimer = CONTROLLER_CONSTANTS.clove.notDeadYetGhostSec;
      this.playerInvulnTimer = CONTROLLER_CONSTANTS.clove.notDeadYetGhostSec;
      this.cloveReviveTimer =
        CONTROLLER_CONSTANTS.clove.notDeadYetGhostSec + CONTROLLER_CONSTANTS.clove.notDeadYetTimerSec;
      this.controllerMapState = null;
      this.healFlash = 1.0;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0xf472b6);
      this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // 10. Tactical Map Overlay mode (Brimstone E/X, Omen X, Clove E alive or dead, Miks E)
    if (cfg.mode === 'equip_map') {
      if (this.controllerMapState && this.controllerMapState.key === key) {
        this.controllerMapState = null;
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!this.playerAlive) {
        // Clove E (Ruse) while dead: allowed 1 time within 50m of death position!
        if (def.id !== 'clove_e' || this.cloveDeadSmokeUsed) {
          audioEngine.playUiClick(false);
          return;
        }
      } else {
        if (!infiniteAbil) {
          if (key === 'X' && this.ultPoints < this.ultMaxPoints && state.charges <= 0) {
            audioEngine.playUiClick(false);
            return;
          }
          if (state.charges <= 0 || state.cooldownRemaining > 0) {
            audioEngine.playUiClick(false);
            return;
          }
        }
      }
      this.openControllerMap(key, def, state, infiniteAbil);
      return;
    }

    // 11. 3D Smoke Placement mode (Omen E Dark Cover & Harbor E Cove)
    if (cfg.mode === 'equip_3d_smoke') {
      if (!this.playerAlive) return;
      if (!infiniteAbil && (state.charges <= 0 || state.cooldownRemaining > 0)) {
        audioEngine.playUiClick(false);
        return;
      }
      this.enter3dSmokePlacement(key, def.id === 'omen_e' ? 'omen' : 'harbor');
      return;
    }

    // 12. Standard Equip / Marker mode (Brimstone C/Q, Omen C/Q, Viper C/Q/E/X, Harbor C/Q/X, Clove Q, Miks C/Q/X)
    if (!this.playerAlive) return;
    if (this.armedAbility && this.armedAbility.key === key) {
      this.armedAbility = null;
      if (this.controllerMarkerMesh) {
        this.disposeObj(this.controllerMarkerMesh);
        this.controllerMarkerMesh = null;
      }
      audioEngine.playUiClick(false);
      this.emitHud();
      return;
    }
    if (!infiniteAbil) {
      if (key === 'X' && this.ultPoints < this.ultMaxPoints && state.charges <= 0) {
        audioEngine.playUiClick(false);
        return;
      }
      if (state.charges <= 0 || state.cooldownRemaining > 0) {
        audioEngine.playUiClick(false);
        return;
      }
    }
    this.armedAbility = {
      key,
      abilityId: def.id,
      nameJa: def.nameJa,
      hintJa: cfg.hintJa,
      expireTimer: 15.0,
    };
    this.isScoped = false;
    this.isAds = false;
    this.scopeZoomLevel = 1;
    this.updateCameraFov();
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private openControllerMap(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ) {
    this.armedAbility = null;
    const origin = this.playerAlive ? this.playerPos : this.cloveDeathPos;
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    if (def.id === 'brimstone_e') {
      const maxT = infiniteAbil
        ? CONTROLLER_CONSTANTS.brimstone.skySmokeMaxTargets
        : Math.min(CONTROLLER_CONSTANTS.brimstone.skySmokeMaxTargets, Math.max(1, state.charges));
      this.controllerMapState = {
        mode: 'brimstone_smoke',
        titleJa: 'スカイスモーク — タクティカルマップ',
        hintJa: '[左クリック] スモーク地点を指定(最大3箇所) · [右クリック] 一斉投下 · [E] キャンセル',
        key,
        rangeMeters: CONTROLLER_CONSTANTS.brimstone.skySmokeMapRange,
        fullMap: false,
        cursorX: origin.x + fwdX * 10,
        cursorZ: origin.z + fwdZ * 10,
        targets: [],
        maxTargets: maxT,
      };
    } else if (def.id === 'brimstone_x') {
      this.controllerMapState = {
        mode: 'brimstone_orbital',
        titleJa: 'オービタルストライク — 目標照射システム',
        hintJa: '[左クリック] レーザー照射地点を決定（2秒警告後に3.5秒照射） · [X] キャンセル',
        key,
        rangeMeters: CONTROLLER_CONSTANTS.brimstone.orbitalMapRange,
        fullMap: false,
        cursorX: origin.x + fwdX * 12,
        cursorZ: origin.z + fwdZ * 12,
        targets: [],
        maxTargets: 1,
      };
    } else if (def.id === 'omen_x') {
      this.controllerMapState = {
        mode: 'omen_ult',
        titleJa: 'フロム・ザ・シャドウズ — 全域マップ',
        hintJa: '[左クリック] マップ上の任意地点へ影テレポート開始（4秒間・[X]でキャンセル可）',
        key,
        rangeMeters: CONTROLLER_CONSTANTS.omen.shadowMapRange,
        fullMap: true,
        cursorX: origin.x + fwdX * 14,
        cursorZ: origin.z + fwdZ * 14,
        targets: [],
        maxTargets: 1,
      };
    } else if (def.id === 'clove_e') {
      const maxT = !this.playerAlive
        ? 1
        : infiniteAbil
        ? 2
        : Math.min(2, Math.max(1, state.charges));
      this.controllerMapState = {
        mode: 'clove_smoke',
        titleJa: this.playerAlive ? 'ルース — スモーク展開マップ (13.5秒)' : 'ルース (デス後展開) — 周囲50mマップ (6.0秒・1回のみ)',
        hintJa: '[左クリック] 地点指定 · [右クリック] スモーク展開 · [E] キャンセル',
        key,
        rangeMeters: CONTROLLER_CONSTANTS.clove.ruseMapRange,
        fullMap: false,
        cursorX: origin.x + fwdX * 10,
        cursorZ: origin.z + fwdZ * 10,
        targets: [],
        maxTargets: maxT,
      };
    } else if (def.id === 'miks_e') {
      const maxT = infiniteAbil ? 2 : Math.min(2, Math.max(1, state.charges));
      this.controllerMapState = {
        mode: 'miks_smoke',
        titleJa: 'ウェーブフォーム — 音響スモークマップ (15秒)',
        hintJa: '[左クリック] 地点指定 · [右クリック] ウェーブフォーム展開 · [E] キャンセル',
        key,
        rangeMeters: CONTROLLER_CONSTANTS.miks.waveformMapRange,
        fullMap: false,
        cursorX: origin.x + fwdX * 10,
        cursorZ: origin.z + fwdZ * 10,
        targets: [],
        maxTargets: maxT,
      };
    }
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private handleControllerMapClick(button: 'primary' | 'secondary') {
    const m = this.controllerMapState;
    if (!m) return;
    const state = this.abilities.find((a) => a.key === m.key);
    const agentCfg = AGENTS[this.playerAgent];
    const def = agentCfg.abilities.find((a) => a.key === m.key);
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);

    if (m.mode === 'brimstone_orbital') {
      if (button !== 'primary') {
        this.controllerMapState = null;
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!infiniteAbil && state) {
        state.charges = 0;
        this.ultPoints = 0;
      }
      const gy = this.getSupportHeight(m.cursorX, m.cursorZ, this.playerPos.y + 4.0, 0.3);
      const strikePos = new THREE.Vector3(m.cursorX, Math.max(0, gy) + 0.1, m.cursorZ);
      this.spawnControllerBeacon({
        kind: 'brimstone_orbital',
        pos: strikePos,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: CONTROLLER_CONSTANTS.brimstone.orbitalWarnSec,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: CONTROLLER_CONSTANTS.brimstone.orbitalDurationSec,
        radius: CONTROLLER_CONSTANTS.brimstone.orbitalRadius,
        damage: CONTROLLER_CONSTANTS.brimstone.orbitalDps,
        color: 0xf97316,
      });
      this.controllerMapState = null;
      this.matchAbilityUsage.X = (this.matchAbilityUsage.X ?? 0) + 1;
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    if (m.mode === 'omen_ult') {
      if (button !== 'primary') {
        this.controllerMapState = null;
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (!infiniteAbil && state) {
        state.charges = 0;
        this.ultPoints = 0;
      }
      const gy = this.getSupportHeight(m.cursorX, m.cursorZ, this.playerPos.y + 4.0, 0.35);
      const targetPos = new THREE.Vector3(m.cursorX, Math.max(0, gy), m.cursorZ);
      const returnPos = this.playerPos.clone();
      const shadeGroup = new THREE.Group();
      const bodyMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.36, 1.05, 8, 12),
        new THREE.MeshStandardMaterial({
          color: 0x312e81,
          emissive: 0x6366f1,
          emissiveIntensity: 0.85,
          transparent: true,
          opacity: 0.86,
        })
      );
      bodyMesh.position.y = 0.9;
      const depId = `dep_omen_shade_${Date.now()}`;
      bodyMesh.userData.deployableId = depId;
      shadeGroup.add(bodyMesh);
      shadeGroup.position.copy(targetPos);
      this.scene.add(shadeGroup);
      this.deployables.push({
        id: depId,
        abilityId: 'omen_x',
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        pos: targetPos.clone(),
        hp: CONTROLLER_CONSTANTS.omen.shadowHp,
        maxHp: CONTROLLER_CONSTANTS.omen.shadowHp,
        life: CONTROLLER_CONSTANTS.omen.shadowChannelSec + 0.5,
        mesh: shadeGroup,
      });
      this.omenShadowState = {
        timer: CONTROLLER_CONSTANTS.omen.shadowChannelSec,
        targetPos,
        returnPos,
        depId,
        mesh: shadeGroup,
      };
      this.playerPos.copy(targetPos);
      this.playerVel.set(0, 0, 0);
      this.controllerMapState = null;
      this.matchAbilityUsage.X = (this.matchAbilityUsage.X ?? 0) + 1;
      audioEngine.playAbility('dash');
      this.emitHud();
      return;
    }

    // Smoke map modes: Brimstone E, Clove E, Miks E -> LMB pins target(s), RMB deploys!
    if (button === 'primary') {
      if (m.targets.length < m.maxTargets) {
        m.targets.push({ x: m.cursorX, z: m.cursorZ });
        audioEngine.playUiClick(true);
        this.emitHud();
      } else {
        // Replace last pin if already at maxTargets
        m.targets[m.targets.length - 1] = { x: m.cursorX, z: m.cursorZ };
        audioEngine.playUiClick(true);
        this.emitHud();
      }
      return;
    }

    // RMB: deploy pinned targets (if none pinned yet, deploy at current cursor position!)
    const toDeploy = m.targets.length > 0 ? [...m.targets] : [{ x: m.cursorX, z: m.cursorZ }];
    const count = toDeploy.length;
    if (!this.playerAlive && m.mode === 'clove_smoke') {
      this.cloveDeadSmokeUsed = true;
    } else if (!infiniteAbil && state) {
      state.charges = Math.max(0, state.charges - count);
      if (def?.cooldown && state.charges < (def.maxCharges ?? 2) && state.cooldownRemaining <= 0) {
        state.cooldownRemaining = def.cooldown;
      }
    }

    for (const pt of toDeploy) {
      const refY = this.playerAlive ? this.playerPos.y : this.cloveDeathPos.y;
      const gy = this.getSupportHeight(pt.x, pt.z, refY + 4.0, 0.3);
      const smokePos = new THREE.Vector3(pt.x, Math.max(0, gy) + 1.5, pt.z);
      if (m.mode === 'brimstone_smoke') {
        // 1.0s sky drop delay -> 19.25s dense dark-gray smoke
        this.spawnControllerBeacon({
          kind: 'brimstone_smoke_drop',
          pos: new THREE.Vector3(pt.x, Math.max(0, gy) + 0.1, pt.z),
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          ownerIsLocal: true,
          warmupTimer: CONTROLLER_CONSTANTS.brimstone.skySmokeDeployDelaySec,
          pulseTimer: 0,
          pulsesLeft: 1,
          activeTimer: 0.2,
          radius: CONTROLLER_CONSTANTS.brimstone.skySmokeRadius,
          damage: 0,
          color: 0x475569,
        });
      } else if (m.mode === 'clove_smoke') {
        const dur = this.playerAlive
          ? CONTROLLER_CONSTANTS.clove.ruseAliveDurationSec
          : CONTROLLER_CONSTANTS.clove.ruseDeadDurationSec;
        this.spawnSmokeSphere(
          smokePos,
          CONTROLLER_CONSTANTS.clove.ruseRadius,
          dur,
          0xf472b6,
          0x831843
        );
      } else if (m.mode === 'miks_smoke') {
        // Purple exterior + bright green interior hollow smoke for 15.0s
        this.spawnSmokeSphere(
          smokePos,
          CONTROLLER_CONSTANTS.miks.waveformRadius,
          CONTROLLER_CONSTANTS.miks.waveformDurationSec,
          0xa855f7,
          0x4ade80
        );
      }
    }
    this.controllerMapState = null;
    this.matchAbilityUsage.E = (this.matchAbilityUsage.E ?? 0) + 1;
    audioEngine.playAbility('smoke');
    this.emitHud();
  }

  private enter3dSmokePlacement(key: AbilityKey, agent: 'omen' | 'harbor') {
    this.armedAbility = null;
    if (this.smoke3dPlacementState) {
      this.disposeObj(this.smoke3dPlacementState.markerMesh);
      this.smoke3dPlacementState = null;
    }
    const radius =
      agent === 'omen'
        ? CONTROLLER_CONSTANTS.omen.darkCoverRadius
        : CONTROLLER_CONSTANTS.harbor.coveRadius;
    const markerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 22, 16),
      new THREE.MeshBasicMaterial({
        color: agent === 'omen' ? 0x818cf8 : 0x2dd4bf,
        wireframe: true,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.scene.add(markerMesh);
    this.smoke3dPlacementState = {
      agent,
      key,
      distance:
        agent === 'omen'
          ? CONTROLLER_CONSTANTS.omen.darkCoverStartRange
          : CONTROLLER_CONSTANTS.harbor.coveStartRange,
      minDistance:
        agent === 'omen'
          ? CONTROLLER_CONSTANTS.omen.darkCoverMinRange
          : CONTROLLER_CONSTANTS.harbor.coveMinRange,
      maxDistance:
        agent === 'omen'
          ? CONTROLLER_CONSTANTS.omen.darkCoverMaxRange
          : CONTROLLER_CONSTANTS.harbor.coveMaxRange,
      phasedView: false,
      markerMesh,
    };
    this.update3dSmokeMarkerPosition();
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private update3dSmokeMarkerPosition() {
    const st = this.smoke3dPlacementState;
    if (!st) return;
    const look = this.getPlayerLookDir();
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const rawTarget = eye.clone().addScaledVector(look, st.distance);
    const activeBounds = this.getActiveMapBounds();
    const tx = THREE.MathUtils.clamp(rawTarget.x, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
    const tz = THREE.MathUtils.clamp(rawTarget.z, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
    // Omen E & Harbor E settle onto walkable floor/terrain below the target marker
    const gy = this.getSupportHeight(tx, tz, Math.max(this.playerPos.y + 3.5, rawTarget.y + 2.0), 0.35);
    st.markerMesh.position.set(tx, Math.max(0, gy) + 1.5, tz);
  }

  private confirm3dSmokePlacement() {
    const st = this.smoke3dPlacementState;
    if (!st) return;
    this.update3dSmokeMarkerPosition();
    const deployPos = st.markerMesh.position.clone();
    const agent = st.agent;
    const key = st.key;
    this.disposeObj(st.markerMesh);
    this.smoke3dPlacementState = null;

    const state = this.abilities.find((a) => a.key === key);
    const def = AGENTS[this.playerAgent].abilities.find((a) => a.key === key);
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);
    if (!infiniteAbil && state) {
      state.charges = Math.max(0, state.charges - 1);
      if (def?.cooldown && state.cooldownRemaining <= 0) state.cooldownRemaining = def.cooldown;
    }

    if (agent === 'omen') {
      this.spawnSmokeSphere(
        deployPos,
        CONTROLLER_CONSTANTS.omen.darkCoverRadius,
        CONTROLLER_CONSTANTS.omen.darkCoverDurationSec,
        0x6366f1,
        0x1e1b4b
      );
    } else {
      const sid = this.spawnSmokeSphere(
        deployPos,
        CONTROLLER_CONSTANTS.harbor.coveRadius,
        CONTROLLER_CONSTANTS.harbor.coveDurationSec,
        0x14b8a6,
        0x042f2e
      );
      this.harborCoveSmokeId = sid;
      this.harborCoveShieldActive = false;
    }
    this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
    audioEngine.playAbility('smoke');
    this.emitHud();
  }

  private handleAstraAstralClick(button: 'primary' | 'secondary') {
    if (!this.astraAstralForm) return;
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);
    const xState = this.abilities.find((a) => a.key === 'X');

    if (button === 'secondary') {
      // RMB toggles Cosmic Divide ULT wall mode (requires X ult ready or infiniteAbilities)
      if (!this.astraDivideMode && !infiniteAbil && (!xState || xState.charges <= 0) && this.ultPoints < this.ultMaxPoints) {
        this.controllerIntelAlert = {
          textJa: 'コズミックディバイド: ULTポイントが不足しています',
          timer: 2.0,
        };
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      this.astraDivideMode = !this.astraDivideMode;
      this.astraDivideStart = null;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // LMB inside Astral Form:
    const activeBounds = this.getActiveMapBounds();
    const targetX = THREE.MathUtils.clamp(this.astraCamPos.x, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
    const targetZ = THREE.MathUtils.clamp(this.astraCamPos.z, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
    const gy = this.getSupportHeight(targetX, targetZ, this.playerPos.y + 4.0, 0.35);
    const groundPos = new THREE.Vector3(targetX, Math.max(0, gy) + 0.18, targetZ);

    if (this.astraDivideMode) {
      if (!this.astraDivideStart) {
        this.astraDivideStart = { x: targetX, z: targetZ };
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      // 2nd click -> connect Point A and Point B across the entire map!
      const dx = targetX - this.astraDivideStart.x;
      const dz = targetZ - this.astraDivideStart.z;
      const wallYaw = Math.hypot(dx, dz) > 0.2 ? Math.atan2(dx, dz) : this.playerYaw;
      const midX = (this.astraDivideStart.x + targetX) * 0.5;
      const midZ = (this.astraDivideStart.z + targetZ) * 0.5;
      const midPos = new THREE.Vector3(midX, Math.max(0, gy), midZ);
      if (!infiniteAbil && xState) {
        xState.charges = 0;
        this.ultPoints = 0;
      }
      this.spawnControllerBeacon({
        kind: 'astra_divide',
        pos: midPos,
        dir: new THREE.Vector3(Math.sin(wallYaw), 0, Math.cos(wallYaw)),
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: CONTROLLER_CONSTANTS.astra.divideWarmupSec,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: CONTROLLER_CONSTANTS.astra.divideDurationSec,
        radius: CONTROLLER_CONSTANTS.astra.divideLength * 0.5,
        damage: 0,
        color: 0xa855f7,
      });
      this.astraDivideMode = false;
      this.astraDivideStart = null;
      this.astraAstralForm = false;
      this.matchAbilityUsage.X = (this.matchAbilityUsage.X ?? 0) + 1;
      audioEngine.playAbility('wall');
      this.emitHud();
      return;
    }

    // Place an Astra Star at groundPos (max 4 placed stars)
    if (this.astraPlacedStars.length >= CONTROLLER_CONSTANTS.astra.maxStars) {
      this.controllerIntelAlert = {
        textJa: 'アストラ: 配置できる星は最大4個までです',
        timer: 2.0,
      };
      audioEngine.playUiClick(false);
      this.emitHud();
      return;
    }
    if (!infiniteAbil && this.astraStarsRemaining <= 0) {
      this.controllerIntelAlert = {
        textJa: 'アストラ: 所持している星がありません',
        timer: 2.0,
      };
      audioEngine.playUiClick(false);
      this.emitHud();
      return;
    }
    if (!infiniteAbil) {
      this.astraStarsRemaining = Math.max(0, this.astraStarsRemaining - 1);
    }
    const starMesh = buildDeployableModel('astra_star', 0xe879f9, 0xa855f7);
    starMesh.position.copy(groundPos);
    this.scene.add(starMesh);
    this.astraPlacedStars.push({
      id: `astra_star_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      pos: groundPos,
      armTimer: CONTROLLER_CONSTANTS.astra.starArmSec,
      mesh: starMesh,
    });
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private findTargetedAstraStar(): number {
    if (this.astraPlacedStars.length === 0) return -1;
    if (this.astraAstralForm) {
      let bestIdx = -1;
      let bestDist = 4.5;
      for (let i = 0; i < this.astraPlacedStars.length; i++) {
        const d = Math.hypot(
          this.astraPlacedStars[i].pos.x - this.astraCamPos.x,
          this.astraPlacedStars[i].pos.z - this.astraCamPos.z
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    }
    // Normal view: works through walls based on crosshair alignment!
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const look = this.getPlayerLookDir();
    let bestIdx = -1;
    let bestDot = 0.91;
    for (let i = 0; i < this.astraPlacedStars.length; i++) {
      const toStar = this.astraPlacedStars[i].pos.clone().sub(eye).normalize();
      const dot = toStar.dot(look);
      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private tryControllerInteractF(): boolean {
    // 1. Viper Q Poison Cloud emitter pickup within 3.6m
    if (this.playerAgent === 'viper' && this.viperOrbState) {
      const orb = this.viperOrbState;
      const d = Math.hypot(
        this.playerPos.x - orb.pos.x,
        this.playerPos.z - orb.pos.z
      );
      if (d <= CONTROLLER_CONSTANTS.viper.orbPickupRadius) {
        if (orb.smokeId) {
          const sm = this.smokes.find((s) => s.id === orb.smokeId);
          if (sm) sm.life = Math.min(sm.life, 0.25);
        }
        this.disposeObj(orb.mesh);
        this.viperOrbState = null;
        const qSt = this.abilities.find((a) => a.key === 'Q');
        if (qSt) qSt.charges = Math.max(1, qSt.charges);
        audioEngine.playWeaponPickup();
        this.controllerIntelAlert = {
          textJa: 'ポイズンクラウド発生器を回収しました',
          timer: 2.0,
        };
        this.emitHud();
        return true;
      }
    }

    // 2. Astra F-key Star recall (Dissipate: spawns 2.0s fake smoke and refunds star!)
    if (this.playerAgent === 'astra' && this.astraPlacedStars.length > 0) {
      const idx = this.findTargetedAstraStar();
      if (idx >= 0) {
        const star = this.astraPlacedStars[idx];
        const starPos = star.pos.clone();
        this.disposeObj(star.mesh);
        this.astraPlacedStars.splice(idx, 1);
        this.spawnSmokeSphere(
          starPos,
          CONTROLLER_CONSTANTS.astra.nebulaRadius,
          CONTROLLER_CONSTANTS.astra.starFakeSmokeSec,
          0xa855f7,
          0x581c87
        );
        this.astraStarsRemaining = Math.min(
          CONTROLLER_CONSTANTS.astra.maxStars,
          this.astraStarsRemaining + 1
        );
        audioEngine.playAbility('smoke');
        this.controllerIntelAlert = {
          textJa: 'ディシペイト: 星を回収し2秒間のフェイクスモークを展開',
          timer: 2.2,
        };
        this.emitHud();
        return true;
      }
    }
    return false;
  }

  private handleArmedControllerFire(mode: 'primary' | 'secondary') {
    const armed = this.armedAbility;
    if (!armed || !this.playerAlive) return;
    const { key, abilityId } = armed;
    const state = this.abilities.find((a) => a.key === key);
    const def = AGENTS[this.playerAgent].abilities.find((a) => a.key === key);
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);
    if (!state || !def) return;

    // Miks C (M-Pulse): RMB switches between Orange (Stun) and Green (Heal) without firing!
    if (abilityId === 'miks_c' && mode === 'secondary') {
      this.miksPulseMode = this.miksPulseMode === 'stun' ? 'heal' : 'stun';
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // Consume charge & clear armed state
    this.armedAbility = null;
    if (this.controllerMarkerMesh) {
      this.disposeObj(this.controllerMarkerMesh);
      this.controllerMarkerMesh = null;
    }
    if (!infiniteAbil) {
      if (key === 'X') {
        state.charges = 0;
        this.ultPoints = 0;
      } else {
        state.charges = Math.max(0, state.charges - 1);
        if (def.cooldown && state.cooldownRemaining <= 0) state.cooldownRemaining = def.cooldown;
      }
    }
    this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] ?? 0) + 1;
    const dir = this.getPlayerLookDir();
    const spec = getAbilitySpec(abilityId, def.effect);

    if (abilityId === 'brimstone_c') {
      // Throw Stim Beacon onto floor in front (12s duration, 5m radius)
      const fwd = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      const activeBounds = this.getActiveMapBounds();
      const bx = THREE.MathUtils.clamp(this.playerPos.x + fwd.x * 3.2, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
      const bz = THREE.MathUtils.clamp(this.playerPos.z + fwd.z * 3.2, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
      const gy = this.getSupportHeight(bx, bz, this.playerPos.y + 2.0, 0.3);
      this.spawnControllerBeacon({
        kind: 'brimstone_stim',
        pos: new THREE.Vector3(bx, Math.max(0, gy) + 0.08, bz),
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: 0,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: CONTROLLER_CONSTANTS.brimstone.stimDurationSec,
        radius: CONTROLLER_CONSTANTS.brimstone.stimRadius,
        damage: 0,
        color: 0xf59e0b,
      });
      audioEngine.playAbility('heal');
    } else if (abilityId === 'brimstone_q') {
      // Incendiary: bounces off walls, bursts on floor into 8s 60 DPS fire zone
      this.spawnProjectile('molotov', this.playerPos, dir, 22.0, this.playerTeam, 'YOU', spec, 10.5, true, 'Q', 'brimstone');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isBrimstoneMolly = true;
        pr.bouncesLeft = 2;
      }
      audioEngine.playAbility('shock');
    } else if (abilityId === 'omen_c') {
      // Shroud Step: 1.0s cast -> teleport to marker up to 15m
      const targetPos = this.computeControllerGroundMarkerPos(CONTROLLER_CONSTANTS.omen.shroudRange);
      this.omenShroudCastTimer = CONTROLLER_CONSTANTS.omen.shroudCastSec;
      this.omenShroudTargetPos = targetPos;
      this.spawnImpact(targetPos.clone().setY(targetPos.y + 0.5), 0x6366f1);
      audioEngine.playAbility('dash');
    } else if (abilityId === 'omen_q') {
      // Paranoia: wall- and floor-piercing shadow projectile (25m range, 2s nearsight 7m & deafen to all touched)
      this.spawnProjectile(
        'wave_blind',
        this.playerPos,
        dir,
        CONTROLLER_CONSTANTS.omen.paranoiaSpeed,
        this.playerTeam,
        'YOU',
        spec,
        0,
        true,
        'Q',
        'omen'
      );
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isOmenParanoia = true;
        pr.piercesWalls = true;
        pr.maxRange = CONTROLLER_CONSTANTS.omen.paranoiaRange;
        pr.life = CONTROLLER_CONSTANTS.omen.paranoiaRange / CONTROLLER_CONSTANTS.omen.paranoiaSpeed;
      }
      audioEngine.playAbility('flash');
    } else if (abilityId === 'viper_c') {
      // Snake Bite: 6.5s acid pool (25 DPS + 2x Vulnerable)
      this.spawnProjectile('molotov', this.playerPos, dir, 23.0, this.playerTeam, 'YOU', spec, 10.5, true, 'C', 'viper');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isViperSnakeBite = true;
        pr.bouncesLeft = 1;
      }
      audioEngine.playAbility('shock');
    } else if (abilityId === 'viper_q') {
      // Poison Cloud emitter throw: LMB overhand (18.5), RMB underhand (9.5)
      const throwSpeed = mode === 'secondary' ? 9.5 : 18.5;
      this.spawnProjectile('smoke', this.playerPos, dir, throwSpeed, this.playerTeam, 'YOU', spec, 11.5, true, 'Q', 'viper');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isViperOrbEmitter = true;
        pr.bouncesLeft = 1;
      }
      audioEngine.playAbility('smoke');
    } else if (abilityId === 'viper_e') {
      // Toxic Screen: deploy wall-piercing line of gas emitters
      this.deployViperWallEmitterLine();
      audioEngine.playAbility('wall');
    } else if (abilityId === 'viper_x') {
      // Viper's Pit: deploy massive toxic cloud at marker (infinite while Viper remains inside, 15s grace outside)
      const pitCenter = this.computeControllerGroundMarkerPos(9.0);
      this.deployViperPit(pitCenter);
      audioEngine.playAbility('smoke');
    } else if (abilityId === 'harbor_c') {
      // Storm Surge: 0.6s after landing -> whirlpool burst (no LoS needed, nearsight + 2s slow)
      this.spawnProjectile('slow_orb', this.playerPos, dir, 20.0, this.playerTeam, 'YOU', spec, 11.0, true, 'C', 'harbor');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isHarborStormSurge = true;
      }
      audioEngine.playAbility('smoke');
    } else if (abilityId === 'harbor_q') {
      // High Tide: wall-piercing steerable water wall (hold LMB to curve, RMB early stop)
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.spawnProjectile('smoke', this.playerPos, horizDir, 19.0, this.playerTeam, 'YOU', spec, 0, true, 'Q', 'harbor');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isHighTideWallBuilder = true;
        pr.piercesWalls = true;
        pr.holdKeyToGuide = 'fire';
        pr.highTideSegmentsLeft = 22;
        pr.highTideSegAccum = 0;
        pr.life = 2.6;
      }
      audioEngine.playAbility('wall');
    } else if (abilityId === 'harbor_x') {
      // Reckoning: ground-hugging torrential water wave moving forward (recast X to stop in place)
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      const startPos = this.playerPos.clone().addScaledVector(horizDir, 1.8);
      const gy = this.getSupportHeight(startPos.x, startPos.z, this.playerPos.y + 1.5, 0.3);
      startPos.y = Math.max(0, gy) + 0.2;
      this.spawnControllerBeacon({
        kind: 'harbor_reckoning',
        pos: startPos,
        dir: horizDir,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: 0,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: CONTROLLER_CONSTANTS.harbor.reckoningDurationSec,
        radius: CONTROLLER_CONSTANTS.harbor.reckoningRadius,
        damage: 0,
        color: 0x06b6d4,
      });
      audioEngine.playAbility('wall');
    } else if (abilityId === 'clove_q') {
      // Meddle: fragment bounces off walls and air-bursts after 0.75s, applying 90 Decay for 5s in 4m radius
      this.spawnProjectile('slow_orb', this.playerPos, dir, 19.5, this.playerTeam, 'YOU', spec, 6.5, true, 'Q', 'clove');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isCloveMeddle = true;
        pr.bouncesLeft = 1;
        pr.life = CONTROLLER_CONSTANTS.clove.meddleAirFuseSec;
      }
      audioEngine.playAbility('recon');
    } else if (abilityId === 'miks_c') {
      // M-Pulse: LMB throws floor-fixing 3-pulse device in selected mode (Orange Stun / Green Heal)
      this.spawnProjectile('slow_orb', this.playerPos, dir, 19.0, this.playerTeam, 'YOU', spec, 11.0, true, 'C', 'miks');
      const pr = this.projectiles[this.projectiles.length - 1];
      if (pr) {
        pr.isMiksPulseProj = true;
        pr.miksPulseMode = this.miksPulseMode;
      }
      audioEngine.playAbility('recon');
    } else if (abilityId === 'miks_q') {
      // Harmonize: LMB shares 8s battle stim with targeted ally + self (kill by either resets timer!); RMB self-only
      let targetAlly: ActorEntity | null = null;
      if (mode === 'primary') {
        const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
        let bestDot = 0.88;
        this.actors.forEach((a) => {
          if (
            a.alive &&
            a.team === this.playerTeam &&
            a.pos.distanceTo(this.playerPos) <= CONTROLLER_CONSTANTS.miks.harmonizeRange
          ) {
            const toA = a.pos.clone().setY(a.pos.y + 1.2).sub(eye).normalize();
            const dot = toA.dot(dir);
            if (dot > bestDot) {
              bestDot = dot;
              targetAlly = a;
            }
          }
        });
      }
      this.miksHarmonizeTimer = CONTROLLER_CONSTANTS.miks.harmonizeDurationSec;
      this.overclockTimer = Math.max(this.overclockTimer, CONTROLLER_CONSTANTS.miks.harmonizeDurationSec);
      if (targetAlly) {
        this.miksHarmonizeSharedAllyId = (targetAlly as ActorEntity).id;
        this.miksHarmonizeSharedAllyName = (targetAlly as ActorEntity).name;
        this.spawnTracer(
          this.playerPos.clone().setY(this.playerPos.y + 1.25),
          (targetAlly as ActorEntity).pos.clone().setY((targetAlly as ActorEntity).pos.y + 1.25),
          0x4ade80,
          { isAbilityBeam: true }
        );
      } else {
        this.miksHarmonizeSharedAllyId = null;
        this.miksHarmonizeSharedAllyName = null;
      }
      this.healFlash = 0.6;
      audioEngine.playAbility('heal');
    } else if (abilityId === 'miks_x') {
      // Bass Quake: 0.55s charge -> wall-piercing fan acoustic blast (knockback + deafen + slow, NO accuracy/vision penalty!)
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.spawnControllerBeacon({
        kind: 'miks_bassquake',
        pos: this.playerPos.clone().setY(this.playerPos.y + 0.2),
        dir: horizDir,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: CONTROLLER_CONSTANTS.miks.bassQuakeChargeSec,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: 0.4,
        radius: CONTROLLER_CONSTANTS.miks.bassQuakeRange,
        damage: 0,
        color: 0xa855f7,
      });
      audioEngine.playAbility('shock');
    }

    this.equipTimer = Math.max(this.equipTimer, 0.28);
    this.emitHud();
  }

  private computeControllerGroundMarkerPos(maxRange: number): THREE.Vector3 {
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const look = this.getPlayerLookDir();
    let dist = maxRange;
    if (this.driveArena) {
      const hit = this.driveArena.physics.raycast(eye, look, maxRange);
      if (hit) dist = Math.max(1.2, hit.dist - 0.35);
    } else {
      _raycaster.set(eye, look);
      _raycaster.far = maxRange;
      const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
      if (hits.length > 0) dist = Math.max(1.2, hits[0].distance - 0.35);
    }
    const raw = eye.clone().addScaledVector(look, dist);
    const activeBounds = this.getActiveMapBounds();
    const tx = THREE.MathUtils.clamp(raw.x, activeBounds.minX + 1.2, activeBounds.maxX - 1.2);
    const tz = THREE.MathUtils.clamp(raw.z, activeBounds.minZ + 1.2, activeBounds.maxZ - 1.2);
    const gy = this.getSupportHeight(tx, tz, Math.max(this.playerPos.y + 3.0, raw.y + 1.5), 0.35);
    return new THREE.Vector3(tx, Math.max(0, gy), tz);
  }

  private deployViperWallEmitterLine() {
    if (this.viperWallState) {
      this.viperWallState.wallMeshes.forEach((wm) => this.disposeObj(wm));
      this.disposeObj(this.viperWallState.emitterMesh);
    }
    const activeBounds = this.getActiveMapBounds();
    const emitterGroup = new THREE.Group();
    const fwd = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    const len = CONTROLLER_CONSTANTS.viper.screenLength;
    for (let d = 2; d <= len; d += 4) {
      const ex = this.playerPos.x + fwd.x * d;
      const ez = this.playerPos.z + fwd.z * d;
      if (
        ex < activeBounds.minX + 0.8 ||
        ex > activeBounds.maxX - 0.8 ||
        ez < activeBounds.minZ + 0.8 ||
        ez > activeBounds.maxZ - 0.8
      ) {
        break;
      }
      const gy = this.getSupportHeight(ex, ez, this.playerPos.y + 3.0, 0.25);
      const node = buildDeployableModel('viper_wall_node', 0x16a34a, 0x22c55e);
      node.position.set(ex, Math.max(0, gy) + 0.02, ez);
      emitterGroup.add(node);
    }
    this.scene.add(emitterGroup);
    this.viperWallState = {
      origin: this.playerPos.clone(),
      yaw: this.playerYaw,
      active: false,
      wallMeshes: [],
      emitterMesh: emitterGroup,
    };
  }

  private setViperWallActiveMeshes(active: boolean) {
    if (!this.viperWallState) return;
    this.viperWallState.wallMeshes.forEach((wm) => this.disposeObj(wm));
    this.viperWallState.wallMeshes = [];
    if (!active) return;

    const fwd = new THREE.Vector3(-Math.sin(this.viperWallState.yaw), 0, -Math.cos(this.viperWallState.yaw));
    const len = CONTROLLER_CONSTANTS.viper.screenLength;
    const h = CONTROLLER_CONSTANTS.viper.screenHeight;
    const center = this.viperWallState.origin.clone().addScaledVector(fwd, len * 0.5);
    const wallMesh = buildAbilityWallModel('viper_toxic', len, h, 0.38, 0x16a34a, 0x15803d);
    wallMesh.position.set(center.x, this.viperWallState.origin.y + h * 0.5, center.z);
    wallMesh.rotation.y = this.viperWallState.yaw + Math.PI / 2;
    this.scene.add(wallMesh);
    this.viperWallState.wallMeshes.push(wallMesh);
  }

  private deployViperPit(center: THREE.Vector3) {
    if (this.viperPitState) {
      this.disposeObj(this.viperPitState.ringMesh);
    }
    const r = CONTROLLER_CONSTANTS.viper.pitRadius;
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.94, r, 48),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(center.x, center.y + 0.12, center.z);
    this.scene.add(ringMesh);

    const smokeIds: string[] = [];
    const offsets = [
      [0, 0],
      [5.8, 0],
      [-5.8, 0],
      [0, 5.8],
      [0, -5.8],
      [4.2, 4.2],
      [-4.2, 4.2],
      [4.2, -4.2],
      [-4.2, -4.2],
    ];
    for (const [ox, oz] of offsets) {
      const sp = new THREE.Vector3(center.x + ox, center.y + 1.8, center.z + oz);
      smokeIds.push(this.spawnSmokeSphere(sp, 5.2, 120.0, 0x15803d, 0x052e16));
    }
    this.viperPitState = {
      center: center.clone(),
      outTimer: CONTROLLER_CONSTANTS.viper.pitOutGraceSec,
      smokeIds,
      ringMesh,
    };
  }

  private cancelOmenShadowTeleport(destroyedByEnemy: boolean) {
    if (!this.omenShadowState) return;
    const st = this.omenShadowState;
    this.omenShadowState = null;
    this.disposeObj(st.mesh);
    const depIdx = this.deployables.findIndex((d) => d.id === st.depId);
    if (depIdx >= 0) this.deployables.splice(depIdx, 1);
    if (this.playerAlive) {
      this.playerPos.copy(st.returnPos);
      this.playerVel.set(0, 0, 0);
      this.spawnImpact(this.playerPos.clone().setY(1.1), 0x6366f1);
    }
    audioEngine.playAbility('dash');
    this.controllerIntelAlert = {
      textJa: destroyedByEnemy
        ? 'フロム・ザ・シャドウズ: 影が破壊され元の位置へ帰還'
        : 'フロム・ザ・シャドウズ: テレポートをキャンセルし帰還',
      timer: 2.8,
    };
    this.emitHud();
  }

  private spawnControllerBeacon(opts: {
    kind:
      | 'brimstone_stim'
      | 'brimstone_smoke_drop'
      | 'brimstone_orbital'
      | 'astra_gravity'
      | 'astra_nova'
      | 'astra_divide'
      | 'harbor_storm'
      | 'harbor_reckoning'
      | 'miks_pulse'
      | 'miks_bassquake';
    pos: THREE.Vector3;
    dir?: THREE.Vector3;
    endPos?: THREE.Vector3;
    ownerTeam: Team;
    ownerName: string;
    ownerIsLocal: boolean;
    warmupTimer: number;
    pulseTimer: number;
    pulsesLeft: number;
    activeTimer: number;
    radius: number;
    damage: number;
    hp?: number;
    maxHp?: number;
    pulseMode?: 'stun' | 'heal';
    color: number;
  }) {
    let depId: string | undefined;
    if (opts.hp && opts.hp > 0) {
      depId = `dep_ctrl_${opts.kind}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    }
    const beaconKind =
      opts.kind === 'brimstone_stim'
        ? 'brimstone_stim'
        : opts.kind === 'miks_pulse'
        ? 'miks_pulse'
        : 'controller_beacon';
    const group = buildDeployableModel(beaconKind, opts.color, opts.color, depId, {
      ringRadius: opts.radius,
    });
    group.position.copy(opts.pos);
    this.scene.add(group);
    this.controllerBeacons.push({
      id: `cb_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      kind: opts.kind,
      pos: opts.pos.clone(),
      dir: opts.dir?.clone(),
      endPos: opts.endPos?.clone(),
      ownerTeam: opts.ownerTeam,
      ownerName: opts.ownerName,
      ownerIsLocal: opts.ownerIsLocal,
      warmupTimer: opts.warmupTimer,
      pulseTimer: opts.pulseTimer,
      pulsesLeft: opts.pulsesLeft,
      activeTimer: opts.activeTimer,
      radius: opts.radius,
      damage: opts.damage,
      hp: opts.hp,
      maxHp: opts.maxHp,
      depId,
      pulseMode: opts.pulseMode,
      hitActorIds: new Set<string>(),
      mesh: group,
    });
  }

  private spawnHighTideWallSegment(
    segPos: THREE.Vector3,
    segYaw: number,
    ownerTeam: Team,
    ownerName: string,
    ownerIsLocal: boolean
  ) {
    const h = 3.5;
    const mesh = buildAbilityWallModel('harbor_tide', 2.3, h, 0.44, 0x06b6d4, 0x0e7490);
    const groundY = this.getSupportHeight(segPos.x, segPos.z, segPos.y + 1.5, 0.25);
    mesh.position.set(segPos.x, Math.max(0, groundY) + h * 0.5, segPos.z);
    mesh.rotation.y = segYaw + Math.PI / 2;
    this.scene.add(mesh);
    this.curtainWalls.push({
      mesh,
      pos: mesh.position.clone(),
      normalX: Math.cos(segYaw),
      normalZ: -Math.sin(segYaw),
      halfLen: 1.15,
      life: CONTROLLER_CONSTANTS.harbor.highTideDurationSec,
      dps: 0,
      ownerTeam,
      ownerName,
      velX: 0,
      velZ: 0,
      tickAccum: 0,
      slowFactor: 0.45,
      ownerIsLocal,
    });
  }

  private getYoruDecoyWeaponId(ownerIsLocal: boolean, overrideWeaponId?: WeaponId): WeaponId {
    if (overrideWeaponId && overrideWeaponId !== 'knife') return overrideWeaponId;
    if (ownerIsLocal) {
      const cur = this.getCurrentWeaponId();
      if (cur && cur !== 'knife') return cur;
      return this.primaryWeapon ?? this.secondaryWeapon ?? 'vandal';
    }
    return 'vandal';
  }

  private buildYoruDecoyModel(
    ownerTeam: Team,
    depId: string,
    weaponId: WeaponId
  ): AgentModelBundle {
    const model = buildAgentModel(ownerTeam, 'yoru', this.textures, {
      textureScope: 'match',
      priority: AssetPriority.HIGH,
      enemyHighlightConfig: this.buildEnemyHighlightConfig(),
      useTrainingBot: false,
    });
    this.tintActorByPerspective(model, ownerTeam);
    model.setWeapon?.(weaponId);
    model.root.userData.deployableId = depId;
    model.root.traverse((obj) => {
      obj.userData.deployableId = depId;
    });
    return model;
  }

  private spawnYoruDecoy(
    originPos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    dormant: boolean,
    ownerIsLocal: boolean,
    weaponOverride?: WeaponId
  ) {
    const depId = `seeker_yoru_decoy_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const weaponId = this.getYoruDecoyWeaponId(ownerIsLocal, weaponOverride);
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    const start = originPos.clone().addScaledVector(fwd, 1.25);
    start.y = this.getSupportHeight(start.x, start.z, originPos.y + 1.5, 0.35);

    let root: THREE.Group;
    let decoyModel: AgentModelBundle | undefined;
    if (dormant) {
      root = buildSeekerModel('yoru_dormant', 0x3b82f6, depId);
    } else {
      decoyModel = this.buildYoruDecoyModel(ownerTeam, depId, weaponId);
      root = decoyModel.root;
    }

    root.position.copy(start);
    root.rotation.y = yaw;
    root.scale.set(1, 1, 1);
    this.scene.add(root);
    this.seekers.push({
      mesh: root,
      pos: start,
      vel: fwd.multiplyScalar(5.4),
      life: dormant ? 30.0 : DUELIST_CONSTANTS.yoru.fakeoutDurationSec,
      radius: 4.5,
      damage: 0,
      blind: DUELIST_CONSTANTS.yoru.fakeoutBlindSec,
      ownerTeam,
      ownerName,
      ownerIsLocal,
      abilityId: 'yoru_c',
      isYoruDecoy: true,
      dormant,
      decoyModel,
      decoyWeaponId: weaponId,
      decoyYaw: yaw,
      decoyWalkPhase: 0,
      decoyIdleOffset: Math.random() * 10,
      hp: DUELIST_CONSTANTS.yoru.fakeoutHp,
      maxHp: DUELIST_CONSTANTS.yoru.fakeoutHp,
      deployableId: depId,
    });
  }

  private spawnYoruGatecrashOrb(moving: boolean) {
    if (this.yoruGatecrashOrb) {
      this.disposeObj(this.yoruGatecrashOrb.mesh);
      this.yoruGatecrashOrb = null;
    }
    const fwd = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const start = this.playerPos.clone().addScaledVector(fwd, moving ? 1.1 : 0.4);
    start.y = this.getSupportHeight(start.x, start.z, this.playerPos.y + 1.5, 0.3) + 0.35;
    const depId = `yoru_gatecrash_${Date.now()}`;
    const mesh = buildDeployableModel('yoru_gatecrash', 0x3b82f6, 0x60a5fa, depId);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.yoruGatecrashOrb = {
      pos: start,
      vel: moving ? fwd.multiplyScalar(DUELIST_CONSTANTS.yoru.gatecrashSpeed) : new THREE.Vector3(),
      moving,
      timer: DUELIST_CONSTANTS.yoru.gatecrashDurationSec,
      mesh,
      hp: 60,
      depId,
    };
  }

  private tryYoruInteractF(): boolean {
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const look = this.getPlayerLookDir();

    // 1. Activate dormant Fakeout decoy (RMB placement -> F starts 10s straight walk with full Yoru 3D model)
    const dormantDecoy = this.seekers.find((sk) => sk.isYoruDecoy && sk.dormant && sk.ownerIsLocal);
    if (dormantDecoy) {
      dormantDecoy.dormant = false;
      dormantDecoy.life = DUELIST_CONSTANTS.yoru.fakeoutDurationSec;
      this.disposeObj(dormantDecoy.mesh);
      const depId = dormantDecoy.deployableId || `seeker_yoru_decoy_${Date.now()}`;
      dormantDecoy.deployableId = depId;
      const weaponId = this.getYoruDecoyWeaponId(Boolean(dormantDecoy.ownerIsLocal), dormantDecoy.decoyWeaponId);
      const model = this.buildYoruDecoyModel(dormantDecoy.ownerTeam, depId, weaponId);
      const yaw = dormantDecoy.decoyYaw ?? Math.atan2(-dormantDecoy.vel.x, -dormantDecoy.vel.z);
      dormantDecoy.decoyYaw = yaw;
      dormantDecoy.decoyWeaponId = weaponId;
      dormantDecoy.decoyModel = model;
      dormantDecoy.decoyWalkPhase = 0;
      dormantDecoy.decoyIdleOffset = Math.random() * 10;
      model.root.position.copy(dormantDecoy.pos);
      model.root.rotation.y = yaw;
      model.root.scale.set(1, 1, 1);
      this.scene.add(model.root);
      dormantDecoy.mesh = model.root;
      audioEngine.playAbility('recon');
      this.emitHud();
      return true;
    }

    // 2. Fake Gatecrash warp when looking at active portal orb
    if (this.yoruGatecrashOrb) {
      const toOrb = this.yoruGatecrashOrb.pos.clone().sub(eye).normalize();
      if (toOrb.dot(look) > 0.78) {
        this.spawnImpact(this.yoruGatecrashOrb.pos.clone().setY(1.1), 0x3b82f6, 1.6);
        audioEngine.playAbility('dash');
        this.disposeObj(this.yoruGatecrashOrb.mesh);
        this.yoruGatecrashOrb = null;
        this.emitHud();
        return true;
      }
    }

    return false;
  }

  private spawnNeonFastLaneWalls(
    originPos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    ownerIsLocal: boolean
  ) {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const maxLen = spec.wallWidth || 20.0;
    const h = spec.wallHeight || 3.6;

    for (const side of [-1, 1]) {
      const startPos = originPos
        .clone()
        .add(new THREE.Vector3(rightX * 1.9 * side, 1.2, rightZ * 1.9 * side));
      const fwdDir = new THREE.Vector3(fwdX, 0, fwdZ).normalize();
      let wallLen = maxLen;
      if (this.driveArena) {
        const hit = this.driveArena.physics.raycast(startPos, fwdDir, maxLen);
        if (hit) wallLen = Math.max(2.0, hit.dist - 0.3);
      } else {
        _raycaster.set(startPos, fwdDir);
        _raycaster.far = maxLen;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length > 0) wallLen = Math.max(2.0, hits[0].distance - 0.3);
      }
      const center = startPos.clone().addScaledVector(fwdDir, wallLen * 0.5);
      const mesh = buildAbilityWallModel('neon_lane', wallLen, h, 0.35, 0x38bdf8, 0x0284c7);
      mesh.position.set(center.x, originPos.y + h * 0.5, center.z);
      mesh.rotation.y = yaw + Math.PI / 2;
      this.scene.add(mesh);
      const totalLife = DUELIST_CONSTANTS.neon.fastLaneDurationSec + DUELIST_CONSTANTS.neon.fastLaneFadeSec;
      this.curtainWalls.push({
        mesh,
        pos: mesh.position.clone(),
        normalX: -fwdZ,
        normalZ: fwdX,
        halfLen: wallLen * 0.5,
        life: totalLife,
        maxLife: totalLife,
        fadeDuration: DUELIST_CONSTANTS.neon.fastLaneFadeSec,
        dps: DUELIST_CONSTANTS.neon.fastLaneDps,
        ownerTeam,
        ownerName,
        velX: 0,
        velZ: 0,
        tickAccum: 0,
        ownerIsLocal,
      });
    }
  }

  private spawnBlazeWallSegment(
    segPos: THREE.Vector3,
    segYaw: number,
    ownerTeam: Team,
    ownerName: string,
    ownerIsLocal: boolean
  ) {
    const h = 3.1;
    const mesh = buildAbilityWallModel('phoenix_blaze', 2.2, h, 0.42, 0xdc2626, 0xf97316);
    const groundY = this.getSupportHeight(segPos.x, segPos.z, segPos.y + 1.5, 0.25);
    mesh.position.set(segPos.x, groundY + h * 0.5, segPos.z);
    mesh.rotation.y = segYaw + Math.PI / 2;
    this.scene.add(mesh);
    this.curtainWalls.push({
      mesh,
      pos: mesh.position.clone(),
      normalX: Math.cos(segYaw),
      normalZ: -Math.sin(segYaw),
      halfLen: 1.1,
      life: DUELIST_CONSTANTS.phoenix.blazeDurationSec,
      dps: DUELIST_CONSTANTS.phoenix.blazeEnemyDps,
      ownerTeam,
      ownerName,
      velX: 0,
      velZ: 0,
      tickAccum: 0,
      healsOwner: true,
      residualHealOwner: true,
      ownerIsLocal,
    });
  }

  private spawnIsoEnergyOrb(pos: THREE.Vector3) {
    const orbPos = pos.clone().setY(pos.y + 2.15);
    const id = `iso_orb_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const mesh = buildDeployableModel('iso_orb', 0xa855f7, 0x818cf8);
    mesh.position.copy(orbPos);
    tagDeployableId(mesh, 'isoOrbId', id);
    this.scene.add(mesh);
    this.isoEnergyOrbs.push({
      id,
      pos: orbPos,
      life: DUELIST_CONSTANTS.iso.doubleTapOrbLifeSec,
      mesh,
    });
  }

  private launchHushFlowToward(anchorPos: THREE.Vector3) {
    const eyeOrigin = this.playerPos.clone().setY(this.playerPos.y + 1.5);
    const pullVec = anchorPos.clone().sub(eyeOrigin);
    const horizPull = new THREE.Vector3(pullVec.x, 0, pullVec.z);
    if (horizPull.lengthSq() > 0.01) horizPull.normalize();
    else horizPull.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    this.dashVel.copy(horizPull).multiplyScalar(DUELIST_CONSTANTS.hush.flowPullSpeed);
    this.dashTimer = DUELIST_CONSTANTS.hush.flowPullDurationSec;
    this.hushFlowLeapTimer = DUELIST_CONSTANTS.hush.flowPullDurationSec + 0.55;
    this.dashSpeedEffect = 1.0;
    const upLift = Math.max(6.8, Math.min(12.2, pullVec.y * 1.35 + 5.8));
    this.playerVel.y = Math.max(this.playerVel.y, upLift);
    this.playerGrounded = false;
  }

  private spawnHushStandbyOrb(slot: 'Q' | 'E') {
    const prev = this.hushStandbyOrbs[slot];
    if (prev) this.disposeObj(prev.mesh);
    const mesh = buildDeployableModel('hush_standby', slot === 'Q' ? 0xf472b6 : 0xec4899, 0xa855f7);
    this.scene.add(mesh);
    this.hushStandbyOrbs[slot] = {
      timer:
        slot === 'Q'
          ? DUELIST_CONSTANTS.hush.flashValveStandbySec
          : DUELIST_CONSTANTS.hush.displacementStandbySec,
      mesh,
    };
    audioEngine.playUiClick(true);
  }

  private launchHushOrb(abilityId: 'hush_q' | 'hush_e', dir: THREE.Vector3, startGuided: boolean) {
    const isFlash = abilityId === 'hush_q';
    const spec = getAbilitySpec(abilityId, isFlash ? 'flash' : 'slow');
    this.spawnProjectile(
      isFlash ? 'flash' : 'vortex_pull',
      this.playerPos,
      dir,
      21.0,
      this.playerTeam,
      'YOU',
      spec,
      2.6,
      true,
      isFlash ? 'Q' : 'E',
      'hush'
    );
    const proj = this.projectiles[this.projectiles.length - 1];
    if (proj) {
      proj.abilityId = abilityId;
      proj.life = isFlash
        ? DUELIST_CONSTANTS.hush.flashValveMaxFlightSec
        : DUELIST_CONSTANTS.hush.displacementMaxFlightSec;
      proj.bouncesLeft = 1;
      proj.guided = false;
      proj.recastGuided = startGuided;
      proj.isHushDisplacement = !isFlash;
    }
    // Flash Valve has ultra-short gun recovery time
    if (isFlash) {
      this.equipTimer = Math.min(this.equipTimer, DUELIST_CONSTANTS.hush.flashValveRecoverySec);
    }
    audioEngine.playAbility(isFlash ? 'flash' : 'recon');
  }

  private detonateHushDisplacement(center: THREE.Vector3, spec: AbilitySpec) {
    const radius = DUELIST_CONSTANTS.hush.displacementRadius;
    const stunSec = DUELIST_CONSTANTS.hush.displacementCollisionStunSec;
    this.spawnImpact(center, spec.color, 1.45);
    audioEngine.playAbility('recon');

    // Collect ALL alive actors in radius (including allies!) + local player if in radius
    const pulledBots: Array<{ bot: ActorEntity; startPos: THREE.Vector3; expectedDist: number }> = [];
    this.actors.forEach((b) => {
      if (!b.alive) return;
      const d = Math.hypot(b.pos.x - center.x, b.pos.z - center.z);
      if (d <= radius && d > 0.35) {
        const pullDist = Math.min(4.2, d * 0.78);
        const startPos = b.pos.clone();
        const dx = ((center.x - b.pos.x) / d) * pullDist;
        const dz = ((center.z - b.pos.z) / d) * pullDist;
        this.moveAndSlide(b.pos, dx, dz, PLAYER_RADIUS);
        pulledBots.push({ bot: b, startPos, expectedDist: pullDist });
      }
    });

    // Collision check ONLY: wall/obstacle collision (moved less than 78% of expected pull) OR player-to-player collision!
    for (let i = 0; i < pulledBots.length; i++) {
      const entry = pulledBots[i];
      const actualMoved = Math.hypot(
        entry.bot.pos.x - entry.startPos.x,
        entry.bot.pos.z - entry.startPos.z
      );
      let collided = actualMoved < entry.expectedDist * 0.78;
      if (!collided) {
        for (let j = 0; j < pulledBots.length; j++) {
          if (i === j) continue;
          if (entry.bot.pos.distanceTo(pulledBots[j].bot.pos) < PLAYER_RADIUS * 2.4) {
            collided = true;
            break;
          }
        }
      }
      if (!collided && this.playerAlive && entry.bot.pos.distanceTo(this.playerPos) < PLAYER_RADIUS * 2.4) {
        collided = true;
      }
      if (collided) {
        entry.bot.stunTimer = Math.max(entry.bot.stunTimer ?? 0, stunSec);
      }
    }

    // Also pull local player if caught in radius (0 damage, collision-only stun)
    if (this.playerAlive) {
      const pd = Math.hypot(this.playerPos.x - center.x, this.playerPos.z - center.z);
      if (pd <= radius && pd > 0.35) {
        const pullDist = Math.min(4.2, pd * 0.78);
        const startPos = this.playerPos.clone();
        const dx = ((center.x - this.playerPos.x) / pd) * pullDist;
        const dz = ((center.z - this.playerPos.z) / pd) * pullDist;
        this.moveAndSlide(this.playerPos, dx, dz, PLAYER_RADIUS);
        const actualMoved = Math.hypot(this.playerPos.x - startPos.x, this.playerPos.z - startPos.z);
        let collided = actualMoved < pullDist * 0.78;
        if (!collided) {
          for (const entry of pulledBots) {
            if (entry.bot.pos.distanceTo(this.playerPos) < PLAYER_RADIUS * 2.4) {
              collided = true;
              break;
            }
          }
        }
        if (collided && this.playerAbilityImmuneTimer <= 0) {
          this.playerStunTimer = Math.max(this.playerStunTimer, stunSec);
        }
      }
    }
  }

  private detonateHushSuspension(center: THREE.Vector3, ownerIsLocal: boolean, ownerName: string, spec: AbilitySpec) {
    const radius = DUELIST_CONSTANTS.hush.suspensionRadius;
    const levSec = DUELIST_CONSTANTS.hush.suspensionLevitateSec;
    this.spawnImpact(center, spec.color, 1.8);
    audioEngine.playAbility('recon');

    // Affects ALL other players (including allies!) in radius with Line of Sight (blocked by walls!), excludes caster
    this.actors.forEach((b) => {
      if (!b.alive) return;
      if (!ownerIsLocal && b.name === ownerName) return;
      const d = Math.hypot(b.pos.x - center.x, b.pos.z - center.z);
      if (d <= radius && this.hasLineOfSight(center, b.pos)) {
        b.pos.y = Math.max(b.pos.y, 2.5);
        b.detainTimer = Math.max(b.detainTimer ?? 0, levSec);
        b.suppressTimer = Math.max(b.suppressTimer ?? 0, levSec);
        this.levitateTimers.set(b.id, levSec);
      }
    });
    if (!ownerIsLocal && this.playerAlive && this.playerAbilityImmuneTimer <= 0) {
      const pd = Math.hypot(this.playerPos.x - center.x, this.playerPos.z - center.z);
      if (pd <= radius && this.hasLineOfSight(center, this.playerPos)) {
        this.playerLevitateTimer = Math.max(this.playerLevitateTimer, levSec);
        this.playerSuppressTimer = Math.max(this.playerSuppressTimer, levSec);
        this.playerVel.y = 0;
      }
    }
  }

  private scheduleDelayedExplosion(
    delaySec: number,
    pos: THREE.Vector3,
    kind: 'neon_stun' | 'raze_sub' | 'waylay_saturate' | 'waylay_x' | 'yoru_decoy_flash',
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    casterAgentId?: AgentId
  ) {
    const r =
      kind === 'neon_stun'
        ? DUELIST_CONSTANTS.neon.relayBoltRadius
        : kind === 'waylay_saturate'
        ? DUELIST_CONSTANTS.waylay.saturateRadius
        : kind === 'raze_sub'
        ? 3.2
        : 2.2;
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, r * 0.72), r, 24),
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    const gy = this.getSupportHeight(pos.x, pos.z, pos.y + 3.0, 0.25);
    const groundPos = new THREE.Vector3(pos.x, Math.max(0, gy) + 0.08, pos.z);
    ringMesh.position.copy(groundPos);
    this.scene.add(ringMesh);
    this.delayedExplosions.push({
      timer: delaySec,
      pos: groundPos,
      kind,
      ownerTeam,
      ownerName,
      spec,
      casterAgentId,
      ringMesh,
    });
  }

  private resolveAbilityEffect(abilityId: string): AbilityEffect {
    for (const ag of Object.values(AGENTS)) {
      const found = ag.abilities.find((a) => a.id === abilityId);
      if (found) return found.effect;
    }
    return 'damage';
  }

  private handleRemoteAbilityFx(msg: {
    casterTeam: Team;
    casterName: string;
    abilityId: string;
    pos: { x: number; y: number; z: number };
    dir: { x: number; y: number; z: number };
    yaw: number;
  }) {
    const pos = new THREE.Vector3(msg.pos.x, msg.pos.y, msg.pos.z);
    const dir = new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z);
    const caster = this.actors.find((a) => a.alive && a.name === msg.casterName);
    if (caster) {
      caster.actionAnimTimer = 0.48;
      caster.actionAnimKind = 'ability';
    }
    this.executeAbilityEffect(msg.abilityId, pos, dir, msg.yaw, msg.casterTeam, msg.casterName, false);
  }

  private executeAbilityEffect(
    abilityId: string,
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    yaw: number,
    casterTeam: Team,
    casterName: string,
    isLocal: boolean,
    explicitEffect?: AbilityEffect,
    sourceKey?: AbilityKey
  ) {
    const spec = getAbilitySpec(abilityId, explicitEffect ?? this.resolveAbilityEffect(abilityId));
    const mech = spec.mechanic;
    const abilityPrefix = abilityId.split('_')[0] as AgentId;
    const casterAgentId: AgentId | undefined =
      abilityPrefix && abilityPrefix in AGENTS
        ? abilityPrefix
        : isLocal
        ? this.playerAgent
        : undefined;

    if (mech === 'updraft') {
      if (isLocal) {
        this.playerVel.y = 11.8;
        this.playerGrounded = false;
      }
      this.spawnImpact(pos.clone().setY(0.5), spec.color);
      audioEngine.playAbility('updraft');
    } else if (mech === 'blast_pack') {
      if (isLocal) {
        _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
        this.playerVel.y = 10.6;
        this.dashVel.copy(_forward).multiplyScalar(17.5);
        this.dashTimer = 0.28;
        this.dashSpeedEffect = 1.0;
        this.playerGrounded = false;
      }
      this.detonateShock(pos.clone(), casterTeam, casterName, spec.damage || 50, spec.radius || 4.5, spec.color, spec);
      audioEngine.playAbility('shock');
    } else if (mech === 'dash' || mech === 'double_dash') {
      if (isLocal) {
        const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
        const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);
        _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
        _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
        this.dashVel.set(0, 0, 0);
        if (moveX === 0 && moveZ === 0) this.dashVel.copy(_forward);
        else this.dashVel.addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX).normalize();
        this.dashVel.multiplyScalar(spec.speed || 23);
        this.dashTimer = spec.duration || 0.24;
        this.dashSpeedEffect = 1.0;
        if (mech === 'double_dash' && dir.y > 0.22) {
          this.playerVel.y = Math.max(this.playerVel.y, 8.8);
          this.playerGrounded = false;
        }
        if (spec.invulnDuration) {
          this.playerInvulnTimer = Math.max(this.playerInvulnTimer, spec.invulnDuration);
        }
        if (spec.shieldAmount) {
          this.shield = Math.min(50, this.shield + spec.shieldAmount);
          this.maxShield = Math.max(this.maxShield, this.shield);
        }
      }
      audioEngine.playAbility('dash');
    } else if (mech === 'sprint') {
      if (isLocal) {
        this.sprintTimer = spec.duration || 6.5;
        this.overclockTimer = Math.max(this.overclockTimer, 2.5);
        this.dashSpeedEffect = Math.max(this.dashSpeedEffect, 0.72);
      }
      audioEngine.playAbility('dash');
    } else if (mech === 'anchor_teleport') {
      if (isLocal) {
        if (abilityId === 'hush_c') {
          // Patch 13.11 Hush C (Flow): instant anchor at aimed point (floor/wall/air) -> brief hover if airborne -> fast pull-dash/leap retaining momentum!
          const eyeOrigin = pos.clone().setY(pos.y + 1.5);
          const normDir = dir.clone().normalize();
          const maxRange = spec.range || 15;
          let dist = maxRange;
          if (this.driveArena) {
            const dHit = this.driveArena.physics.raycast(eyeOrigin, normDir, maxRange);
            if (dHit) dist = Math.max(2.0, dHit.dist - 0.8);
          } else {
            _raycaster.set(eyeOrigin, normDir);
            _raycaster.far = maxRange;
            const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
            if (hits.length > 0) dist = Math.max(2.0, hits[0].distance - 0.8);
          }
          const anchorPos = eyeOrigin.clone().addScaledVector(normDir, dist);
          const pullVec = anchorPos.clone().sub(eyeOrigin);
          const horizPull = new THREE.Vector3(pullVec.x, 0, pullVec.z);
          if (horizPull.lengthSq() > 0.01) horizPull.normalize();
          this.dashVel.copy(horizPull).multiplyScalar(22.5);
          this.dashTimer = 0.34;
          this.dashSpeedEffect = 1.0;
          if (!this.playerGrounded || normDir.y > 0.18) {
            this.playerVel.y = Math.max(this.playerVel.y, 6.4 + Math.max(0, normDir.y) * 5.2);
            this.playerGrounded = false;
          }
          this.spawnTracer(eyeOrigin, anchorPos, spec.color);
          this.spawnImpact(anchorPos, spec.color);
        } else {
          // Place anchor beacon (or project forward for Yoru Gatecrash); pressing key again recalls/blinks!
          const forwardDist = abilityId === 'yoru_e' ? Math.min(spec.range || 14, 11.5) : 0.0;
          const anchorPos = pos.clone();
          if (forwardDist > 0.5) {
            const eyeOrigin = pos.clone().setY(pos.y + 1.5);
            const normDir = dir.clone().normalize();
            let dist = forwardDist;
            if (this.driveArena) {
              const dHit = this.driveArena.physics.raycast(eyeOrigin, normDir, forwardDist);
              if (dHit) dist = Math.max(1.4, dHit.dist - 1.0);
            } else {
              _raycaster.set(eyeOrigin, normDir);
              _raycaster.far = forwardDist;
              const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
              if (hits.length > 0) dist = Math.max(1.4, hits[0].distance - 1.0);
            }
            anchorPos.copy(eyeOrigin).addScaledVector(normDir, dist);
            this.constrainTeleportDestination(anchorPos, pos, PLAYER_RADIUS);
            anchorPos.y = this.getSupportHeight(anchorPos.x, anchorPos.z, anchorPos.y + 2, PLAYER_RADIUS);
          }
          const prev = this.anchorBeacons.get(abilityId);
          if (prev) this.disposeObj(prev.mesh);
          const beaconMesh = buildDeployableModel('anchor_beacon', spec.color, spec.secondaryColor ?? spec.color);
          beaconMesh.position.set(anchorPos.x, anchorPos.y + 0.04, anchorPos.z);
          this.scene.add(beaconMesh);
          this.anchorBeacons.set(abilityId, {
            pos: anchorPos.clone(),
            timer: spec.duration || 15.0,
            mesh: beaconMesh,
            invulnDuration: spec.invulnDuration,
          });
        }
      }
      this.spawnImpact(pos.clone().setY(0.8), spec.color);
      audioEngine.playAbility('dash');
    } else if (mech === 'return_ult') {
      // Phoenix Run It Back: drop glowing flame anchor; expire or fatal hit returns player with full HP & original shield!
      if (isLocal) {
        if (this.phoenixReturnAnchor) this.disposeObj(this.phoenixReturnAnchor.mesh);
        const marker = buildDeployableModel('phoenix_return', spec.color, 0xfef08a);
        marker.position.set(pos.x, pos.y + 0.04, pos.z);
        this.scene.add(marker);
        this.phoenixReturnAnchor = {
          pos: pos.clone(),
          yaw,
          timer: spec.returnMarkerDuration || 10.0,
          initialShield: this.shield,
          mesh: marker,
        };
        this.overclockTimer = Math.max(this.overclockTimer, 2.5);
        this.healFlash = 0.8;
      }
      this.spawnImpact(pos.clone().setY(1.0), spec.color);
      audioEngine.playAbility('heal');
    } else if (mech === 'teleport') {
      if (isLocal) {
        const range = spec.range || 15;
        const eyeOrigin = pos.clone().setY(pos.y + 1.5);
        const normDir = dir.clone().normalize();
        let dist = range;
        if (this.driveArena) {
          const dHit = this.driveArena.physics.raycast(eyeOrigin, normDir, range);
          if (dHit) dist = Math.max(1.2, dHit.dist - 1.1);
        } else {
          _raycaster.set(eyeOrigin, normDir);
          _raycaster.far = range;
          const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
          if (hits.length > 0) dist = Math.max(1.2, hits[0].distance - 1.1);
        }
        const dest = eyeOrigin.clone().addScaledVector(normDir, dist);
        this.constrainTeleportDestination(dest, pos, PLAYER_RADIUS);
        this.playerPos.set(dest.x, this.getSupportHeight(dest.x, dest.z, pos.y + 3, PLAYER_RADIUS), dest.z);
        this.playerVel.set(0, 0, 0);
        this.dashSpeedEffect = 0.85;
        if (spec.applyRecon) this.reconActiveTimer = spec.applyRecon;
      }
      this.spawnImpact(pos.clone().setY(1.2), spec.color);
      audioEngine.playAbility('dash');
    } else if (mech === 'smoke') {
      const smokeSpec =
        abilityId === 'clove_e' && isLocal && !this.playerAlive
          ? { ...spec, duration: 6.0 }
          : spec;
      this.spawnProjectile('smoke', pos, dir, 24, casterTeam, casterName, smokeSpec, 9.8, isLocal, sourceKey, casterAgentId);
      audioEngine.playAbility('smoke');
    } else if (mech === 'slow_orb') {
      this.spawnProjectile('slow_orb', pos, dir, 26, casterTeam, casterName, spec, 9.8, isLocal, sourceKey);
      audioEngine.playAbility('smoke');
    } else if (mech === 'vortex_pull') {
      this.spawnProjectile('vortex_pull', pos, dir, spec.speed || 24, casterTeam, casterName, spec, 3.2, isLocal, sourceKey);
      audioEngine.playAbility('recon');
    } else if (mech === 'molotov') {
      this.spawnProjectile('molotov', pos, dir, 25, casterTeam, casterName, spec, 10.5, isLocal, sourceKey);
      audioEngine.playAbility('shock');
    } else if (mech === 'cluster_grenade') {
      this.spawnProjectile('cluster', pos, dir, spec.speed || 24, casterTeam, casterName, spec, 10.5, isLocal, sourceKey);
      audioEngine.playAbility('shock');
    } else if (mech === 'rocket') {
      this.spawnProjectile('rocket', pos, dir, spec.speed || 34, casterTeam, casterName, spec, 0.4, isLocal, sourceKey);
      audioEngine.playAbility('shock');
    } else if (mech === 'shock_bolt') {
      this.spawnProjectile('shock', pos, dir, spec.speed || 32, casterTeam, casterName, spec, 2.2, isLocal, sourceKey);
      audioEngine.playAbility('shock');
    } else if (mech === 'recon_dart') {
      this.spawnProjectile('recon_dart', pos, dir, spec.speed || 32, casterTeam, casterName, spec, 2.0, isLocal, sourceKey);
      audioEngine.playAbility('recon');
    } else if (mech === 'suppress_blade') {
      this.spawnProjectile('suppress', pos, dir, spec.speed || 32, casterTeam, casterName, spec, 2.5, isLocal, sourceKey);
      audioEngine.playAbility('recon');
    } else if (mech === 'flash') {
      this.spawnProjectile('flash', pos, dir, spec.speed || 22, casterTeam, casterName, spec, 3.0, isLocal, sourceKey, casterAgentId);
      audioEngine.playAbility('flash');
    } else if (mech === 'wave_blind') {
      this.spawnProjectile('wave_blind', pos, dir, spec.speed || 22, casterTeam, casterName, spec, 0, isLocal, sourceKey, casterAgentId);
      audioEngine.playAbility('flash');
    } else if (mech === 'recon_wave') {
      if (isLocal) this.reconActiveTimer = spec.applyRecon || 5.0;
      this.spawnReconWave(pos, casterTeam, spec.color, spec.applyRecon || 5.0);
      audioEngine.playAbility('recon');
    } else if (mech === 'heal') {
      let healedAlly = false;
      if (abilityId === 'sage_e') {
        let bestAlly: ActorEntity | null = null;
        let bestD = 18;
        this.actors.forEach((a) => {
          if (a.alive && a.team === casterTeam && a.hp < a.maxHp) {
            const d = a.pos.distanceTo(pos);
            if (d < bestD) {
              bestD = d;
              bestAlly = a;
            }
          }
        });
        if (bestAlly) {
          (bestAlly as ActorEntity).hp = Math.min(
            (bestAlly as ActorEntity).maxHp,
            (bestAlly as ActorEntity).hp + 100
          );
          healedAlly = true;
        }
      } else {
        this.actors.forEach((a) => {
          if (a.alive && a.team === casterTeam && a.pos.distanceTo(pos) < (spec.radius || 18)) {
            a.hp = Math.min(a.maxHp, a.hp + (spec.damage || 65));
          }
        });
      }
      if (isLocal && !spec.alliesOnlyHeal && !healedAlly) {
        this.healMaxCap = 100;
        this.healRemaining = abilityId === 'sage_e' ? 50 : spec.damage || 65;
        this.healFlash = 0.85;
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'overheal') {
      if (isLocal) {
        this.healMaxCap = 150;
        this.healRemaining = spec.damage || 100;
        this.healFlash = 0.9;
        if (spec.speed) {
          this.sprintTimer = Math.max(this.sprintTimer, 3.5);
        }
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'shield_buff') {
      if (isLocal) {
        this.shield = Math.max(this.shield, spec.shieldAmount || 50);
        this.maxShield = Math.max(this.maxShield, this.shield);
        if (spec.hitsNullifyShield) {
          this.isoDoubleTapShield = true;
        }
        this.healFlash = 0.7;
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'resurrect') {
      const fallenAlly = this.actors.find((a) => !a.alive && a.team === casterTeam);
      if (fallenAlly) {
        fallenAlly.alive = true;
        fallenAlly.hp = 100;
        fallenAlly.shield = spec.shieldAmount || 0;
        fallenAlly.pos.copy(pos).add(new THREE.Vector3(1.5, 0, 1.5));
        fallenAlly.model.root.position.copy(fallenAlly.pos);
        fallenAlly.model.root.visible = true;
        this.spawnImpact(fallenAlly.pos.clone().setY(1.2), spec.color);
      } else if (isLocal) {
        this.hp = Math.min(150, this.hp + 100);
        this.shield = Math.max(this.shield, spec.shieldAmount || 50);
        this.maxShield = Math.max(this.maxShield, this.shield);
        this.healFlash = 1.0;
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'self_revive') {
      // Clove Not Dead Yet: self-revive in place, must get kill within 12s
      if (isLocal) {
        this.playerAlive = true;
        this.hp = 100;
        this.shield = Math.max(this.shield, spec.shieldAmount || 25);
        this.maxShield = Math.max(this.maxShield, this.shield);
        this.playerInvulnTimer = 1.2;
        this.cloveReviveTimer = spec.duration || 12.0;
        this.healFlash = 1.0;
      }
      this.spawnImpact(pos.clone().setY(1.2), spec.color);
      audioEngine.playAbility('heal');
    } else if (mech === 'stim_beacon') {
      if (isLocal) {
        this.overclockTimer = Math.max(this.overclockTimer, spec.duration || 8.0);
        this.sprintTimer = Math.max(this.sprintTimer, 4.0);
        if (abilityId === 'miks_q') {
          this.miksHarmonizeTimer = spec.duration || 8.0;
        }
        this.healFlash = 0.65;
      }
      this.spawnImpact(pos.clone().setY(0.5), spec.color);
      audioEngine.playAbility('heal');
    } else if (mech === 'evolution_ult') {
      // Veto X Evolution: battle stim + 15 HP/s regen + complete immunity to enemy ability damage & debuffs (15s)
      if (isLocal) {
        const dur = spec.duration || 15.0;
        this.overclockTimer = Math.max(this.overclockTimer, dur);
        this.playerAbilityImmuneTimer = Math.max(
          this.playerAbilityImmuneTimer,
          spec.abilityImmuneDuration || dur
        );
        this.healMaxCap = 100;
        this.healRemaining = Math.max(this.healRemaining, Math.round(dur * 15));
        this.playerStunTimer = 0;
        this.playerSuppressTimer = 0;
        this.playerHinderTimer = 0;
        this.playerVulnerableTimer = 0;
        this.playerDisarmPrimaryTimer = 0;
        this.clearPlayerBlindFlash();
        this.healFlash = 0.9;
      }
      this.spawnImpact(pos.clone().setY(1.2), spec.color);
      audioEngine.playAbility('heal');
    } else if (mech === 'overclock') {
      if (isLocal) {
        this.overclockTimer = Math.max(this.overclockTimer, spec.duration || 8.0);
        this.healFlash = 0.6;
        if (spec.invulnDuration) {
          this.playerInvulnTimer = Math.max(this.playerInvulnTimer, spec.invulnDuration);
        }
        if (spec.hitsNullifyShield) {
          this.isoDoubleTapShield = true;
        }
        if (spec.kayoCommand) {
          this.kayoCommandTimer = spec.duration || 12.0;
          this.kayoPulseAccum = 0.1;
        }
        if (spec.applyRecon) {
          this.reconActiveTimer = Math.max(this.reconActiveTimer, spec.applyRecon);
        }
        if (spec.shieldAmount) {
          this.shield = Math.min(50, this.shield + spec.shieldAmount);
          this.maxShield = Math.max(this.maxShield, this.shield);
        }
        // Iso X (Kill Contract): transport caster and nearest enemy into isolated 1v1 duel arena for 15s
        if (spec.isoDuelContract) {
          this.startIsoKillContractDuel(spec.duration || 15.0);
        }
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'solid_wall') {
      this.spawnBarrierWall(pos, yaw, spec);
      audioEngine.playAbility('wall');
    } else if (mech === 'x_barrier_mesh') {
      // Deadlock E Barrier Mesh: X-shaped crossing laser barrier blocking movement
      this.spawnBarrierWall(pos, yaw + Math.PI * 0.25, spec);
      this.spawnBarrierWall(pos, yaw - Math.PI * 0.25, spec);
      audioEngine.playAbility('wall');
    } else if (mech === 'curtain_wall' || mech === 'moving_wall') {
      if (spec.twinWall) {
        // Neon Fast Lane: two parallel lightning walls
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        this.spawnCurtainWall(pos.clone().add(new THREE.Vector3(rightX * 2.1, 0, rightZ * 2.1)), yaw, casterTeam, casterName, spec, false, isLocal);
        this.spawnCurtainWall(pos.clone().add(new THREE.Vector3(-rightX * 2.1, 0, -rightZ * 2.1)), yaw, casterTeam, casterName, spec, false, isLocal);
      } else {
        this.spawnCurtainWall(pos, yaw, casterTeam, casterName, spec, mech === 'moving_wall', isLocal);
      }
      audioEngine.playAbility('wall');
    } else if (mech === 'turret' || mech === 'interceptor' || mech === 'pulse_device') {
      this.spawnTurret(pos, yaw, casterTeam, casterName, spec, isLocal);
      audioEngine.playAbility('recon');
    } else if (mech === 'seeker') {
      if (abilityId === 'yoru_c') {
        const casterActor = this.actors.find((a) => a.name === casterName);
        this.spawnYoruDecoy(pos, yaw, casterTeam, casterName, spec, false, isLocal, casterActor?.weaponId);
        audioEngine.playAbility('recon');
      } else {
        const count = spec.seekerCount || 1;
        for (let sIdx = 0; sIdx < count; sIdx++) {
          const spreadAngle = count > 1 ? (sIdx - (count - 1) / 2) * 0.35 : 0;
          const sDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle).normalize();
          this.spawnSeeker(pos, sDir, casterTeam, casterName, spec, isLocal, spec.recoverableOrb ? sourceKey : undefined, abilityId);
        }
        audioEngine.playAbility('recon');
      }
    } else if (mech === 'trap_slow') {
      const forwardPos = pos.clone().addScaledVector(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), 4.5);
      forwardPos.y = 0;
      this.spawnSlowField(forwardPos, spec.radius || 4.8, spec.duration || 12, spec.slowFactor || 0.38, spec.color, casterTeam, spec);
      if (spec.damage) {
        this.spawnDotPool(forwardPos, spec.radius || 4.8, spec.duration || 8, spec.damage * 0.4, casterTeam, casterName, spec.color, false, spec, isLocal);
      }
      if (spec.applyDisarm || spec.applyStun || spec.applyVulnerable || spec.applyDecay || spec.applySuppress) {
        this.applyStatusEffectsInRadius(forwardPos, spec.radius || 5.0, casterTeam, spec, casterAgentId);
      }
      audioEngine.playAbility('smoke');
    } else if (mech === 'viper_pit') {
      this.spawnSmokeSphere(pos.clone(), spec.radius || 8.5, spec.duration || 20.0, spec.color, 0x052e16);
      this.spawnDotPool(pos.clone(), spec.radius || 8.5, spec.duration || 20.0, spec.damage || 22, casterTeam, casterName, spec.color, false, spec, isLocal);
      audioEngine.playAbility('smoke');
    } else if (mech === 'orbital_beam') {
      const activeBounds = this.getActiveMapBounds();
      const targetPos = pos.clone().addScaledVector(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), 12.0);
      targetPos.x = THREE.MathUtils.clamp(targetPos.x, activeBounds.minX + 3, activeBounds.maxX - 3);
      targetPos.z = THREE.MathUtils.clamp(targetPos.z, activeBounds.minZ + 3, activeBounds.maxZ - 3);
      targetPos.y = 0;
      this.spawnDotPool(targetPos, spec.radius || 5.8, spec.duration || 4.0, spec.damage || 75, casterTeam, casterName, spec.color, true, spec, isLocal);
      audioEngine.playAbility('shock');
    } else if (mech === 'barrage') {
      const activeBounds = this.getActiveMapBounds();
      const forwardDir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      const count = spec.multiShots || 3;
      if (isLocal && abilityId === 'waylay_x') {
        this.sprintTimer = Math.max(this.sprintTimer, spec.duration || 7.0);
        this.overclockTimer = Math.max(this.overclockTimer, 5.0);
      }
      for (let step = 1; step <= count; step++) {
        const hitPos = pos.clone().addScaledVector(forwardDir, step * 5.8);
        hitPos.x = THREE.MathUtils.clamp(hitPos.x, activeBounds.minX + 2, activeBounds.maxX - 2);
        hitPos.z = THREE.MathUtils.clamp(hitPos.z, activeBounds.minZ + 2, activeBounds.maxZ - 2);
        hitPos.y = 0.2;
        this.detonateShock(hitPos, casterTeam, casterName, spec.damage || 45, spec.radius || 5.8, spec.color, spec);
      }
      audioEngine.playAbility('shock');
    } else if (mech === 'wall_beam') {
      const bursts = spec.multiShots || spec.subBursts || 1;
      for (let b = 0; b < bursts; b++) {
        const spread = bursts > 1 ? (b - (bursts - 1) / 2) * 0.035 : 0;
        const bDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread).normalize();
        this.fireWallPiercingBeam(pos, bDir, casterTeam, casterName, spec);
      }
      audioEngine.playAbility('shock');
    } else if (mech === 'kunai_barrage') {
      this.fireSkillRayBurst(pos, dir, casterTeam, casterName, spec, spec.multiShots || 5);
      audioEngine.playGunshot('sheriff');
    } else if (mech === 'golden_gun' || mech === 'golden_sniper') {
      this.fireSkillRayBurst(pos, dir, casterTeam, casterName, spec, 1);
      if (mech === 'golden_sniper') {
        const hit = pos.clone().addScaledVector(dir, 14);
        hit.y = 0;
        this.spawnSlowField(hit, spec.radius || 4.8, 5.5, 0.42, spec.color, casterTeam, spec);
      }
      audioEngine.playGunshot(mech === 'golden_sniper' ? 'operator' : 'sheriff');
    } else if (mech === 'lightning_beam') {
      if (isLocal) this.sprintTimer = Math.max(this.sprintTimer, spec.duration || 7.0);
      this.fireWallPiercingBeam(pos, dir, casterTeam, casterName, { ...spec, piercesWalls: false });
      audioEngine.playAbility('shock');
    } else if (mech === 'levitate_vortex') {
      // Hush X Suspension: launches guided telekinetic orb that detonates into 4s levitation vortex disabling firing!
      this.spawnProjectile('levitate_orb', pos, dir, spec.speed || 18, casterTeam, casterName, spec, 0.0, isLocal, sourceKey);
      audioEngine.playAbility('recon');
    } else if (mech === 'bug_trap') {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const placePos = _vecA.set(pos.x + fwdX * 2.4, 0, pos.z + fwdZ * 2.4);
      this.customAbilities?.spawnBugTrap(placePos, casterTeam);
      audioEngine.playAbility('recon');
    } else if (mech === 'firewall_barrier') {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const wallPos = _vecA.set(pos.x + fwdX * 3.8, 0, pos.z + fwdZ * 3.8);
      this.customAbilities?.spawnWall('firewall', wallPos, yaw, casterTeam);
      audioEngine.playAbility('wall');
    } else if (mech === 'system_recovery') {
      const cfg = CUSTOM_ABILITY_CONFIG.oishi.systemRecovery;
      if (isLocal) {
        // Prefer lowest-HP ally in sight; otherwise rapidly recover self HP + armor
        let targetAlly: ActorEntity | null = null;
        let lowestRatio = 0.99;
        for (const a of this.actors) {
          if (!a.alive || a.team !== casterTeam) continue;
          if (a.pos.distanceTo(pos) <= cfg.allyRange && this.hasLineOfSight(pos, a.pos)) {
            const ratio = a.hp / Math.max(1, a.maxHp);
            if (ratio < lowestRatio) {
              lowestRatio = ratio;
              targetAlly = a;
            }
          }
        }
        if (targetAlly) {
          targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + cfg.healHp);
          targetAlly.shield = Math.min(50, targetAlly.shield + cfg.healShield);
          this.spawnImpact(targetAlly.pos.clone().setY(1.2), spec.color);
        } else {
          this.healMaxCap = 100;
          this.healRemaining = cfg.healHp;
          this.shield = Math.min(50, this.shield + cfg.healShield);
          this.maxShield = Math.max(this.maxShield, this.shield);
        }
        this.healFlash = 0.95;
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'happy_campus') {
      this.customAbilities?.spawnHappyCampus(pos, casterTeam);
      if (isLocal) {
        this.clearPlayerBlindFlash();
        this.healFlash = 0.7;
      }
      audioEngine.playAbility('heal');
    } else if (mech === 'solution_pitch') {
      const origin = pos.clone().setY(pos.y + 1.45);
      this.customAbilities?.spawnProjectile('solution_pitch', origin, dir, casterTeam);
      audioEngine.playAbility('flash');
    } else if (mech === 'voice_sonar') {
      this.customAbilities?.spawnVoiceSonar(pos, dir, casterTeam);
      if (isLocal) this.reconActiveTimer = Math.max(this.reconActiveTimer, 3.0);
      audioEngine.playAbility('recon');
    } else if (mech === 'tailwind_cheer') {
      this.customAbilities?.spawnTailwindCheer(pos, dir, casterTeam);
      audioEngine.playAbility('dash');
    } else if (mech === 'live_broadcast') {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const zonePos = _vecA.set(pos.x + fwdX * 8.5, 0, pos.z + fwdZ * 8.5);
      this.customAbilities?.spawnLiveBroadcast(zonePos, casterTeam);
      audioEngine.playAbility('recon');
    } else if (mech === 'wide_block') {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const wallPos = _vecA.set(pos.x + fwdX * 3.8, 0, pos.z + fwdZ * 3.8);
      this.customAbilities?.spawnWall('wide_block', wallPos, yaw, casterTeam);
      audioEngine.playAbility('wall');
    } else if (mech === 'intimidating_smile') {
      const origin = pos.clone().setY(pos.y + 1.45);
      this.customAbilities?.spawnProjectile('intimidating_smile', origin, dir, casterTeam);
      audioEngine.playAbility('smoke');
    } else if (mech === 'horizon_smoke') {
      const hCfg = CUSTOM_ABILITY_CONFIG.ube.horizonSmoke;
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const baseX = pos.x + fwdX * 10.5;
      const baseZ = pos.z + fwdZ * 10.5;
      const activeBounds = this.getActiveMapBounds();
      for (let i = -1; i <= 1; i++) {
        const sx = THREE.MathUtils.clamp(baseX + rightX * (i * hCfg.spacing), activeBounds.minX + 2, activeBounds.maxX - 2);
        const sz = THREE.MathUtils.clamp(baseZ + rightZ * (i * hCfg.spacing), activeBounds.minZ + 2, activeBounds.maxZ - 2);
        this.spawnSmokeSphere(new THREE.Vector3(sx, 1.5, sz), hCfg.radius, hCfg.duration, spec.color, spec.secondaryColor ?? 0x1e3a8a);
      }
      audioEngine.playAbility('smoke');
    } else if (mech === 'absolute_tpose') {
      this.customAbilities?.spawnAbsoluteTpose(pos, casterTeam);
      audioEngine.playAbility('wall');
    }

    // Spawn destructible deployable entity when ability has destructibleHp (Task 2 & Task 3 Priority 2)
    if (spec.destructibleHp && spec.destructibleHp > 0) {
      const activeBounds = this.getActiveMapBounds();
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const depDist =
        mech === 'turret' || mech === 'interceptor' || mech === 'pulse_device' ? 2.2 : 3.4;
      const dx = THREE.MathUtils.clamp(
        pos.x + fwdX * depDist,
        activeBounds.minX + 1.5,
        activeBounds.maxX - 1.5
      );
      const dz = THREE.MathUtils.clamp(
        pos.z + fwdZ * depDist,
        activeBounds.minZ + 1.5,
        activeBounds.maxZ - 1.5
      );
      const depY = abilityId === 'reyna_c' || abilityId === 'fade_e' ? 1.85 : 0.08;
      const depId = `dep_${abilityId}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
      const depKind =
        abilityId === 'reyna_c' || abilityId === 'fade_e' ? 'reyna_leer' : 'generic_deployable';
      const depMesh = buildDeployableModel(
        depKind,
        spec.color,
        spec.secondaryColor || spec.color,
        depId
      );
      depMesh.position.set(dx, depY, dz);
      this.scene.add(depMesh);
      this.deployables.push({
        id: depId,
        abilityId,
        ownerTeam: casterTeam,
        ownerName: casterName,
        pos: depMesh.position.clone(),
        hp: spec.destructibleHp,
        maxHp: spec.destructibleHp,
        life: spec.duration || 15.0,
        mesh: depMesh,
      });
    }
  }

  private startIsoKillContractDuel(durationSec: number, aimDir?: THREE.Vector3) {
    const fwd = aimDir
      ? new THREE.Vector3(aimDir.x, 0, aimDir.z).normalize()
      : new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const maxRange = DUELIST_CONSTANTS.iso.killContractRange;
    const halfWidth = DUELIST_CONSTANTS.iso.killContractHalfWidth;

    // Visual wide wall-piercing purple corridor beam
    const startBeam = this.playerPos.clone().setY(this.playerPos.y + 0.35);
    const endBeam = startBeam.clone().addScaledVector(fwd, maxRange);
    this.spawnTracer(startBeam, endBeam, 0x818cf8, { isAbilityBeam: true });

    // Pick the FIRST enemy hit along the wide wall-piercing corridor
    let bestEnemy: ActorEntity | null = null;
    let bestAlong = Infinity;
    for (const b of this.actors) {
      if (!b.alive || b.team === this.playerTeam) continue;
      const dx = b.pos.x - this.playerPos.x;
      const dz = b.pos.z - this.playerPos.z;
      const along = dx * fwd.x + dz * fwd.z;
      if (along < 0 || along > maxRange) continue;
      const perp = Math.abs(dx * -fwd.z + dz * fwd.x);
      if (perp <= halfWidth && along < bestAlong) {
        bestAlong = along;
        bestEnemy = b;
      }
    }
    if (!bestEnemy) return;

    this.endIsoKillContractDuel(false);

    this.isoDuelTimer = durationSec;
    this.isoDuelSavedPlayerPos = this.playerPos.clone();
    this.isoDuelTargetBotId = bestEnemy.id;
    this.isoDuelSavedBotPos = bestEnemy.pos.clone();

    const arenaY = 38.0;
    const arenaGroup = new THREE.Group();
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(10, 0.6, 22),
      new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    floor.position.set(0, arenaY - 0.3, 0);
    arenaGroup.add(floor);
    this.scene.add(arenaGroup);
    this.isoDuelArenaMesh = arenaGroup;

    // Suppress abilities of both duelists during the 1v1 contract
    this.playerSuppressTimer = Math.max(this.playerSuppressTimer, durationSec);
    bestEnemy.suppressTimer = Math.max(bestEnemy.suppressTimer ?? 0, durationSec);

    this.playerPos.set(0, arenaY, 8.0);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;

    bestEnemy.pos.set(0, arenaY, -8.0);
    bestEnemy.yaw = Math.PI;
    bestEnemy.velX = 0;
    bestEnemy.velZ = 0;
    bestEnemy.model.root.position.copy(bestEnemy.pos);
  }

  private endIsoKillContractDuel(timedOut = false) {
    if (this.isoDuelTimer <= 0 && !this.isoDuelArenaMesh) return;
    this.isoDuelTimer = 0;
    const targetBot = this.isoDuelTargetBotId
      ? this.actors.find((b) => b.id === this.isoDuelTargetBotId)
      : null;

    if (timedOut && this.playerAlive && targetBot && targetBot.alive) {
      // Exact Iso Kill Contract rule: if 15s timer expires with both alive, BOTH die!
      this.applyDamageToActor(targetBot, 999, false, 'キルコントラクト', this.playerTeam, 'ability');
      const enemyTeam: Team = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
      this.applyDamageToPlayer(999, false, 'キルコントラクト', enemyTeam, 'ability');
    } else {
      if (this.isoDuelSavedPlayerPos && this.playerAlive) {
        this.playerPos.copy(this.isoDuelSavedPlayerPos);
        this.playerVel.set(0, 0, 0);
      }
      if (targetBot && targetBot.alive && this.isoDuelSavedBotPos) {
        targetBot.pos.copy(this.isoDuelSavedBotPos);
        targetBot.model.root.position.copy(targetBot.pos);
      }
    }
    this.isoDuelSavedPlayerPos = null;
    this.isoDuelTargetBotId = null;
    this.isoDuelSavedBotPos = null;
    if (this.isoDuelArenaMesh) {
      this.disposeObj(this.isoDuelArenaMesh);
      this.isoDuelArenaMesh = null;
    }
  }

  private fireWallPiercingBeam(
    originPos: THREE.Vector3,
    dir: THREE.Vector3,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec
  ) {
    const start = originPos.clone().setY(originPos.y + 1.45);
    const range = spec.range || 55;
    const end = start.clone().addScaledVector(dir.clone().normalize(), range);
    this.spawnTracer(start, end, spec.color, { isAbilityBeam: true });
    this.spawnImpact(end, spec.color);

    const beamDir = dir.clone().normalize();
    this.actors.forEach((b) => {
      if (!b.alive || b.team === ownerTeam) return;
      const toBot = b.pos.clone().setY(b.pos.y + 1.0).sub(start);
      const proj = toBot.dot(beamDir);
      if (proj < 0 || proj > range) return;
      const closest = start.clone().addScaledVector(beamDir, proj);
      if (closest.distanceTo(b.pos.clone().setY(b.pos.y + 1.0)) <= 1.75) {
        if (spec.piercesWalls || this.hasLineOfSight(originPos, b.pos)) {
          this.applyDamageToActor(b, spec.damage || 80, false, ownerName, ownerTeam, 'ability');
          if (spec.applyRecon) b.reconTimer = spec.applyRecon;
        }
      }
    });
  }

  private fireSkillRayBurst(
    originPos: THREE.Vector3,
    dir: THREE.Vector3,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    shots: number
  ) {
    const baseDir = dir.clone().normalize();
    const start = originPos.clone().setY(originPos.y + 1.45);
    for (let s = 0; s < shots; s++) {
      const spread = s === 0 ? 0 : (s === 1 ? -0.025 : 0.025);
      const d = baseDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread).normalize();
      const beamRange = spec.range || 65;
      let maxDist = beamRange;
      if (this.driveArena) {
        const dHit = this.driveArena.physics.raycast(start, d, beamRange);
        if (dHit) maxDist = dHit.dist;
      } else {
        _raycaster.set(start, d);
        _raycaster.far = beamRange;
        const worldHits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (worldHits.length > 0) maxDist = worldHits[0].distance;
      }
      const end = start.clone().addScaledVector(d, maxDist);
      this.spawnTracer(start, end, spec.color, { isAbilityBeam: true });

      for (const b of this.actors) {
        if (!b.alive || b.team === ownerTeam) continue;
        const bCenter = b.pos.clone().setY(b.pos.y + 1.25);
        const toBot = bCenter.clone().sub(start);
        const proj = toBot.dot(d);
        if (proj > 0 && proj <= maxDist) {
          const closest = start.clone().addScaledVector(d, proj);
          if (closest.distanceTo(bCenter) <= 0.72) {
            const hs = Math.abs(closest.y - (b.pos.y + 1.55)) < 0.35;
            const dmg = hs
              ? spec.mechanic === 'golden_gun'
                ? 159
                : spec.mechanic === 'kunai_barrage' || spec.mechanic === 'golden_sniper'
                ? 150
                : Math.round((spec.damage || 60) * 1.8)
              : spec.damage || 60;
            this.applyDamageToActor(b, dmg, hs, ownerName, ownerTeam, 'ability');
            break;
          }
        }
      }
    }
  }

  private spawnProjectile(
    kind: ActiveProjectile['kind'],
    originPos: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    gravity = 9.8,
    ownerIsLocal = false,
    sourceAbilityKey?: AbilityKey,
    casterAgentId?: AgentId
  ) {
    const inferredAbilityId =
      casterAgentId && sourceAbilityKey
        ? `${casterAgentId}_${sourceAbilityKey.toLowerCase()}`
        : '';
    const mesh = buildAbilityProjectileModel(kind, inferredAbilityId, spec);
    const startPos = originPos
      .clone()
      .add(new THREE.Vector3(0, 1.45, 0))
      .addScaledVector(dir, 0.7);
    const initVel = dir
      .clone()
      .multiplyScalar(speed)
      .add(new THREE.Vector3(0, gravity > 4 ? 2.8 : 0.4, 0));
    mesh.position.copy(startPos);
    orientAbilityProjectileAlongVelocity(mesh, startPos, initVel);
    this.scene.add(mesh);

    this.projectiles.push({
      kind,
      mesh,
      pos: startPos,
      vel: initVel,
      life:
        kind === 'flash'
          ? spec.bounces
            ? 1.15
            : 0.72
          : kind === 'wave_blind'
          ? spec.duration || 1.6
          : kind === 'levitate_orb'
          ? 1.35
          : 2.5,
      gravity,
      ownerTeam,
      ownerName,
      spec,
      bouncesLeft: spec.bounces ?? 0,
      guided: Boolean(spec.guided),
      ownerIsLocal,
      sourceAbilityKey,
      casterAgentId,
    });
  }

  private applyStatusEffectsInRadius(
    center: THREE.Vector3,
    radius: number,
    casterTeam: Team,
    spec: AbilitySpec,
    casterAgentId?: AgentId
  ) {
    this.actors.forEach((b) => {
      if (!b.alive || b.team === casterTeam) return;
      const d = Math.hypot(b.pos.x - center.x, b.pos.z - center.z);
      if (d > radius) return;
      if (spec.applyStun) b.stunTimer = Math.max(b.stunTimer ?? 0, spec.applyStun);
      if (spec.applyVulnerable) b.vulnerableTimer = Math.max(b.vulnerableTimer ?? 0, spec.applyVulnerable);
      if (spec.applySuppress) {
        b.suppressTimer = Math.max(b.suppressTimer ?? 0, spec.applySuppress);
        b.dashTimer = 0;
      }
      if (spec.applyHinder) b.hinderTimer = Math.max(b.hinderTimer ?? 0, spec.applyHinder);
      if (spec.applyDisarm) b.disarmPrimaryTimer = Math.max(b.disarmPrimaryTimer ?? 0, spec.applyDisarm);
      if (spec.applyNearsight) b.nearsightTimer = Math.max(b.nearsightTimer ?? 0, spec.applyNearsight);
      if (spec.applyDeafen) b.deafenTimer = Math.max(b.deafenTimer ?? 0, spec.applyDeafen);
      if (spec.applyDetain) {
        b.detainTimer = Math.max(b.detainTimer ?? 0, spec.applyDetain);
        b.detainAnchorPos = b.pos.clone();
      }
      if (spec.applyRecon) b.reconTimer = Math.max(b.reconTimer, spec.applyRecon);
      if (spec.applyBlind) b.blindTimer = Math.max(b.blindTimer, spec.applyBlind);
      if (spec.applyDecay && b.hp > 1) {
        const drop = Math.min(b.hp - 1, spec.applyDecay);
        b.hp -= drop;
        b.decayAmount = (b.decayAmount ?? 0) + drop;
        b.decayTimer = Math.max(b.decayTimer ?? 0, spec.duration || 4.5);
      }
      if (spec.applyPull && d > 0.6) {
        const pullDirX = (center.x - b.pos.x) / d;
        const pullDirZ = (center.z - b.pos.z) / d;
        this.moveAndSlide(b.pos, pullDirX * Math.min(3.5, d * 0.72), pullDirZ * Math.min(3.5, d * 0.72), PLAYER_RADIUS);
      }
      if (spec.applyKnockback && d > 0.1) {
        const pushX = ((b.pos.x - center.x) / d) * (spec.applyKnockback * 0.35);
        const pushZ = ((b.pos.z - center.z) / d) * (spec.applyKnockback * 0.35);
        this.moveAndSlide(b.pos, pushX, pushZ, PLAYER_RADIUS);
      }
      if (spec.applyLevitate) {
        b.pos.y = 2.6;
        this.levitateTimers.set(b.id, spec.applyLevitate);
      }
    });

    // Also apply status effects to player if caught inside enemy ability radius
    if (this.playerAlive && this.playerTeam !== casterTeam && this.playerAbilityImmuneTimer <= 0) {
      const pd = Math.hypot(this.playerPos.x - center.x, this.playerPos.z - center.z);
      if (pd <= radius) {
        if (spec.applyStun) this.playerStunTimer = Math.max(this.playerStunTimer, spec.applyStun);
        if (spec.applyVulnerable) this.playerVulnerableTimer = Math.max(this.playerVulnerableTimer, spec.applyVulnerable);
        if (spec.applySuppress) {
          this.playerSuppressTimer = Math.max(this.playerSuppressTimer, spec.applySuppress);
          // Forcibly cancel active self-buff / sprint / dash abilities on Suppress
          this.sprintTimer = 0;
          this.overclockTimer = 0;
          this.dashTimer = 0;
        }
        if (spec.applyHinder) this.playerHinderTimer = Math.max(this.playerHinderTimer, spec.applyHinder);
        if (spec.applyDisarm) this.playerDisarmPrimaryTimer = Math.max(this.playerDisarmPrimaryTimer, spec.applyDisarm);
        if (spec.applyNearsight) this.playerNearsightTimer = Math.max(this.playerNearsightTimer, spec.applyNearsight);
        if (spec.applyDeafen) this.playerDeafenTimer = Math.max(this.playerDeafenTimer, spec.applyDeafen);
        if (spec.applyDetain) {
          this.playerDetainTimer = Math.max(this.playerDetainTimer, spec.applyDetain);
          this.playerDetainAnchorPos.copy(this.playerPos);
        }
        if (spec.applyLevitate) {
          this.playerLevitateTimer = Math.max(this.playerLevitateTimer, spec.applyLevitate);
          this.playerDetainTimer = Math.max(this.playerDetainTimer, spec.applyLevitate);
          this.playerVel.y = 0;
        }
        if (spec.applyBlind) {
          this.applyPlayerBlindFlash(spec.applyBlind, 1.0, casterAgentId ?? null);
        }
        if (spec.applyDecay && this.hp > 1) {
          const drop = Math.min(this.hp - 1, spec.applyDecay);
          this.hp -= drop;
          this.playerDecayAmount += drop;
          this.playerDecayTimer = Math.max(this.playerDecayTimer, spec.duration || 4.5);
        }
      }
    }
  }

  private spawnReconWave(originPos: THREE.Vector3, casterTeam: Team, colorHex = 0xf59e0b, duration = 4.5) {
    if (this.reconWaveMesh) this.disposeObj(this.reconWaveMesh);
    this.reconWaveMesh = buildDeployableModel('recon_wave', colorHex, colorHex);
    this.reconWaveMesh.position.copy(originPos).setY(1.2);
    this.scene.add(this.reconWaveMesh);
    this.reconWaveTimer = 0.85;

    this.actors.forEach((b) => {
      if (b.alive && b.team !== casterTeam && b.pos.distanceTo(originPos) < 42) {
        b.reconTimer = duration;
      }
    });
  }

  private spawnSlowField(
    center: THREE.Vector3,
    radius = 4.5,
    duration = 7.0,
    slowFactor = 0.45,
    colorHex = 0x14b8a6,
    ownerTeam?: Team,
    spec?: AbilitySpec
  ) {
    const mesh = buildAbilityZoneModel('slow_field', radius, colorHex);
    const groundY = this.getSupportHeight(center.x, center.z, center.y + 1.5, 0.25);
    mesh.position.set(center.x, Math.max(0, groundY) + 0.04, center.z);
    this.scene.add(mesh);
    this.slowFields.push({
      mesh,
      pos: center.clone(),
      radius,
      life: duration,
      slowFactor,
      ownerTeam,
      applyVulnerable: spec?.applyVulnerable,
      applyStun: spec?.applyStun,
      applyDecay: spec?.applyDecay,
      applyDisarm: spec?.applyDisarm,
      applySuppress: spec?.applySuppress,
    });
  }

  private spawnDotPool(
    center: THREE.Vector3,
    radius: number,
    duration: number,
    dps: number,
    ownerTeam: Team,
    ownerName: string,
    colorHex: number,
    isTallBeam = false,
    spec?: AbilitySpec,
    ownerIsLocal = false
  ) {
    const mesh = buildAbilityZoneModel(isTallBeam ? 'orbital_beam' : 'dot_pool', radius, colorHex);
    const groundY = this.getSupportHeight(center.x, center.z, center.y + 1.5, 0.25);
    mesh.position.set(center.x, Math.max(0, groundY) + 0.04, center.z);
    this.scene.add(mesh);
    this.dotPools.push({
      mesh,
      pos: center.clone(),
      radius,
      life: duration,
      dps,
      ownerTeam,
      ownerName,
      tickAccum: 0,
      isTallBeam,
      healsOwner: spec?.healsOwner,
      ownerIsLocal,
      applyVulnerable: spec?.applyVulnerable,
      applyDecay: spec?.applyDecay,
    });
  }

  private spawnTurret(
    originPos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    isLocal = false
  ) {
    const isInterceptor = spec.mechanic === 'interceptor';
    const isPulseDevice = spec.mechanic === 'pulse_device';
    const pulseHealMode = isPulseDevice ? this.miksPulseHealMode : false;
    if (isPulseDevice && isLocal) {
      this.miksPulseHealMode = !this.miksPulseHealMode;
    }

    const deviceColor = isPulseDevice && pulseHealMode ? 0x34d399 : spec.color;
    const root = buildDeployableModel(
      isPulseDevice ? 'miks_pulse' : isInterceptor ? 'veto_interceptor' : 'generic_turret',
      deviceColor,
      spec.secondaryColor || deviceColor
    );
    const activeBounds = this.getActiveMapBounds();
    const placeDist = isPulseDevice ? 5.5 : 2.2;
    const tx = THREE.MathUtils.clamp(originPos.x - Math.sin(yaw) * placeDist, activeBounds.minX + 1.5, activeBounds.maxX - 1.5);
    const tz = THREE.MathUtils.clamp(originPos.z - Math.cos(yaw) * placeDist, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5);
    const ty = this.getSupportHeight(tx, tz, originPos.y + 1.5, 0.35);
    root.position.set(tx, Math.max(0, ty), tz);
    root.rotation.y = yaw;
    this.scene.add(root);
    this.turrets.push({
      mesh: root,
      pos: root.position.clone(),
      life: spec.duration || 16.0,
      fireTimer: 0.4,
      damage: spec.damage || 12,
      range: spec.range || spec.radius || 24,
      ownerTeam,
      ownerName,
      isInterceptor,
      isPulseDevice,
      pulseHealMode,
      applyStun: spec.applyStun,
    });
  }

  private spawnSeeker(
    originPos: THREE.Vector3,
    dir: THREE.Vector3,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    ownerIsLocal = false,
    recoverableKey?: AbilityKey,
    abilityId?: string
  ) {
    const seekerKind =
      abilityId === 'fade_c'
        ? 'fade_prowler'
        : abilityId === 'gekko_q'
        ? 'gekko_wingman'
        : abilityId === 'skye_x'
        ? 'skye_seeker'
        : abilityId === 'raze_c'
        ? 'raze_boombot'
        : 'generic';
    const root = buildSeekerModel(seekerKind, spec.color);
    const horiz = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const start = originPos.clone().addScaledVector(horiz, 1.1);
    start.y = this.getSupportHeight(start.x, start.z, originPos.y + 1.5, 0.35);
    root.position.copy(start);
    root.rotation.y = Math.atan2(-horiz.x, -horiz.z);
    this.scene.add(root);
    this.seekers.push({
      mesh: root,
      pos: start,
      vel: horiz.multiplyScalar(9.5),
      life: spec.duration || 5.5,
      radius: spec.radius || 3.6,
      damage: spec.damage ?? 0,
      blind: spec.applyBlind,
      recon: spec.applyRecon,
      stun: spec.applyStun,
      suppress: spec.applySuppress,
      ownerTeam,
      ownerName,
      ownerIsLocal,
      recoverableKey,
      guided: spec.guided,
      abilityId,
    });
  }

  private spawnGekkoRecoveryOrb(pos: THREE.Vector3, abilityKey: AbilityKey) {
    const orbMesh = buildDeployableModel('gekko_orb', 0xa3e635, 0x22d3ee);
    orbMesh.position.set(pos.x, Math.max(0.35, pos.y + 0.35), pos.z);
    this.scene.add(orbMesh);
    this.gekkoOrbs.push({
      abilityKey,
      pos: orbMesh.position.clone(),
      mesh: orbMesh,
      life: INITIATOR_CONSTANTS.gekko.orbLifetimeSec,
    });
  }

  private spawnCurtainWall(
    originPos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team,
    ownerName: string,
    spec: AbilitySpec,
    isMoving: boolean,
    ownerIsLocal = false
  ) {
    const activeBounds = this.getActiveMapBounds();
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const len = spec.wallWidth || 12.0;
    const h = spec.wallHeight || 3.2;
    const wx = THREE.MathUtils.clamp(originPos.x + forwardX * (isMoving ? 2.5 : len * 0.52), activeBounds.minX + 2, activeBounds.maxX - 2);
    const wz = THREE.MathUtils.clamp(originPos.z + forwardZ * (isMoving ? 2.5 : len * 0.52), activeBounds.minZ + 2, activeBounds.maxZ - 2);

    const mesh = buildAbilityWallModel('generic_curtain', len, h, 0.45, spec.color, spec.secondaryColor || spec.color);
    mesh.position.set(wx, originPos.y + h / 2, wz);
    // Perpendicular for moving shield wall; aligned with look direction for Viper/Phoenix curtain
    mesh.rotation.y = isMoving ? yaw : yaw + Math.PI / 2;
    this.scene.add(mesh);

    this.curtainWalls.push({
      mesh,
      pos: mesh.position.clone(),
      normalX: isMoving ? forwardX : -forwardZ,
      normalZ: isMoving ? forwardZ : forwardX,
      halfLen: len / 2,
      life: spec.duration || 8.0,
      dps: spec.damage || 0,
      ownerTeam,
      ownerName,
      velX: isMoving ? forwardX * (spec.speed || 5.0) : 0,
      velZ: isMoving ? forwardZ * (spec.speed || 5.0) : 0,
      tickAccum: 0,
      healsOwner: spec.healsOwner,
      blocksBullets: spec.blocksBullets,
      ownerIsLocal,
      slowFactor: spec.slowFactor,
      applyDecay: spec.applyDecay,
    });
  }

  private spawnBarrierWall(originPos: THREE.Vector3, yaw: number, spec?: AbilitySpec) {
    const activeBounds = this.getActiveMapBounds();
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const wx = THREE.MathUtils.clamp(originPos.x + forwardX * 3.2, activeBounds.minX + 2, activeBounds.maxX - 2);
    const wz = THREE.MathUtils.clamp(originPos.z + forwardZ * 3.2, activeBounds.minZ + 2, activeBounds.maxZ - 2);

    const alignX = Math.abs(forwardZ) >= Math.abs(forwardX);
    const len = spec?.wallWidth || 5.8;
    const w = alignX ? len : 0.78;
    const d = alignX ? 0.78 : len;
    const h = spec?.wallHeight || 3.0;

    // Invisible raycast shell keeps map.raycastMeshes (recursive=false) exact while rendering segmented ice crystals
    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    const visualWall = buildAbilityWallModel(
      'sage_ice',
      len,
      h,
      0.78,
      spec?.color ?? 0x5eead4,
      spec?.secondaryColor ?? 0x0f766e
    );
    if (!alignX) visualWall.rotation.y = Math.PI * 0.5;
    wallMesh.add(visualWall);
    wallMesh.position.set(wx, originPos.y + h / 2, wz);
    wallMesh.castShadow = !this.isSoftwareGl;
    wallMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(wallMesh);
    this.map.raycastMeshes.push(wallMesh);

    this.map.staticColliders.push({
      id: `sage_wall_${Date.now()}_${Math.random()}`,
      minX: wx - w / 2,
      maxX: wx + w / 2,
      minY: originPos.y,
      maxY: originPos.y + h,
      minZ: wz - d / 2,
      maxZ: wz + d / 2,
      isDynamicWall: true,
      mesh: wallMesh,
      hp: 400,
    });
  }

  private tryPlayerFire(isBurst: boolean, isAltSpecial = false) {
    if (!this.playerAlive || this.myRole !== 'player' || this.equipTimer > 0 || this.fireCooldown > 0)
      return;
    if (
      (this.playerDetainTimer > 0 || this.playerLevitateTimer > 0) &&
      this.playerAbilityImmuneTimer <= 0
    ) {
      return;
    }
    if (
      this.armedAbility ||
      this.jettKnivesEquipped ||
      this.razeRocketEquipped ||
      this.neonHighGearActive ||
      this.neonOverdriveTimer > 0 ||
      this.reynaDismissTimer > 0 ||
      this.yoruDriftTimer > 0 ||
      this.controlledDrone ||
      this.tejoMapState ||
      this.controllerMapState ||
      this.smoke3dPlacementState ||
      this.astraAstralForm ||
      this.omenShadowState !== null ||
      this.cloveGhostTimer > 0 ||
      this.sovaFuryTimer > 0 ||
      this.kayoDownedTimer > 0
    ) {
      return;
    }
    if (this.actionLabel) return;
    if (this.phase === 'lobby' || this.phase === 'agentSelect') return;

    // Ube's Absolute T-Pose dome restricts enemies inside to melee only; Vyse Steel Garden disarms primary
    if (this.customModsCache.disarmedToMelee && this.activeSlot !== 3) {
      this.equipSlot(3);
    } else if (this.playerDisarmPrimaryTimer > 0 && this.activeSlot === 1) {
      this.equipSlot(2);
    }

    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];
    const baseRateMult =
      this.reynaEmpressTimer > 0
        ? 1 / DUELIST_CONSTANTS.reyna.empressFireRateBonus
        : this.kayoCommandTimer > 0
        ? 1 / INITIATOR_CONSTANTS.kayo.nullCmdFireRateBonus
        : this.miksHarmonizeTimer > 0
        ? 1 / CONTROLLER_CONSTANTS.miks.harmonizeFireRateBonus
        : this.brimstoneStimTimer > 0
        ? 1 / CONTROLLER_CONSTANTS.brimstone.stimFireRateBonus
        : this.overclockTimer > 0
        ? 0.72
        : 1.0;
    // Task 1: Concuss / Stun cuts fire rate by -50% (2.0x fire interval)
    const debuffFirePenalty =
      this.playerAbilityImmuneTimer > 0
        ? 1.0
        : this.playerStunTimer > 0
        ? STATUS_CONSTANTS.CONCUSS_FIRE_INTERVAL_MULT
        : this.playerHinderTimer > 0
        ? 1.55
        : 1.0;
    const rateMult = Math.min(baseRateMult, this.customModsCache.fireRateMult) * debuffFirePenalty;

    if (cfg.fireMode === 'melee') {
      this.fireCooldown = (isAltSpecial ? 0.82 : 60 / cfg.rpm) * rateMult;
      this.weaponRecoilOffset = isAltSpecial ? 0.22 : 0.14;
      this.meleeSwingHeavy = isAltSpecial;
      this.meleeSwingDuration = isAltSpecial ? 0.44 : 0.30;
      this.meleeSwingTimer = this.meleeSwingDuration;
      this.meleeSwingDir = isAltSpecial ? 1 : -this.meleeSwingDir;
      this.activeViewModel?.playGlbClip?.('fire', this.meleeSwingDuration);
      audioEngine.playGunshot('knife', 0, 0, false);
      this.performMeleeHit(isAltSpecial ? 75 : 50);
      return;
    }

    if (this.isReloading) return;
    const isInfAmmo =
      (this.mode === 'practice' && this.practiceController.getConfig().infiniteAmmo) ||
      Boolean(this.customMatchConfig?.infiniteAmmo);
    if (this.magAmmo[wId] <= 0) {
      if (isInfAmmo) {
        this.magAmmo[wId] = cfg.magSize;
      } else if (this.reserveAmmo[wId] > 0) {
        this.startReload();
        return;
      } else {
        this.fireCooldown = 0.28;
        audioEngine.playEmptyClick();
        return;
      }
    }

    // Exact VALORANT burst & alt-fire counts
    const burstCount = cfg.altFireMode === 'burst4' ? 4 : 3;
    const shots = isBurst ? Math.min(burstCount, this.magAmmo[wId]) : 1;
    const pellets = isAltSpecial && wId === 'bucky' ? 5 : cfg.pellets || 1;
    const ballistics = AIMPRO_WEAPON_BALLISTICS[wId];
    // AimPro ADS fireRateMultiplier (0.9x for rifles -> 1 / 0.9 = 1.111x interval)
    const adsRpmFactor =
      this.isAds && !isBurst && ballistics
        ? 1 / Math.max(0.5, ballistics.ads.fireRateMultiplier)
        : this.isAds && cfg.category === 'rifle' && !isBurst
          ? 1.111
          : 1.0;
    const baseRps = ballistics ? ballistics.firingRatePerSecond : cfg.rpm / 60;
    this.fireCooldown = (1 / Math.max(0.2, baseRps)) * adsRpmFactor * (isBurst ? 2.15 : 1) * rateMult;
    this.lastActiveFireInterval = this.fireCooldown;

    // Reset spray state when fully recovered
    const recoveryWindow = ballistics
      ? evalAimProCurve(ballistics.recoveryCurve, this.recoilProgress)
      : cfg.recoilRecoverySec ?? 0.375;
    if (this.timeSinceLastShot >= Math.max(0.12, recoveryWindow)) {
      this.consecutiveShots = 0;
      this.recoilProgress = 0;
      this.sprayTimeSinceSwitch = 0;
      this.sprayHorizontalDir = Math.random() < 0.5 ? 1 : -1;
    }

    for (let s = 0; s < shots; s++) {
      if (!isInfAmmo) {
        this.magAmmo[wId] -= 1;
      }
      this.consecutiveShots += 1;
      for (let p = 0; p < pellets; p++) {
        // Classic RMB tight fan burst vs Bucky airburst tighter medium spread
        const extraSpread = isBurst
          ? wId === 'classic'
            ? 0.022
            : s * 0.008
          : isAltSpecial && wId === 'bucky'
            ? -cfg.baseSpread * 0.55
            : 0;
        this.executePlayerBullet(wId, extraSpread);
      }
    }
    this.timeSinceLastShot = 0;

    // Spatialized gunshot + pooled brass shell casing ejection + AimPro viewmodel kick & seeded jitter
    this.activeViewModel?.playGlbClip?.('fire');
    audioEngine.playGunshot(wId, 0, 0, this.isPlayerIndoors());
    this.botSoundSystem.emit(
      'gunshot',
      'player',
      this.playerTeam,
      { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      performance.now() * 0.001,
      cfg.silenced ? 24.0 : 38.0
    );
    this.ejectPlayerShellCasing();
    const flashProfile = getWeaponMuzzleFlashProfile(wId);
    const skinFlashColors = getWeaponSkinMuzzleFlashColors(wId);
    const flashColorHex = skinFlashColors ? skinFlashColors.flashColorHex : flashProfile.flashColorHex;
    const lightColorHex = skinFlashColors ? skinFlashColors.lightColorHex : flashProfile.lightColorHex;
    const coreColorHex = skinFlashColors ? skinFlashColors.coreColorHex : flashProfile.coreColorHex;
    const vmVisibleNow = this.isViewModelEnabled() && !this.isScoped;
    this.muzzleFlashDuration = flashProfile.durationSec;
    this.muzzleFlashTimer = flashProfile.durationSec;
    this.muzzleFlashCoreOpacity = flashProfile.coreOpacity;
    this.muzzleFlashPeakLight = vmVisibleNow
      ? flashProfile.lightIntensity * 1.25
      : flashProfile.lightIntensity * 0.48;
    if (this.activeViewModel && vmVisibleNow && flashProfile.scale > 0) {
      const mf = this.activeViewModel.muzzleFlash;
      mf.visible = true;
      const mfMat = mf.material as THREE.MeshBasicMaterial;
      mfMat.color.setHex(flashColorHex);
      mfMat.opacity = flashProfile.silenced ? 0.68 : 1.0;
      mf.rotation.z = Math.random() * Math.PI * 2;
      const scaleJitter = flashProfile.scale * (0.9 + Math.random() * 0.26);
      mf.scale.setScalar(scaleJitter);
      const coreMesh = mf.userData.coreMesh as THREE.Mesh | undefined;
      if (coreMesh) {
        coreMesh.visible = true;
        const coreMat = coreMesh.material as THREE.MeshBasicMaterial;
        coreMat.color.setHex(coreColorHex);
        coreMat.opacity = flashProfile.coreOpacity;
      }
    }
    if (this.muzzleLight) {
      const handSign = this.isLeftHanded() ? -1 : 1;
      if (vmVisibleNow) {
        this.muzzleLight.position.set(
          0.22 * handSign * (1 - this.adsBlend),
          -0.08 - 0.02 * (1 - this.adsBlend),
          -0.84
        );
      } else {
        this.muzzleLight.position.set(0, -0.06, -0.96);
      }
      this.muzzleLight.distance = flashProfile.lightDistance;
      this.muzzleLight.intensity = this.muzzleFlashPeakLight;
      this.muzzleLight.color.setHex(lightColorHex);
    }
    const practiceNoRecoil = this.isPracticeNoRecoil();
    const kickStrength =
      cfg.category === 'sniper' || cfg.category === 'shotgun'
        ? 1.42
        : wId === 'sheriff' || wId === 'guardian'
          ? 1.24
          : cfg.category === 'smg'
            ? 0.78
            : 1.0;

    this.weaponRecoilOffset = Math.min(
      0.18,
      this.weaponRecoilOffset + (practiceNoRecoil ? 0.036 : 0.092) * kickStrength
    );
    this.boltKick = 1.0;
    this.vmKickAlpha = 1.0;
    this.vmKickAlpha2 = 1.0;
    this.adsKickCm = Math.min(2.2, this.adsKickCm + (this.isAds ? 1.15 : 0.58) * kickStrength);

    // Seeded procedural viewmodel jitter & crisp spring kickback impulse
    this.vmNoiseSeed = (this.vmNoiseSeed * 1664525 + 1013904223) >>> 0;
    const r0 = ((this.vmNoiseSeed & 0xffff) / 0xffff) * 2 - 1;
    const r1 = (((this.vmNoiseSeed >>> 16) & 0xffff) / 0xffff) * 2 - 1;

    // Snappy spring-return firing kickback (crisp Z punch + muzzle rise + subtle roll)
    const springKickScale = practiceNoRecoil ? 0.45 : 1.0;
    this.vmKickZVel = Math.min(
      3.4,
      this.vmKickZVel + (this.isAds ? 0.78 : 1.38) * kickStrength * springKickScale
    );
    this.vmKickPitchVel = Math.min(
      4.4,
      this.vmKickPitchVel + (this.isAds ? 0.52 : 1.85) * kickStrength * (practiceNoRecoil ? 0.18 : 1.0)
    );
    this.vmKickRollVel = THREE.MathUtils.clamp(
      this.vmKickRollVel + r0 * (this.isAds ? 0.30 : 1.18) * kickStrength * (practiceNoRecoil ? 0.15 : 1.0),
      -3.0,
      3.0
    );

    if (practiceNoRecoil) {
      this.vmNoiseX = 0;
      this.vmNoiseY = 0;
      this.vmNoiseZ = 0;
      this.vmNoiseRoll = 0;
      this.vmNoisePitch = 0;
      this.vmNoiseYaw = 0;
      this.viewModelSwayX = 0;
      this.viewModelSwayY = 0;
    } else {
      const jitterAmt = Math.min(1, 0.32 + this.recoilProgress / 5.5) * (this.isAds ? 0.34 : 1.0);
      this.vmNoiseX = r0 * 0.0065 * jitterAmt;
      this.vmNoiseY = (Math.abs(r1) * 0.5 + 0.28) * 0.0054 * jitterAmt;
      this.vmNoiseZ = 0.011 * jitterAmt;
      this.vmNoiseRoll = r0 * 0.04 * jitterAmt;
      this.vmNoisePitch = (0.02 + Math.abs(r1) * 0.015) * jitterAmt;
      this.vmNoiseYaw = r1 * 0.016 * jitterAmt;
      this.viewModelSwayX = r0 * 0.013 * (this.isAds ? 0.3 : 1.0);
      this.viewModelSwayY = 0.013 * (this.isAds ? 0.35 : 1.0);
    }

    if (this.ballisticFx && !this.isScoped) {
      _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      if (this.activeViewModel && this.isViewModelEnabled() && this.viewModelCamera) {
        this.viewModelCamera.position.copy(this.camera.position);
        this.viewModelCamera.quaternion.copy(this.camera.quaternion);
        this.viewModelCamera.updateMatrixWorld(true);
        this.activeViewModel.muzzleFlash.getWorldPosition(_vecA);
      } else {
        const handSign = this.isLeftHanded() ? -1 : 1;
        _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        _vecB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
        _vecA
          .copy(this.camera.position)
          .addScaledVector(_forward, 0.65)
          .addScaledVector(_right, 0.12 * handSign * (1 - this.adsBlend))
          .addScaledVector(_vecB, -0.08);
      }
      this.ballisticFx.spawnMuzzleSmokePuff(_vecA, _forward, this.camera.position);
    }

    // Practice-only No Recoil mode: zero recoil progression & zero pitch/yaw kick (never affects tactical/DM/MP)
    if (practiceNoRecoil) {
      this.recoilProgress = 0;
      this.recoilPitchKick = 0;
      this.recoilYawKick = 0;
      this.cameraRecoilRoll = 0;
      this.recoilSpread = 0;
    } else {
      // AimPro piecewise spline recoil progression + punchy upward camera kick transitioning into horizontal spray weave
      const isCrouching = this.isActionHeld('crouch');
      const crouchRecoilMult = isCrouching ? 0.78 : 1.0;
      const adsPitchMult = this.isAds ? (ballistics?.ads.pitchRecoilMultiplier ?? 0.85) : 1.0;
      const adsYawMult = this.isAds ? (ballistics?.ads.yawRecoilMultiplier ?? 0.85) : 1.0;
      const adsErrMult = this.isAds ? (ballistics?.ads.errorMultiplier ?? 0.78) : 1.0;

      const minCameraKickFloorRad =
        cfg.category === 'sniper'
          ? 0.052
          : cfg.category === 'shotgun' || wId === 'sheriff'
            ? 0.034
            : cfg.category === 'rifle'
              ? 0.019
              : 0.014;
      this.cameraRecoilRoll = THREE.MathUtils.clamp(
        this.cameraRecoilRoll + r0 * (this.isAds ? 0.004 : 0.011) * kickStrength,
        -0.024,
        0.024
      );

      if (ballistics) {
        const prevProg = this.recoilProgress;
        const nextProg = Math.min(cfg.magSize || 25, prevProg + shots);
        this.recoilProgress = nextProg;

        const prevPitchDeg = evalAimProCurve(ballistics.pitchCurve, prevProg);
        const nextPitchDeg = evalAimProCurve(ballistics.pitchCurve, nextProg);
        const curvePitchStep =
          THREE.MathUtils.degToRad(Math.max(0, nextPitchDeg - prevPitchDeg)) * 1.75;
        const dPitchRad =
          Math.max(curvePitchStep, minCameraKickFloorRad * (this.consecutiveShots <= 6 ? 1.0 : 0.45)) *
          crouchRecoilMult *
          adsPitchMult;
        this.recoilPitchKick = THREE.MathUtils.clamp(this.recoilPitchKick + dPitchRad, 0, 0.28);

        // Protected bullets (first 4..5) stay vertically focused before horizontal spray sway engages
        if (this.consecutiveShots > ballistics.yawSwitch.protectedBulletCount) {
          const canSwitch = this.sprayTimeSinceSwitch >= ballistics.yawSwitch.timeToSwitchSeconds;
          if (canSwitch && Math.random() < ballistics.yawSwitch.baseSwitchChance) {
            this.sprayHorizontalDir *= -1;
            this.sprayTimeSinceSwitch = 0;
          }
          const prevYawDeg = evalAimProCurve(ballistics.yawCurve, prevProg);
          const nextYawDeg = evalAimProCurve(ballistics.yawCurve, nextProg);
          const dYawRad =
            THREE.MathUtils.degToRad(Math.max(0.08, nextYawDeg - prevYawDeg) + Math.random() * 0.36) *
            1.45 *
            crouchRecoilMult *
            adsYawMult;
          this.recoilYawKick = THREE.MathUtils.clamp(
            this.recoilYawKick + this.sprayHorizontalDir * dYawRad,
            -0.115,
            0.115
          );
        } else {
          this.recoilYawKick += (Math.random() - 0.5) * 0.0028 * crouchRecoilMult * adsYawMult;
        }

        const firingDeg = Math.max(
          0,
          evalAimProCurve(ballistics.errorCurve, nextProg) - ballistics.firstShotErrorDeg
        );
        this.recoilSpread = THREE.MathUtils.clamp(
          THREE.MathUtils.degToRad(firingDeg * adsErrMult * crouchRecoilMult),
          0,
          cfg.maxRecoil
        );
      } else {
        const recoilScale = crouchRecoilMult * (this.isAds ? 0.85 : 1.0);
        this.recoilSpread = Math.min(
          cfg.maxRecoil,
          this.recoilSpread + cfg.recoilPerShot * shots * recoilScale
        );
        const stepPitch = Math.max(cfg.recoilPerShot * 1.85, minCameraKickFloorRad) * recoilScale;
        this.recoilPitchKick = Math.min(0.20, this.recoilPitchKick + stepPitch);
        if (this.consecutiveShots >= 4) {
          this.recoilYawKick = THREE.MathUtils.clamp(
            this.recoilYawKick + (Math.random() - 0.5) * cfg.recoilPerShot * 1.6 * recoilScale,
            -0.095,
            0.095
          );
        } else {
          this.recoilYawKick += (Math.random() - 0.5) * cfg.recoilPerShot * 0.4 * recoilScale;
        }
      }
    }

    if ((wId === 'operator' || wId === 'marshal') && this.isScoped) {
      this.isScoped = false;
      this.scopeZoomLevel = 1;
      this.updateCameraFov();
    }

    if (!isInfAmmo && this.magAmmo[wId] === 0 && this.reserveAmmo[wId] > 0) {
      this.startReload();
    }
    this.emitHud();
  }

  private isPlayerIndoors(): boolean {
    if (!this.map) return false;
    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    for (let i = 0; i < this.map.staticColliders.length; i++) {
      const c = this.map.staticColliders[i];
      if (c.minY >= 2.2 && px >= c.minX && px <= c.maxX && pz >= c.minZ && pz <= c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private computeStereoPan(worldPos: THREE.Vector3): number {
    if (!this.camera) return 0;
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _vecC.subVectors(worldPos, this.camera.position);
    const len = _vecC.length();
    if (len < 0.1) return 0;
    return THREE.MathUtils.clamp(_vecC.dot(_right) / len, -1, 1);
  }

  private ejectPlayerShellCasing(): void {
    if (!this.ballisticFx || !this.camera) return;
    const handSign = this.isLeftHanded() ? -1 : 1;
    _forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _vecB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    _vecC.copy(_right).multiplyScalar(handSign);
    _vecA
      .copy(this.camera.position)
      .addScaledVector(_forward, 0.45)
      .addScaledVector(_vecC, 0.22 * (1 - this.adsBlend * 0.65))
      .addScaledVector(_vecB, -0.14);
    this.ballisticFx.spawnShellCasing(_vecA, _vecC, _vecB);
  }

  private detectImpactMaterial(obj: THREE.Object3D | null): ImpactMaterialKind {
    if (!obj) return 'concrete';
    const name = (obj.name || '').toLowerCase();
    if (name.includes('wood') || name.includes('crate') || name.includes('box') || name.includes('radianite')) {
      return 'wood';
    }
    if (name.includes('metal') || name.includes('steel') || name.includes('iron') || name.includes('gate') || name.includes('door')) {
      return 'metal';
    }
    const mesh = obj as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mat && 'metalness' in mat) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.metalness >= 0.55) return 'metal';
      const c = std.color;
      if (c && c.r > 0.35 && c.g > 0.2 && c.b < 0.22 && c.r > c.b * 1.6) {
        return 'wood';
      }
    }
    return 'concrete';
  }

  private performMeleeHit(meleeDamage = 50) {
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();
    _vecA.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);

    _raycaster.set(_vecA, _dir);
    // AimPro melee reach (light slightly longer than heavy)
    _raycaster.far = meleeDamage >= 75 ? 1.85 : 2.05;

    const enemyMeshes: THREE.Object3D[] = [];
    this.actors.forEach((b) => {
      if (b.alive && (b.team !== this.playerTeam || this.customMatchConfig?.friendlyFire)) {
        enemyMeshes.push(b.model.root);
      }
    });
    const hits = _raycaster.intersectObjects(enemyMeshes, true);
    if (hits.length > 0) {
      const hitActor = this.findActorFromObject(hits[0].object);
      if (hitActor) {
        // AimPro backstab 2x multiplier (light 50->100, heavy 75->150) when striking from behind
        const targetFwdX = -Math.sin(hitActor.yaw);
        const targetFwdZ = -Math.cos(hitActor.yaw);
        const strikeDot = _dir.x * targetFwdX + _dir.z * targetFwdZ;
        const isBackstab = strikeDot > 0.35;
        const finalDamage = isBackstab ? meleeDamage * 2 : meleeDamage;

        if (this.isMultiplayer) {
          this.netClient?.send({
            type: 'player:shoot',
            weaponId: 'knife',
            origin: { x: _vecA.x, y: _vecA.y, z: _vecA.z },
            endPoint: { x: hits[0].point.x, y: hits[0].point.y, z: hits[0].point.z },
            hitTargetId: hitActor.id,
            hitZone: isBackstab ? 'head' : 'body',
            distance: hits[0].distance,
          });
        } else {
          this.applyDamageToActor(
            hitActor,
            finalDamage,
            isBackstab,
            'YOU',
            this.playerTeam,
            'knife'
          );
        }
      }
    }
  }

  private computeMovementInaccuracy(wId: WeaponId): {
    moveSpread: number;
    isAccurate: boolean;
    horizontalSpeed: number;
    maxRunSpeed: number;
    counterStrafeState: 'ok' | 'decel' | 'moving' | 'air';
  } {
    const cfg = WEAPONS[wId];
    const maxRunSpeed = AIMPRO_WEAPON_RUN_SPEEDS[wId] ?? cfg.baseMoveSpeed ?? 5.4;
    const horizontalSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const stopThresholdSpeed = maxRunSpeed * STOPPING_SPEED_THRESHOLD_RATIO;

    // Neon Slide grants stopped shooting accuracy while sliding on ground!
    if (this.playerAgent === 'neon' && this.neonSlideTimer > 0 && this.playerGrounded) {
      return {
        moveSpread: 0,
        isAccurate: true,
        horizontalSpeed,
        maxRunSpeed,
        counterStrafeState: 'ok',
      };
    }

    // Airborne (jump / fall) or active dash -> maximum movement inaccuracy
    if (!this.playerGrounded || this.dashTimer > 0) {
      return {
        moveSpread: Math.max(0.11, cfg.moveSpread * 1.65),
        isAccurate: false,
        horizontalSpeed,
        maxRunSpeed,
        counterStrafeState: 'air',
      };
    }

    // Complete stop (speed ≈ 0): movement error is strictly 0.0 -> dead-center first shot
    if (horizontalSpeed <= FULL_STOP_EPSILON) {
      return {
        moveSpread: 0,
        isAccurate: true,
        horizontalSpeed: 0,
        maxRunSpeed,
        counterStrafeState: 'ok',
      };
    }

    // Stopping deadzone (<= 27.5% of max speed): steep cubic falloff rapidly collapsing to 0
    if (horizontalSpeed <= stopThresholdSpeed) {
      const t = THREE.MathUtils.clamp(
        (horizontalSpeed - FULL_STOP_EPSILON) / Math.max(0.05, stopThresholdSpeed - FULL_STOP_EPSILON),
        0,
        1
      );
      const sharpFalloff = t * t * t;
      const moveSpread = cfg.moveSpread * 0.12 * sharpFalloff;
      return {
        moveSpread: moveSpread < 0.0004 ? 0 : moveSpread,
        isAccurate: true,
        horizontalSpeed,
        maxRunSpeed,
        counterStrafeState: 'ok',
      };
    }

    const isWalking = this.isActionHeld('walk');
    const isCrouching = this.isActionHeld('crouch');
    const overRatio = THREE.MathUtils.clamp(
      (horizontalSpeed - stopThresholdSpeed) / Math.max(0.5, maxRunSpeed - stopThresholdSpeed),
      0,
      1.35
    );
    // Authentic AimPro/VALORANT movement inaccuracy: sharp run-and-gun penalty, tighter when walking/crouching
    const paceMult = isCrouching ? 0.28 : isWalking ? 0.42 : 1.0;
    const moveSpread = cfg.moveSpread * (0.12 + Math.pow(overRatio, 0.85) * 1.18) * paceMult;
    const counterStrafeState: 'ok' | 'decel' | 'moving' | 'air' =
      horizontalSpeed <= maxRunSpeed * 0.6 ? 'decel' : 'moving';
    return {
      moveSpread,
      isAccurate: false,
      horizontalSpeed,
      maxRunSpeed,
      counterStrafeState,
    };
  }

  private executePlayerBullet(wId: WeaponId, extraBurstSpread: number) {
    const cfg = WEAPONS[wId];
    if (this.mode === 'practice') {
      this.practiceController.recordShot();
      this.practiceController.recordAimShot(this.playerYaw, this.playerPitch, false);
    } else {
      this.matchShotsFired += 1;
    }

    const isCrouching = this.isActionHeld('crouch');
    const { moveSpread, horizontalSpeed } = this.computeMovementInaccuracy(wId);

    // Base spread: AimPro dead-center precision on completely stopped first shot for rifles & scoped snipers
    const isDeadStopFirstShot =
      this.playerGrounded &&
      this.dashTimer <= 0 &&
      horizontalSpeed <= FULL_STOP_EPSILON &&
      moveSpread === 0 &&
      this.consecutiveShots <= 1 &&
      this.recoilSpread < 0.0005 &&
      extraBurstSpread === 0;

    const practiceNoRecoil = this.isPracticeNoRecoil();
    const ballistics = AIMPRO_WEAPON_BALLISTICS[wId];
    let baseSpread = practiceNoRecoil
      ? 0
      : cfg.hasScope && this.isScoped
        ? 0.00025
        : this.isAds
          ? cfg.baseSpread * (ballistics?.ads.errorMultiplier ?? 0.55)
          : cfg.baseSpread;

    if (!practiceNoRecoil && isDeadStopFirstShot) {
      if (cfg.category === 'rifle' || (cfg.hasScope && this.isScoped)) {
        baseSpread = 0;
      } else if (cfg.category === 'sidearm') {
        baseSpread *= 0.35;
      }
    }

    const firingError = practiceNoRecoil ? 0 : this.recoilSpread;
    const totalSpread = Math.max(
      0,
      (baseSpread + moveSpread + firingError + extraBurstSpread) *
        (isCrouching ? 0.68 : 1.0) *
        this.customModsCache.spreadMult
    );

    const effPitchKick = practiceNoRecoil ? 0 : this.recoilPitchKick * 0.52;
    const effYawKick = practiceNoRecoil ? 0 : this.recoilYawKick * 0.45;
    _euler.set(
      this.playerPitch + effPitchKick,
      this.playerYaw + effYawKick,
      0,
      'YXZ'
    );
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();

    // Isotropic circular ballistic cone around aim vector (zero drift when totalSpread === 0)
    if (totalSpread > 0.00001) {
      const spreadAngle = Math.random() * Math.PI * 2;
      const spreadRadius = Math.sqrt(Math.random()) * totalSpread;
      _right.set(1, 0, 0).applyEuler(_euler).normalize();
      _vecB.set(0, 1, 0).applyEuler(_euler).normalize();
      _dir
        .addScaledVector(_right, Math.cos(spreadAngle) * spreadRadius)
        .addScaledVector(_vecB, Math.sin(spreadAngle) * spreadRadius)
        .normalize();
    }

    const origin = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );

    _raycaster.set(origin, _dir);
    _raycaster.far = 140;

    const targets: THREE.Object3D[] = [];
    if (!this.driveArena) {
      targets.push(...this.map.raycastMeshes);
      if (this.phase === 'buy') {
        this.map.barrierColliders.forEach((b) => {
          if (b.mesh) targets.push(b.mesh);
        });
      }
    } else {
      // Dynamic Sage walls still raycast on top of Drive map geometry
      this.map.staticColliders.forEach((c) => {
        if (c.isDynamicWall && c.mesh) targets.push(c.mesh);
      });
    }
    const allowFriendlyFire = Boolean(this.customMatchConfig?.friendlyFire);
    this.actors.forEach((b) => {
      if (b.alive && (b.team !== this.playerTeam || allowFriendlyFire)) targets.push(b.model.root);
    });
    this.deployables.forEach((d) => {
      if (d.hp > 0 && d.ownerTeam !== this.playerTeam) targets.push(d.mesh);
    });
    // Shootable Iso Double Tap purple orbs, Reyna Leer eyes, and destructible seekers (Boom Bot / Yoru Decoy)
    this.isoEnergyOrbs.forEach((orb) => targets.push(orb.mesh));
    this.reynaLeerEyes.forEach((eye) => {
      if (eye.hp > 0 && eye.ownerTeam !== this.playerTeam) targets.push(eye.mesh);
    });
    this.seekers.forEach((sk) => {
      if ((sk.hp ?? 0) > 0 && sk.ownerTeam !== this.playerTeam) targets.push(sk.mesh);
    });

    const hits = _raycaster.intersectObjects(targets, true);
    const driveWorldHit = this.driveArena
      ? this.driveArena.physics.raycast(origin, _dir, 140)
      : null;

    let endPoint = origin.clone().addScaledVector(_dir, 85);
    let hitTargetId: string | undefined;
    let hitZone: 'head' | 'body' | 'limb' | undefined;
    let hitDist = 85;
    let hitNormal: THREE.Vector3 | null = null;
    let impactMaterial: ImpactMaterialKind = 'concrete';
    let didHitWorldOrActor = false;

    const firstObjHit = hits.length > 0 ? hits[0] : null;
    const driveCloser =
      driveWorldHit && (!firstObjHit || driveWorldHit.dist < firstObjHit.distance);

    const candidateMaxDist = driveCloser && driveWorldHit
      ? driveWorldHit.dist
      : firstObjHit
      ? firstObjHit.distance
      : 85;

    // Check custom barriers & Iso Q Contingency moving bulletproof walls (stops ALL bullets!)
    const barrierHit = this.customAbilities?.checkBulletAgainstBarriers(
      origin,
      _dir,
      candidateMaxDist,
      this.playerTeam,
      cfg.damageBody
    );
    const isoWallHit = this.checkBulletAgainstIsoWalls(origin, _dir, candidateMaxDist);

    if (
      isoWallHit &&
      (!barrierHit?.blocked || isoWallHit.dist < (barrierHit.dist ?? Infinity))
    ) {
      endPoint = isoWallHit.point;
      hitDist = isoWallHit.dist;
      impactMaterial = 'metal';
      didHitWorldOrActor = true;
      this.spawnImpact(endPoint, 0x818cf8);
    } else if (barrierHit?.blocked && barrierHit.hitPoint) {
      endPoint = barrierHit.hitPoint;
      hitDist = barrierHit.dist ?? candidateMaxDist;
      impactMaterial = 'metal';
      didHitWorldOrActor = true;
      this.spawnImpact(endPoint, 0x38bdf8);
    } else if (driveCloser && driveWorldHit) {
      endPoint = driveWorldHit.point.clone();
      hitDist = driveWorldHit.dist;
      hitNormal =
        driveWorldHit.normal && driveWorldHit.normal.lengthSq() > 1e-6
          ? driveWorldHit.normal.clone().normalize()
          : _vecB.copy(_dir).negate().clone();
      impactMaterial = 'concrete';
      didHitWorldOrActor = true;
      this.spawnImpact(endPoint, 0xfde68a);
    } else if (firstObjHit) {
      const hit = firstObjHit;
      endPoint = hit.point.clone();
      hitDist = hit.distance;
      didHitWorldOrActor = true;
      if (hit.face) {
        hitNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      }
      const hitActor = this.findActorFromObject(hit.object);
      if (hitActor) {
        hitTargetId = hitActor.id;
        hitZone = (hit.object.userData.hitZone as 'head' | 'body' | 'limb') || 'body';
        const isHead = hitZone === 'head';
        impactMaterial = 'flesh';
        if (!this.isMultiplayer) {
          const dmg = getWeaponDamageAtDistance(cfg, hit.distance, hitZone);
          this.applyDamageToActor(hitActor, dmg, isHead, 'YOU', this.playerTeam, wId, hitZone);
        }
        const hitMode = this.settings.hitEffectMode ?? 'blood';
        if (hitMode !== 'off') {
          const flareColor = isHead
            ? hitMode === 'no_blood'
              ? 0xfde047
              : 0xff4655
            : hitMode === 'no_blood'
              ? 0x38bdf8
              : 0xff707d;
          this.spawnImpact(endPoint, flareColor, isHead ? 1.38 : 0.92);
        }
        this.ballisticFx?.spawnHitEffect(endPoint, hitNormal, this.camera.position, isHead);
      } else {
        impactMaterial = this.detectImpactMaterial(hit.object);
        const impStyle = this.settings.bulletImpactStyle ?? 'default';
        if (impStyle !== 'off') {
          this.spawnImpact(
            endPoint,
            impStyle === 'vibrant' ? 0x00f5d4 : 0xfde68a,
            this.settings.bulletImpactScale ?? 1.0
          );
        }
        const sageCol = this.map.staticColliders.find((c) => {
          if (!c.isDynamicWall || !c.mesh) return false;
          let cur: THREE.Object3D | null = hit.object;
          while (cur) {
            if (cur === c.mesh) return true;
            cur = cur.parent;
          }
          return false;
        });
        if (sageCol && sageCol.hp !== undefined) {
          sageCol.hp -= cfg.damageBody;
          if (sageCol.hp <= 0) {
            if (sageCol.mesh) {
              this.disposeObj(sageCol.mesh);
              const rmIdx = this.map.raycastMeshes.indexOf(sageCol.mesh);
              if (rmIdx >= 0) this.map.raycastMeshes.splice(rmIdx, 1);
            }
            const colIdx = this.map.staticColliders.indexOf(sageCol);
            if (colIdx >= 0) this.map.staticColliders.splice(colIdx, 1);
          }
        }
        const hitIsoOrbId = hit.object.userData?.isoOrbId as string | undefined;
        if (hitIsoOrbId) {
          const orbIdx = this.isoEnergyOrbs.findIndex((o) => o.id === hitIsoOrbId);
          if (orbIdx >= 0) {
            const orb = this.isoEnergyOrbs[orbIdx];
            this.spawnImpact(orb.pos.clone(), 0xa855f7, 1.5);
            this.disposeObj(orb.mesh);
            this.isoEnergyOrbs.splice(orbIdx, 1);
            this.isoDoubleTapShield = true;
            this.equipTimer = 0;
            this.healFlash = 0.55;
            this.hitmarker = 'head';
            this.hitmarkerTimer = 0.18;
            audioEngine.playAbility('wall');
          }
        }
        const hitLeerId = hit.object.userData?.reynaLeerId as string | undefined;
        if (hitLeerId) {
          const leerIdx = this.reynaLeerEyes.findIndex((e) => e.id === hitLeerId);
          if (leerIdx >= 0) {
            const eye = this.reynaLeerEyes[leerIdx];
            eye.hp -= cfg.damageBody;
            this.hitmarker = 'body';
            this.hitmarkerTimer = 0.14;
            if (eye.hp <= 0) {
              this.spawnImpact(eye.pos.clone(), 0xc084fc, 1.3);
              this.disposeObj(eye.mesh);
              this.reynaLeerEyes.splice(leerIdx, 1);
            }
          }
        }
        const hitDepId = this.findDeployableIdFromObject(hit.object);
        if (hitDepId) {
          const hitDecoy = this.seekers.find((s) => s.deployableId === hitDepId && s.isYoruDecoy && !s.dormant);
          if (hitDecoy) {
            impactMaterial = 'flesh';
            const hitZoneDecoy = (hit.object.userData?.hitZone as 'head' | 'body' | 'limb') || 'body';
            this.ballisticFx?.spawnHitEffect(endPoint, hitNormal, this.camera.position, hitZoneDecoy === 'head');
            this.hitmarker = hitZoneDecoy === 'head' ? 'head' : 'body';
          } else {
            this.hitmarker = 'body';
          }
          this.damageDeployable(hitDepId, cfg.damageBody, this.playerPos, this.playerTeam);
          this.hitmarkerTimer = 0.14;
        }
      }
    }

    if (didHitWorldOrActor) {
      if (impactMaterial !== 'flesh') {
        this.ballisticFx?.spawnMaterialImpact(
          endPoint,
          hitNormal,
          impactMaterial,
          this.camera.position,
          true
        );
      }
      audioEngine.playImpactSurface(
        impactMaterial,
        hitDist,
        this.computeStereoPan(endPoint),
        endPoint
      );
    }

    const handSign = this.isLeftHanded() ? -1 : 1;
    const tracerSideOffset = this.isViewModelEnabled() ? 0.085 * handSign * (1 - this.adsBlend) : 0;
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const tracerStart = origin
      .clone()
      .addScaledVector(_dir, 0.82)
      .addScaledVector(_right, tracerSideOffset)
      .add(new THREE.Vector3(0, -0.075, 0));
    const isSilenced = wId === 'phantom' || wId === 'spectre' || wId === 'ghost';
    const isSniper = wId === 'operator' || wId === 'outlaw' || wId === 'marshal';
    const skinTracer = getWeaponSkinTracerColor(wId);
    const tracerHex = skinTracer.isCustomSkin
      ? skinTracer.hex
      : isSniper
      ? 0xfff5db
      : 0xffd180;
    this.spawnTracer(tracerStart, endPoint, tracerHex, {
      silenced: isSilenced,
      sniper: isSniper,
    });

    if (this.isMultiplayer) {
      this.netClient?.send({
        type: 'player:shoot',
        weaponId: wId,
        origin: { x: tracerStart.x, y: tracerStart.y, z: tracerStart.z },
        endPoint: { x: endPoint.x, y: endPoint.y, z: endPoint.z },
        hitTargetId,
        hitZone,
        distance: hitDist,
      });
    }
  }

  private findActorFromObject(obj: THREE.Object3D): ActorEntity | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      const found = this.actors.find((b) => b.model.root === cur);
      if (found) return found;
      cur = cur.parent;
    }
    return null;
  }

  private findDeployableIdFromObject(obj: THREE.Object3D): string | undefined {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      const directId = cur.userData?.deployableId as string | undefined;
      if (directId) return directId;
      const seeker = this.seekers.find((s) => s.mesh === cur || s.decoyModel?.root === cur);
      if (seeker?.deployableId) return seeker.deployableId;
      cur = cur.parent;
    }
    return undefined;
  }

  private createCrossedTracerGeometry(halfWidth: number): THREE.BufferGeometry {
    // Two orthogonal quads along Z in [-0.5, +0.5] so bullet streaks are crisp from any viewing angle
    const hw = halfWidth;
    const positions = new Float32Array([
      // Horizontal quad (XZ)
      -hw, 0, -0.5,   hw, 0, -0.5,   hw, 0, 0.5,
      -hw, 0, -0.5,   hw, 0, 0.5,   -hw, 0, 0.5,
      // Vertical quad (YZ)
      0, -hw, -0.5,   0, hw, -0.5,   0, hw, 0.5,
      0, -hw, -0.5,   0, hw, 0.5,    0, -hw, 0.5,
    ]);
    // U spans width (0..1), V spans length (0 = fading tail at -0.5, 1 = incandescent tip at +0.5)
    const uvs = new Float32Array([
      0, 0,   1, 0,   1, 1,
      0, 0,   1, 1,   0, 1,
      0, 0,   1, 0,   1, 1,
      0, 0,   1, 1,   0, 1,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geo;
  }

  private syncBallisticImpactSettings() {
    this.ballisticFx?.setImpactSettings({
      style: this.settings.bulletImpactStyle ?? 'default',
      scale: this.settings.bulletImpactScale ?? 1.0,
      durationSec: this.settings.bulletImpactDuration ?? 12,
      hitEffectMode: this.settings.hitEffectMode ?? 'blood',
    });
  }

  private triggerWorldMuzzleLight(worldPos: THREE.Vector3, weaponId: WeaponId) {
    if (this.tpMuzzleLights.length === 0) return;
    const effQ = this.perfController.getEffectiveQuality();
    if (effQ === 'very_low' || effQ === 'low') return;
    const prof = getWeaponMuzzleFlashProfile(weaponId);
    if (prof.lightIntensity <= 0 || prof.durationSec <= 0) return;

    // Pick first idle pooled light or overwrite the one with shortest remaining life
    let slot = this.tpMuzzleLights[0];
    for (const candidate of this.tpMuzzleLights) {
      if (candidate.life <= 0) {
        slot = candidate;
        break;
      }
      if (candidate.life < slot.life) {
        slot = candidate;
      }
    }
    slot.light.position.copy(worldPos);
    slot.light.color.setHex(prof.lightColorHex);
    slot.light.distance = prof.lightDistance * 1.15;
    slot.peakIntensity = prof.lightIntensity * 1.05;
    slot.light.intensity = slot.peakIntensity;
    slot.maxLife = prof.durationSec * 1.15;
    slot.life = slot.maxLife;
  }

  private createBulletStreakTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 48, 128);

    // Top of canvas (y=0) maps to V=1 (incandescent bullet nose); bottom (y=128) maps to V=0 (smoothly fading tail)
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.05, 'rgba(255, 255, 252, 1.0)');
    grad.addColorStop(0.18, 'rgba(255, 244, 198, 0.98)');
    grad.addColorStop(0.45, 'rgba(255, 194, 102, 0.62)');
    grad.addColorStop(0.76, 'rgba(255, 142, 54, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 110, 30, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 48, 128);

    // Luminous white-hot central filament for crisp readability during spray & recoil tracking
    const coreGrad = ctx.createLinearGradient(0, 0, 0, 96);
    coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    coreGrad.addColorStop(0.08, 'rgba(255, 255, 255, 1.0)');
    coreGrad.addColorStop(0.5, 'rgba(255, 250, 230, 0.85)');
    coreGrad.addColorStop(1.0, 'rgba(255, 220, 160, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(19, 0, 10, 96);

    // Taper width softly toward outer edges so there are zero blocky borders
    ctx.globalCompositeOperation = 'destination-in';
    const xMask = ctx.createLinearGradient(0, 0, 48, 0);
    xMask.addColorStop(0.0, 'rgba(255,255,255,0)');
    xMask.addColorStop(0.24, 'rgba(255,255,255,0.78)');
    xMask.addColorStop(0.5, 'rgba(255,255,255,1)');
    xMask.addColorStop(0.76, 'rgba(255,255,255,0.78)');
    xMask.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = xMask;
    ctx.fillRect(0, 0, 48, 128);
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createImpactFlareTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 64, 64);

    const cx = 32;
    const cy = 32;
    const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 30);
    rg.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    rg.addColorStop(0.22, 'rgba(255, 236, 176, 0.92)');
    rg.addColorStop(0.55, 'rgba(255, 164, 68, 0.35)');
    rg.addColorStop(1.0, 'rgba(255, 110, 30, 0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 64, 64);

    // Sharp micro-spark rays
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.85)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
      ctx.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private acquireTracerMesh(colorHex: number, opacity: number): THREE.Mesh | null {
    if (!this.tracerUnitGeo || !this.scene) return null;
    if (this.tracers.length >= this.maxActiveTracers) {
      const oldest = this.tracers.shift();
      if (oldest) this.releaseTracerMesh(oldest.mesh);
    }
    let mesh = this.tracerPool.pop();
    if (!mesh) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        map: this.tracerStreakTex,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      mesh = new THREE.Mesh(this.tracerUnitGeo, mat);
      mesh.renderOrder = 3;
      this.scene.add(mesh);
    } else {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = opacity;
      mesh.visible = true;
    }
    return mesh;
  }

  private spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    opts?: { silenced?: boolean; sniper?: boolean; enemy?: boolean; isAbilityBeam?: boolean }
  ) {
    if (!opts?.isAbilityBeam && this.settings.weaponTracersEnabled === false) return;
    const dist = start.distanceTo(end);
    if (dist < 0.6 || !this.tracerUnitGeo || !this.scene) return;

    const dir = end.clone().sub(start).normalize();
    const isSilenced = Boolean(opts?.silenced);
    const isSniper = Boolean(opts?.sniper);
    const isEnemy = Boolean(opts?.enemy);
    const isAbilityBeam = Boolean(opts?.isAbilityBeam);

    // 1) Primary fast-flying high-visibility additive bullet streak
    const speed = isSniper ? 280 : isSilenced ? 225 : 215;
    const streakLen = isSniper
      ? Math.min(dist, 14.5)
      : isSilenced
      ? Math.min(dist, 5.2)
      : Math.min(dist, 8.2);
    const widthScale = isSniper ? 1.6 : isSilenced ? 0.84 : isEnemy ? 1.18 : 1.16;
    const baseOpacity = isSniper ? 1.0 : isSilenced ? 0.56 : isEnemy ? 0.94 : 0.98;
    const travelTime = Math.max(0.036, Math.min(0.24, (dist + streakLen * 0.45) / speed));

    const mesh = this.acquireTracerMesh(colorHex, baseOpacity);
    if (mesh) {
      const initHead = Math.min(dist, Math.max(0.9, streakLen * 0.38));
      const initTail = Math.max(0, initHead - streakLen);
      const initSeg = Math.max(0.32, initHead - initTail);
      const midDist = (initHead + initTail) * 0.5;
      mesh.position.copy(start).addScaledVector(dir, midDist);
      mesh.lookAt(end);
      mesh.scale.set(widthScale, widthScale, initSeg);
      this.tracers.push({
        mesh,
        life: travelTime,
        maxLife: travelTime,
        start: start.clone(),
        dir: dir.clone(),
        totalDist: dist,
        traveled: initHead,
        speed,
        streakLen,
        baseOpacity,
        widthScale,
        isVaporContrail: false,
        isAbilityBeam,
      });
    }

    // 2) Sniper high-velocity vapor contrail (lingering smoky air ribbon like VALORANT Operator/Marshal)
    if (isSniper && dist > 2.5) {
      const vaporMesh = this.acquireTracerMesh(0xdbeafe, 0.38);
      if (vaporMesh) {
        vaporMesh.position.copy(start).lerp(end, 0.5);
        vaporMesh.lookAt(end);
        vaporMesh.scale.set(1.65, 1.65, dist);
        this.tracers.push({
          mesh: vaporMesh,
          life: 0.44,
          maxLife: 0.44,
          start: start.clone(),
          dir: dir.clone(),
          totalDist: dist,
          traveled: dist,
          speed: 0,
          streakLen: dist,
          baseOpacity: 0.38,
          widthScale: 1.65,
          isVaporContrail: true,
          isAbilityBeam,
        });
      }
    }
  }

  private spawnImpact(pos: THREE.Vector3, colorHex: number, scaleMult = 1.0) {
    if (!this.impactUnitGeo || !this.scene) return;
    if (this.impacts.length >= this.maxActiveImpacts) {
      const oldest = this.impacts.shift();
      if (oldest) this.releaseImpactMesh(oldest.mesh);
    }
    let mesh = this.impactPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.impactUnitGeo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          map: this.impactFlareTex,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      mesh.renderOrder = 4;
      this.scene.add(mesh);
    } else {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.95;
      mesh.visible = true;
    }
    const baseScale = (0.72 + Math.random() * 0.48) * THREE.MathUtils.clamp(scaleMult, 0.45, 2.2);
    mesh.position.copy(pos);
    mesh.lookAt(this.camera.position);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(baseScale);
    this.impacts.push({ mesh, life: 0.075, maxLife: 0.075, baseScale });
  }

  private applyDamageToActor(
    bot: ActorEntity,
    dmg: number,
    headshot: boolean,
    attackerName: string,
    attackerTeam: Team,
    weaponId: WeaponId | 'ability',
    hitZone: 'head' | 'body' | 'limb' = headshot ? 'head' : 'body'
  ) {
    if (!bot.alive) return;

    // Practice Range Headshot-Only filter
    if (this.mode === 'practice' && this.practiceController.getConfig().headshotOnly && !headshot) {
      audioEngine.playUiClick(false);
      return;
    }

    // Apply Ito's Live Broadcast & Vulnerable (2x) damage multipliers
    const targetMods = this.customAbilities?.getEntityModifiers(bot.pos, bot.team, false, bot);
    const vulnMult = (bot.vulnerableTimer ?? 0) > 0 ? 2.0 : 1.0;
    const finalDmg = Math.round(dmg * (targetMods?.incomingDamageMult ?? 1.0) * vulnMult);

    let remaining = finalDmg;
    if (bot.shield > 0) {
      const absorbed = Math.min(bot.shield, Math.ceil(finalDmg * 0.66));
      bot.shield -= absorbed;
      remaining -= absorbed;
    }
    bot.hp = Math.max(0, bot.hp - remaining);
    // Alert bot & trigger crisp hit-flinch recoil animation + momentary color-invert hit flash
    bot.alertTimer = 3.5;
    bot.flinchTimer = 0.28;
    bot.damageDir = Math.random() > 0.5 ? 1 : -1;
    if (finalDmg > 0 && this.settings.hitFlashEnabled !== false) {
      bot.model.triggerHitFlash?.(headshot ? 1.0 : 0.85);
    }

    // Record real damage attribution for assists & scoreboard damage tracking
    const attackerId =
      attackerName === 'YOU'
        ? 'player'
        : this.actors.find((a) => a.name === attackerName)?.id || attackerName;
    if (attackerName !== 'YOU') {
      const attackerActorObj = this.actors.find((a) => a.name === attackerName);
      if (attackerActorObj) {
        attackerActorObj.damageDealt = (attackerActorObj.damageDealt ?? 0) + finalDmg;
      }
    }
    if (attackerTeam !== bot.team && finalDmg > 0) {
      const list = this.recentDamageByVictim.get(bot.id) || [];
      const nowMs = Date.now();
      const filtered = list.filter((e) => nowMs - e.atMs < 7000);
      const prev = filtered.find((e) => e.attackerId === attackerId);
      if (prev) prev.atMs = nowMs;
      else filtered.push({ attackerId, attackerName, team: attackerTeam, atMs: nowMs });
      this.recentDamageByVictim.set(bot.id, filtered);
    }

    if (attackerName === 'YOU') {
      if (this.mode === 'practice') {
        const killed = bot.hp <= 0;
        this.practiceController.recordHit(bot.id, finalDmg, headshot, killed);
        if (killed) {
          const dxT = bot.pos.x - this.playerPos.x;
          const dzT = bot.pos.z - this.playerPos.z;
          const botHeadY = bot.pos.y + (bot.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT);
          const dyT = botHeadY - (this.playerPos.y + this.eyeHeight);
          const horizT = Math.max(0.25, Math.hypot(dxT, dzT));
          const targetYaw = Math.atan2(-dxT, -dzT);
          const targetPitch = Math.atan2(dyT, horizT);
          this.practiceController.recordKillTrajectory(
            this.playerYaw,
            this.playerPitch,
            headshot,
            targetYaw,
            targetPitch
          );
        } else {
          this.practiceController.recordAimShot(this.playerYaw, this.playerPitch, true);
        }
      } else {
        this.matchShotsHit += 1;
        if (headshot) this.matchHeadshots += 1;
        this.matchDamageDealt += finalDmg;
        this.currentRoundPlayerDamage += finalDmg;
        if (hitZone === 'head' || headshot) this.matchHitZones.head += 1;
        else if (hitZone === 'limb') this.matchHitZones.leg += 1;
        else this.matchHitZones.body += 1;
      }

      const existing = this.combatReport.get(bot.name) || {
        opponentName: bot.name,
        opponentAgent: bot.agentId,
        opponentTeam: bot.team,
        dmgDealt: 0,
        hitsDealt: { head: 0, body: 0, leg: 0 },
        dmgTaken: 0,
        hitsTaken: { head: 0, body: 0, leg: 0 },
        weaponId,
        killedOpponent: false,
        killedByOpponent: false,
      };
      existing.dmgDealt += finalDmg;
      if (hitZone === 'head' || headshot) existing.hitsDealt.head += 1;
      else if (hitZone === 'limb') existing.hitsDealt.leg += 1;
      else existing.hitsDealt.body += 1;
      existing.weaponId = weaponId;
      if (bot.hp <= 0) existing.killedOpponent = true;
      this.combatReport.set(bot.name, existing);

      if (bot.hp <= 0) {
        this.hitmarker = 'kill';
        this.hitmarkerTimer = 0.28;
        if (this.mode === 'practice') {
          const nowMs = Date.now();
          if (nowMs - this.lastPracticeKillAtMs > 7000 || this.roundKillStreak >= 5) {
            this.roundKillStreak = 1;
          } else {
            this.roundKillStreak += 1;
          }
          this.lastPracticeKillAtMs = nowMs;
        } else {
          this.roundKillStreak += 1;
        }
        this.playerKills += 1;
        this.ultPoints = Math.min(this.ultMaxPoints, this.ultPoints + 1);
        this.matchWeaponKills[weaponId] = (this.matchWeaponKills[weaponId] ?? 0) + 1;
        this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.killReward);

        // --- 2026 VALORANT Kill-Triggered Passives, Recharges & Ult Extensions ---
        const agentCfg = AGENTS[this.playerAgent];
        const sigDef = agentCfg.abilities.find((a) => a.rechargeType === 'kills');
        if (sigDef) {
          const sigState = this.abilities.find((a) => a.key === sigDef.key);
          if (sigState && sigState.charges < sigState.maxCharges) {
            this.signatureKillProgress += 1;
            if (this.signatureKillProgress >= (sigDef.killsToRecharge || 2)) {
              this.signatureKillProgress = 0;
              sigState.charges = Math.min(sigState.maxCharges, sigState.charges + 1);
              sigState.cooldownRemaining = 0;
            }
          }
        }
        // Iso C Double Tap: damaging/killing an enemy during Flow spawns a shootable purple energy orb above them!
        if (this.playerAgent === 'iso' && this.isoFlowTimer > 0) {
          this.spawnIsoEnergyOrb(bot.pos);
        }

        // Reyna Soul Harvest passive: spawn 3s Soul Orb on corpse + Empress auto-Devour & 30s reset
        if (this.playerAgent === 'reyna') {
          this.spawnReynaSoulOrb(bot.pos);
          if (this.reynaEmpressTimer > 0) {
            this.reynaEmpressTimer = DUELIST_CONSTANTS.reyna.empressDurationSec;
            this.startReynaDevour(bot.pos.clone().setY(bot.pos.y + 1.45));
          }
        }
        // Clove Pick-Me-Up (C) & Not Dead Yet (X): kill opens 4.5s C activation window & confirms X survival
        if (this.playerAgent === 'clove') {
          this.clovePickMeUpWindowTimer = CONTROLLER_CONSTANTS.clove.pickMeUpKillWindowSec;
        }
        if (this.cloveReviveTimer > 0) {
          this.cloveReviveTimer = 0;
          this.healFlash = 0.85;
          this.controllerIntelAlert = {
            textJa: 'ノット・デッド・イェット: キル獲得により生存確定！',
            timer: 3.0,
          };
        }
        // Miks Harmonize: kill refreshes 8s combat stim
        if (this.miksHarmonizeTimer > 0) {
          this.miksHarmonizeTimer = CONTROLLER_CONSTANTS.miks.harmonizeDurationSec;
          this.overclockTimer = Math.max(this.overclockTimer, CONTROLLER_CONSTANTS.miks.harmonizeDurationSec);
        }
        // Jett Blade Storm: killing an enemy refills knives to 5!
        if (this.playerAgent === 'jett' && (this.jettKnivesEquipped || weaponId === 'ability')) {
          if (this.jettKnivesEquipped || this.jettKnivesRemaining > 0) {
            this.jettKnivesRemaining = DUELIST_CONSTANTS.jett.bladeStormMaxKnives;
          }
        }
        // Neon Overdrive & High Gear Slide: 2 kills reset slide charge; Overdrive kill resets battery & 10s timer!
        if (this.playerAgent === 'neon') {
          if (this.neonSlideCharges < 1) {
            this.neonSlideKillProgress += 1;
            if (this.neonSlideKillProgress >= 2) {
              this.neonSlideKillProgress = 0;
              this.neonSlideCharges = 1;
            }
          }
          if (this.neonOverdriveTimer > 0) {
            this.neonBattery = 100;
            this.neonOverdriveTimer = DUELIST_CONSTANTS.neon.overdriveDurationSec;
          }
        }
        // Sync X charge when ultPoints reaches max
        if (this.ultPoints >= this.ultMaxPoints) {
          const xSt = this.abilities.find((a) => a.key === 'X');
          if (xSt && xSt.charges < 1) xSt.charges = 1;
        }

        const remainingEnemies =
          this.mode === 'tactical'
            ? this.actors.filter((a) => a.id !== bot.id && a.alive && a.team !== this.playerTeam).length
            : 1;
        const isFinalKill = this.mode === 'tactical' && remainingEnemies === 0;
        const isFirstBlood = this.mode === 'tactical' && !this.firstBloodTakenThisRound;

        audioEngine.playHitmarker(headshot);
        audioEngine.playKillChime(this.roundKillStreak, headshot, isFinalKill);
        if (this.roundKillStreak >= 5) {
          audioEngine.playAceFanfare();
        } else if (isFirstBlood) {
          audioEngine.playFirstBloodSting();
        }
        this.killStreakBanner = {
          eventId: this.killBannerEventSeq++,
          count: this.roundKillStreak,
          headshot,
          timestamp: Date.now(),
          isFinalKill,
          isFirstBlood,
          victimName: bot.name,
          weaponId,
        };
        if (this.mode === 'deathmatch') {
          this.deathmatchKills += 1;
          if (this.deathmatchKills >= this.deathmatchTarget) {
            this.finishSoloMatch(this.playerTeam);
          }
        }
      } else {
        // Iso C Double Tap: dealing damage during Flow also spawns a shootable energy orb above the enemy (max 1 nearby)
        if (
          this.playerAgent === 'iso' &&
          this.isoFlowTimer > 0 &&
          finalDmg >= 35 &&
          !this.isoEnergyOrbs.some((o) => o.pos.distanceTo(bot.pos) < 3.5)
        ) {
          this.spawnIsoEnergyOrb(bot.pos);
        }
        this.hitmarker = headshot ? 'head' : 'body';
        this.hitmarkerTimer = 0.18;
        audioEngine.playHitmarker(headshot);
      }
      this.emitHud();

      if (this.isMultiplayer && weaponId === 'ability') {
        this.netClient?.send({
          type: 'player:shoot',
          weaponId: this.getCurrentWeaponId(),
          origin: { x: this.playerPos.x, y: this.playerPos.y + 1.45, z: this.playerPos.z },
          endPoint: { x: bot.pos.x, y: bot.pos.y + 1.2, z: bot.pos.z },
          hitTargetId: bot.id,
          hitZone: headshot ? 'head' : 'body',
          distance: this.playerPos.distanceTo(bot.pos),
          customDamage: finalDmg,
        });
      }
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.deaths += 1;
      bot.ultPoints = Math.min(7, (bot.ultPoints ?? 0) + 1);
      if (attackerName !== 'YOU') {
        const killer = this.actors.find((b) => b.name === attackerName);
        if (killer) {
          killer.kills += 1;
          killer.ultPoints = Math.min(7, (killer.ultPoints ?? 0) + 1);
        }
      }

      // Award real assists to teammates who damaged this victim within the last 7s
      const nowMs = Date.now();
      const contributors = (this.recentDamageByVictim.get(bot.id) || []).filter(
        (c) => nowMs - c.atMs < 7000 && c.team === attackerTeam && c.attackerId !== attackerId
      );
      let primaryAssisterName: string | undefined;
      for (const c of contributors) {
        if (!primaryAssisterName) primaryAssisterName = c.attackerName;
        if (c.attackerId === 'player') {
          this.playerAssists += 1;
          // Patch 13.11: Reyna Soul Harvest & Iso Double Tap trigger on enemies the player damaged within 3s!
          if (nowMs - c.atMs <= 3000 && this.playerAlive && bot.team !== this.playerTeam) {
            if (this.playerAgent === 'reyna') {
              this.spawnReynaSoulOrb(bot.pos);
              if (this.reynaEmpressTimer > 0) {
                this.startReynaDevour(bot.pos);
                this.reynaEmpressTimer = DUELIST_CONSTANTS.reyna.empressDurationSec;
              }
            } else if (this.playerAgent === 'iso' && this.isoFlowTimer > 0) {
              this.spawnIsoEnergyOrb(bot.pos);
            } else if (this.playerAgent === 'clove') {
              // Clove Pick-Me-Up (C) & Not Dead Yet (X) also trigger on damage assists!
              this.clovePickMeUpWindowTimer = CONTROLLER_CONSTANTS.clove.pickMeUpKillWindowSec;
              if (this.cloveReviveTimer > 0) {
                this.cloveReviveTimer = 0;
                this.healFlash = 0.85;
                this.controllerIntelAlert = {
                  textJa: 'ノット・デッド・イェット: アシスト獲得により生存確定！',
                  timer: 3.0,
                };
              }
            }
          }
        } else {
          const assisterActor = this.actors.find((a) => a.id === c.attackerId);
          if (assisterActor) assisterActor.assists += 1;
        }
      }
      // Miks Q Harmonize shared ally kill also resets remaining duration to 8.0s!
      if (
        this.playerAgent === 'miks' &&
        this.miksHarmonizeTimer > 0 &&
        this.miksHarmonizeSharedAllyId &&
        attackerId === this.miksHarmonizeSharedAllyId
      ) {
        this.miksHarmonizeTimer = CONTROLLER_CONSTANTS.miks.harmonizeDurationSec;
        this.overclockTimer = Math.max(this.overclockTimer, CONTROLLER_CONSTANTS.miks.harmonizeDurationSec);
        this.controllerIntelAlert = {
          textJa: `ハーモナイズ: ${this.miksHarmonizeSharedAllyName ?? '味方'} のキルで持続時間リセット！`,
          timer: 2.5,
        };
      }
      this.recentDamageByVictim.delete(bot.id);

      // Check clutch status when ally dies (player becomes last alive vs >= 1 living enemy)
      if (this.mode === 'tactical' && this.playerAlive && bot.team === this.playerTeam) {
        const alliesStillAlive = this.actors.filter(
          (a) => a.alive && a.team === this.playerTeam
        ).length;
        const enemiesStillAlive = this.actors.filter(
          (a) => a.alive && a.team !== this.playerTeam
        ).length;
        if (alliesStillAlive === 0 && enemiesStillAlive >= 1) {
          this.playerEnteredClutchThisRound = true;
        }
      }

      // Drop fallen combatant's non-classic weapon for tactical pickup
      if (this.mode === 'tactical' && bot.weaponId !== 'classic' && bot.weaponId !== 'knife') {
        const droppedCfg = WEAPONS[bot.weaponId];
        this.spawnDroppedWeapon(
          bot.weaponId,
          bot.pos,
          Math.max(1, Math.round(droppedCfg.magSize * 0.7)),
          droppedCfg.reserveAmmo
        );
      }

      // Smooth ragdoll fall collapse instead of instant pop-out
      bot.deathAnimTimer = 0.001;
      bot.deathFallDir = Math.random() < 0.5 ? 1 : -1;
      bot.model.root.visible = true;
      // Schedule ground dog-tag & light pillar ~2.0s after elimination (auto-cleaned on respawn/round reset)
      const markerGroundY = this.resolveSpikeGroundY(bot.pos.x, bot.pos.y, bot.pos.z);
      const markerColorHex =
        bot.team === this.playerTeam
          ? '#38bdf8'
          : resolveEnemyHighlightHex(
              this.settings.enemyHighlightColor,
              this.settings.enemyHighlightCustomHex
            );
      this.deathMarkers?.scheduleMarker(
        bot.id,
        { x: bot.pos.x, y: markerGroundY, z: bot.pos.z },
        markerColorHex,
        2.0
      );
      if (this.mode === 'practice') {
        const sub = this.practiceController.getConfig().subMode;
        bot.respawnTimer = sub === 'flick' ? 0.22 : 0.45;
      } else {
        bot.respawnTimer = this.mode === 'deathmatch' ? 2.6 : 0;
      }

      if (this.spikeCarrierId === bot.id && this.spikeState === 'carried') {
        this.spikeState = 'dropped';
        this.spikeCarrierId = null;
        const dropY = this.resolveSpikeGroundY(bot.pos.x, bot.pos.y, bot.pos.z);
        this.spikePos.set(bot.pos.x, dropY, bot.pos.z);
        this.spikeMesh.position.copy(this.spikePos);
        this.spikeMesh.visible = true;
      }

      // Notify team blackboard so nearby teammates immediately swing for a Trade Kill
      const victimTeamBb = this.teamBlackboards[bot.team];
      const killerEntity =
        attackerName === 'YOU'
          ? { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z }
          : (() => {
              const ka = this.actors.find((b) => b.name === attackerName);
              return ka ? { x: ka.pos.x, y: ka.pos.y, z: ka.pos.z } : null;
            })();
      victimTeamBb.recentAllyDeath = {
        pos: { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
        killerPos: killerEntity,
        atSec: performance.now() * 0.001,
        team: bot.team,
      };

      const wasFirstBlood = this.mode === 'tactical' && !this.firstBloodTakenThisRound;
      if (wasFirstBlood) {
        this.firstBloodTakenThisRound = true;
        bot.firstDeaths = (bot.firstDeaths ?? 0) + 1;
        if (attackerName === 'YOU') {
          this.matchFirstKills += 1;
        } else {
          const killerActor = this.actors.find((b) => b.name === attackerName);
          if (killerActor) killerActor.firstKills = (killerActor.firstKills ?? 0) + 1;
        }
      }

      this.currentRoundEvents.push({
        kind: 'kill',
        description: `${attackerName} が ${bot.name} を撃破${headshot ? ' (HEADSHOT)' : ''}${wasFirstBlood ? ' [FIRST BLOOD]' : ''}`,
      });

      this.replayRecorder.recordEvent(
        'kill',
        `${attackerName} → ${bot.name}`,
        attackerTeam
      );
      this.pushKillFeed(
        attackerName,
        attackerTeam,
        bot.name,
        bot.team,
        weaponId,
        headshot,
        primaryAssisterName,
        wasFirstBlood
      );
      this.checkSoloRoundEnd();
    }
  }

  private applyDamageToPlayer(
    dmg: number,
    headshot: boolean,
    attackerName: string,
    attackerTeam: Team,
    weaponId: WeaponId | 'ability',
    hitZone: 'head' | 'body' | 'limb' = headshot ? 'head' : 'body'
  ) {
    if (!this.playerAlive || this.phase === 'roundEnd' || this.phase === 'matchEnd') return;
    if (this.mode === 'practice' && this.practiceController.getConfig().godMode) return;
    if (this.customMatchConfig?.allowCheats && this.customMatchConfig?.invulnerable) return;
    // Brief invulnerability (Reyna Dismiss / Yoru Drift / Waylay Refract / Clove Self-Revive)
    if (this.playerInvulnTimer > 0) return;
    // Veto Evolution: complete immunity to enemy ability damage (only gunshots deal damage)
    if (this.playerAbilityImmuneTimer > 0 && weaponId === 'ability') return;
    // Iso Double Tap: 1-hit full damage nullification shield
    if (this.isoDoubleTapShield) {
      this.isoDoubleTapShield = false;
      this.healFlash = 0.45;
      audioEngine.playAbility('wall');
      return;
    }

    const vulnMult = this.playerVulnerableTimer > 0 && this.playerAbilityImmuneTimer <= 0 ? 2.0 : 1.0;
    const finalDmg = Math.round(dmg * this.customModsCache.incomingDamageMult * vulnMult);
    let remaining = finalDmg;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, Math.ceil(finalDmg * 0.66));
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);
    this.damageFlash = 0.75;
    audioEngine.playHitmarker(false);

    // Compute directional damage bearing relative to player's look yaw
    const attackerActor = this.actors.find((b) => b.name === attackerName);
    if (attackerActor) {
      attackerActor.damageDealt = (attackerActor.damageDealt ?? 0) + finalDmg;
      const dx = attackerActor.pos.x - this.playerPos.x;
      const dz = attackerActor.pos.z - this.playerPos.z;
      const forwardX = -Math.sin(this.playerYaw);
      const forwardZ = -Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const fwdDot = dx * forwardX + dz * forwardZ;
      const rightDot = dx * rightX + dz * rightZ;
      const angleDeg = Math.atan2(rightDot, fwdDot) * (180 / Math.PI);
      this.damageIndicators.push({
        id: this.damageIndicatorSeq++,
        angleDeg,
        amount: finalDmg,
        timestamp: Date.now(),
      });
      if (this.damageIndicators.length > 4) this.damageIndicators.shift();
    }

    // Phoenix Run It Back: lethal damage returns player safely to flame marker with full HP & original shield
    if (this.hp <= 0 && this.phoenixReturnAnchor) {
      const anc = this.phoenixReturnAnchor;
      this.playerPos.copy(anc.pos);
      this.playerYaw = anc.yaw;
      this.playerVel.set(0, 0, 0);
      this.hp = 100;
      this.shield = anc.initialShield;
      this.disposeObj(anc.mesh);
      this.phoenixReturnAnchor = null;
      this.healFlash = 1.0;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0xf97316);
      audioEngine.playAbility('heal');
      return;
    }

    // KAY/O NULL/cmd (X): lethal damage enters 15s Downed state (850HP pool; allies can revive with F hold 3s)
    if (this.hp <= 0 && this.playerAgent === 'kayo' && this.kayoCommandTimer > 0 && this.kayoDownedTimer <= 0) {
      this.kayoCommandTimer = 0;
      this.kayoDownedTimer = INITIATOR_CONSTANTS.kayo.nullCmdDownedSec;
      this.kayoReviveProgress = 0;
      this.hp = 150;
      this.shield = 0;
      this.armedAbility = null;
      this.mouseDownLeft = false;
      this.spawnImpact(this.playerPos.clone().setY(1.0), 0x38bdf8);
      audioEngine.playAbility('recon');
      this.initiatorIntelAlert = {
        textJa: 'ダウン状態 — 味方の蘇生(F長押し)待機中',
        timer: 3.5,
      };
      this.emitHud();
      return;
    }

    const existing = this.combatReport.get(attackerName) || {
      opponentName: attackerName,
      opponentAgent: attackerActor?.agentId || 'jett',
      opponentTeam: attackerTeam,
      dmgDealt: 0,
      hitsDealt: { head: 0, body: 0, leg: 0 },
      dmgTaken: 0,
      hitsTaken: { head: 0, body: 0, leg: 0 },
      weaponId,
      killedOpponent: false,
      killedByOpponent: false,
    };
    existing.dmgTaken += finalDmg;
    if (hitZone === 'head' || headshot) existing.hitsTaken.head += 1;
    else if (hitZone === 'limb') existing.hitsTaken.leg += 1;
    else existing.hitsTaken.body += 1;
    existing.weaponId = weaponId;
    if (this.hp <= 0) existing.killedByOpponent = true;
    this.combatReport.set(attackerName, existing);

    if (this.hp <= 0) {
      // Clove death: record death position for post-death E (Ruse) and start 3.8s grace window for X (Not Dead Yet)
      if (this.playerAgent === 'clove') {
        this.cloveDeathPos.copy(this.playerPos);
        this.cloveDeadSmokeUsed = false;
        const xSt = this.abilities.find((a) => a.key === 'X');
        const infAbil =
          this.mode === 'practice'
            ? this.practiceController.getConfig().infiniteAbilities !== false
            : Boolean(this.customMatchConfig?.infiniteAbilities);
        if ((xSt && xSt.charges > 0) || infAbil) {
          this.cloveDeadUltGraceTimer = CONTROLLER_CONSTANTS.clove.notDeadYetGraceSec;
        }
      }
      this.playerAlive = false;
      this.playerDeaths += 1;
      this.ultPoints = Math.min(this.ultMaxPoints, this.ultPoints + 1);
      this.mouseDownLeft = false;
      this.isReloading = false;
      this.reloadTimer = 0;
      const killer = this.actors.find((b) => b.name === attackerName);
      if (killer) {
        killer.kills += 1;
        killer.ultPoints = Math.min(7, (killer.ultPoints ?? 0) + 1);
      }
      this.isScoped = false;
      this.isAds = false;
      this.scopeZoomLevel = 1;
      this.updateCameraFov();
      this.actionLabel = null;
      this.actionProgress = 0;

      if (this.primaryWeapon && this.mode === 'tactical') {
        this.spawnDroppedWeapon(
          this.primaryWeapon,
          this.playerPos,
          this.magAmmo[this.primaryWeapon],
          this.reserveAmmo[this.primaryWeapon]
        );
      }

      if (this.spikeCarrierId === 'player' && this.spikeState === 'carried') {
        this.spikeState = 'dropped';
        this.spikeCarrierId = null;
        const dropY = this.resolveSpikeGroundY(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        this.spikePos.set(this.playerPos.x, dropY, this.playerPos.z);
        this.spikeMesh.position.copy(this.spikePos);
        this.spikeMesh.visible = true;
      }

      const wasFirstBlood = this.mode === 'tactical' && !this.firstBloodTakenThisRound;
      if (wasFirstBlood) {
        this.firstBloodTakenThisRound = true;
        this.matchFirstDeaths += 1;
        const killerActor = this.actors.find((b) => b.name === attackerName);
        if (killerActor) killerActor.firstKills = (killerActor.firstKills ?? 0) + 1;
      }
      this.currentRoundPlayerDied = true;
      this.currentRoundEvents.push({
        kind: 'kill',
        description: `${attackerName} が YOU を撃破${headshot ? ' (HEADSHOT)' : ''}${wasFirstBlood ? ' [FIRST BLOOD]' : ''}`,
      });
      this.replayRecorder.recordEvent('kill', `${attackerName} → YOU`, attackerTeam);
      this.pushKillFeed(
        attackerName,
        attackerTeam,
        'YOU',
        this.playerTeam,
        weaponId,
        headshot,
        undefined,
        wasFirstBlood
      );
      if (this.mode === 'deathmatch') {
        this.roundKillStreak = 0;
        if (this.deathmatchRespawnTimer !== null) {
          window.clearTimeout(this.deathmatchRespawnTimer);
        }
        this.deathmatchRespawnTimer = window.setTimeout(() => {
          this.deathmatchRespawnTimer = null;
          if (!this.disposed && !this.isMultiplayer && this.mode === 'deathmatch' && this.phase === 'combat') {
            this.respawnPlayerDeathmatch();
          }
        }, 1800);
      } else {
        this.cycleSpectateTarget(1);
        this.checkSoloRoundEnd();
      }
    }
  }

  private respawnPlayerDeathmatch() {
    const occupied = this.actors.filter((a) => a.alive).map((a) => ({ x: a.pos.x, y: a.pos.y, z: a.pos.z }));
    const sp =
      this.map.deathmatchSpawns[Math.floor(Math.random() * this.map.deathmatchSpawns.length)];
    const safe = this.resolveSafeArenaSpawn(sp, occupied, 1.8);
    this.playerPos.copy(safe);
    this.playerVel.set(0, 0, 0);
    this.playerAlive = true;
    this.hp = 100;
    this.shield = 50;
    this.maxShield = 50;
    const wId = this.getCurrentWeaponId();
    this.magAmmo[wId] = WEAPONS[wId].magSize;
    this.reserveAmmo[wId] = WEAPONS[wId].reserveAmmo;
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: Team,
    victimName: string,
    victimTeam: Team,
    weaponId: WeaponId | 'ability' | 'spike',
    headshot: boolean,
    assisterName?: string,
    isFirstBlood?: boolean
  ) {
    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killerName,
      killerTeam,
      assisterName,
      victimName,
      victimTeam,
      weaponId,
      headshot,
      isFirstBlood,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private checkSoloRoundEnd() {
    if (this.isMultiplayer || this.mode !== 'tactical') return;
    if (this.phase === 'agentSelect' || this.phase === 'lobby' || this.phase === 'roundEnd' || this.phase === 'matchEnd') return;

    const attackersAlive =
      (this.playerTeam === 'attackers' && this.playerAlive ? 1 : 0) +
      this.actors.filter((b) => b.team === 'attackers' && b.alive).length;
    const defendersAlive =
      (this.playerTeam === 'defenders' && this.playerAlive ? 1 : 0) +
      this.actors.filter((b) => b.team === 'defenders' && b.alive).length;

    if (defendersAlive === 0) {
      this.endSoloRound('attackers', 'ディフェンダー全滅');
    } else if (attackersAlive === 0 && this.spikeState !== 'planted') {
      this.endSoloRound('defenders', 'アタッカー全滅');
    }
  }

  private endSoloRound(winner: Team, reason: string) {
    if (this.phase === 'agentSelect' || this.phase === 'lobby' || this.phase === 'roundEnd' || this.phase === 'matchEnd') return;
    this.endIsoKillContractDuel();
    this.phase = 'roundEnd';
    this.phaseTimer = MATCH_RULE_CONSTANTS.ROUND_END_DURATION_SEC;

    if (winner === 'attackers') {
      this.attackersScore += 1;
      this.attackersLossStreak = 0;
      this.defendersLossStreak += 1;
    } else {
      this.defendersScore += 1;
      this.defendersLossStreak = 0;
      this.attackersLossStreak += 1;
    }

    // Evaluate Flawless (zero deaths on winning team) and Clutch (player won 1vN)
    const winningTeamTotal =
      (this.playerTeam === winner ? 1 : 0) +
      this.actors.filter((b) => b.team === winner).length;
    const winningTeamAlive =
      (this.playerTeam === winner && this.playerAlive ? 1 : 0) +
      this.actors.filter((b) => b.team === winner && b.alive).length;
    const isFlawless = winningTeamTotal >= 2 && winningTeamAlive === winningTeamTotal;
    const isClutch =
      winner === this.playerTeam && this.playerAlive && this.playerEnteredClutchThisRound;
    const isAce = winner === this.playerTeam && this.roundKillStreak >= 5;

    if (!this.playerAlive) {
      this.primaryWeapon = null;
      this.shield = 0;
      this.maxShield = 0;
    }
    this.actors.forEach((b) => {
      b.survivedLastRound = b.alive;
    });

    this.replayRecorder.recordEvent('roundEnd', reason, winner);
    this.replayRecorder.finalizeCurrentRoundIfValid();

    const roundEventsSnapshot = [
      ...this.currentRoundEvents,
      {
        kind: 'roundEnd' as const,
        description: `ラウンド ${this.roundNumber} 終了: ${reason} (${winner === 'attackers' ? 'ATK' : 'DEF'} 勝利)`,
      },
    ];
    this.matchRoundResults.push({
      round: this.roundNumber,
      winner,
      reason,
      playerSide: this.playerTeam,
      attackersScore: this.attackersScore,
      defendersScore: this.defendersScore,
      playerKills: this.roundKillStreak,
      playerDeaths: this.currentRoundPlayerDied ? 1 : 0,
      playerDamage: Math.round(this.currentRoundPlayerDamage),
      spikePlanted: this.currentRoundSpikePlanted,
      spikeDefused: this.currentRoundSpikeDefused,
      isAce,
      isClutch,
      isFlawless,
      events: roundEventsSnapshot,
    });
    const hudReason: HudRoundHistoryEntry['reason'] = reason.includes('解除')
      ? 'defuse'
      : reason.includes('起爆')
      ? 'spike'
      : reason.includes('時間')
      ? 'time'
      : 'elim';
    this.hudRoundHistory.push({
      round: this.roundNumber,
      winner,
      reason: hudReason,
      reasonDetail: reason,
      playerSide: this.playerTeam,
      attackersScore: this.attackersScore,
      defendersScore: this.defendersScore,
      playerKills: this.roundKillStreak,
      playerDeaths: this.currentRoundPlayerDied ? 1 : 0,
      playerDamage: Math.round(this.currentRoundPlayerDamage),
      spikePlanted: this.currentRoundSpikePlanted,
      spikeDefused: this.currentRoundSpikeDefused,
      isAce,
      isClutch,
      isFlawless,
      events: roundEventsSnapshot,
    });

    const otEnabled = this.isOvertimeWinByTwoEnabled();
    const reachedTarget =
      this.attackersScore >= this.maxRoundsToWin || this.defendersScore >= this.maxRoundsToWin;
    const soloMatchDecided = otEnabled
      ? reachedTarget && Math.abs(this.attackersScore - this.defendersScore) >= 2
      : reachedTarget;

    if (soloMatchDecided) {
      this.finishSoloMatch(winner);
      return;
    }

    const nextRound = this.roundNumber + 1;
    const halftimeAfter = this.getEffectiveHalftimeRounds();
    const enteringHalftime = nextRound === halftimeAfter + 1;
    const enteringOvertime =
      otEnabled &&
      this.attackersScore >= this.maxRoundsToWin - 1 &&
      this.defendersScore >= this.maxRoundsToWin - 1;
    const enteringSuddenDeath =
      !otEnabled &&
      this.attackersScore === this.maxRoundsToWin - 1 &&
      this.defendersScore === this.maxRoundsToWin - 1;

    // Authentic VALORANT standard 5v5 economy (+3000 win, 1900 / 2400 / 2900 loss streak bonus)
    const applyStandardEconomy = (current: number, team: Team) => {
      if (enteringHalftime) return ECONOMY.startCredits;
      if (enteringOvertime) return ECONOMY.suddenDeathCredits;
      if (enteringSuddenDeath) {
        return Math.min(ECONOMY.maxCredits, Math.max(ECONOMY.suddenDeathCredits, current));
      }
      const won = team === winner;
      if (won) {
        return Math.min(ECONOMY.maxCredits, current + ECONOMY.winReward);
      }
      const lossStreak = team === 'attackers' ? this.attackersLossStreak : this.defendersLossStreak;
      const lossIdx = Math.min(ECONOMY.lossRewards.length - 1, Math.max(0, lossStreak - 1));
      const lossBonus = ECONOMY.lossRewards[lossIdx] ?? 1900;
      return Math.min(ECONOMY.maxCredits, current + lossBonus);
    };

    this.credits =
      this.customMatchConfig?.infiniteCredits && this.customMatchConfig?.allowCheats
        ? ECONOMY.maxCredits
        : applyStandardEconomy(this.credits, this.playerTeam);
    this.actors.forEach((b) => {
      b.credits = applyStandardEconomy(b.credits, b.team);
    });

    if (isClutch) {
      audioEngine.playClutchFanfare();
    } else {
      audioEngine.playRoundResult(winner === this.playerTeam);
    }

    const roundBadge = isAce
      ? 'ACE'
      : isClutch
      ? 'CLUTCH'
      : isFlawless
      ? 'FLAWLESS'
      : undefined;

    this.roundBanner = {
      eventId: this.bannerEventSeq++,
      title: isClutch
        ? 'CLUTCH'
        : isFlawless && winner === this.playerTeam
        ? 'FLAWLESS'
        : winner === this.playerTeam
        ? 'ROUND WON'
        : 'ROUND LOST',
      subtitle: enteringHalftime
        ? `${reason} — 次ラウンド：ハーフタイム攻守交代`
        : enteringOvertime
        ? `${reason} — 次ラウンド：オーバータイム (2本差決着 / ¤5,000)`
        : enteringSuddenDeath
        ? `${reason} — 次ラウンド：サドンデス (¤5,000)`
        : reason,
      badge: roundBadge,
      tone: winner,
    };
    this.roundBannerTimer = 3.8;
  }

  private finishSoloMatch(winner: Team) {
    this.phase = 'matchEnd';
    this.phaseTimer = 999;
    const won = winner === this.playerTeam;
    audioEngine.playMatchEndFanfare(won);
    this.roundBanner = {
      eventId: this.bannerEventSeq++,
      title: won ? 'VICTORY' : 'DEFEAT',
      subtitle:
        this.mode === 'deathmatch'
          ? `デスマッチ終了 — ${this.deathmatchKills} キル達成`
          : `最終スコア ${this.attackersScore} - ${this.defendersScore}`,
      tone: winner,
    };
    this.roundBannerTimer = 999;
    this.persistCompletedMatch(won ? 'victory' : 'defeat');
    this.unlockPointer();
    this.emitHud();
  }

  private persistCompletedMatch(result: 'victory' | 'defeat' | 'draw') {
    if (this.matchSaved || this.mode === 'practice' || !this.matchId) return;
    this.matchSaved = true;
    const durationSec = Math.max(1, Math.round((Date.now() - this.matchStartMs) / 1000));
    const roundsPlayed = Math.max(1, this.roundNumber);
    const calcAcs = (kills: number, assists: number, dmgBonus = 0) =>
      Math.round((kills * 185 + assists * 55 + dmgBonus) / roundsPlayed);
    const myAcs = calcAcs(this.playerKills, this.playerAssists, this.matchDamageDealt);
    const netPing =
      (this.isMultiplayer && this.netClient ? this.netClient.getNetworkStats()?.pingMs : null) ??
      (this.isMultiplayer ? 24 : 8);

    const participants = [
      {
        id: this.myClientId || 'player',
        name: this.playerProfileIdentity.playerName || 'YOU',
        agentId: this.playerAgent,
        team: this.playerTeam,
        isPlayer: true,
        isBot: false,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        assists: this.playerAssists,
        acs: myAcs,
        damageDealt: this.matchDamageDealt,
        firstKills: this.matchFirstKills,
        spikePlants: this.matchSpikePlants,
        spikeDefuses: this.matchSpikeDefuses,
        pingMs: this.isMultiplayer ? Math.round(netPing) : 0,
      },
      ...this.actors.map((b) => {
        const realDmg = b.damageDealt ?? 0;
        return {
          id: b.id,
          name: b.name,
          agentId: b.agentId,
          team: b.team,
          isPlayer: false,
          isBot: b.isBot,
          kills: b.kills,
          deaths: b.deaths,
          assists: b.assists,
          acs: calcAcs(b.kills, b.assists, realDmg),
          damageDealt: realDmg,
          firstKills: b.firstKills ?? 0,
          spikePlants: b.spikePlants ?? 0,
          spikeDefuses: b.spikeDefuses ?? 0,
          pingMs: b.isBot ? null : Math.round(netPing),
        };
      }),
    ];

    const sortedAll = [...participants].sort((a, b) => b.acs - a.acs || b.kills - a.kills);
    const sortedTeam = participants
      .filter((p) => p.team === this.playerTeam)
      .sort((a, b) => b.acs - a.acs || b.kills - a.kills);
    const isMatchMvp = sortedAll[0]?.isPlayer === true;
    const isTeamMvp = sortedTeam[0]?.isPlayer === true;

    const isCustom = this.queueType === 'custom';
    const isCompetitive = this.queueType === 'competitive' && !isCustom;
    const rewardSummary = recordMatchProgression({
      matchKey: this.matchId,
      result,
      kills: this.playerKills,
      deaths: this.playerDeaths,
      assists: this.playerAssists,
      headshots: this.matchHeadshots,
      damageDealt: this.matchDamageDealt,
      roundsPlayed,
      agentId: this.playerAgent,
      queueType: this.queueType,
      isCompetitive,
    });

    const recordPayload = {
      matchId: this.matchId,
      timestamp: Date.now(),
      mapId: this.currentMapId,
      mode: this.mode,
      queueType: this.queueType,
      isCompetitive,
      rrDelta: rewardSummary.rrDelta,
      rankAfterRr: rewardSummary.nextTotalRr,
      isCustom,
      isMultiplayer: this.isMultiplayer,
      roomId: this.roomId || undefined,
      userId: this.playerProfileIdentity.userId,
      playerName: this.playerProfileIdentity.playerName,
      playerTag: this.playerProfileIdentity.playerTag,
      agentId: this.playerAgent,
      playerTeam: this.playerTeam,
      result,
      kills: this.playerKills,
      deaths: this.playerDeaths,
      assists: this.playerAssists,
      shotsFired: this.matchShotsFired,
      shotsHit: this.matchShotsHit,
      headshots: this.matchHeadshots,
      damageDealt: this.matchDamageDealt,
      durationSec,
      attackersScore: this.attackersScore,
      defendersScore: this.defendersScore,
      weaponKills: { ...this.matchWeaponKills },
      roundResults: [...this.matchRoundResults],
      acs: myAcs,
      firstKills: this.matchFirstKills,
      firstDeaths: this.matchFirstDeaths,
      spikePlants: this.matchSpikePlants,
      spikeDefuses: this.matchSpikeDefuses,
      isMatchMvp,
      isTeamMvp,
      hitZones: { ...this.matchHitZones },
      abilityUsage: { ...this.matchAbilityUsage },
      participants,
      combatReport: Array.from(this.combatReport.values()),
    };
    void saveMatchHistoryRecord(recordPayload);
    // Upload completed match results to server career & leaderboard API
    void uploadMatchHistoryRecord(recordPayload);
  }

  private isOvertimeWinByTwoEnabled(): boolean {
    return this.customMatchConfig
      ? Boolean(this.customMatchConfig.overtimeWinByTwo)
      : Boolean(this.soloMatchRules.overtimeWinByTwo);
  }

  private canPlayerPlant(): boolean {
    if (
      this.mode !== 'tactical' ||
      this.phase !== 'combat' ||
      !this.playerAlive ||
      this.myRole !== 'player' ||
      this.playerTeam !== 'attackers' ||
      this.spikeState !== 'carried'
    ) {
      return false;
    }
    const carrierIsMe = this.isMultiplayer
      ? this.spikeCarrierId === this.myClientId
      : this.spikeCarrierId === 'player';
    if (!carrierIsMe) return false;
    return this.map.sites.some((s) =>
      isPointInSitePlantZone(this.playerPos.x, this.playerPos.z, s)
    );
  }

  private canPlayerDefuse(): boolean {
    if (
      this.mode !== 'tactical' ||
      (this.phase !== 'planted' && this.phase !== 'combat') ||
      !this.playerAlive ||
      this.myRole !== 'player' ||
      this.playerTeam !== 'defenders' ||
      this.spikeState !== 'planted'
    ) {
      return false;
    }
    const horizDist = Math.hypot(this.playerPos.x - this.spikePos.x, this.playerPos.z - this.spikePos.z);
    const vertDist = Math.abs(this.playerPos.y - this.spikePos.y);
    return horizDist <= 3.2 && vertDist <= 3.2;
  }

  private resolveSpikeGroundY(x: number, refY: number, z: number): number {
    if (this.driveArena) {
      let searchY = Number.isFinite(refY) ? refY : this.driveArena.meta.bounds.floorY;
      let nearestSiteY: number | null = null;
      let nearestSiteDist = Infinity;
      for (const s of this.driveArena.meta.sites) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < nearestSiteDist) {
          nearestSiteDist = d;
          nearestSiteY = s.y;
        }
      }
      if (
        nearestSiteY !== null &&
        nearestSiteDist <= 14.0 &&
        Math.abs(searchY) < 0.05 &&
        Math.abs(nearestSiteY) > 0.35
      ) {
        searchY = nearestSiteY;
      }
      // Sample strictly at or below foot level (+0.22m step tolerance) so overhead roofs/crates are never picked
      const gy = this.driveArena.physics.getGroundHeight(x, z, searchY, 0.22);
      if (gy !== null) return gy;
      if (nearestSiteY !== null && nearestSiteDist <= 14.0) {
        const siteGy = this.driveArena.physics.getGroundHeight(x, z, nearestSiteY, 0.35);
        if (siteGy !== null) return siteGy;
        return nearestSiteY;
      }
      return searchY;
    }
    const sy = this.getSupportHeight(x, z, refY + 0.15, 0.05);
    return sy > -4.0 ? sy : 0;
  }

  private damageDeployable(
    deployableId: string,
    damage: number,
    attackerPos?: THREE.Vector3,
    attackerTeam?: Team
  ) {
    // Also support destroying Boom Bot / Yoru Decoy seekers & Yoru Gatecrash orb
    const skIdx = this.seekers.findIndex((s) => s.deployableId === deployableId);
    if (skIdx >= 0) {
      const sk = this.seekers[skIdx];
      if (sk.isYoruDecoy) {
        // Already winding up its flash burst — ignore duplicate hits
        if ((sk.decoyFlashWindup ?? 0) > 0) return;
        if (sk.dormant) {
          sk.hp = (sk.hp ?? DUELIST_CONSTANTS.yoru.fakeoutHp) - damage;
          this.spawnImpact(sk.pos.clone().setY(sk.pos.y + 0.5), 0x38bdf8);
          if (sk.hp <= 0) {
            this.disposeObj(sk.mesh);
            this.seekers.splice(skIdx, 1);
          }
          return;
        }
        // Active Yoru Fakeout: when shot by an enemy, immediately stop, turn toward the shooter,
        // charge for fakeoutFlashDelaySec (0.5s), and detonate the configured flash!
        if (!attackerTeam || attackerTeam !== sk.ownerTeam) {
          sk.hp = 0;
          sk.vel.set(0, 0, 0);
          sk.decoyFlashWindup = DUELIST_CONSTANTS.yoru.fakeoutFlashDelaySec;
          sk.decoyFlinchTimer = 0.28;
          sk.decoyModel?.triggerHitFlash?.();
          if (attackerPos) {
            const dx = attackerPos.x - sk.pos.x;
            const dz = attackerPos.z - sk.pos.z;
            if (Math.hypot(dx, dz) > 0.05) {
              sk.decoyYaw = Math.atan2(-dx, -dz);
              sk.mesh.rotation.y = sk.decoyYaw;
            }
          }
          // Attach visible blue flash-charge telegraph sphere at head height
          const chargeOrb = new THREE.Mesh(
            new THREE.SphereGeometry(0.26, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.92 })
          );
          chargeOrb.position.set(0, 1.48, -0.22);
          chargeOrb.name = 'yoru_decoy_flash_charge';
          sk.mesh.add(chargeOrb);
          this.spawnImpact(sk.pos.clone().setY(sk.pos.y + 1.4), 0x3b82f6, 1.3);
          audioEngine.playUiClick(true);
        }
        return;
      }

      sk.hp = (sk.hp ?? 60) - damage;
      this.spawnImpact(sk.pos.clone().setY(sk.pos.y + 0.6), 0x38bdf8);
      if (sk.hp <= 0) {
        this.disposeObj(sk.mesh);
        this.seekers.splice(skIdx, 1);
      }
      return;
    }

    if (this.yoruGatecrashOrb && this.yoruGatecrashOrb.depId === deployableId) {
      this.yoruGatecrashOrb.hp -= damage;
      if (this.yoruGatecrashOrb.hp <= 0) {
        this.spawnImpact(this.yoruGatecrashOrb.pos.clone(), 0x3b82f6);
        this.disposeObj(this.yoruGatecrashOrb.mesh);
        this.yoruGatecrashOrb = null;
      }
      return;
    }

    // Controlled Initiator Drone / Creature damage (Sova C 100HP, Skye Q 100HP, Gekko X 180HP, Tejo C 80HP)
    if (this.controlledDrone && this.controlledDrone.depId === deployableId) {
      this.controlledDrone.hp -= damage;
      this.spawnImpact(this.controlledDrone.pos.clone(), 0x38bdf8);
      if (this.controlledDrone.hp <= 0) {
        this.exitControlledDrone(true);
      }
      return;
    }

    // Destructible Initiator Beacons (Sova Recon 20HP, KAY/O Knife 20HP, Fade Haunt 20HP)
    const bIdx = this.initiatorBeacons.findIndex((b) => b.depId === deployableId);
    if (bIdx >= 0) {
      const b = this.initiatorBeacons[bIdx];
      b.hp = (b.hp ?? 20) - damage;
      this.spawnImpact(b.pos.clone(), 0x38bdf8);
      if (b.hp <= 0) {
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(bIdx, 1);
      }
      return;
    }

    // Destructible Omen X Shade Form (100HP: if destroyed during 4s channel, cancels teleport & returns Omen to origin!)
    if (this.omenShadowState && this.omenShadowState.depId === deployableId) {
      const idxDep = this.deployables.findIndex((d) => d.id === deployableId);
      const curHp = (idxDep >= 0 ? this.deployables[idxDep].hp : CONTROLLER_CONSTANTS.omen.shadowHp) - damage;
      this.spawnImpact(this.omenShadowState.targetPos.clone().setY(1.2), 0x818cf8);
      if (idxDep >= 0) this.deployables[idxDep].hp = curHp;
      if (curHp <= 0) {
        this.cancelOmenShadowTeleport(true);
      }
      return;
    }

    // Destructible Controller Beacons (Miks C M-Pulse 60HP)
    const cbIdx = this.controllerBeacons.findIndex((cb) => cb.depId === deployableId);
    if (cbIdx >= 0) {
      const cb = this.controllerBeacons[cbIdx];
      cb.hp = (cb.hp ?? 60) - damage;
      this.spawnImpact(cb.pos.clone(), 0xf59e0b);
      if (cb.hp <= 0) {
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(cbIdx, 1);
      }
      return;
    }

    const idx = this.deployables.findIndex((d) => d.id === deployableId);
    if (idx < 0) return;
    const dep = this.deployables[idx];
    dep.hp -= damage;
    this.spawnImpact(dep.pos.clone(), 0x38bdf8);
    if (dep.hp <= 0) {
      this.disposeObj(dep.mesh);
      this.deployables.splice(idx, 1);
      // If a Killjoy turret / Cypher device / pulse device was destroyed, also remove matching active turret
      for (let tIdx = this.turrets.length - 1; tIdx >= 0; tIdx--) {
        if (this.turrets[tIdx].pos.distanceTo(dep.pos) < 2.2) {
          this.disposeObj(this.turrets[tIdx].mesh);
          this.turrets.splice(tIdx, 1);
        }
      }
    }
  }

  private ensureLoopRunning() {
    if (this.disposed || this.contextLost || !this.running) return;
    if (this.frameId === 0) {
      this.lastTime = performance.now();
      this.startLoop();
    }
  }

  private startLoop() {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;
    if (this.disposed || this.contextLost || !this.running) return;

    const tick = () => {
      if (this.disposed || this.contextLost || !this.running) {
        this.frameId = 0;
        return;
      }
      const now = performance.now();
      const isHidden = typeof document !== 'undefined' && document.hidden;
      const shouldRender = !this.renderPaused && !isHidden;

      const fpsLimit = this.settings.fpsLimit ?? 0;
      if (
        shouldRender &&
        !this.isSoftwareGl &&
        fpsLimit > 0 &&
        this.lastPacedFrameMs > 0
      ) {
        const minIntervalMs = 1000 / fpsLimit;
        if (now - this.lastPacedFrameMs < minIntervalMs - 1.5) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
      }
      this.lastPacedFrameMs = now;

      const rawMs = Math.max(1, now - this.lastTime);
      const dt = Math.min(0.05, rawMs / 1000);
      this.lastTime = now;

      this.update(dt);
      if (shouldRender && this.renderer && this.scene && this.camera) {
        // Apply queued auto-quality changes immediately BEFORE drawing so setPixelRatio never flashes black
        if (this.pendingAutoQuality) {
          const nextQ = this.pendingAutoQuality;
          this.pendingAutoQuality = null;
          this.applyResolvedGraphicsQuality(nextQ, true);
          this.emitHud();
        }
        this.renderSceneWithViewModel();
        assetManager.reportFrameTime(rawMs);
        const autoNext = this.perfController.recordFrame(rawMs, this.isSoftwareGl, now);
        if (autoNext) {
          this.pendingAutoQuality = autoNext;
        }
      }

      if (!this.running || this.disposed || this.contextLost) {
        this.frameId = 0;
        return;
      }

      if (isHidden || this.renderPaused) {
        this.frameId = window.setTimeout(tick, 120);
      } else if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) this.afterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    if (this.disposed || this.contextLost || !this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    if (!this.running) return;

    if (this.roundBannerTimer > 0) {
      this.roundBannerTimer -= dt;
      if (this.roundBannerTimer <= 0) this.roundBanner = null;
    }
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarker = 'none';
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.blindFlash > 0 || this.blindFlashState.holdTimer > 0 || this.blindFlashState.fadeTimer > 0) {
      this.blindFlash = stepBlindFlashState(this.blindFlashState, dt);
      if (this.blindFlash <= 0) this.blindFlashAgentId = null;
    }
    if (this.healFlash > 0) this.healFlash = Math.max(0, this.healFlash - dt * 1.4);
    if (this.reconActiveTimer > 0) this.reconActiveTimer = Math.max(0, this.reconActiveTimer - dt);
    if (this.overclockTimer > 0) this.overclockTimer = Math.max(0, this.overclockTimer - dt);
    if (this.dashSpeedEffect > 0) this.dashSpeedEffect = Math.max(0, this.dashSpeedEffect - dt * 2.6);

    const instantFps = 1 / Math.max(0.004, dt);
    this.currentFps = THREE.MathUtils.damp(this.currentFps, Math.min(240, instantFps), 4, dt);

    // AimPro exact 0.15s eased ADS transition + Scope + Dash/Blink FOV + smooth 1P Model FOV
    if (this.camera) {
      const targetAds = this.isAds && !this.isScoped ? 1 : 0;
      const transSec = 0.15;
      if (targetAds > this.adsBlend) {
        this.adsBlend = Math.min(1, this.adsBlend + dt / transSec);
      } else if (targetAds < this.adsBlend) {
        this.adsBlend = Math.max(0, this.adsBlend - dt / transSec);
      }
      const targetHFov = this.getEffectiveHorizontalFov() + this.dashSpeedEffect * 10.5;
      if (Math.abs(this.currentHorizontalFov - targetHFov) > 0.03) {
        this.currentHorizontalFov = THREE.MathUtils.damp(this.currentHorizontalFov, targetHFov, 22, dt);
        this.camera.fov = computeVerticalFovFromHorizontal(this.currentHorizontalFov, this.camera.aspect);
        this.camera.updateProjectionMatrix();
      }
      if (this.viewModelCamera) {
        const targetVmHFov = this.getTargetViewModelHFov();
        if (Math.abs(this.currentVmHFov - targetVmHFov) > 0.02) {
          this.currentVmHFov = THREE.MathUtils.damp(this.currentVmHFov, targetVmHFov, 24, dt);
          this.viewModelCamera.aspect = this.camera.aspect;
          this.viewModelCamera.fov = computeVerticalFovFromHorizontal(
            this.currentVmHFov,
            this.viewModelCamera.aspect
          );
          this.viewModelCamera.updateProjectionMatrix();
        }
      }
    }

    // Hollow smoke interior haze check (smooth fade from rim so it never flashes black suddenly)
    let targetSmoke = 0;
    if (this.playerAlive && this.smokes.length > 0) {
      const camX = this.playerPos.x;
      const camY = this.playerPos.y + this.eyeHeight;
      const camZ = this.playerPos.z;
      for (let i = 0; i < this.smokes.length; i++) {
        const s = this.smokes[i];
        const d = Math.hypot(camX - s.pos.x, camY - s.pos.y, camZ - s.pos.z);
        if (d < s.radius * 0.92) {
          const depth = THREE.MathUtils.clamp(1 - d / (s.radius * 0.92), 0, 1);
          targetSmoke = Math.max(targetSmoke, Math.pow(depth, 1.25) * 0.85);
        }
      }
    }
    this.inSmokeIntensity = THREE.MathUtils.damp(this.inSmokeIntensity, targetSmoke, 8, dt);

    // Strict isolation during lobby & agentSelect: NEVER run movement, combat, chasm death, or bots
    // so Agent Select stays open reliably until the player locks in or the timer runs out!
    if (this.phase === 'lobby' || this.phase === 'agentSelect') {
      if (!this.isMultiplayer && this.phase === 'agentSelect') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          if (!this.playerAgentLocked) {
            this.playerAgentLocked = true;
            this.randomizeSoloBotAgentsAfterLock();
          }
          this.startSoloRound();
        }
      }
      this.hudAccum += dt;
      if (this.hudAccum >= 0.05) {
        this.hudAccum = 0;
        this.emitHud();
      }
      return;
    }

    // Hold gameplay physics, movement, and AI while the real 3D .glb map is loading or showing an error
    if (this.driveMapLoadingStatus !== null || this.driveMapError !== null) {
      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.emitHud();
      }
      return;
    }

    // Hold Round 1 buy/combat countdown while MatchIntroOverlay waits for all participants to finish loading
    if (this.introHold && !this.isMultiplayer) {
      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.emitHud();
      }
      return;
    }

    // Solo round & deathmatch timers
    if (!this.isMultiplayer && this.mode === 'deathmatch' && this.phase === 'combat') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const topActor = [...this.actors].sort((a, b) => b.kills - a.kills)[0];
        const winnerTeam: Team =
          !topActor || this.deathmatchKills >= topActor.kills ? this.playerTeam : topActor.team;
        this.finishSoloMatch(winnerTeam);
      }
    }
    if (!this.isMultiplayer && this.mode === 'tactical') {
      if (this.phase === 'buy') {
        this.tryAutoFulfillPlayerWeaponRequest(dt);
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = 'combat';
          const combatNowSec = performance.now() * 0.001;
          this.teamBlackboards.attackers.roundCombatStartSec = combatNowSec;
          this.teamBlackboards.defenders.roundCombatStartSec = combatNowSec;
          this.roundPurchases = { primary: null, secondary: null, shield: null, abilities: {} };
          this.weaponRequests = [];
          this.phaseTimer = this.customMatchConfig
            ? this.customMatchConfig.roundTimeSec
            : this.soloMatchRules.roundTimeSec;
          this.setBarriersVisible(false);
          this.roundBanner = {
            eventId: this.bannerEventSeq++,
            title: 'ROUND START',
            subtitle: 'バリア解除 — 交戦開始',
            badge: 'ROUND START',
            tone: 'neutral',
          };
          this.roundBannerTimer = 1.6;
          audioEngine.playBarrierDrop();
        }
      } else if (this.phase === 'combat') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.endSoloRound('defenders', '制限時間終了 — サイト防衛成功');
        }
      } else if (this.phase === 'planted') {
        this.spikeFuseRemaining -= dt;
        if (this.spikeFuseRemaining <= 0) {
          this.spikeState = 'detonated';
          audioEngine.playSpikeExplode();
          // Spike detonation kills all players & bots within explosion blast radius (24m)
          const blastRadius = MATCH_RULE_CONSTANTS.SPIKE_EXPLOSION_KILL_RADIUS_METERS;
          if (
            this.playerAlive &&
            Math.hypot(this.playerPos.x - this.spikePos.x, this.playerPos.z - this.spikePos.z) <=
              blastRadius
          ) {
            this.playerAlive = false;
            this.hp = 0;
            this.shield = 0;
            this.playerDeaths += 1;
            this.damageFlash = 1.0;
            this.pushKillFeed('SPIKE', 'attackers', 'YOU', this.playerTeam, 'spike', false);
          }
          for (const b of this.actors) {
            if (
              b.alive &&
              Math.hypot(b.pos.x - this.spikePos.x, b.pos.z - this.spikePos.z) <= blastRadius
            ) {
              b.alive = false;
              b.hp = 0;
              b.shield = 0;
              b.deaths += 1;
              b.deathAnimTimer = 0.001;
              b.deathFallDir = Math.random() < 0.5 ? 1 : -1;
              const spikeMarkerY = this.resolveSpikeGroundY(b.pos.x, b.pos.y, b.pos.z);
              const spikeMarkerHex =
                b.team === this.playerTeam
                  ? '#38bdf8'
                  : resolveEnemyHighlightHex(
                      this.settings.enemyHighlightColor,
                      this.settings.enemyHighlightCustomHex
                    );
              this.deathMarkers?.scheduleMarker(
                b.id,
                { x: b.pos.x, y: spikeMarkerY, z: b.pos.z },
                spikeMarkerHex,
                2.0
              );
              this.pushKillFeed('SPIKE', 'attackers', b.name, b.team, 'spike', false);
            }
          }
          this.endSoloRound('attackers', 'スパイク起爆');
        }
      } else if (this.phase === 'roundEnd') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.roundNumber += 1;
          this.startSoloRound();
        }
      }
    }

    // Auto-expire KillFeed entries older than 4.5 seconds
    if (this.killFeed.length > 0) {
      const nowMs = Date.now();
      this.killFeed = this.killFeed.filter(
        (entry) => nowMs - entry.timestamp < 4500
      );
    }

    // Spike audio beep + animation (authentic 45s escalating cadence across 45s -> 20s -> 10s -> 5s)
    if ((this.phase === 'planted' || this.phase === 'combat') && this.spikeState === 'planted') {
      this.spikeBeepTimer -= dt;
      if (this.spikeBeepTimer <= 0) {
        const urgent = this.spikeFuseRemaining < 10;
        audioEngine.playSpikeBeep(urgent);
        this.spikeBeepTimer =
          this.spikeFuseRemaining < 5
            ? 0.14
            : this.spikeFuseRemaining < 10
            ? 0.28
            : this.spikeFuseRemaining < 20
            ? 0.5
            : 0.95;
      }
      const core = this.spikeMesh.getObjectByName('spikeCore');
      const ring = this.spikeMesh.getObjectByName('spikeRing');
      if (core) core.rotation.y += dt * 3.5;
      if (ring) ring.rotation.z += dt * 2.5;
    }

    const activeAgentCfg = AGENTS[this.playerAgent];
    this.abilities.forEach((a) => {
      if (a.cooldownRemaining > 0) {
        a.cooldownRemaining = Math.max(0, a.cooldownRemaining - dt);
        // Time-based auto-recharge signatures (Sova E, Breach E, Skye E, KAY/O E, Fade E, Tejo E, Omen E, Harbor E, Clove E, Miks E, Sage E, Cypher E, Killjoy E, Chamber E, Vyse E, Veto E, Astra C/Q/E)
        if (a.cooldownRemaining === 0 && a.charges < a.maxCharges) {
          const def = activeAgentCfg.abilities.find((d) => d.key === a.key);
          if (def && (def.rechargeType === 'cooldown' || def.rechargeType === 'fuel')) {
            a.charges = Math.min(a.maxCharges, a.charges + 1);
            if (a.charges < a.maxCharges) {
              a.cooldownRemaining = def.cooldown;
            }
          }
        }
      }
    });

    // Tick player status & passive/ult timers
    if (this.reynaSoulOrbTimer > 0) this.reynaSoulOrbTimer = Math.max(0, this.reynaSoulOrbTimer - dt);
    if (this.playerInvulnTimer > 0) this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    if (this.playerAbilityImmuneTimer > 0) {
      this.playerAbilityImmuneTimer = Math.max(0, this.playerAbilityImmuneTimer - dt);
      if (this.playerAlive && this.hp < 100) {
        this.hp = Math.min(100, this.hp + 12 * dt);
      }
    }
    if (this.playerStunTimer > 0) this.playerStunTimer = Math.max(0, this.playerStunTimer - dt);
    if (this.playerSuppressTimer > 0) this.playerSuppressTimer = Math.max(0, this.playerSuppressTimer - dt);
    if (this.playerHinderTimer > 0) this.playerHinderTimer = Math.max(0, this.playerHinderTimer - dt);
    if (this.playerVulnerableTimer > 0) this.playerVulnerableTimer = Math.max(0, this.playerVulnerableTimer - dt);
    if (this.playerDisarmPrimaryTimer > 0) this.playerDisarmPrimaryTimer = Math.max(0, this.playerDisarmPrimaryTimer - dt);
    if (this.playerNearsightTimer > 0) this.playerNearsightTimer = Math.max(0, this.playerNearsightTimer - dt);
    if (this.playerDeafenTimer > 0) this.playerDeafenTimer = Math.max(0, this.playerDeafenTimer - dt);
    if (this.playerDetainTimer > 0) this.playerDetainTimer = Math.max(0, this.playerDetainTimer - dt);
    if (this.playerDecayTimer > 0) {
      this.playerDecayTimer = Math.max(0, this.playerDecayTimer - dt);
    } else if (this.playerDecayAmount > 0 && this.playerAlive) {
      const rec = Math.min(this.playerDecayAmount, STATUS_CONSTANTS.DECAY_RECOVERY_PER_SEC * dt);
      this.playerDecayAmount = Math.max(0, this.playerDecayAmount - rec);
      this.hp = Math.min(this.maxHp, this.hp + rec);
    }
    // --- Patch 13.11 Duelist, Initiator, Controller & Sentinel Per-Frame State & Timers ---
    this.updateDuelistStates(dt);
    this.updateInitiatorStates(dt);
    this.updateControllerStates(dt);
    this.updateSentinelStates(dt);
    for (let dIdx = this.deployables.length - 1; dIdx >= 0; dIdx--) {
      const dep = this.deployables[dIdx];
      dep.life -= dt;
      dep.mesh.rotation.y += dt * 1.8;
      if (dep.life <= 0 || dep.hp <= 0) {
        this.disposeObj(dep.mesh);
        this.deployables.splice(dIdx, 1);
      }
    }
    if (this.miksHarmonizeTimer > 0) this.miksHarmonizeTimer = Math.max(0, this.miksHarmonizeTimer - dt);
    if (this.hushTelekinesisCd > 0) this.hushTelekinesisCd = Math.max(0, this.hushTelekinesisCd - dt);

    // Phoenix Run It Back timer expiry -> return to flame anchor with full HP & original shield
    if (this.phoenixReturnAnchor) {
      this.phoenixReturnAnchor.timer -= dt;
      this.phoenixReturnAnchor.mesh.rotation.y += dt * 3.0;
      if (this.phoenixReturnAnchor.timer <= 0) {
        const anc = this.phoenixReturnAnchor;
        if (this.playerAlive) {
          this.playerPos.copy(anc.pos);
          this.playerYaw = anc.yaw;
          this.playerVel.set(0, 0, 0);
          this.hp = Math.max(this.hp, 100);
          this.shield = Math.max(this.shield, anc.initialShield);
          this.healFlash = 0.85;
          audioEngine.playAbility('heal');
        }
        this.disposeObj(anc.mesh);
        this.phoenixReturnAnchor = null;
      }
    }

    // Anchor Beacons expiration (Chamber E, Waylay E, Yoru E, Veto C, Hush C)
    this.anchorBeacons.forEach((b, key) => {
      b.timer -= dt;
      b.mesh.rotation.z += dt * 2.4;
      if (b.timer <= 0) {
        this.disposeObj(b.mesh);
        this.anchorBeacons.delete(key);
      }
    });

    // Clove Not Dead Yet countdown: must score kill before timer expires or re-die
    if (this.cloveReviveTimer > 0 && this.playerAlive) {
      this.cloveReviveTimer -= dt;
      if (this.cloveReviveTimer <= 0) {
        this.cloveReviveTimer = 0;
        const enemyTeam: Team = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
        this.applyDamageToPlayer(999, false, 'ノット・デッド・イェット', enemyTeam, 'ability');
      }
    }

    // KAY/O NULL/cmd periodic suppression pulse
    if (this.kayoCommandTimer > 0 && this.playerAlive) {
      this.kayoCommandTimer = Math.max(0, this.kayoCommandTimer - dt);
      this.kayoPulseAccum -= dt;
      if (this.kayoPulseAccum <= 0) {
        this.kayoPulseAccum = 3.0;
        this.spawnReconWave(this.playerPos, this.playerTeam, 0x0ea5e9, 2.0);
        this.actors.forEach((b) => {
          if (b.alive && b.team !== this.playerTeam && b.pos.distanceTo(this.playerPos) <= 20) {
            b.suppressTimer = Math.max(b.suppressTimer ?? 0, 4.0);
          }
        });
      }
    }

    // Gekko Globule Recovery passive: hold F (interact) for 1.5s near dropped orb (15s lifetime, 10s recharge CD)
    const holdingInteract = Boolean(this.keys['KeyF']) || this.isActionHeld('interact');
    let recoveringOrbIdx = -1;
    for (let i = this.gekkoOrbs.length - 1; i >= 0; i--) {
      const orb = this.gekkoOrbs[i];
      orb.life -= dt;
      orb.mesh.rotation.y += dt * 3.0;
      if (orb.life <= 0) {
        this.disposeObj(orb.mesh);
        this.gekkoOrbs.splice(i, 1);
        continue;
      }
      if (
        recoveringOrbIdx < 0 &&
        this.playerAlive &&
        this.playerAgent === 'gekko' &&
        Math.hypot(this.playerPos.x - orb.pos.x, this.playerPos.z - orb.pos.z) <=
          INITIATOR_CONSTANTS.gekko.orbPickupRadius
      ) {
        recoveringOrbIdx = i;
      }
    }
    if (recoveringOrbIdx >= 0 && holdingInteract) {
      this.gekkoOrbPickupProgress = Math.min(
        1,
        this.gekkoOrbPickupProgress + dt / INITIATOR_CONSTANTS.gekko.orbPickupHoldSec
      );
      if (this.gekkoOrbPickupProgress >= 1) {
        const orb = this.gekkoOrbs[recoveringOrbIdx];
        const abState = this.abilities.find((a) => a.key === orb.abilityKey);
        if (abState) {
          abState.charges = Math.min(Math.max(1, abState.maxCharges), abState.charges + 1);
          abState.cooldownRemaining = INITIATOR_CONSTANTS.gekko.orbRechargeCooldownSec;
        }
        if (orb.abilityKey === 'X') {
          this.gekkoThrashRecoveredThisRound = true;
        }
        this.gekkoOrbPickupProgress = 0;
        audioEngine.playAbility('heal');
        this.initiatorIntelAlert = {
          textJa: `${orb.abilityKey} 球体を回収 — 10秒後に再使用可能`,
          timer: 2.2,
        };
        this.disposeObj(orb.mesh);
        this.gekkoOrbs.splice(recoveringOrbIdx, 1);
      }
    } else {
      this.gekkoOrbPickupProgress = 0;
    }

    if (this.healRemaining > 0 && this.playerAlive) {
      const amt = Math.min(this.healRemaining, 42 * dt);
      this.hp = Math.min(this.healMaxCap, this.hp + amt);
      this.healRemaining -= amt;
    }

    if (this.customAbilities) {
      this.customAbilities.update(dt, this.actors, this.playerPos, this.playerTeam, {
        onBugTrapAlert: () => audioEngine.playPingSound(true),
        onSolutionFlash: (p) => this.detonateFlash(p, 0xfef08a, CUSTOM_ABILITY_CONFIG.ito.solutionPitch.blindSec, undefined, 'ito'),
        onSonarPulse: () => audioEngine.playAbility('recon'),
        onSmileImpact: (p) => {
          this.spawnImpact(p, 0xf472b6);
          audioEngine.playAbility('smoke');
        },
      });
      this.customModsCache = this.customAbilities.getEntityModifiers(
        this.playerPos,
        this.playerTeam,
        true
      );
    }

    if (this.replayActive && this.replayTargetRound) {
      if (this.replayPlaying) {
        this.replayTimeSec += dt * this.replaySpeed;
        if (this.replayTimeSec >= this.replayTargetRound.durationSec) {
          this.replayTimeSec = this.replayTargetRound.durationSec;
          this.replayPlaying = false;
        }
        this.applyReplayFrameAtTime(this.replayTimeSec);
      }
      this.updateSpectatorCamera(dt);
      this.hudAccum += dt;
      if (this.hudAccum >= 0.04) {
        this.hudAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.isSpectating()) {
      this.activeRope = null;
      this.updateSpectatorCamera(dt);
    } else if (this.playerAlive && this.myRole === 'player') {
      this.updatePlayerMovement(dt);
      this.updatePlayerCombat(dt);
      this.updateSpikeInteraction(dt);
    } else {
      this.activeRope = null;
    }

    // Animate Bind teleporter energy curtains & one-way sliding exit blast doors (zero-GC scratch buffer)
    const activeTraversal = this.driveArena?.traversalVisuals ?? this.map?.traversalVisuals;
    if (activeTraversal) {
      const scratch = this.traversalActorScratch;
      scratch.length = 0;
      if (this.playerAlive && this.myRole === 'player') {
        scratch.push(this.playerPos);
      }
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        if (a.alive) scratch.push(a.pos);
      }
      activeTraversal.update(dt, scratch);
    }

    if (this.isMultiplayer) {
      this.updateMultiplayerActors(dt);
      if (this.myRole === 'player' && this.playerAlive) {
        const packetRateHz = this.settings.packetRateHz ?? 30;
        const syncInterval = 1 / Math.max(15, Math.min(60, packetRateHz));
        this.netSyncAccum += dt;
        if (this.netSyncAccum >= syncInterval) {
          this.netSyncAccum = 0;
          this.netClient?.send({
            type: 'player:move',
            x: this.playerPos.x,
            y: this.playerPos.y,
            z: this.playerPos.z,
            yaw: this.playerYaw,
            pitch: this.playerPitch,
            crouching: this.isActionHeld('crouch'),
            walkPhase: this.weaponBobPhase,
            weaponId: this.getCurrentWeaponId(),
          });
        }
      }
    } else {
      this.updateSoloBots(dt);
    }

    // Record compact 10Hz replay frames during active tactical/custom rounds
    if (
      this.mode === 'tactical' &&
      (this.phase === 'buy' || this.phase === 'combat' || this.phase === 'planted')
    ) {
      this.replayRecorder.sampleTick(dt, () => ({
        phase: this.phase,
        phaseTimer: this.phaseTimer,
        spikeState: this.spikeState,
        spikeX: this.spikePos.x,
        spikeY: this.spikePos.y,
        spikeZ: this.spikePos.z,
        spikeSite: this.spikeSite,
        spikeFuseRemaining: this.spikeFuseRemaining,
        actors: this.actors.map((a) => ({
          id: a.id,
          x: a.pos.x,
          y: a.pos.y,
          z: a.pos.z,
          yaw: a.yaw,
          pitch: a.pitch,
          hp: Math.ceil(a.hp),
          shield: Math.ceil(a.shield),
          alive: a.alive,
          crouching: a.crouching,
          weaponId: a.weaponId,
        })),
      }));
    }

    this.updateEffects(dt);

    // Expire directional damage indicators after 950ms
    if (this.damageIndicators.length > 0) {
      const nowDmg = Date.now();
      this.damageIndicators = this.damageIndicators.filter((d) => nowDmg - d.timestamp < 950);
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private updateSpectatorCamera(dt: number) {
    const isCustomObserver = this.myRole === 'spectator';

    // Strictly prevent X-ray or enemy leakage for normal dead players
    this.actors.forEach((a) => {
      a.model.reconShell.visible = isCustomObserver && this.spectateXray && a.alive;
      if (!this.replayActive && a.model.root.visible) {
        a.model.root.visible = a.alive;
      }
    });

    // Hide local viewmodels unless POV mode is active
    (Object.keys(this.viewModels) as WeaponId[]).forEach((k) => {
      const vm = this.viewModels[k];
      if (vm) vm.group.visible = false;
    });

    if (!isCustomObserver && this.spectateCameraMode !== 'pov' && this.spectateCameraMode !== 'third') {
      this.spectateCameraMode = 'pov';
    }

    // Custom Observer Free-Fly Camera (WASD + Space + Shift/Control)
    if (isCustomObserver && this.spectateCameraMode === 'free') {
      const flySpeed = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 18 : 10;
      const fwdX = -Math.sin(this.freeCamYaw) * Math.cos(this.freeCamPitch);
      const fwdY = Math.sin(this.freeCamPitch);
      const fwdZ = -Math.cos(this.freeCamYaw) * Math.cos(this.freeCamPitch);
      const rightX = Math.cos(this.freeCamYaw);
      const rightZ = -Math.sin(this.freeCamYaw);

      let mx = 0;
      let my = 0;
      let mz = 0;
      if (this.keys['KeyW']) { mx += fwdX; my += fwdY; mz += fwdZ; }
      if (this.keys['KeyS']) { mx -= fwdX; my -= fwdY; mz -= fwdZ; }
      if (this.keys['KeyD']) { mx += rightX; mz += rightZ; }
      if (this.keys['KeyA']) { mx -= rightX; mz -= rightZ; }
      if (this.keys['Space'] || this.keys['KeyE']) my += 1;
      if (this.keys['ControlLeft'] || this.keys['KeyQ']) my -= 1;

      const len = Math.hypot(mx, my, mz);
      if (len > 0.001) {
        this.freeCamPos.x += (mx / len) * flySpeed * dt;
        this.freeCamPos.y = THREE.MathUtils.clamp(this.freeCamPos.y + (my / len) * flySpeed * dt, 1.5, 42);
        this.freeCamPos.z += (mz / len) * flySpeed * dt;
      }
      this.camera.position.copy(this.freeCamPos);
      _euler.set(this.freeCamPitch, this.freeCamYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    // Custom Observer Preset Site Broadcast Cameras
    if (
      isCustomObserver &&
      (this.spectateCameraMode === 'siteA' ||
        this.spectateCameraMode === 'siteB' ||
        this.spectateCameraMode === 'siteC' ||
        this.spectateCameraMode === 'mid')
    ) {
      const siteKey =
        this.spectateCameraMode === 'siteA'
          ? 'A'
          : this.spectateCameraMode === 'siteB'
          ? 'B'
          : this.spectateCameraMode === 'siteC'
          ? 'C'
          : null;
      const site = siteKey ? this.map.sites.find((s) => s.id === siteKey) : null;
      const focusX = site ? site.x : 0;
      const focusZ = site ? site.z : 0;
      this.camera.position.set(focusX + 9, 13.5, focusZ + 11);
      this.camera.lookAt(focusX, 1.2, focusZ);
      return;
    }

    // Target-based POV or 3rd-Person Chase (Allies only for dead players, Both teams for Custom Observers)
    const candidates = this.getSpectatableActors();
    let target = candidates.find((a) => a.id === this.spectateTargetId);
    if (!target && candidates.length > 0) {
      target = candidates[0];
      this.spectateTargetId = target.id;
    }

    if (!target) {
      this.camera.position.set(0, 15, 22);
      this.camera.lookAt(0, 0, 0);
      return;
    }

    const posX = this.replayActive ? target.model.root.position.x : target.pos.x;
    const posY = this.replayActive ? target.model.root.position.y : target.pos.y;
    const posZ = this.replayActive ? target.model.root.position.z : target.pos.z;
    const targetYaw = this.replayActive ? target.model.root.rotation.y : target.yaw;

    if (this.spectateCameraMode === 'pov') {
      target.model.root.visible = false; // Hide own body in POV
      const eyeY = target.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
      this.camera.position.set(posX, posY + eyeY, posZ);
      _euler.set(target.pitch, targetYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      const vm = this.ensureViewModel(target.weaponId, AssetPriority.HIGH);
      if (vm) {
        vm.group.visible = true;
        vm.group.position.set(0.24, -0.22, -0.34);
        vm.group.rotation.x = 0;
      }
    } else {
      // 3rd-person chase cam behind target
      target.model.root.visible = true;
      const dist = 3.5;
      const bx = posX + Math.sin(targetYaw) * dist;
      const bz = posZ + Math.cos(targetYaw) * dist;
      const by = posY + 2.35;
      this.camera.position.set(bx, by, bz);
      this.camera.lookAt(posX, posY + 1.35, posZ);
    }
  }

  private applyActorLocomotion(
    actor: ActorEntity,
    dx: number,
    dz: number,
    dt: number,
    playFootsteps: boolean
  ) {
    const moveDist = Math.hypot(dx, dz);
    const safeDt = Math.max(dt, 0.001);
    const moveSpeed = moveDist / safeDt;
    const isMoving = moveDist > 0.003;

    if (isMoving) {
      const prevStride = Math.floor(actor.walkPhase / Math.PI);
      // Tie stride phase directly to actual distance covered (~1.4m per full left-right gait cycle)
      actor.walkPhase += Math.min(0.65, moveDist * 2.25);
      const nextStride = Math.floor(actor.walkPhase / Math.PI);
      // Strict sprint-only footstep rule: silent on Shift-walk, crouch-walk, counter-strafe stop, or stationary
      const sprintAudible =
        playFootsteps &&
        shouldEmitActorFootstep({
          isMoving,
          isCrouching: actor.crouching,
          isWalking: actor.isWalking,
          moveSpeed,
          isStoppingForShot: actor.isStoppingForShot,
        });
      if (sprintAudible && nextStride !== prevStride) {
        const dist = this.camera.position.distanceTo(actor.pos);
        if (dist < 28) {
          audioEngine.playFootstep(
            this.getMapFootstepSurface(),
            dist,
            this.computeStereoPan(actor.pos),
            actor.team !== this.playerTeam,
            { x: actor.pos.x, y: actor.pos.y + 0.12, z: actor.pos.z }
          );
        }
      }
    }

    actor.model.root.position.copy(actor.pos);
    actor.model.root.rotation.y = actor.yaw;
    // Strict unit scale (1, 1, 1) — crouching is purely articulated via hips drop + knee/thigh joints (never scale.y!)
    actor.model.root.scale.set(1, 1, 1);

    let localMoveX = 0;
    let localMoveZ = -1;
    if (moveDist > 0.001) {
      const cosY = Math.cos(actor.yaw);
      const sinY = Math.sin(actor.yaw);
      // Forward is (-sin(yaw), -cos(yaw)); Right is (cos(yaw), -sin(yaw))
      localMoveX = (dx * cosY - dz * sinY) / moveDist;
      localMoveZ = (dx * sinY + dz * cosY) / moveDist;
    }

    const speedRatio = isMoving ? THREE.MathUtils.clamp(moveSpeed / 4.2, 0.15, 1.2) : 0;
    const isRunning = isMoving && !actor.crouching && moveSpeed > 3.55;
    const idleTime = performance.now() * 0.001 + actor.idleOffset;

    // Detect airborne Jump / Fall state from vertical velocity & ground clearance
    const prevY = actor.prevPosY ?? actor.pos.y;
    const velY = (actor.pos.y - prevY) / safeDt;
    actor.prevPosY = actor.pos.y;
    let groundClearance = 0;
    if (this.driveArena) {
      const gy = this.driveArena.physics.getGroundHeight(actor.pos.x, actor.pos.z, actor.pos.y + 0.25, 2.8);
      if (gy !== null) {
        groundClearance = Math.max(0, actor.pos.y - gy);
      }
    } else {
      groundClearance = Math.max(0, actor.pos.y);
    }
    const isAirborne = groundClearance > 0.22 || Math.abs(velY) > 1.45;

    // Smoothly decay action (shoot / ability) & damage (flinch) animation timers
    let actionPulse = 0;
    if (actor.actionAnimTimer && actor.actionAnimTimer > 0) {
      actor.actionAnimTimer = Math.max(0, actor.actionAnimTimer - safeDt);
      const maxDur = actor.actionAnimKind === 'ability' ? 0.48 : 0.24;
      actionPulse = Math.sin(THREE.MathUtils.clamp(actor.actionAnimTimer / maxDur, 0, 1) * Math.PI);
    }

    let damagePulse = 0;
    if (actor.flinchTimer && actor.flinchTimer > 0) {
      actor.flinchTimer = Math.max(0, actor.flinchTimer - safeDt);
      damagePulse = Math.sin(THREE.MathUtils.clamp(actor.flinchTimer / 0.28, 0, 1) * Math.PI);
    }

    const isAiming =
      !isAirborne &&
      actor.weaponId !== 'knife' &&
      (actor.isStoppingForShot ||
        (actor.actionAnimTimer ?? 0) > 0 ||
        (this.mode === 'practice' && moveSpeed < 0.35));

    actor.model.updateHitFlash?.(safeDt);
    actor.model.updateMuzzleFlash?.(safeDt);

    if (actor.model.updateLocomotion) {
      actor.model.updateLocomotion({
        walkPhase: actor.walkPhase,
        speedRatio,
        localMoveX,
        localMoveZ,
        idleTime,
        dt: safeDt,
        isAirborne,
        velY,
        isRunning,
        isCrouching: actor.crouching,
        isAiming,
        isCounterStrafe: Boolean(actor.isStoppingForShot && moveSpeed > 0.02 && moveSpeed < 1.35),
        isDead: false,
        aimPitch: actor.pitch,
        weaponCategory: getWeaponAnimCategory(actor.weaponId),
        actionPulse,
        actionKind: actor.actionAnimKind ?? 'shoot',
        damagePulse,
        damageDir: actor.damageDir ?? 1,
      });
    } else {
      actor.model.leftLeg.rotation.x = isMoving ? Math.sin(actor.walkPhase) * 0.45 : 0;
      actor.model.rightLeg.rotation.x = isMoving ? -Math.sin(actor.walkPhase) * 0.45 : 0;
      actor.model.root.rotation.z = 0;
    }
  }

  private applyActorDeathCollapse(
    actor: ActorEntity,
    dt: number,
    fallEase: number,
    rollAmp: number,
    liftY: number,
    fallSign = -1
  ): void {
    const safeDt = Math.max(0.001, Math.min(dt, 0.05));
    const deathDir = actor.deathFallDir ?? 1;
    const idleTime =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001 + actor.idleOffset;
    actor.model.updateLocomotion?.({
      walkPhase: actor.walkPhase,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime,
      dt: safeDt,
      isDead: true,
      deathDir,
      damagePulse: actor.flinchTimer
        ? Math.sin(THREE.MathUtils.clamp(actor.flinchTimer / 0.28, 0, 1) * Math.PI)
        : 0,
      damageDir: actor.damageDir ?? deathDir,
      weaponCategory: getWeaponAnimCategory(actor.weaponId),
    });
    actor.model.root.rotation.x = fallSign * fallEase * (Math.PI * 0.44);
    actor.model.root.rotation.z = fallEase * rollAmp * deathDir;
    actor.model.root.position.set(actor.pos.x, actor.pos.y + liftY * fallEase, actor.pos.z);
  }

  private updateMultiplayerActors(dt: number) {
    for (const a of this.actors) {
      if (!a.alive) {
        a.model.updateHitFlash?.(dt);
        a.model.updateMuzzleFlash?.(dt);
        const fall = a.deathFallProgress ?? 0;
        if (fall > 0 && fall < 1) {
          const nextFall = Math.min(1, fall + dt * 3.2);
          a.deathFallProgress = nextFall;
          const ease = 1 - Math.pow(1 - nextFall, 3);
          a.model.root.visible = true;
          this.applyActorDeathCollapse(a, dt, ease, 0.28, 0, 1);
          a.model.root.position.y = a.pos.y + (1 - ease) * 0.05;
        } else {
          a.model.root.visible = false;
        }
        continue;
      }
      const prevX = a.pos.x;
      const prevY = a.pos.y;
      const prevZ = a.pos.z;
      const interpRate = THREE.MathUtils.clamp(
        720 / Math.max(25, this.settings.networkInterpDelayMs ?? 45),
        5,
        28
      );
      const nextX = THREE.MathUtils.damp(a.pos.x, a.targetPos.x, interpRate, dt);
      const nextY = THREE.MathUtils.damp(a.pos.y, a.targetPos.y, interpRate, dt);
      const nextZ = THREE.MathUtils.damp(a.pos.z, a.targetPos.z, interpRate, dt);

      if (a.isBot && this.driveArena) {
        const jumpDist = Math.hypot(a.targetPos.x - prevX, a.targetPos.z - prevZ);
        const actorColliderH = a.crouching ? CROUCH_PLAYER_HEIGHT : PLAYER_HEIGHT;
        if (jumpDist > 4.5) {
          // Teleport/respawn snap: place cleanly on walkable ground at target
          const gy = this.driveArena.physics.getGroundHeight(a.targetPos.x, a.targetPos.z, a.targetPos.y, 1.5);
          a.pos.set(a.targetPos.x, gy !== null ? gy : a.targetPos.y, a.targetPos.z);
          this.driveArena.physics.resolveHorizontalCollision(a.pos, PLAYER_RADIUS, actorColliderH);
        } else {
          // Enforce local 3D wall sliding & floor grounding so remote bots never clip visually through buildings
          this.driveArena.physics.resolveCapsuleSlide(
            a.pos,
            nextX - prevX,
            nextZ - prevZ,
            PLAYER_RADIUS,
            actorColliderH,
            DRIVE_3D_STEP_HEIGHT - 0.02
          );
          const gy = this.driveArena.physics.getGroundHeight(a.pos.x, a.pos.z, prevY, DRIVE_3D_STEP_HEIGHT);
          if (gy !== null && Math.abs(gy - prevY) <= 1.6) {
            a.pos.y = gy;
          } else {
            a.pos.y = nextY;
          }
        }
      } else {
        a.pos.set(nextX, nextY, nextZ);
      }
      a.yaw = this.lerpAngle(a.yaw, a.targetYaw, dt * interpRate);

      const remoteDx = a.pos.x - prevX;
      const remoteDz = a.pos.z - prevZ;
      const remoteSpeed = Math.hypot(remoteDx, remoteDz) / Math.max(dt, 0.001);
      a.isWalking = !a.crouching && remoteSpeed > 0.15 && remoteSpeed <= SPRINT_FOOTSTEP_SPEED_THRESHOLD;
      const remoteSprintSteps = shouldEmitActorFootstep({
        isMoving: remoteSpeed > 0.15,
        isCrouching: a.crouching,
        isWalking: a.isWalking,
        moveSpeed: remoteSpeed,
      });
      this.applyActorLocomotion(a, remoteDx, remoteDz, dt, remoteSprintSteps);

      if (!this.isSpectating()) {
        a.model.reconShell.visible = a.reconTimer > 0;
        a.spottedByPlayer = this.canPlayerSeeActor(a);
      }
    }
  }

  private updateDuelistStates(dt: number) {
    // 1. Phoenix Blaze residual heal (continues briefly even after leaving flame wall)
    if (this.phoenixResidualHealTimer > 0) {
      this.phoenixResidualHealTimer = Math.max(0, this.phoenixResidualHealTimer - dt);
      if (this.playerAlive && this.hp < 100) {
        this.hp = Math.min(100, this.hp + DUELIST_CONSTANTS.phoenix.blazeHealPerSec * dt);
        this.healFlash = Math.max(this.healFlash, 0.25);
      }
    }

    // 2. Jett Tailwind 12s standby window
    if (this.jettTailwindWindowTimer > 0) {
      this.jettTailwindWindowTimer = Math.max(0, this.jettTailwindWindowTimer - dt);
    }

    // 3. Raze Showstopper 10s rocket timer
    if (this.razeRocketTimer > 0) {
      this.razeRocketTimer = Math.max(0, this.razeRocketTimer - dt);
      if (this.razeRocketTimer <= 0 && this.razeRocketEquipped) {
        this.razeRocketEquipped = false;
        this.equipTimer = Math.max(this.equipTimer, 0.25);
      }
    }

    // 4. Reyna Soul Orbs, Devour tether, Overheal decay, Dismiss, Empress, Leer eyes
    for (let i = this.reynaSoulOrbs.length - 1; i >= 0; i--) {
      const orb = this.reynaSoulOrbs[i];
      orb.life -= dt;
      orb.mesh.rotation.y += dt * 3.0;
      orb.mesh.position.y = orb.pos.y + Math.sin(orb.life * 6) * 0.1;
      if (orb.life <= 0) {
        this.disposeObj(orb.mesh);
        this.reynaSoulOrbs.splice(i, 1);
      }
    }
    if (this.reynaDevourTether) {
      const t = this.reynaDevourTether;
      t.timer -= dt;
      const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.25, this.playerPos.z);
      const dist = eye.distanceTo(t.orbPos);
      const losOk =
        this.playerAlive &&
        dist <= DUELIST_CONSTANTS.reyna.soulOrbUseRange + 2.0 &&
        this.hasLineOfSight(this.playerPos, t.orbPos);
      if (!losOk || t.timer <= 0) {
        this.disposeObj(t.mesh);
        this.reynaDevourTether = null;
        if (!losOk) {
          this.healRemaining = 0;
        }
      } else {
        const mid = eye.clone().add(t.orbPos).multiplyScalar(0.5);
        t.mesh.position.copy(mid);
        t.mesh.scale.set(1, Math.max(0.2, dist), 1);
        t.mesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          t.orbPos.clone().sub(eye).normalize()
        );
      }
    }
    if (this.hp > 100 && this.playerAlive) {
      if (this.reynaOverhealDecayDelay > 0) {
        this.reynaOverhealDecayDelay = Math.max(0, this.reynaOverhealDecayDelay - dt);
      } else if (this.healRemaining <= 0) {
        this.hp = Math.max(100, this.hp - 12 * dt);
      }
    }
    if (this.reynaDismissTimer > 0) {
      this.reynaDismissTimer = Math.max(0, this.reynaDismissTimer - dt);
      this.playerAbilityImmuneTimer = Math.max(this.playerAbilityImmuneTimer, 0.08);
      if (this.reynaDismissTimer <= 0) {
        this.equipTimer = Math.max(this.equipTimer, 0.24);
      }
    }
    if (this.reynaEmpressTimer > 0) {
      this.reynaEmpressTimer = Math.max(0, this.reynaEmpressTimer - dt);
    }
    for (let i = this.reynaLeerEyes.length - 1; i >= 0; i--) {
      const eye = this.reynaLeerEyes[i];
      eye.life -= dt;
      eye.mesh.rotation.y += dt * 2.8;
      // Nearsight enemies who look at Leer with Line of Sight
      this.actors.forEach((b) => {
        if (!b.alive || b.team === eye.ownerTeam) return;
        const d = b.pos.distanceTo(eye.pos);
        const botEye = new THREE.Vector3(b.pos.x, b.pos.y + (b.crouching ? 1.05 : 1.55), b.pos.z);
        if (d < 36 && this.hasPointLineOfSight(botEye, eye.pos, true)) {
          const toEye = eye.pos.clone().sub(botEye).normalize();
          const bFwd = new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
          if (bFwd.dot(toEye) > 0.25) {
            b.nearsightTimer = Math.max(b.nearsightTimer ?? 0, 0.28);
          }
        }
      });
      if (this.playerAlive && this.playerTeam !== eye.ownerTeam && this.playerAbilityImmuneTimer <= 0) {
        const pd = this.camera.position.distanceTo(eye.pos);
        if (pd < 36 && this.hasPointLineOfSight(this.camera.position, eye.pos, true)) {
          const toEye = eye.pos.clone().sub(this.camera.position).normalize();
          const camDir = this.getPlayerLookDir();
          if (camDir.dot(toEye) > 0.22) {
            this.playerNearsightTimer = Math.max(this.playerNearsightTimer, 0.28);
          }
        }
      }
      if (eye.life <= 0 || eye.hp <= 0) {
        this.disposeObj(eye.mesh);
        this.reynaLeerEyes.splice(i, 1);
      }
    }

    // 5. Yoru Gatecrash portal orb & Dimensional Drift
    if (this.yoruGatecrashOrb) {
      const orb = this.yoruGatecrashOrb;
      orb.timer -= dt;
      orb.mesh.rotation.y += dt * 4.0;
      if (orb.moving) {
        const stepDist = orb.vel.length() * dt;
        const dir = orb.vel.clone().normalize();
        let hitWall = false;
        if (this.driveArena) {
          const hit = this.driveArena.physics.raycast(orb.pos, dir, stepDist + 0.35);
          if (hit) hitWall = true;
        } else {
          _raycaster.set(orb.pos, dir);
          _raycaster.far = stepDist + 0.35;
          if (_raycaster.intersectObjects(this.map.raycastMeshes, false).length > 0) hitWall = true;
        }
        if (hitWall) {
          orb.moving = false;
          orb.vel.set(0, 0, 0);
        } else {
          orb.pos.addScaledVector(orb.vel, dt);
          const gy = this.getSupportHeight(orb.pos.x, orb.pos.z, orb.pos.y + 1.4, 0.3);
          orb.pos.y = gy + 0.35;
          orb.mesh.position.copy(orb.pos);
        }
      }
      if (orb.timer <= 0 || orb.hp <= 0) {
        this.disposeObj(orb.mesh);
        this.yoruGatecrashOrb = null;
      }
    }
    if (this.yoruDriftTimer > 0) {
      this.yoruDriftTimer = Math.max(0, this.yoruDriftTimer - dt);
      this.playerAbilityImmuneTimer = Math.max(this.playerAbilityImmuneTimer, 0.08);
      if (this.yoruDriftTimer <= 0) {
        this.equipTimer = Math.max(this.equipTimer, DUELIST_CONSTANTS.yoru.driftExitRecoverySec);
      }
    }

    // 6. Neon High Gear battery (16s drain / 60s regen), Slide, Overdrive
    if (this.playerAgent === 'neon') {
      const draining = (this.neonHighGearActive || this.neonOverdriveTimer > 0) && this.playerAlive;
      this.neonBattery = stepNeonBattery(this.neonBattery, draining, dt);
      if (this.neonBattery <= 0 && this.neonHighGearActive) {
        this.neonHighGearActive = false;
        this.equipTimer = Math.max(this.equipTimer, 0.25);
      }
    }
    if (this.neonSlideTimer > 0) {
      this.neonSlideTimer = Math.max(0, this.neonSlideTimer - dt);
    }
    if (this.neonOverdriveTimer > 0) {
      this.neonOverdriveTimer = Math.max(0, this.neonOverdriveTimer - dt);
      if (this.neonOverdriveTimer <= 0) {
        this.equipTimer = Math.max(this.equipTimer, 0.25);
      }
    }

    // 7. Iso Double Tap Focus -> Flow & Shootable Energy Orbs
    if (this.isoFocusTimer > 0) {
      this.isoFocusTimer = Math.max(0, this.isoFocusTimer - dt);
      if (this.isoFocusTimer <= 0 && this.playerAlive) {
        this.isoFlowTimer = DUELIST_CONSTANTS.iso.doubleTapFlowSec;
        audioEngine.playUiClick(true);
      }
    }
    if (this.isoFlowTimer > 0) {
      this.isoFlowTimer = Math.max(0, this.isoFlowTimer - dt);
    }
    for (let i = this.isoEnergyOrbs.length - 1; i >= 0; i--) {
      const orb = this.isoEnergyOrbs[i];
      orb.life -= dt;
      orb.mesh.rotation.y += dt * 3.5;
      orb.mesh.rotation.x += dt * 2.0;
      if (orb.life <= 0) {
        this.disposeObj(orb.mesh);
        this.isoEnergyOrbs.splice(i, 1);
      }
    }

    // 8. Waylay Lightspeed 2nd Dash & Convergent Paths Speed Boost
    if (this.waylaySecondDashPending) {
      this.waylaySecondDashPending.delay -= dt;
      if (this.waylaySecondDashPending.delay <= 0) {
        const pending = this.waylaySecondDashPending;
        this.waylaySecondDashPending = null;
        if (this.playerAlive) {
          const lookDir = this.getPlayerLookDir();
          const horiz = new THREE.Vector3(lookDir.x, 0, lookDir.z);
          if (horiz.lengthSq() > 0.01) horiz.normalize();
          else horiz.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
          this.dashVel.copy(horiz).multiplyScalar(pending.speed);
          this.dashTimer = pending.duration;
          this.dashSpeedEffect = 1.0;
          audioEngine.playAbility('dash');
        }
      }
    }
    if (this.waylaySpeedBoostTimer > 0) {
      this.waylaySpeedBoostTimer = Math.max(0, this.waylaySpeedBoostTimer - dt);
    }

    // 9. Hush Flow midair hover/leap, Standby Orbs (Q/E 8s), Telekinesis Target Label
    if (this.hushFlowHover) {
      this.hushFlowHover.timer -= dt;
      if (this.hushFlowHover.timer <= 0) {
        const anchor = this.hushFlowHover.anchorPos.clone();
        this.hushFlowHover = null;
        if (this.playerAlive) {
          this.launchHushFlowToward(anchor);
        }
      }
    }
    if (this.hushFlowLeapTimer > 0) {
      this.hushFlowLeapTimer = Math.max(0, this.hushFlowLeapTimer - dt);
    }
    const fwdFlat = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    const rightFlat = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    for (const slot of ['Q', 'E'] as const) {
      const st = this.hushStandbyOrbs[slot];
      if (!st) continue;
      st.timer -= dt;
      const side = slot === 'Q' ? -0.68 : 0.68;
      st.mesh.position.set(
        this.playerPos.x + fwdFlat.x * 0.85 + rightFlat.x * side,
        this.playerPos.y + this.eyeHeight - 0.12 + Math.sin(st.timer * 5.0) * 0.06,
        this.playerPos.z + fwdFlat.z * 0.85 + rightFlat.z * side
      );
      st.mesh.rotation.y += dt * 4.0;
      if (st.timer <= 0) {
        this.disposeObj(st.mesh);
        delete this.hushStandbyOrbs[slot];
      }
    }

    // Hush Telekinesis HUD target label (dropped Spike or Dropped Weapon <= 37m with LoS)
    this.hushTelekinesisTargetLabel = null;
    if (this.playerAgent === 'hush' && this.playerAlive && this.hushTelekinesisCd <= 0 && this.phase !== 'buy') {
      if (
        this.mode === 'tactical' &&
        this.playerTeam === 'attackers' &&
        this.spikeState === 'dropped' &&
        this.playerPos.distanceTo(this.spikePos) <= DUELIST_CONSTANTS.hush.telekinesisMaxRange &&
        this.hasLineOfSight(this.playerPos, this.spikePos)
      ) {
        this.hushTelekinesisTargetLabel = 'スパイク回収 [F]';
      } else if (this.droppedWeapons.length > 0) {
        const look = this.getPlayerLookDir();
        for (const dw of this.droppedWeapons) {
          if (this.playerPos.distanceTo(dw.pos) > DUELIST_CONSTANTS.hush.telekinesisMaxRange) continue;
          const toW = dw.pos.clone().sub(this.playerPos).normalize();
          if (toW.dot(look) > 0.94 && this.hasLineOfSight(this.playerPos, dw.pos)) {
            this.hushTelekinesisTargetLabel = `${WEAPONS[dw.weaponId].name} 回収 [F]`;
            break;
          }
        }
      }
    }

    // 10. Delayed Explosions (Neon Q 1.1s stun, Raze E 0.8s sub-clusters, Waylay C/X Hinder, Yoru C 0.5s flash)
    for (let i = this.delayedExplosions.length - 1; i >= 0; i--) {
      const ex = this.delayedExplosions[i];
      ex.timer -= dt;
      if (ex.ringMesh) {
        const mat = ex.ringMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.35 + Math.abs(Math.sin(ex.timer * 14)) * 0.4;
      }
      if (ex.timer <= 0) {
        if (ex.ringMesh) this.disposeObj(ex.ringMesh);
        if (ex.kind === 'neon_stun') {
          const rad = DUELIST_CONSTANTS.neon.relayBoltRadius;
          const stunSec = DUELIST_CONSTANTS.neon.relayBoltStunSec;
          this.spawnImpact(ex.pos, ex.spec.color, 1.5);
          audioEngine.playAbility('shock');
          // Wall-piercing 0-damage concuss
          this.actors.forEach((b) => {
            if (b.alive && b.team !== ex.ownerTeam && Math.hypot(b.pos.x - ex.pos.x, b.pos.z - ex.pos.z) <= rad) {
              b.stunTimer = Math.max(b.stunTimer ?? 0, stunSec);
            }
          });
          if (
            this.playerAlive &&
            this.playerTeam !== ex.ownerTeam &&
            this.playerAbilityImmuneTimer <= 0 &&
            Math.hypot(this.playerPos.x - ex.pos.x, this.playerPos.z - ex.pos.z) <= rad
          ) {
            this.playerStunTimer = Math.max(this.playerStunTimer, stunSec);
          }
        } else if (ex.kind === 'raze_sub') {
          this.detonateShock(
            ex.pos,
            ex.ownerTeam,
            ex.ownerName,
            DUELIST_CONSTANTS.raze.paintShellsSubDmg,
            3.2,
            ex.spec.color
          );
          audioEngine.playAbility('shock');
        } else if (ex.kind === 'waylay_saturate') {
          const rad = DUELIST_CONSTANTS.waylay.saturateRadius;
          const hinderSec = DUELIST_CONSTANTS.waylay.saturateHinderSec;
          this.spawnImpact(ex.pos, ex.spec.color, 1.5);
          audioEngine.playAbility('recon');
          this.actors.forEach((b) => {
            if (b.alive && b.team !== ex.ownerTeam && Math.hypot(b.pos.x - ex.pos.x, b.pos.z - ex.pos.z) <= rad) {
              b.hinderTimer = Math.max(b.hinderTimer ?? 0, hinderSec);
            }
          });
          if (
            this.playerAlive &&
            this.playerTeam !== ex.ownerTeam &&
            this.playerAbilityImmuneTimer <= 0 &&
            Math.hypot(this.playerPos.x - ex.pos.x, this.playerPos.z - ex.pos.z) <= rad
          ) {
            this.playerHinderTimer = Math.max(this.playerHinderTimer, hinderSec);
          }
        } else if (ex.kind === 'waylay_x') {
          const dir = ex.dir ?? new THREE.Vector3(0, 0, -1);
          const halfW = DUELIST_CONSTANTS.waylay.convergentWidth * 0.5;
          const len = DUELIST_CONSTANTS.waylay.convergentLength;
          const hinderSec = DUELIST_CONSTANTS.waylay.convergentHinderSec;
          const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
          this.spawnImpact(ex.pos.clone().addScaledVector(dir, 8), ex.spec.color, 2.2);
          audioEngine.playAbility('shock');
          this.actors.forEach((b) => {
            if (!b.alive || b.team === ex.ownerTeam) return;
            const rel = b.pos.clone().sub(ex.pos);
            const along = rel.x * dir.x + rel.z * dir.z;
            const lateral = Math.abs(rel.x * right.x + rel.z * right.z);
            if (along >= 0 && along <= len && lateral <= halfW) {
              b.hinderTimer = Math.max(b.hinderTimer ?? 0, hinderSec);
            }
          });
          if (this.playerAlive && this.playerTeam !== ex.ownerTeam && this.playerAbilityImmuneTimer <= 0) {
            const rel = this.playerPos.clone().sub(ex.pos);
            const along = rel.x * dir.x + rel.z * dir.z;
            const lateral = Math.abs(rel.x * right.x + rel.z * right.z);
            if (along >= 0 && along <= len && lateral <= halfW) {
              this.playerHinderTimer = Math.max(this.playerHinderTimer, hinderSec);
            }
          }
        } else if (ex.kind === 'yoru_decoy_flash') {
          this.detonateFlash(
            ex.pos.clone().setY(ex.pos.y + 1.3),
            0x3b82f6,
            DUELIST_CONSTANTS.yoru.fakeoutBlindSec,
            undefined,
            'yoru'
          );
        }
        this.delayedExplosions.splice(i, 1);
      }
    }
  }

  // =========================================================================
  // Patch 13.11 Initiator Controls, Drones, Beacons & Tactical Maps
  // =========================================================================

  private triggerInitiatorAbility(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ) {
    // 1. Toggle / exit active Controlled Drone POV by re-pressing its ability key
    if (this.controlledDrone && this.controlledDrone.kind === def.id) {
      this.exitControlledDrone(false);
      this.emitHud();
      return;
    }
    if (this.controlledDrone) {
      audioEngine.playUiClick(false);
      return;
    }

    // 2. Skye E (Guiding Light): re-pressing E while hawk is in flight detonates green flash immediately!
    if (def.id === 'skye_e') {
      const activeHawkIdx = this.projectiles.findIndex((p) => p.isSkyeHawk && p.ownerIsLocal);
      if (activeHawkIdx >= 0) {
        this.detonateSkyeHawk(activeHawkIdx);
        this.emitHud();
        return;
      }
    }

    // 3. Fade Q (Seize) & E (Haunt): re-pressing Q/E while orb is in flight drops it straight down!
    if (def.id === 'fade_q') {
      const seizeOrb = this.projectiles.find((p) => p.isFadeSeize && p.ownerIsLocal && !p.droppedStraight);
      if (seizeOrb) {
        seizeOrb.droppedStraight = true;
        seizeOrb.vel.set(0, -28.0, 0);
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
    }
    if (def.id === 'fade_e') {
      const hauntOrb = this.projectiles.find((p) => p.isFadeHaunt && p.ownerIsLocal && !p.droppedStraight);
      if (hauntOrb) {
        hauntOrb.droppedStraight = true;
        hauntOrb.vel.set(0, -28.0, 0);
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
    }

    // 4. Toggle off currently armed ability or Tejo map if pressing the same key again
    if (this.armedAbility && this.armedAbility.key === key) {
      this.armedAbility = null;
      this.initiatorChargeState = null;
      this.skyeRegrowthActive = false;
      this.tejoMapState = null;
      this.emitHud();
      return;
    }

    // 5. Skye C (Regrowth) allows re-equipping as long as pool > 0 even after initial charge was spent
    const skyeCanResumeHeal =
      def.id === 'skye_c' && this.skyeRegrowthPool > 0 && (state.charges > 0 || this.skyeRegrowthPool < INITIATOR_CONSTANTS.skye.regrowthMaxPool);

    if (!skyeCanResumeHeal && !infiniteAbil) {
      if (state.cooldownRemaining > 0) {
        audioEngine.playUiClick(false);
        return;
      }
      if (key === 'X') {
        if (state.charges <= 0 && this.ultPoints < this.ultMaxPoints) {
          audioEngine.playUiClick(false);
          return;
        }
      } else if (state.charges <= 0) {
        audioEngine.playUiClick(false);
        return;
      }
    }

    const ctrl = getInitiatorControlConfig(def.id);
    this.isScoped = false;
    this.isAds = false;
    this.scopeZoomLevel = 1;
    this.updateCameraFov();
    this.initiatorChargeState = null;
    this.skyeRegrowthActive = false;
    this.tejoMapState = null;

    // 6. KAY/O X (NULL/cmd): Instant activation!
    if (def.id === 'kayo_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      this.kayoCommandTimer = INITIATOR_CONSTANTS.kayo.nullCmdDurationSec;
      this.kayoPulseAccum = 0.05; // immediate first pulse
      this.healFlash = 0.5;
      this.spawnImpact(this.playerPos.clone().setY(1.2), 0x38bdf8);
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // 7. Sova X (Hunter's Fury): Equip 6s window with 3 wall-piercing shots
    if (def.id === 'sova_x') {
      if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) return;
      this.armedAbility = null;
      this.sovaFuryTimer = INITIATOR_CONSTANTS.sova.furyWindowSec;
      this.sovaFuryShotsLeft = INITIATOR_CONSTANTS.sova.furyMaxShots;
      this.sovaFuryShotCd = 0;
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // 8. Tejo E (Guided Salvo) & Tejo X (Armageddon): Open AR Target / Tactical Map Overlay
    if (def.id === 'tejo_e' || def.id === 'tejo_x') {
      const isSalvo = def.id === 'tejo_e';
      const rangeM = isSalvo
        ? INITIATOR_CONSTANTS.tejo.salvoMapRange
        : INITIATOR_CONSTANTS.tejo.armageddonMapRange;
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      this.armedAbility = {
        key,
        abilityId: def.id,
        nameJa: def.nameJa,
        hintJa: ctrl?.hintJa ?? '',
      };
      const activeBounds = this.getActiveMapBounds();
      this.tejoMapState = {
        mode: isSalvo ? 'salvo' : 'armageddon',
        key,
        rangeMeters: rangeM,
        cursorX: THREE.MathUtils.clamp(this.playerPos.x + fwdX * 14, activeBounds.minX + 1.5, activeBounds.maxX - 1.5),
        cursorZ: THREE.MathUtils.clamp(this.playerPos.z + fwdZ * 14, activeBounds.minZ + 1.5, activeBounds.maxZ - 1.5),
        targets: [],
        maxTargets: isSalvo
          ? Math.min(INITIATOR_CONSTANTS.tejo.salvoMaxTargets, infiniteAbil ? 2 : Math.max(1, state.charges))
          : 2,
        startPoint: null,
      };
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 9. All other Initiator abilities arm cleanly (equip -> LMB/RMB)
    if (def.id === 'sova_q' || def.id === 'sova_e') {
      this.sovaBoltBounces = 0;
    }
    this.armedAbility = {
      key,
      abilityId: def.id,
      nameJa: def.nameJa,
      hintJa: ctrl?.hintJa ?? '左クリックで発動',
    };
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private handleArmedInitiatorFire(button: 'primary' | 'secondary') {
    if (!this.armedAbility || !this.playerAlive) return;
    const { key, abilityId } = this.armedAbility;
    const def = AGENTS[this.playerAgent].abilities.find((a) => a.key === key);
    const state = this.abilities.find((a) => a.key === key);
    if (!def || !state) {
      this.armedAbility = null;
      return;
    }
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);

    // Sova Q / E: RMB cycles bounce count (0 -> 1 -> 2 -> 0); LMB starts hold-to-charge
    if (abilityId === 'sova_q' || abilityId === 'sova_e') {
      if (button === 'secondary') {
        this.sovaBoltBounces = ((this.sovaBoltBounces + 1) % 3) as 0 | 1 | 2;
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      this.initiatorChargeState = {
        abilityId,
        key,
        ratio: 0,
        maxChargeSec: INITIATOR_CONSTANTS.sova.boltChargeSec,
        labelJa: abilityId === 'sova_q' ? 'ショックボルト飛距離' : 'リコンボルト飛距離',
      };
      this.emitHud();
      return;
    }

    // Breach E (Fault Line): LMB starts hold-to-charge straight distance
    if (abilityId === 'breach_e') {
      if (button === 'secondary') return;
      this.initiatorChargeState = {
        abilityId: 'breach_e',
        key,
        ratio: 0,
        maxChargeSec: INITIATOR_CONSTANTS.breach.faultLineChargeSec,
        labelJa: 'フォールトライン飛距離',
      };
      this.emitHud();
      return;
    }

    // Skye C (Regrowth): LMB hold channels heal to visible allies (up to 100 HP pool)
    if (abilityId === 'skye_c') {
      if (button === 'secondary') return;
      if (this.skyeRegrowthPool <= 0) {
        this.armedAbility = null;
        audioEngine.playUiClick(false);
        this.emitHud();
        return;
      }
      if (state.charges > 0 && this.skyeRegrowthPool >= INITIATOR_CONSTANTS.skye.regrowthMaxPool) {
        if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) {
          this.armedAbility = null;
          this.emitHud();
          return;
        }
      }
      this.skyeRegrowthActive = true;
      audioEngine.playAbility('heal');
      this.emitHud();
      return;
    }

    // Primary-only Initiator abilities ignore RMB
    const primaryOnly = new Set([
      'sova_c',
      'breach_c',
      'breach_q',
      'breach_x',
      'skye_q',
      'skye_e',
      'skye_x',
      'kayo_e',
      'fade_c',
      'fade_q',
      'fade_e',
      'fade_x',
      'gekko_e',
      'gekko_x',
      'tejo_c',
    ]);
    if (button === 'secondary' && primaryOnly.has(abilityId)) return;

    // Wall-target validation for Breach C (Aftershock) & Breach Q (Flashpoint) BEFORE consuming charge
    const lookDir = this.getPlayerLookDir();
    const eyeOrigin = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);

    let breachExitPoint: THREE.Vector3 | null = null;
    if (abilityId === 'breach_c' || abilityId === 'breach_q') {
      const maxRange =
        abilityId === 'breach_c'
          ? INITIATOR_CONSTANTS.breach.aftershockMaxWallRange
          : INITIATOR_CONSTANTS.breach.flashpointMaxWallRange;
      let hitPt: THREE.Vector3 | null = null;
      if (this.driveArena) {
        const hit = this.driveArena.physics.raycast(eyeOrigin, lookDir, maxRange);
        if (hit) hitPt = hit.point.clone();
      } else {
        _raycaster.set(eyeOrigin, lookDir);
        _raycaster.far = maxRange;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length > 0) hitPt = hits[0].point.clone();
      }
      if (!hitPt) {
        // Fallback: allow aiming close to wall/floor surface
        audioEngine.playUiClick(false);
        this.initiatorIntelAlert = { textJa: '壁や床に照準を合わせてください', timer: 1.5 };
        this.emitHud();
        return;
      }
      // Project through the wall to emerge cleanly on the opposite side (step along lookDir up to 6m)
      breachExitPoint = hitPt.clone().addScaledVector(lookDir, 1.8);
      for (let step = 0.8; step <= 6.5; step += 0.45) {
        const probe = hitPt.clone().addScaledVector(lookDir, step);
        if (!this.isPointInsideWall(probe)) {
          breachExitPoint = probe;
          break;
        }
      }
    }

    // Consume charge now
    if (!this.consumeAbilityCharge(key, def, state, infiniteAbil)) {
      this.armedAbility = null;
      this.emitHud();
      return;
    }

    const spec = getAbilitySpec(def.id, def.effect);
    this.armedAbility = null;
    this.matchAbilityUsage[key] = (this.matchAbilityUsage[key] || 0) + 1;

    // --- Controlled Drone / Creature POV launches ---
    if (abilityId === 'sova_c' || abilityId === 'skye_q' || abilityId === 'gekko_x' || abilityId === 'tejo_c') {
      this.spawnControlledDrone(abilityId);
      this.emitHud();
      return;
    }

    // --- Breach C: Aftershock (wall-piercing 2.2s charge -> 3 sequential blasts, 60 dmg each to EVERYONE) ---
    if (abilityId === 'breach_c' && breachExitPoint) {
      this.spawnInitiatorBeacon({
        kind: 'breach_aftershock',
        pos: breachExitPoint,
        dir: lookDir.clone(),
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: INITIATOR_CONSTANTS.breach.aftershockChargeSec,
        pulseTimer: 0,
        pulsesLeft: INITIATOR_CONSTANTS.breach.aftershockBursts,
        activeTimer: 4.5,
        radius: INITIATOR_CONSTANTS.breach.aftershockRadius,
        damage: INITIATOR_CONSTANTS.breach.aftershockDamage,
        color: 0xf97316,
        casterAgentId: 'breach',
      });
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // --- Breach Q: Flashpoint (wall-piercing 0.5s fuse -> 2.25s ORANGE flash to EVERYONE) ---
    if (abilityId === 'breach_q' && breachExitPoint) {
      this.spawnInitiatorBeacon({
        kind: 'breach_flashpoint',
        pos: breachExitPoint,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: INITIATOR_CONSTANTS.breach.flashpointFuseSec,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: 1.0,
        radius: 2.0,
        damage: 0,
        color: 0xf97316,
        casterAgentId: 'breach',
      });
      audioEngine.playAbility('flash');
      this.emitHud();
      return;
    }

    // --- Breach X: Rolling Thunder (18m wide wall-piercing cascading seismic waves -> 4s stun + knockup) ---
    if (abilityId === 'breach_x') {
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.spawnInitiatorBeacon({
        kind: 'breach_rolling',
        pos: this.playerPos.clone(),
        dir: horizDir,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: 0.25,
        pulseTimer: 0,
        pulsesLeft: INITIATOR_CONSTANTS.breach.rollingThunderWaves,
        activeTimer: 3.0,
        radius: INITIATOR_CONSTANTS.breach.rollingThunderWidth * 0.5,
        damage: 0,
        range: INITIATOR_CONSTANTS.breach.rollingThunderLength,
        width: INITIATOR_CONSTANTS.breach.rollingThunderWidth,
        color: 0xea580c,
        casterAgentId: 'breach',
      });
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // --- Skye E: Guiding Light (steerable green hawk while LMB held; stops on wall; E recast flashes!) ---
    if (abilityId === 'skye_e') {
      this.spawnProjectile(
        'flash',
        this.playerPos,
        lookDir,
        INITIATOR_CONSTANTS.skye.guidingLightSpeed,
        this.playerTeam,
        'YOU',
        spec,
        0,
        true,
        'E',
        'skye'
      );
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'skye_e';
        proj.isSkyeHawk = true;
        proj.holdKeyToGuide = 'fire';
        proj.gravity = 0;
        proj.life = INITIATOR_CONSTANTS.skye.guidingLightFlightSec;
        proj.vel.copy(lookDir).multiplyScalar(INITIATOR_CONSTANTS.skye.guidingLightSpeed);
      }
      audioEngine.playAbility('flash');
      this.emitHud();
      return;
    }

    // --- Skye X: Seekers (3 autonomous homing seekers tracking 3 distinct closest enemies, 150HP, 7m nearsight) ---
    if (abilityId === 'skye_x') {
      const enemies = this.actors
        .filter((a) => a.alive && a.team !== this.playerTeam)
        .sort((a, b) => a.pos.distanceTo(this.playerPos) - b.pos.distanceTo(this.playerPos));
      for (let idx = 0; idx < INITIATOR_CONSTANTS.skye.seekersCount; idx++) {
        const angOffset = (idx - 1) * 0.28;
        const d = lookDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angOffset);
        this.spawnSeeker(this.playerPos, d, this.playerTeam, 'YOU', spec, true, undefined, 'skye_x');
        const sk = this.seekers[this.seekers.length - 1];
        if (sk) {
          sk.isSkyeSeeker = true;
          sk.abilityId = 'skye_x';
          sk.life = INITIATOR_CONSTANTS.skye.seekersDurationSec;
          sk.hp = INITIATOR_CONSTANTS.skye.seekersHp;
          sk.maxHp = INITIATOR_CONSTANTS.skye.seekersHp;
          sk.assignedTargetId = enemies[idx % Math.max(1, enemies.length)]?.id ?? null;
          const depId = `dep_skye_seeker_${Date.now()}_${idx}`;
          sk.deployableId = depId;
          sk.mesh.traverse((o) => {
            o.userData.deployableId = depId;
          });
        }
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- KAY/O C: FRAG/ment (LMB overhand / RMB underhand, bounces off walls, 4 bursts over 4s, center 60dmg) ---
    if (abilityId === 'kayo_c') {
      const underhand = button === 'secondary';
      const spd = underhand ? 12.5 : 23.0;
      const throwDir = lookDir.clone();
      throwDir.y = underhand ? Math.max(0.06, throwDir.y * 0.5 + 0.08) : throwDir.y + 0.14;
      throwDir.normalize();
      this.spawnProjectile('molotov', this.playerPos, throwDir, spd, this.playerTeam, 'YOU', spec, 16, true, 'C', 'kayo');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'kayo_c';
        proj.isKayoFrag = true;
        proj.bouncesLeft = 2;
        proj.life = 4.0;
      }
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // --- KAY/O Q: FLASH/drive (LMB overhand 1.6s/2.25s blind; RMB underhand 1.0s/1.5s blind; bounce clamps to 0.8s) ---
    if (abilityId === 'kayo_q') {
      const underhand = button === 'secondary';
      const spd = underhand ? 13.5 : 25.0;
      const throwDir = lookDir.clone();
      throwDir.y = underhand ? Math.max(0.08, throwDir.y * 0.55 + 0.1) : throwDir.y + 0.12;
      throwDir.normalize();
      const flashSpec: AbilitySpec = {
        ...spec,
        applyBlind: underhand
          ? INITIATOR_CONSTANTS.kayo.flashSecondaryBlindSec
          : INITIATOR_CONSTANTS.kayo.flashPrimaryBlindSec,
      };
      this.spawnProjectile('flash', this.playerPos, throwDir, spd, this.playerTeam, 'YOU', flashSpec, 14, true, 'Q', 'kayo');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'kayo_q';
        proj.isKayoFlash = true;
        proj.bouncesLeft = 2;
        proj.postBounceFuseSec = INITIATOR_CONSTANTS.kayo.flashBounceFuseSec;
        proj.life = underhand
          ? INITIATOR_CONSTANTS.kayo.flashSecondaryFuseSec
          : INITIATOR_CONSTANTS.kayo.flashPrimaryFuseSec;
      }
      audioEngine.playAbility('flash');
      this.emitHud();
      return;
    }

    // --- KAY/O E: ZERO/point (knife sticks to wall/floor/ceiling -> 1s warmup -> 15m wall-piercing 8s suppress + count) ---
    if (abilityId === 'kayo_e') {
      this.spawnProjectile('suppress', this.playerPos, lookDir, 32.0, this.playerTeam, 'YOU', spec, 10.5, true, 'E', 'kayo');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'kayo_e';
        proj.isKayoKnife = true;
        proj.bouncesLeft = 0;
        proj.life = 4.0;
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- Fade C: Prowler (LMB tap straight / LMB hold mouse steer; locks onto enemies or 12s Fade trails -> 2.75s nearsight) ---
    if (abilityId === 'fade_c') {
      this.spawnSeeker(this.playerPos, lookDir, this.playerTeam, 'YOU', spec, true, undefined, 'fade_c');
      const sk = this.seekers[this.seekers.length - 1];
      if (sk) {
        sk.isFadeProwler = true;
        sk.holdFireToSteer = true;
        sk.abilityId = 'fade_c';
        sk.life = INITIATOR_CONSTANTS.fade.prowlerDurationSec;
        sk.hp = INITIATOR_CONSTANTS.fade.prowlerHp;
        sk.maxHp = INITIATOR_CONSTANTS.fade.prowlerHp;
        const horiz = new THREE.Vector3(lookDir.x, 0, lookDir.z).normalize();
        sk.vel.copy(horiz).multiplyScalar(INITIATOR_CONSTANTS.fade.prowlerSpeed);
        const depId = `dep_fade_prowler_${Date.now()}`;
        sk.deployableId = depId;
        sk.mesh.traverse((o) => {
          o.userData.deployableId = depId;
        });
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- Fade Q (Seize) & Fade E (Haunt): arc throw, re-press Q/E mid-air to drop straight down! ---
    if (abilityId === 'fade_q' || abilityId === 'fade_e') {
      const isSeize = abilityId === 'fade_q';
      const throwDir = lookDir.clone();
      throwDir.y += 0.14;
      throwDir.normalize();
      this.spawnProjectile(
        isSeize ? 'vortex_pull' : 'recon_dart',
        this.playerPos,
        throwDir,
        24.0,
        this.playerTeam,
        'YOU',
        spec,
        15.0,
        true,
        key,
        'fade'
      );
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = abilityId;
        if (isSeize) proj.isFadeSeize = true;
        else proj.isFadeHaunt = true;
        proj.bouncesLeft = 1; // bounces off vertical walls, lands on horizontal floors
        proj.life = 4.0;
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- Fade X: Nightfall (giant 16m wide wall/floor piercing nightmare wave: 12s decay 75 + deafen + trail/recon) ---
    if (abilityId === 'fade_x') {
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.spawnProjectile('wave_blind', this.playerPos, horizDir, 22.0, this.playerTeam, 'YOU', spec, 0, true, 'X', 'fade');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'fade_x';
        proj.isFadeNightfall = true;
        proj.piercesWalls = true;
        proj.gravity = 0;
        proj.vel.copy(horizDir).multiplyScalar(22.0);
        proj.life = INITIATOR_CONSTANTS.fade.nightfallLength / 22.0;
        proj.mesh.scale.set(2.8, 1.5, 1.3);
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- Gekko C: Mosh Pit (LMB overhand / RMB underhand -> 3s ring -> 150dmg lethal blast) ---
    if (abilityId === 'gekko_c') {
      const underhand = button === 'secondary';
      const spd = underhand ? 12.5 : 22.0;
      const throwDir = lookDir.clone();
      throwDir.y = underhand ? Math.max(0.06, throwDir.y * 0.5 + 0.08) : throwDir.y + 0.14;
      throwDir.normalize();
      this.spawnProjectile('molotov', this.playerPos, throwDir, spd, this.playerTeam, 'YOU', spec, 16.0, true, 'C', 'gekko');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'gekko_c';
        proj.isGekkoMosh = true;
        proj.bouncesLeft = 1;
        proj.life = 4.0;
      }
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // --- Gekko Q: Wingman (LMB forward bounce+stun; RMB plant/defuse spike!) ---
    if (abilityId === 'gekko_q') {
      this.spawnSeeker(this.playerPos, lookDir, this.playerTeam, 'YOU', spec, true, 'Q', 'gekko_q');
      const sk = this.seekers[this.seekers.length - 1];
      if (sk) {
        sk.isGekkoWingman = true;
        sk.abilityId = 'gekko_q';
        sk.life = INITIATOR_CONSTANTS.gekko.wingmanDurationSec;
        sk.hp = INITIATOR_CONSTANTS.gekko.wingmanHp;
        sk.maxHp = INITIATOR_CONSTANTS.gekko.wingmanHp;
        sk.stun = INITIATOR_CONSTANTS.gekko.wingmanStunSec;
        sk.radius = INITIATOR_CONSTANTS.gekko.wingmanStunRadius;
        const depId = `dep_gekko_wingman_${Date.now()}`;
        sk.deployableId = depId;
        sk.mesh.traverse((o) => {
          o.userData.deployableId = depId;
        });

        if (button === 'secondary') {
          // RMB: Check if Defender aiming at planted spike (defuse) or Attacker aiming at a site while carrying spike (plant)
          if (
            this.playerTeam === 'defenders' &&
            this.spikeState === 'planted' &&
            this.playerPos.distanceTo(this.spikePos) <= 22.0
          ) {
            sk.wingmanTask = 'defuse';
            sk.wingmanTaskPos = this.spikePos.clone();
            sk.wingmanTaskTimer = 3.5;
            sk.life = 9.0;
            this.initiatorIntelAlert = { textJa: 'ウィングマンがスパイク解除に向かっています', timer: 2.5 };
          } else if (
            this.playerTeam === 'attackers' &&
            this.spikeState === 'carried' &&
            this.spikeCarrierId === 'player'
          ) {
            const targetSite = this.map.sites
              .slice()
              .sort(
                (a, b) =>
                  Math.hypot(a.x - this.playerPos.x, a.z - this.playerPos.z) -
                  Math.hypot(b.x - this.playerPos.x, b.z - this.playerPos.z)
              )[0];
            if (targetSite && Math.hypot(targetSite.x - this.playerPos.x, targetSite.z - this.playerPos.z) <= 26.0) {
              sk.wingmanTask = 'plant';
              sk.wingmanTaskPos = new THREE.Vector3(targetSite.x, this.playerPos.y, targetSite.z);
              sk.wingmanTaskTimer = 3.5;
              sk.life = 9.0;
              this.initiatorIntelAlert = { textJa: `ウィングマンが${targetSite.id}サイトへスパイク設置に向かっています`, timer: 2.5 };
            } else {
              sk.wingmanTask = 'seek';
            }
          } else {
            sk.wingmanTask = 'seek';
          }
        } else {
          sk.wingmanTask = 'seek';
        }
      }
      audioEngine.playAbility('recon');
      this.emitHud();
      return;
    }

    // --- Gekko E: Dizzy (throws diagonally upward -> 0.5s charge -> plasma blind 2s at LoS enemies -> drops 15s orb) ---
    if (abilityId === 'gekko_e') {
      const upDir = lookDir.clone();
      upDir.y = Math.max(0.32, upDir.y + 0.36);
      upDir.normalize();
      this.spawnProjectile('flash', this.playerPos, upDir, 15.5, this.playerTeam, 'YOU', spec, 6.2, true, 'E', 'gekko');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'gekko_e';
        proj.isGekkoDizzy = true;
        proj.dizzyChargeTimer = INITIATOR_CONSTANTS.gekko.dizzyChargeSec;
        proj.dizzyFired = false;
        proj.life = INITIATOR_CONSTANTS.gekko.dizzyFlightSec;
      }
      audioEngine.playAbility('flash');
      this.emitHud();
      return;
    }

    // --- Tejo Q: Special Delivery (LMB sticks immediately; RMB bounces once then sticks -> 0.8s fuse -> 20-35dmg + 2.5s stun) ---
    if (abilityId === 'tejo_q') {
      const bounceOnce = button === 'secondary';
      this.spawnProjectile('shock', this.playerPos, lookDir, 26.0, this.playerTeam, 'YOU', spec, 14.0, true, 'Q', 'tejo');
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = 'tejo_q';
        proj.isTejoDelivery = true;
        proj.stickyInitiator = true;
        proj.bouncesLeft = bounceOnce ? 1 : 0;
        proj.life = 4.5;
      }
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }
  }

  private releaseChargedInitiatorAbility() {
    if (!this.initiatorChargeState || !this.playerAlive) return;
    const ch = this.initiatorChargeState;
    this.initiatorChargeState = null;

    const def = AGENTS[this.playerAgent].abilities.find((a) => a.key === ch.key);
    const state = this.abilities.find((a) => a.key === ch.key);
    if (!def || !state) {
      this.armedAbility = null;
      this.emitHud();
      return;
    }
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);
    if (!this.consumeAbilityCharge(ch.key, def, state, infiniteAbil)) {
      this.armedAbility = null;
      this.emitHud();
      return;
    }

    this.armedAbility = null;
    this.matchAbilityUsage[ch.key] = (this.matchAbilityUsage[ch.key] || 0) + 1;
    const spec = getAbilitySpec(def.id, def.effect);
    const lookDir = this.getPlayerLookDir();

    if (ch.abilityId === 'sova_q' || ch.abilityId === 'sova_e') {
      const spd = computeSovaBoltSpeed(ch.ratio);
      const isRecon = ch.abilityId === 'sova_e';
      this.spawnProjectile(
        isRecon ? 'recon_dart' : 'shock',
        this.playerPos,
        lookDir,
        spd,
        this.playerTeam,
        'YOU',
        spec,
        11.0,
        true,
        ch.key,
        'sova'
      );
      const proj = this.projectiles[this.projectiles.length - 1];
      if (proj) {
        proj.abilityId = ch.abilityId;
        proj.bouncesLeft = this.sovaBoltBounces;
        proj.life = 5.0;
        if (isRecon) proj.isSovaRecon = true;
      }
      audioEngine.playAbility(isRecon ? 'recon' : 'shock');
    } else if (ch.abilityId === 'breach_e') {
      const range = computeBreachFaultLineRange(ch.ratio);
      const horizDir = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
      this.spawnInitiatorBeacon({
        kind: 'breach_faultline',
        pos: this.playerPos.clone(),
        dir: horizDir,
        ownerTeam: this.playerTeam,
        ownerName: 'YOU',
        ownerIsLocal: true,
        warmupTimer: INITIATOR_CONSTANTS.breach.faultLineDelaySec,
        pulseTimer: 0,
        pulsesLeft: 1,
        activeTimer: 1.5,
        radius: INITIATOR_CONSTANTS.breach.faultLineWidth * 0.5,
        damage: 0,
        range,
        width: INITIATOR_CONSTANTS.breach.faultLineWidth,
        color: 0xf97316,
        casterAgentId: 'breach',
      });
      audioEngine.playAbility('shock');
    }
    this.emitHud();
  }

  private fireSovaHuntersFury() {
    if (this.sovaFuryTimer <= 0 || this.sovaFuryShotsLeft <= 0 || this.sovaFuryShotCd > 0) return;
    this.sovaFuryShotsLeft -= 1;
    this.sovaFuryShotCd = INITIATOR_CONSTANTS.sova.furyShotCooldownSec;
    const lookDir = this.getPlayerLookDir();
    const start = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    const range = INITIATOR_CONSTANTS.sova.furyRange;
    const end = start.clone().addScaledVector(lookDir, range);

    // Wide glowing blue wall-piercing energy beam visual
    this.spawnTracer(start, end, 0x38bdf8, { isAbilityBeam: true });
    this.spawnImpact(end, 0x38bdf8);

    // Infinite wall/floor piercing hit check along ray cylinder (radius 1.85m) -> 80 dmg + 4.5s recon
    const beamRad = INITIATOR_CONSTANTS.sova.furyBeamRadius;
    this.actors.forEach((b) => {
      if (!b.alive || b.team === this.playerTeam) return;
      const targetCenter = new THREE.Vector3(b.pos.x, b.pos.y + 1.0, b.pos.z);
      const toT = targetCenter.clone().sub(start);
      const projLen = toT.dot(lookDir);
      if (projLen >= 0 && projLen <= range) {
        const closest = start.clone().addScaledVector(lookDir, projLen);
        if (closest.distanceTo(targetCenter) <= beamRad) {
          this.applyDamageToActor(b, INITIATOR_CONSTANTS.sova.furyDamage, false, 'YOU', this.playerTeam, 'ability');
          b.reconTimer = Math.max(b.reconTimer, INITIATOR_CONSTANTS.sova.furyReconSec);
        }
      }
    });

    // Slight recoil kick
    this.recoilPitchKick = Math.min(0.18, this.recoilPitchKick + 0.065);
    audioEngine.playAbility('shock');
    if (this.sovaFuryShotsLeft <= 0) {
      this.sovaFuryTimer = 0;
    }
    this.emitHud();
  }

  private getActiveMapBounds() {
    return this.driveArena ? this.driveArena.meta.bounds : MAP_BOUNDS;
  }

  private buildDroneWorldAdapter(): DroneWorldAdapter {
    const bounds = this.getActiveMapBounds();
    const isBuyLocked = this.mode === 'tactical' && this.phase === 'buy';
    const spawnOrigin = isBuyLocked
      ? this.playerTeam === 'attackers'
        ? this.map.attackerSpawns[0]
        : this.map.defenderSpawns[0]
      : undefined;
    const drivePhys = this.driveArena?.physics;
    const floorBase = 'floorY' in bounds && typeof bounds.floorY === 'number' ? bounds.floorY : 0;
    return {
      bounds,
      maxCeilingY: this.driveArena ? floorBase + 11.5 : 10.5,
      raycast: (origin, dir, maxDist) => {
        if (drivePhys) {
          const hit = drivePhys.raycast(origin, dir, maxDist);
          if (!hit) return null;
          return {
            point: hit.point.clone(),
            normal: hit.normal ? hit.normal.clone().normalize() : dir.clone().negate(),
            dist: hit.dist,
          };
        }
        _raycaster.set(origin, dir);
        _raycaster.far = maxDist;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length === 0) return null;
        const first = hits[0];
        const normal = first.face
          ? first.face.normal.clone().transformDirection(first.object.matrixWorld).normalize()
          : dir.clone().negate();
        return {
          point: first.point.clone(),
          normal,
          dist: first.distance,
        };
      },
      getSupportHeight: (x, z, referenceY, radius) =>
        this.getSupportHeight(x, z, referenceY, radius),
      moveAndSlide: (pos, dx, dz, radius, capsuleHeight, isGrounded) => {
        this.moveAndSlide(pos, dx, dz, radius, undefined, capsuleHeight, isGrounded);
      },
      isPointInPlayableArea: (x, y, z) => {
        if (drivePhys) {
          return drivePhys.isPointInPlayableArea(x, y, z, false);
        }
        return isPointInPlayableProceduralMap(x, z, this.map.definition);
      },
      constrainToPlayableArea: (pos, prevX, prevZ, radius) => {
        if (drivePhys) {
          return drivePhys.constrainToPlayableArea(pos, prevX, prevZ, radius).clamped;
        }
        if (!isPointInPlayableProceduralMap(pos.x, pos.z, this.map.definition)) {
          if (isPointInPlayableProceduralMap(pos.x, prevZ, this.map.definition)) {
            pos.z = prevZ;
          } else if (isPointInPlayableProceduralMap(prevX, pos.z, this.map.definition)) {
            pos.x = prevX;
          } else {
            pos.x = prevX;
            pos.z = prevZ;
          }
          return true;
        }
        return false;
      },
      buyPhaseOrigin: spawnOrigin,
      buyPhaseMaxRadius: isBuyLocked ? 14.5 : undefined,
    };
  }

  private computeSafeDroneLungeTarget(origin: THREE.Vector3, lookDir: THREE.Vector3, maxDist: number): THREE.Vector3 {
    const horizDir = new THREE.Vector3(lookDir.x, 0, lookDir.z);
    if (horizDir.lengthSq() < 1e-6) horizDir.set(0, 0, -1);
    else horizDir.normalize();
    let dist = maxDist;
    const hit = this.raycastWorld(origin, horizDir, maxDist);
    if (hit) {
      dist = Math.max(0.2, hit.point.distanceTo(origin) - 0.45);
    }
    const target = origin.clone().addScaledVector(horizDir, dist);
    const adapter = this.buildDroneWorldAdapter();
    if (adapter.isPointInPlayableArea && !adapter.isPointInPlayableArea(target.x, target.y, target.z)) {
      adapter.constrainToPlayableArea?.(target, origin.x, origin.z, 0.42);
    }
    target.x = THREE.MathUtils.clamp(target.x, adapter.bounds.minX + 0.8, adapter.bounds.maxX - 0.8);
    target.z = THREE.MathUtils.clamp(target.z, adapter.bounds.minZ + 0.8, adapter.bounds.maxZ - 0.8);
    return target;
  }

  private spawnControlledDrone(kind: 'sova_c' | 'skye_q' | 'gekko_x' | 'tejo_c') {
    if (this.controlledDrone) this.exitControlledDrone(false);
    const ctrl = getInitiatorControlConfig(kind);
    const cfgMap = {
      sova_c: {
        nameJa: 'オウルドローン',
        dur: INITIATOR_CONSTANTS.sova.droneDurationSec,
        hp: INITIATOR_CONSTANTS.sova.droneHp,
        color: 0x38bdf8,
        yOff: 1.5,
      },
      skye_q: {
        nameJa: 'トレイルブレイザー',
        dur: INITIATOR_CONSTANTS.skye.trailblazerDurationSec,
        hp: INITIATOR_CONSTANTS.skye.trailblazerHp,
        color: 0x22c55e,
        yOff: 0.65,
      },
      gekko_x: {
        nameJa: 'スラッシュ',
        dur: INITIATOR_CONSTANTS.gekko.thrashDurationSec,
        hp: INITIATOR_CONSTANTS.gekko.thrashHp,
        color: 0xa3e635,
        yOff: 0.75,
      },
      tejo_c: {
        nameJa: 'ステルスドローン',
        dur: INITIATOR_CONSTANTS.tejo.droneDurationSec,
        hp: INITIATOR_CONSTANTS.tejo.droneHp,
        color: 0xf59e0b,
        yOff: 0.9,
      },
    }[kind];

    const depId = `dep_drone_${kind}_${Date.now()}`;
    const mesh = buildControlledDroneModel(kind, depId);
    const startPos = resolveSafeDroneSpawn(
      this.playerPos,
      this.playerYaw,
      cfgMap.yOff,
      this.buildDroneWorldAdapter()
    );
    mesh.position.copy(startPos);
    mesh.rotation.y = this.playerYaw;
    this.scene.add(mesh);

    this.controlledDrone = {
      kind,
      nameJa: cfgMap.nameJa,
      hintJa: ctrl?.activeHintJa ?? '',
      pos: startPos,
      yaw: this.playerYaw,
      pitch: 0,
      timer: cfgMap.dur,
      hp: cfgMap.hp,
      maxHp: cfgMap.hp,
      actionCd: 0,
      depId,
      mesh,
    };

    // Hide 1P weapon viewmodel while piloting drone POV
    if (this.activeViewModel) {
      this.activeViewModel.group.visible = false;
    }
    audioEngine.playAbility('recon');
  }

  private triggerControlledDroneAction() {
    const dr = this.controlledDrone;
    if (!dr || dr.actionCd > 0) return;
    _euler.set(dr.pitch, dr.yaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();

    if (dr.kind === 'sova_c') {
      // Sova C Owl Drone: LMB fires tracking dart (marks hit enemy through walls for 5s)
      dr.actionCd = INITIATOR_CONSTANTS.sova.droneDartCooldownSec;
      const end = dr.pos.clone().addScaledVector(lookDir, 36.0);
      let hitBot: ActorEntity | null = null;
      let bestDist = 36.0;
      for (const b of this.actors) {
        if (!b.alive || b.team === this.playerTeam) continue;
        const center = new THREE.Vector3(b.pos.x, b.pos.y + 1.0, b.pos.z);
        const toB = center.clone().sub(dr.pos);
        const proj = toB.dot(lookDir);
        if (proj > 0 && proj < bestDist) {
          const perp = dr.pos.clone().addScaledVector(lookDir, proj).distanceTo(center);
          if (perp < 0.85 && this.hasLineOfSight(dr.pos, center)) {
            bestDist = proj;
            hitBot = b;
          }
        }
      }
      this.spawnTracer(dr.pos.clone(), hitBot ? hitBot.pos.clone().setY(hitBot.pos.y + 1.0) : end, 0x38bdf8, { isAbilityBeam: true });
      if (hitBot) {
        hitBot.reconTimer = Math.max(hitBot.reconTimer, INITIATOR_CONSTANTS.sova.droneDartReconSec);
        this.initiatorIntelAlert = { textJa: `ダーツ命中: ${hitBot.name} をマーキング`, timer: 2.5 };
        audioEngine.playUiClick(true);
      } else {
        audioEngine.playAbility('recon');
      }
      this.emitHud();
      return;
    }

    if (dr.kind === 'skye_q') {
      // Skye Q Trailblazer: LMB lunges forward (wall-safe) -> 30 direct dmg + 4s area stun!
      const lungeTarget = this.computeSafeDroneLungeTarget(dr.pos, lookDir, 4.2);
      dr.pos.copy(lungeTarget);
      this.spawnImpact(lungeTarget, 0x22c55e);
      let directDone = false;
      this.actors.forEach((b) => {
        if (!b.alive || b.team === this.playerTeam) return;
        const d = Math.hypot(b.pos.x - lungeTarget.x, b.pos.z - lungeTarget.z);
        if (d <= INITIATOR_CONSTANTS.skye.trailblazerStunRadius) {
          b.stunTimer = Math.max(b.stunTimer ?? 0, INITIATOR_CONSTANTS.skye.trailblazerStunSec);
          if (!directDone && d <= 2.4) {
            directDone = true;
            this.applyDamageToActor(b, INITIATOR_CONSTANTS.skye.trailblazerDirectDmg, false, 'YOU', this.playerTeam, 'ability');
          }
        }
      });
      audioEngine.playAbility('shock');
      this.exitControlledDrone(false);
      this.emitHud();
      return;
    }

    if (dr.kind === 'gekko_x') {
      // Gekko X Thrash: LMB lunges (wall-safe) & explodes -> 6s Detain in 5m radius, drops 15s orb (once per round)
      const lungeTarget = this.computeSafeDroneLungeTarget(dr.pos, lookDir, 4.5);
      dr.pos.copy(lungeTarget);
      this.spawnImpact(lungeTarget, 0xa3e635);
      let detainedCount = 0;
      this.actors.forEach((b) => {
        if (!b.alive) return;
        const d = Math.hypot(b.pos.x - lungeTarget.x, b.pos.z - lungeTarget.z);
        if (d <= INITIATOR_CONSTANTS.gekko.thrashRadius) {
          b.detainTimer = Math.max(b.detainTimer ?? 0, INITIATOR_CONSTANTS.gekko.thrashDetainSec);
          b.stunTimer = Math.max(b.stunTimer ?? 0, INITIATOR_CONSTANTS.gekko.thrashDetainSec);
          if (b.team !== this.playerTeam) detainedCount += 1;
        }
      });
      if (detainedCount > 0) {
        this.initiatorIntelAlert = { textJa: `スラッシュ命中: ${detainedCount}名を6秒拘束`, timer: 2.8 };
      }
      audioEngine.playAbility('shock');
      this.exitControlledDrone(false);
      this.emitHud();
      return;
    }

    if (dr.kind === 'tejo_c') {
      // Tejo C Stealth Drone: LMB emits 16m suppress (8s) + full reveal (6s) pulse!
      this.spawnReconWave(dr.pos.clone(), this.playerTeam, 0xf59e0b, INITIATOR_CONSTANTS.tejo.droneReconSec);
      let hitCount = 0;
      this.actors.forEach((b) => {
        if (!b.alive || b.team === this.playerTeam) return;
        if (b.pos.distanceTo(dr.pos) <= INITIATOR_CONSTANTS.tejo.dronePulseRadius) {
          b.suppressTimer = Math.max(b.suppressTimer ?? 0, INITIATOR_CONSTANTS.tejo.droneSuppressSec);
          b.reconTimer = Math.max(b.reconTimer, INITIATOR_CONSTANTS.tejo.droneReconSec);
          hitCount += 1;
        }
      });
      this.initiatorIntelAlert = {
        textJa: hitCount > 0 ? `ステルスドローン: ${hitCount}名を抑制・位置特定` : 'ステルスドローン: 範囲内に敵なし',
        timer: 3.0,
      };
      audioEngine.playAbility('recon');
      this.exitControlledDrone(false);
      this.emitHud();
    }
  }

  private exitControlledDrone(wasDestroyed: boolean) {
    const dr = this.controlledDrone;
    if (!dr) return;
    // Gekko X Thrash drops 15s recoverable orb once per round on completion (even if expired)
    if (dr.kind === 'gekko_x' && !this.gekkoThrashRecoveredThisRound) {
      this.spawnGekkoRecoveryOrb(dr.pos.clone(), 'X');
    }
    this.disposeObj(dr.mesh);
    this.controlledDrone = null;
    if (wasDestroyed) {
      this.initiatorIntelAlert = { textJa: `${dr.nameJa}が破壊されました`, timer: 2.0 };
    }
    // Restore 1P weapon viewmodel visibility
    if (this.activeViewModel) {
      this.activeViewModel.group.visible = !this.isScoped && this.isViewModelEnabled();
    }
  }

  private handleTejoMapClick(button: 'primary' | 'secondary') {
    const m = this.tejoMapState;
    if (!m) return;
    const def = AGENTS[this.playerAgent].abilities.find((a) => a.key === m.key);
    const state = this.abilities.find((a) => a.key === m.key);
    if (!def || !state) {
      this.tejoMapState = null;
      this.armedAbility = null;
      return;
    }
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);

    if (m.mode === 'salvo') {
      if (button === 'primary') {
        if (m.targets.length < m.maxTargets) {
          m.targets.push({ x: m.cursorX, z: m.cursorZ });
          audioEngine.playUiClick(true);
        }
        this.emitHud();
        return;
      }
      // RMB: Launch Guided Salvo at pinned locations (or current cursor if 0 pinned)
      const chosen = m.targets.length > 0 ? m.targets : [{ x: m.cursorX, z: m.cursorZ }];
      const neededCharges = Math.min(chosen.length, m.maxTargets);
      if (!infiniteAbil) {
        if (state.charges < neededCharges) {
          audioEngine.playUiClick(false);
          return;
        }
        state.charges = Math.max(0, state.charges - neededCharges);
        if (state.charges === 0 && def.cooldown) {
          state.cooldownRemaining = def.cooldown;
        }
      }
      this.matchAbilityUsage[m.key] = (this.matchAbilityUsage[m.key] || 0) + 1;
      for (const pt of chosen.slice(0, neededCharges)) {
        const gy = this.getSupportHeight(pt.x, pt.z, this.playerPos.y + 4, 0.25);
        this.spawnInitiatorBeacon({
          kind: 'tejo_salvo',
          pos: new THREE.Vector3(pt.x, gy + 0.12, pt.z),
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          ownerIsLocal: true,
          warmupTimer: INITIATOR_CONSTANTS.tejo.salvoArrivalSec,
          pulseTimer: 0,
          pulsesLeft: INITIATOR_CONSTANTS.tejo.salvoBurstsPerTarget,
          activeTimer: 4.5,
          radius: INITIATOR_CONSTANTS.tejo.salvoRadius,
          damage: INITIATOR_CONSTANTS.tejo.salvoBurstDamage,
          color: 0xf59e0b,
          casterAgentId: 'tejo',
        });
      }
      this.tejoMapState = null;
      this.armedAbility = null;
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // Mode === 'armageddon' (Tejo X): LMB sets start -> LMB sets end -> fires cascading explosions; RMB cancels start point
    if (button === 'secondary') {
      if (m.startPoint) {
        m.startPoint = null;
        audioEngine.playUiClick(false);
        this.emitHud();
      }
      return;
    }
    if (!m.startPoint) {
      m.startPoint = { x: m.cursorX, z: m.cursorZ };
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }
    // Second LMB confirms end point and fires Armageddon!
    if (!this.consumeAbilityCharge(m.key, def, state, infiniteAbil)) {
      this.tejoMapState = null;
      this.armedAbility = null;
      this.emitHud();
      return;
    }
    this.matchAbilityUsage[m.key] = (this.matchAbilityUsage[m.key] || 0) + 1;
    const startY = this.getSupportHeight(m.startPoint.x, m.startPoint.z, this.playerPos.y + 4, 0.25);
    const endY = this.getSupportHeight(m.cursorX, m.cursorZ, this.playerPos.y + 4, 0.25);
    const startVec = new THREE.Vector3(m.startPoint.x, startY + 0.12, m.startPoint.z);
    const endVec = new THREE.Vector3(m.cursorX, endY + 0.12, m.cursorZ);
    if (startVec.distanceTo(endVec) < 4.0) {
      const fwd = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      endVec.copy(startVec).addScaledVector(fwd, 20.0);
    }
    this.spawnInitiatorBeacon({
      kind: 'tejo_armageddon',
      pos: startVec,
      endPos: endVec,
      ownerTeam: this.playerTeam,
      ownerName: 'YOU',
      ownerIsLocal: true,
      warmupTimer: INITIATOR_CONSTANTS.tejo.armageddonWarnSec,
      pulseTimer: 0,
      pulsesLeft: INITIATOR_CONSTANTS.tejo.armageddonWaves,
      activeTimer: 5.0,
      radius: INITIATOR_CONSTANTS.tejo.armageddonRadius,
      damage: INITIATOR_CONSTANTS.tejo.armageddonDamage,
      color: 0xea580c,
      casterAgentId: 'tejo',
    });
    this.tejoMapState = null;
    this.armedAbility = null;
    audioEngine.playAbility('shock');
    this.emitHud();
  }

  private detonateSkyeHawk(projIdx: number) {
    const p = this.projectiles[projIdx];
    if (!p) return;
    // Count blinded enemies before/after flash to play Skye's signature confirmation audio & HUD banner!
    let hitEnemies = 0;
    this.actors.forEach((b) => {
      if (!b.alive || b.team === p.ownerTeam) return;
      const botEye = new THREE.Vector3(b.pos.x, b.pos.y + (b.crouching ? 1.05 : 1.55), b.pos.z);
      if (botEye.distanceTo(p.pos) < 55 && this.hasPointLineOfSight(botEye, p.pos, true)) {
        hitEnemies += 1;
      }
    });
    this.detonateFlash(p.pos, 0x22c55e, INITIATOR_CONSTANTS.skye.guidingLightBlindSec, undefined, 'skye');
    if (hitEnemies > 0 && p.ownerIsLocal) {
      this.initiatorIntelAlert = { textJa: `フラッシュ命中！(敵 ${hitEnemies}名 視界奪取)`, timer: 2.6 };
      audioEngine.playPingSound(true);
    }
    this.disposeObj(p.mesh);
    this.projectiles.splice(projIdx, 1);
  }

  private spawnInitiatorBeacon(opts: {
    kind:
      | 'sova_recon'
      | 'breach_aftershock'
      | 'breach_flashpoint'
      | 'breach_faultline'
      | 'breach_rolling'
      | 'kayo_frag'
      | 'kayo_knife'
      | 'fade_seize'
      | 'fade_haunt'
      | 'gekko_mosh'
      | 'tejo_delivery'
      | 'tejo_salvo'
      | 'tejo_armageddon';
    pos: THREE.Vector3;
    dir?: THREE.Vector3;
    endPos?: THREE.Vector3;
    ownerTeam: Team;
    ownerName: string;
    ownerIsLocal: boolean;
    warmupTimer: number;
    pulseTimer: number;
    pulsesLeft: number;
    activeTimer: number;
    radius: number;
    damage: number;
    hp?: number;
    maxHp?: number;
    range?: number;
    width?: number;
    color: number;
    casterAgentId?: AgentId;
  }) {
    const isRing =
      opts.kind === 'gekko_mosh' ||
      opts.kind === 'fade_seize' ||
      opts.kind === 'kayo_frag' ||
      opts.kind === 'tejo_salvo' ||
      opts.kind === 'tejo_armageddon' ||
      opts.kind === 'breach_aftershock';
    const id = `init_bcn_${opts.kind}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    let depId: string | undefined;
    if (opts.hp && opts.hp > 0) {
      depId = `dep_${id}`;
    }
    const mesh = buildDeployableModel('controller_beacon', opts.color, opts.color, depId, {
      ringRadius: isRing ? opts.radius : 0,
    });
    mesh.position.copy(opts.pos);
    this.scene.add(mesh);
    this.initiatorBeacons.push({
      id,
      kind: opts.kind,
      pos: opts.pos.clone(),
      dir: opts.dir?.clone(),
      endPos: opts.endPos?.clone(),
      ownerTeam: opts.ownerTeam,
      ownerName: opts.ownerName,
      ownerIsLocal: opts.ownerIsLocal,
      warmupTimer: opts.warmupTimer,
      pulseTimer: opts.pulseTimer,
      pulsesLeft: opts.pulsesLeft,
      activeTimer: opts.activeTimer,
      radius: opts.radius,
      damage: opts.damage,
      hp: opts.hp,
      maxHp: opts.maxHp,
      depId,
      range: opts.range,
      width: opts.width,
      mesh,
      casterAgentId: opts.casterAgentId,
    });
  }

  private isPointInsideWall(p: THREE.Vector3): boolean {
    if (this.driveArena) {
      const hit = this.driveArena.physics.raycast(p, new THREE.Vector3(0, 1, 0), 0.2);
      return Boolean(hit);
    }
    if (!this.map) return false;
    for (const col of this.map.staticColliders) {
      if (
        p.x >= col.minX &&
        p.x <= col.maxX &&
        p.y >= col.minY &&
        p.y <= col.maxY &&
        p.z >= col.minZ &&
        p.z <= col.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private updateInitiatorStates(dt: number) {
    // 1. Intel Alert timer
    if (this.initiatorIntelAlert) {
      this.initiatorIntelAlert.timer -= dt;
      if (this.initiatorIntelAlert.timer <= 0) this.initiatorIntelAlert = null;
    }

    // 2. Fade 12s movement trails decay
    this.fadeTrailTimers.forEach((rem, id) => {
      const next = rem - dt;
      if (next <= 0) this.fadeTrailTimers.delete(id);
      else this.fadeTrailTimers.set(id, next);
    });

    // 3. Initiator charge bar progression (Sova Q/E & Breach E)
    if (this.initiatorChargeState) {
      if (!this.mouseDownLeft || !this.playerAlive) {
        this.releaseChargedInitiatorAbility();
      } else {
        this.initiatorChargeState.ratio = Math.min(
          1,
          this.initiatorChargeState.ratio + dt / this.initiatorChargeState.maxChargeSec
        );
      }
    }

    // 4. Sova X Hunter's Fury timer & shot cooldown
    if (this.sovaFuryTimer > 0) {
      this.sovaFuryTimer = Math.max(0, this.sovaFuryTimer - dt);
      if (this.sovaFuryTimer <= 0) {
        this.sovaFuryShotsLeft = 0;
      }
    }
    if (this.sovaFuryShotCd > 0) {
      this.sovaFuryShotCd = Math.max(0, this.sovaFuryShotCd - dt);
    }

    // 5. Skye C Regrowth channeling (heals visible allies within 16m, NEVER self, up to 100 HP pool)
    if (this.skyeRegrowthActive && this.playerAlive) {
      if (!this.mouseDownLeft || this.skyeRegrowthPool <= 0) {
        this.skyeRegrowthActive = false;
        if (this.skyeRegrowthPool <= 0 && this.armedAbility?.abilityId === 'skye_c') {
          this.armedAbility = null;
        }
      } else {
        const healStep = Math.min(this.skyeRegrowthPool, INITIATOR_CONSTANTS.skye.regrowthHealPerSec * dt);
        let healedAny = false;
        this.actors.forEach((a) => {
          if (
            a.alive &&
            a.team === this.playerTeam &&
            a.hp < a.maxHp &&
            a.pos.distanceTo(this.playerPos) <= INITIATOR_CONSTANTS.skye.regrowthRadius &&
            this.hasLineOfSight(this.playerPos, a.pos)
          ) {
            a.hp = Math.min(a.maxHp, a.hp + healStep);
            healedAny = true;
          }
        });
        if (healedAny) {
          this.skyeRegrowthPool = Math.max(0, this.skyeRegrowthPool - healStep);
        }
        if (this.skyeRegrowthPool <= 0) {
          this.skyeRegrowthActive = false;
          if (this.armedAbility?.abilityId === 'skye_c') this.armedAbility = null;
        }
      }
    }

    // 6. KAY/O X Downed State countdown & ally revive (ally nearby revives in 3s; expires -> die)
    if (this.kayoDownedTimer > 0 && this.playerAlive) {
      this.kayoDownedTimer -= dt;
      const nearbyAlly = this.actors.find(
        (a) => a.alive && a.team === this.playerTeam && a.pos.distanceTo(this.playerPos) <= 3.2
      );
      if (nearbyAlly) {
        this.kayoReviveProgress += dt / INITIATOR_CONSTANTS.kayo.nullCmdReviveHoldSec;
        if (this.kayoReviveProgress >= 1) {
          this.kayoDownedTimer = 0;
          this.kayoReviveProgress = 0;
          this.hp = 100;
          this.healFlash = 1.0;
          this.initiatorIntelAlert = { textJa: `${nearbyAlly.name} がKAY/Oを蘇生！`, timer: 2.5 };
          audioEngine.playAbility('heal');
        }
      } else {
        this.kayoReviveProgress = Math.max(0, this.kayoReviveProgress - dt * 0.5);
      }
      if (this.kayoDownedTimer <= 0 && this.hp > 0) {
        this.kayoDownedTimer = 0;
        const enemyTeam: Team = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
        this.applyDamageToPlayer(999, false, 'ヌル/コマンド', enemyTeam, 'ability');
      }
    }

    // 7. Controlled Drone / Creature timer & action cooldown
    if (this.controlledDrone) {
      const dr = this.controlledDrone;
      dr.timer -= dt;
      if (dr.actionCd > 0) dr.actionCd = Math.max(0, dr.actionCd - dt);
      if (!this.playerAlive || dr.timer <= 0 || dr.hp <= 0) {
        this.exitControlledDrone(dr.hp <= 0);
      }
    }

    // 8. Update Initiator Beacons (Sova Recon, Breach Aftershock/Flash/Fault/Rolling, KAY/O Frag/Knife, Fade Seize/Haunt, Gekko Mosh, Tejo Delivery/Salvo/Armageddon)
    for (let i = this.initiatorBeacons.length - 1; i >= 0; i--) {
      const b = this.initiatorBeacons[i];
      b.mesh.rotation.z += dt * 1.6;
      if (b.warmupTimer > 0) {
        b.warmupTimer -= dt;
        continue;
      }

      if (b.kind === 'sova_recon') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.sova.reconPulseIntervalSec;
          this.spawnReconWave(b.pos, b.ownerTeam, 0x38bdf8, 1.5);
          this.actors.forEach((a) => {
            if (
              a.alive &&
              a.team !== b.ownerTeam &&
              a.pos.distanceTo(b.pos) <= b.radius &&
              this.hasLineOfSight(b.pos, a.pos)
            ) {
              a.reconTimer = Math.max(a.reconTimer, 1.8);
            }
          });
          audioEngine.playAbility('recon');
        }
        if (b.pulsesLeft <= 0 && b.pulseTimer <= 0.2) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'breach_aftershock') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.breach.aftershockBurstIntervalSec;
          this.spawnImpact(b.pos.clone(), 0xf97316);
          audioEngine.playAbility('shock');
          // Damages EVERYONE (allies, enemies, self) inside radius!
          this.actors.forEach((a) => {
            if (a.alive && a.pos.distanceTo(b.pos) <= b.radius) {
              this.applyDamageToActor(a, b.damage, false, b.ownerName, b.ownerTeam, 'ability');
            }
          });
          if (this.playerAlive && this.playerPos.distanceTo(b.pos) <= b.radius) {
            this.applyDamageToPlayer(b.damage, false, b.ownerName, b.ownerTeam, 'ability');
          }
        }
        if (b.pulsesLeft <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'breach_flashpoint') {
        this.detonateFlash(b.pos, 0xf97316, INITIATOR_CONSTANTS.breach.flashpointBlindSec, undefined, 'breach');
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(i, 1);
      } else if (b.kind === 'breach_faultline') {
        const dir = b.dir ?? new THREE.Vector3(0, 0, -1);
        const right = new THREE.Vector3(-dir.z, 0, dir.x);
        const len = b.range ?? 24.0;
        const halfW = (b.width ?? 6.0) * 0.5;
        this.spawnImpact(b.pos.clone().addScaledVector(dir, len * 0.5).setY(0.4), 0xf97316);
        audioEngine.playAbility('shock');
        // Wall-piercing linear seismic stun affects EVERYONE inside corridor
        this.actors.forEach((a) => {
          if (!a.alive) return;
          const rel = a.pos.clone().sub(b.pos);
          const along = rel.x * dir.x + rel.z * dir.z;
          const lat = Math.abs(rel.x * right.x + rel.z * right.z);
          if (along >= 1.2 && along <= len && lat <= halfW) {
            a.stunTimer = Math.max(a.stunTimer ?? 0, INITIATOR_CONSTANTS.breach.faultLineStunSec);
          }
        });
        if (this.playerAlive && this.playerAbilityImmuneTimer <= 0) {
          const rel = this.playerPos.clone().sub(b.pos);
          const along = rel.x * dir.x + rel.z * dir.z;
          const lat = Math.abs(rel.x * right.x + rel.z * right.z);
          if (along >= 1.2 && along <= len && lat <= halfW) {
            this.playerStunTimer = Math.max(this.playerStunTimer, INITIATOR_CONSTANTS.breach.faultLineStunSec);
          }
        }
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(i, 1);
      } else if (b.kind === 'breach_rolling') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          const total = INITIATOR_CONSTANTS.breach.rollingThunderWaves;
          const waveIdx = total - b.pulsesLeft;
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.breach.rollingThunderWaveIntervalSec;
          const dir = b.dir ?? new THREE.Vector3(0, 0, -1);
          const right = new THREE.Vector3(-dir.z, 0, dir.x);
          const segLen = (b.range ?? 36.0) / total;
          const segStart = waveIdx * segLen;
          const segEnd = segStart + segLen + 1.5;
          const halfW = (b.width ?? 18.0) * 0.5;
          const waveCenter = b.pos.clone().addScaledVector(dir, segStart + segLen * 0.5);
          this.spawnImpact(waveCenter.setY(0.5), 0xea580c);
          audioEngine.playAbility('shock');
          this.actors.forEach((a) => {
            if (!a.alive) return;
            const rel = a.pos.clone().sub(b.pos);
            const along = rel.x * dir.x + rel.z * dir.z;
            const lat = Math.abs(rel.x * right.x + rel.z * right.z);
            if (along >= segStart && along <= segEnd && lat <= halfW) {
              a.stunTimer = Math.max(a.stunTimer ?? 0, INITIATOR_CONSTANTS.breach.rollingThunderStunSec);
              a.pos.y = Math.max(a.pos.y, 1.4);
            }
          });
          if (this.playerAlive && !b.ownerIsLocal && this.playerAbilityImmuneTimer <= 0) {
            const rel = this.playerPos.clone().sub(b.pos);
            const along = rel.x * dir.x + rel.z * dir.z;
            const lat = Math.abs(rel.x * right.x + rel.z * right.z);
            if (along >= segStart && along <= segEnd && lat <= halfW) {
              this.playerStunTimer = Math.max(this.playerStunTimer, INITIATOR_CONSTANTS.breach.rollingThunderStunSec);
              this.playerVel.y = Math.max(this.playerVel.y, INITIATOR_CONSTANTS.breach.rollingThunderKnockupVelY);
              this.playerGrounded = false;
            }
          }
        }
        if (b.pulsesLeft <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'kayo_frag') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.kayo.fragmentBurstIntervalSec;
          this.detonateShock(b.pos, b.ownerTeam, b.ownerName, b.damage, b.radius, 0x38bdf8);
          audioEngine.playAbility('shock');
        }
        if (b.pulsesLeft <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'kayo_knife') {
        // Wall-piercing 15m sphere -> 8s suppress + HUD count alert!
        this.spawnReconWave(b.pos, b.ownerTeam, 0x0ea5e9, 2.5);
        let supCount = 0;
        this.actors.forEach((a) => {
          if (a.alive && a.team !== b.ownerTeam && a.pos.distanceTo(b.pos) <= b.radius) {
            a.suppressTimer = Math.max(a.suppressTimer ?? 0, INITIATOR_CONSTANTS.kayo.zeroPointSuppressSec);
            supCount += 1;
          }
        });
        if (b.ownerIsLocal) {
          this.initiatorIntelAlert = {
            textJa: supCount > 0 ? `ゼロ/ポイント: 敵 ${supCount}名を8秒抑制` : 'ゼロ/ポイント: 範囲内に敵なし',
            timer: 3.2,
          };
        }
        audioEngine.playAbility('recon');
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(i, 1);
      } else if (b.kind === 'fade_seize') {
        // 4.5s dark tether zone: tether + decay 75 + deafen
        b.activeTimer -= dt;
        this.actors.forEach((a) => {
          if (!a.alive || a.team === b.ownerTeam) return;
          const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
          if (d <= b.radius) {
            a.deafenTimer = Math.max(a.deafenTimer ?? 0, 1.0);
            if (a.hp > 25) a.hp = Math.max(25, a.hp - Math.round(INITIATOR_CONSTANTS.fade.seizeDecayAmount * dt * 0.6));
            if (d > b.radius * 0.72) {
              const pull = b.pos.clone().sub(a.pos).setY(0).normalize();
              a.pos.addScaledVector(pull, 6.0 * dt);
            }
          }
        });
        if (b.activeTimer <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'fade_haunt') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          b.pulsesLeft -= 1;
          b.pulseTimer = 1.0;
          this.spawnReconWave(b.pos, b.ownerTeam, 0x6366f1, 2.2);
          this.actors.forEach((a) => {
            if (
              a.alive &&
              a.team !== b.ownerTeam &&
              a.pos.distanceTo(b.pos) <= b.radius &&
              this.hasLineOfSight(b.pos, a.pos)
            ) {
              a.reconTimer = Math.max(a.reconTimer, 2.5);
              this.fadeTrailTimers.set(a.id, INITIATOR_CONSTANTS.fade.hauntTrailSec);
            }
          });
          audioEngine.playAbility('recon');
        }
        if (b.pulsesLeft <= 0 && b.pulseTimer <= 0.1) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'gekko_mosh') {
        // Lethal 150dmg blast after 3s warning ring
        this.detonateShock(b.pos, b.ownerTeam, b.ownerName, b.damage, b.radius, 0xa3e635);
        audioEngine.playAbility('shock');
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(i, 1);
      } else if (b.kind === 'tejo_delivery') {
        // 20-35 dmg + 2.5s stun
        this.spawnImpact(b.pos.clone(), 0xf59e0b);
        audioEngine.playAbility('shock');
        this.actors.forEach((a) => {
          if (!a.alive) return;
          const d = a.pos.distanceTo(b.pos);
          const dmg = computeTejoDeliveryDamage(d);
          if (dmg > 0) {
            if (a.team !== b.ownerTeam) {
              this.applyDamageToActor(a, dmg, false, b.ownerName, b.ownerTeam, 'ability');
            }
            a.stunTimer = Math.max(a.stunTimer ?? 0, INITIATOR_CONSTANTS.tejo.deliveryStunSec);
          }
        });
        this.disposeObj(b.mesh);
        this.initiatorBeacons.splice(i, 1);
      } else if (b.kind === 'tejo_salvo') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.tejo.salvoBurstIntervalSec;
          // Drop missile tracer from sky
          this.spawnTracer(b.pos.clone().add(new THREE.Vector3(0, 26, 0)), b.pos.clone(), 0xf59e0b, { isAbilityBeam: true });
          this.detonateShock(b.pos, b.ownerTeam, b.ownerName, b.damage, b.radius, 0xf59e0b);
          audioEngine.playAbility('shock');
        }
        if (b.pulsesLeft <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      } else if (b.kind === 'tejo_armageddon') {
        b.pulseTimer -= dt;
        if (b.pulseTimer <= 0 && b.pulsesLeft > 0) {
          const total = INITIATOR_CONSTANTS.tejo.armageddonWaves;
          const idx = total - b.pulsesLeft;
          b.pulsesLeft -= 1;
          b.pulseTimer = INITIATOR_CONSTANTS.tejo.armageddonWaveIntervalSec;
          const t = total > 1 ? idx / (total - 1) : 0;
          const blastPos = b.pos.clone().lerp(b.endPos ?? b.pos, t);
          this.spawnTracer(blastPos.clone().add(new THREE.Vector3(0, 28, 0)), blastPos.clone(), 0xea580c, { isAbilityBeam: true });
          this.detonateShock(blastPos, b.ownerTeam, b.ownerName, b.damage, b.radius, 0xea580c);
          audioEngine.playAbility('shock');
        }
        if (b.pulsesLeft <= 0) {
          this.disposeObj(b.mesh);
          this.initiatorBeacons.splice(i, 1);
        }
      }
    }
  }

  private updateControllerStates(dt: number) {
    if (this.isoDuelTimer > 0) {
      this.isoDuelTimer = Math.max(0, this.isoDuelTimer - dt);
      const duelBot = this.isoDuelTargetBotId
        ? this.actors.find((b) => b.id === this.isoDuelTargetBotId)
        : null;
      const timedOut = this.isoDuelTimer <= 0;
      if (timedOut || !this.playerAlive || !duelBot || !duelBot.alive) {
        this.endIsoKillContractDuel(timedOut);
      }
    }

    if (this.controllerIntelAlert) {
      this.controllerIntelAlert.timer -= dt;
      if (this.controllerIntelAlert.timer <= 0) {
        this.controllerIntelAlert = null;
      }
    }

    if (this.brimstoneStimTimer > 0) {
      this.brimstoneStimTimer = Math.max(0, this.brimstoneStimTimer - dt);
    }
    if (this.clovePickMeUpWindowTimer > 0) {
      this.clovePickMeUpWindowTimer = Math.max(0, this.clovePickMeUpWindowTimer - dt);
    }
    if (this.cloveOverhealTimer > 0) {
      this.cloveOverhealTimer = Math.max(0, this.cloveOverhealTimer - dt);
      if (this.cloveOverhealTimer <= 0 && this.hp > 100) {
        this.hp = 100;
      }
    }
    if (this.cloveDeadUltGraceTimer > 0 && !this.playerAlive) {
      this.cloveDeadUltGraceTimer = Math.max(0, this.cloveDeadUltGraceTimer - dt);
    }
    if (this.cloveGhostTimer > 0) {
      this.cloveGhostTimer = Math.max(0, this.cloveGhostTimer - dt);
    }
    if (this.playerBassQuakeSlowTimer > 0) {
      this.playerBassQuakeSlowTimer = Math.max(0, this.playerBassQuakeSlowTimer - dt);
    }

    // 1. Omen C Shroud Step 1.0s teleport cast
    if (this.omenShroudCastTimer > 0 && this.omenShroudTargetPos) {
      this.omenShroudCastTimer -= dt;
      if (this.omenShroudCastTimer <= 0) {
        this.omenShroudCastTimer = 0;
        if (this.playerAlive) {
          this.playerPos.copy(this.omenShroudTargetPos);
          this.playerVel.set(0, 0, 0);
          this.spawnImpact(this.playerPos.clone().setY(this.playerPos.y + 1.0), 0x818cf8);
          audioEngine.playAbility('dash');
        }
        this.omenShroudTargetPos = null;
      }
    }

    // 2. Omen X From the Shadows 4.0s Shade Form channel
    if (this.omenShadowState) {
      this.omenShadowState.timer -= dt;
      this.omenShadowState.mesh.rotation.y += dt * 2.2;
      if (!this.playerAlive) {
        this.cancelOmenShadowTeleport(true);
      } else if (this.omenShadowState.timer <= 0) {
        const st = this.omenShadowState;
        this.omenShadowState = null;
        this.disposeObj(st.mesh);
        const depIdx = this.deployables.findIndex((d) => d.id === st.depId);
        if (depIdx >= 0) this.deployables.splice(depIdx, 1);
        this.playerPos.copy(st.targetPos);
        this.spawnImpact(this.playerPos.clone().setY(this.playerPos.y + 1.1), 0x6366f1);
        audioEngine.playAbility('dash');
      }
    }

    // 3. Omen E / Harbor E 3D smoke placement distance stepping (hold LMB for far, hold RMB for near)
    if (this.smoke3dPlacementState && this.playerAlive) {
      const st = this.smoke3dPlacementState;
      st.distance = stepSmokePlacementDistance(
        st.distance,
        this.mouseDownLeft,
        this.mouseDownRight,
        st.minDistance,
        st.maxDistance,
        dt
      );
      this.update3dSmokeMarkerPosition();
    }

    // 4. Ground marker preview for Omen C (Shroud Step) and Viper X (Viper's Pit)
    const wantsGroundMarker =
      this.playerAlive &&
      (this.armedAbility?.abilityId === 'omen_c' || this.armedAbility?.abilityId === 'viper_x');
    if (wantsGroundMarker) {
      const range =
        this.armedAbility?.abilityId === 'omen_c' ? CONTROLLER_CONSTANTS.omen.shroudRange : 9.0;
      const mPos = this.computeControllerGroundMarkerPos(range);
      if (!this.controllerMarkerMesh) {
        this.controllerMarkerMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.72, 24),
          new THREE.MeshBasicMaterial({
            color: this.armedAbility?.abilityId === 'omen_c' ? 0x818cf8 : 0x22c55e,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          })
        );
        this.controllerMarkerMesh.rotation.x = -Math.PI / 2;
        this.scene.add(this.controllerMarkerMesh);
      }
      this.controllerMarkerMesh.position.set(mPos.x, mPos.y + 0.09, mPos.z);
    } else if (this.controllerMarkerMesh) {
      this.disposeObj(this.controllerMarkerMesh);
      this.controllerMarkerMesh = null;
    }

    // 5. Viper shared toxin fuel (15s solo drain, 10s dual drain, 5/s regen when both off) & Decay application
    if (this.playerAgent === 'viper') {
      const orbActive = Boolean(this.viperOrbState?.active);
      const wallActive = Boolean(this.viperWallState?.active);
      this.viperFuel = stepViperFuel(this.viperFuel, orbActive, wallActive, dt);

      if (this.viperFuel <= 0) {
        if (this.viperOrbState?.active) {
          this.viperOrbState.active = false;
          if (this.viperOrbState.smokeId) {
            const sm = this.smokes.find((s) => s.id === this.viperOrbState?.smokeId);
            if (sm) sm.life = Math.min(sm.life, 0.25);
            this.viperOrbState.smokeId = null;
          }
        }
        if (this.viperWallState?.active) {
          this.viperWallState.active = false;
          this.setViperWallActiveMeshes(false);
        }
      }

      // Keep Poison Cloud smoke alive while orbActive & apply Decay to enemies inside
      if (this.viperOrbState?.active) {
        const sm = this.viperOrbState.smokeId
          ? this.smokes.find((s) => s.id === this.viperOrbState?.smokeId)
          : null;
        if (sm) {
          sm.life = Math.max(sm.life, 1.5);
        }
        this.actors.forEach((a) => {
          if (
            a.alive &&
            a.team !== this.playerTeam &&
            a.pos.distanceTo(this.viperOrbState!.pos) <= CONTROLLER_CONSTANTS.viper.orbRadius
          ) {
            if (a.hp > 1) a.hp = Math.max(1, a.hp - CONTROLLER_CONSTANTS.viper.decayPerSec * dt);
          }
        });
      }

      // Apply Decay to enemies touching active Toxic Screen wall
      if (this.viperWallState?.active) {
        const fwd = new THREE.Vector3(-Math.sin(this.viperWallState.yaw), 0, -Math.cos(this.viperWallState.yaw));
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        this.actors.forEach((a) => {
          if (!a.alive || a.team === this.playerTeam) return;
          const rel = a.pos.clone().sub(this.viperWallState!.origin);
          const along = rel.x * fwd.x + rel.z * fwd.z;
          const lat = Math.abs(rel.x * right.x + rel.z * right.z);
          if (along >= 0 && along <= CONTROLLER_CONSTANTS.viper.screenLength && lat <= 1.2) {
            if (a.hp > 1) a.hp = Math.max(1, a.hp - CONTROLLER_CONSTANTS.viper.decayPerSec * dt);
          }
        });
      }

      // Viper's Pit (X): infinite duration while Viper stays inside; 15s grace timer outside
      if (this.viperPitState) {
        const pit = this.viperPitState;
        const distToPit = Math.hypot(this.playerPos.x - pit.center.x, this.playerPos.z - pit.center.z);
        if (this.playerAlive && distToPit <= CONTROLLER_CONSTANTS.viper.pitRadius) {
          pit.outTimer = CONTROLLER_CONSTANTS.viper.pitOutGraceSec;
        } else {
          pit.outTimer -= dt;
        }
        for (const sid of pit.smokeIds) {
          const sm = this.smokes.find((s) => s.id === sid);
          if (sm) sm.life = Math.max(sm.life, 2.0);
        }
        this.actors.forEach((a) => {
          if (
            a.alive &&
            a.team !== this.playerTeam &&
            Math.hypot(a.pos.x - pit.center.x, a.pos.z - pit.center.z) <= CONTROLLER_CONSTANTS.viper.pitRadius
          ) {
            a.nearsightTimer = Math.max(a.nearsightTimer ?? 0, 1.0);
            if (a.hp > 1) a.hp = Math.max(1, a.hp - CONTROLLER_CONSTANTS.viper.decayPerSec * dt);
          }
        });
        if (pit.outTimer <= 0) {
          for (const sid of pit.smokeIds) {
            const sm = this.smokes.find((s) => s.id === sid);
            if (sm) sm.life = Math.min(sm.life, 0.35);
          }
          this.disposeObj(pit.ringMesh);
          this.viperPitState = null;
        }
      }
    }

    // 6. Astra placed Stars arming countdown (1.4s after placement)
    for (const star of this.astraPlacedStars) {
      star.mesh.rotation.y += dt * 2.4;
      if (star.armTimer > 0) {
        star.armTimer = Math.max(0, star.armTimer - dt);
      }
    }

    // 7. Update Controller Beacons (Brimstone Stim/Smoke/Orbital, Astra Gravity/Nova/Divide, Harbor Storm/Reckoning, Miks Pulse/BassQuake)
    for (let i = this.controllerBeacons.length - 1; i >= 0; i--) {
      const cb = this.controllerBeacons[i];
      cb.mesh.rotation.y += dt * 1.4;
      if (cb.warmupTimer > 0) {
        cb.warmupTimer -= dt;
        continue;
      }

      if (cb.kind === 'brimstone_stim') {
        cb.activeTimer -= dt;
        if (
          this.playerAlive &&
          this.playerTeam === cb.ownerTeam &&
          Math.hypot(this.playerPos.x - cb.pos.x, this.playerPos.z - cb.pos.z) <= cb.radius
        ) {
          this.brimstoneStimTimer = Math.max(this.brimstoneStimTimer, 0.5);
        }
        if (cb.activeTimer <= 0) {
          this.disposeObj(cb.mesh);
          this.controllerBeacons.splice(i, 1);
        }
      } else if (cb.kind === 'brimstone_smoke_drop') {
        // 1.0s delay completed -> deploy 19.25s dense dark-gray opaque smoke
        this.spawnSmokeSphere(
          cb.pos.clone().setY(cb.pos.y + 1.4),
          cb.radius,
          CONTROLLER_CONSTANTS.brimstone.skySmokeDurationSec,
          0x475569,
          0x1e293b
        );
        audioEngine.playAbility('smoke');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      } else if (cb.kind === 'brimstone_orbital') {
        // 2.0s warning completed -> spawn giant sky laser & 3.5s 120 DPS orbital pool
        this.spawnDotPool(
          cb.pos,
          cb.radius,
          cb.activeTimer,
          cb.damage,
          cb.ownerTeam,
          cb.ownerName,
          0xf97316,
          true,
          undefined,
          cb.ownerIsLocal
        );
        audioEngine.playAbility('shock');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      } else if (cb.kind === 'astra_gravity') {
        // Pull all players inward for 2.75s, then burst applying 5s Vulnerable (2x)
        cb.activeTimer -= dt;
        this.actors.forEach((a) => {
          if (!a.alive) return;
          const d = Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z);
          if (d <= cb.radius && d > 0.35) {
            const pull = cb.pos.clone().sub(a.pos).setY(0).normalize();
            this.moveAndSlide(a.pos, pull.x * 4.2 * dt, pull.z * 4.2 * dt, PLAYER_RADIUS);
          }
        });
        if (cb.activeTimer <= 0) {
          this.spawnImpact(cb.pos.clone().setY(cb.pos.y + 0.5), 0xa855f7, 1.5);
          this.actors.forEach((a) => {
            if (a.alive && Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius) {
              a.vulnerableTimer = Math.max(a.vulnerableTimer ?? 0, CONTROLLER_CONSTANTS.astra.gravityVulnerableSec);
            }
          });
          if (
            this.playerAlive &&
            this.playerAbilityImmuneTimer <= 0 &&
            Math.hypot(this.playerPos.x - cb.pos.x, this.playerPos.z - cb.pos.z) <= cb.radius
          ) {
            this.playerVulnerableTimer = Math.max(
              this.playerVulnerableTimer,
              CONTROLLER_CONSTANTS.astra.gravityVulnerableSec
            );
          }
          audioEngine.playAbility('shock');
          this.disposeObj(cb.mesh);
          this.controllerBeacons.splice(i, 1);
        }
      } else if (cb.kind === 'astra_nova') {
        // 1.25s charge completed -> 2.5s stun in 5.0m radius
        this.spawnImpact(cb.pos.clone().setY(cb.pos.y + 0.5), 0xc084fc, 1.5);
        this.actors.forEach((a) => {
          if (a.alive && Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius) {
            a.stunTimer = Math.max(a.stunTimer ?? 0, CONTROLLER_CONSTANTS.astra.novaStunSec);
          }
        });
        if (
          this.playerAlive &&
          this.playerAbilityImmuneTimer <= 0 &&
          Math.hypot(this.playerPos.x - cb.pos.x, this.playerPos.z - cb.pos.z) <= cb.radius
        ) {
          this.playerStunTimer = Math.max(this.playerStunTimer, CONTROLLER_CONSTANTS.astra.novaStunSec);
        }
        audioEngine.playAbility('shock');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      } else if (cb.kind === 'astra_divide') {
        // 1.5s warmup completed -> spawn map-wide 21s purple bulletproof & sound-muffling Cosmic Divide wall
        const dir = cb.dir ?? new THREE.Vector3(0, 0, -1);
        const wallYaw = Math.atan2(-dir.x, -dir.z);
        const len = CONTROLLER_CONSTANTS.astra.divideLength;
        const h = CONTROLLER_CONSTANTS.astra.divideHeight;
        const mesh = buildAbilityWallModel('astra_divide', len, h, 0.45, 0x7e22ce, 0xa855f7);
        mesh.position.set(cb.pos.x, cb.pos.y + h * 0.5, cb.pos.z);
        mesh.rotation.y = wallYaw + Math.PI / 2;
        this.scene.add(mesh);
        this.curtainWalls.push({
          mesh,
          pos: mesh.position.clone(),
          normalX: Math.cos(wallYaw),
          normalZ: -Math.sin(wallYaw),
          halfLen: len * 0.5,
          life: CONTROLLER_CONSTANTS.astra.divideDurationSec,
          dps: 0,
          ownerTeam: cb.ownerTeam,
          ownerName: cb.ownerName,
          velX: 0,
          velZ: 0,
          tickAccum: 0,
          blocksBullets: true,
          ownerIsLocal: cb.ownerIsLocal,
        });
        audioEngine.playAbility('wall');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      } else if (cb.kind === 'harbor_storm') {
        // 0.6s whirlpool burst (no LoS needed) -> nearsight + 2.0s slow
        this.spawnImpact(cb.pos.clone().setY(cb.pos.y + 0.5), 0x06b6d4, 1.45);
        this.spawnSlowField(
          cb.pos,
          cb.radius,
          CONTROLLER_CONSTANTS.harbor.stormSurgeSlowSec,
          0.45,
          0x06b6d4,
          cb.ownerTeam
        );
        this.actors.forEach((a) => {
          if (a.alive && a.team !== cb.ownerTeam && Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius) {
            a.nearsightTimer = Math.max(
              a.nearsightTimer ?? 0,
              CONTROLLER_CONSTANTS.harbor.stormSurgeNearsightSec
            );
          }
        });
        audioEngine.playAbility('shock');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      } else if (cb.kind === 'harbor_reckoning') {
        // Advancing torrential water wave (stops when X is pressed again!)
        cb.activeTimer -= dt;
        if (!cb.stopped && cb.dir) {
          cb.pos.addScaledVector(cb.dir, CONTROLLER_CONSTANTS.harbor.reckoningSpeed * dt);
          const gy = this.getSupportHeight(cb.pos.x, cb.pos.z, cb.pos.y + 2.0, 0.3);
          cb.pos.y = Math.max(0, gy) + 0.15;
          cb.mesh.position.copy(cb.pos);
        }
        this.actors.forEach((a) => {
          if (
            a.alive &&
            a.team !== cb.ownerTeam &&
            Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius
          ) {
            a.nearsightTimer = Math.max(
              a.nearsightTimer ?? 0,
              CONTROLLER_CONSTANTS.harbor.reckoningNearsightSec
            );
            if (!cb.hitActorIds?.has(a.id)) {
              cb.hitActorIds?.add(a.id);
              this.spawnSlowField(
                a.pos.clone(),
                3.2,
                CONTROLLER_CONSTANTS.harbor.reckoningSlowSec,
                0.45,
                0x06b6d4,
                cb.ownerTeam
              );
            }
          }
        });
        if (cb.activeTimer <= 0) {
          this.disposeObj(cb.mesh);
          this.controllerBeacons.splice(i, 1);
        }
      } else if (cb.kind === 'miks_pulse') {
        // 3 pulses (Orange Stun vs Green Heal: 20HP instant on pulse 1 + 12HP tick on pulses 2-3)
        cb.pulseTimer -= dt;
        if (cb.pulseTimer <= 0 && cb.pulsesLeft > 0) {
          const isFirstPulse = cb.pulsesLeft === CONTROLLER_CONSTANTS.miks.pulseMaxPulses;
          cb.pulsesLeft -= 1;
          cb.pulseTimer = CONTROLLER_CONSTANTS.miks.pulseIntervalSec;
          const isHeal = cb.pulseMode === 'heal';
          this.spawnImpact(cb.pos.clone().setY(cb.pos.y + 0.5), isHeal ? 0x22c55e : 0xf97316, 1.35);
          if (isHeal) {
            const healAmt = isFirstPulse
              ? CONTROLLER_CONSTANTS.miks.pulseHealInstant
              : CONTROLLER_CONSTANTS.miks.pulseHealTick;
            if (
              this.playerAlive &&
              this.playerTeam === cb.ownerTeam &&
              Math.hypot(this.playerPos.x - cb.pos.x, this.playerPos.z - cb.pos.z) <= cb.radius
            ) {
              this.hp = Math.min(100, this.hp + healAmt);
              this.healFlash = 0.45;
            }
            this.actors.forEach((a) => {
              if (
                a.alive &&
                a.team === cb.ownerTeam &&
                Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius
              ) {
                a.hp = Math.min(a.maxHp, a.hp + healAmt);
              }
            });
            audioEngine.playAbility('heal');
          } else {
            // Orange Stun mode: stuns all players inside radius
            this.actors.forEach((a) => {
              if (a.alive && Math.hypot(a.pos.x - cb.pos.x, a.pos.z - cb.pos.z) <= cb.radius) {
                a.stunTimer = Math.max(a.stunTimer ?? 0, CONTROLLER_CONSTANTS.miks.pulseStunSec);
              }
            });
            if (
              this.playerAlive &&
              this.playerAbilityImmuneTimer <= 0 &&
              Math.hypot(this.playerPos.x - cb.pos.x, this.playerPos.z - cb.pos.z) <= cb.radius
            ) {
              this.playerStunTimer = Math.max(this.playerStunTimer, CONTROLLER_CONSTANTS.miks.pulseStunSec);
            }
            audioEngine.playAbility('shock');
          }
        }
        if (cb.pulsesLeft <= 0) {
          this.disposeObj(cb.mesh);
          this.controllerBeacons.splice(i, 1);
        }
      } else if (cb.kind === 'miks_bassquake') {
        // Wall-piercing 90° fan acoustic shockwave: knockback + deafen + slow (NO firing accuracy or vision penalty!)
        const dir = cb.dir ?? new THREE.Vector3(0, 0, -1);
        const cosHalf = Math.cos(CONTROLLER_CONSTANTS.miks.bassQuakeConeHalfAngleRad);
        this.spawnImpact(cb.pos.clone().addScaledVector(dir, 6.0).setY(cb.pos.y + 0.9), 0xa855f7, 1.85);
        this.actors.forEach((a) => {
          if (!a.alive || a.team === cb.ownerTeam) return;
          const toA = a.pos.clone().sub(cb.pos).setY(0);
          const dist = toA.length();
          if (dist > 0.2 && dist <= cb.radius) {
            const norm = toA.clone().divideScalar(dist);
            if (norm.dot(dir) >= cosHalf) {
              this.moveAndSlide(
                a.pos,
                norm.x * CONTROLLER_CONSTANTS.miks.bassQuakeKnockback * 0.45,
                norm.z * CONTROLLER_CONSTANTS.miks.bassQuakeKnockback * 0.45,
                PLAYER_RADIUS
              );
              a.deafenTimer = Math.max(a.deafenTimer ?? 0, CONTROLLER_CONSTANTS.miks.bassQuakeDeafenSec);
              this.spawnSlowField(
                a.pos.clone(),
                3.0,
                CONTROLLER_CONSTANTS.miks.bassQuakeSlowSec,
                0.5,
                0xa855f7,
                cb.ownerTeam
              );
            }
          }
        });
        audioEngine.playAbility('shock');
        this.disposeObj(cb.mesh);
        this.controllerBeacons.splice(i, 1);
      }
    }
  }

  // ============================================================================
  // Patch 13.11 Sentinel Exact Activation, Deployables, Custom Weapons & Effects
  // ============================================================================
  private disposeSageWallPreview() {
    if (this.sageWallPreviewMesh) {
      this.disposeObj(this.sageWallPreviewMesh);
      this.sageWallPreviewMesh = null;
    }
  }

  private raycastWorld(
    eye: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number
  ): { dist: number; point: THREE.Vector3 } | null {
    if (this.driveArena) {
      const hit = this.driveArena.physics.raycast(eye, dir, maxRange);
      if (hit) {
        return { dist: hit.dist, point: eye.clone().addScaledVector(dir, hit.dist) };
      }
      return null;
    }
    _raycaster.set(eye, dir);
    _raycaster.far = maxRange;
    const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
    if (hits.length > 0) {
      return { dist: hits[0].distance, point: hits[0].point.clone() };
    }
    return null;
  }

  private forEachEnemyActor(cb: (actorId: string, a: any) => void) {
    for (const a of this.actors) {
      if (a.team !== this.playerTeam) {
        cb(a.id, a);
      }
    }
  }

  private revealEnemiesNear(center: THREE.Vector3, radius: number, durationSec: number) {
    for (const a of this.actors) {
      if (a.alive && a.team !== this.playerTeam && a.pos.distanceTo(center) <= radius) {
        a.reconTimer = Math.max(a.reconTimer ?? 0, durationSec);
      }
    }
  }

  private applyAbilityDamageToEnemy(actor: any, dmg: number, isHeadshot: boolean) {
    this.applyDamageToActor(actor, dmg, isHeadshot, 'YOU', this.playerTeam, 'ability');
  }

  private exitCypherSpycam() {
    if (this.cypherSpycamState) {
      this.cypherSpycamState.viewing = false;
      this.emitHud();
    }
  }

  private fireCypherSpycamDart() {
    if (!this.cypherSpycamState || !this.cypherSpycamState.viewing) return;
    if (this.cypherSpycamState.dartCd > 0) {
      audioEngine.playUiClick(false);
      return;
    }
    this.cypherSpycamState.dartCd = SENTINEL_CONSTANTS.cypher.spycamDartCooldownSec;
    const camPos = this.cypherSpycamState.pos.clone();
    _euler.set(this.cypherSpycamState.pitch, this.cypherSpycamState.yaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
    const hitEnd = camPos.clone().addScaledVector(dir, 32);
    this.spawnTracer(camPos, hitEnd, 0x38bdf8);
    audioEngine.playAbility('recon');

    // Check if dart hits an enemy within line of sight & narrow cone
    let bestEnemyId: string | null = null;
    let bestDot = 0.965;
    this.forEachEnemyActor((actorId, a) => {
      if (!a.alive) return;
      const targetCenter = a.pos.clone().setY(a.pos.y + 1.0);
      const dist = camPos.distanceTo(targetCenter);
      if (dist > 34) return;
      const toTarget = targetCenter.clone().sub(camPos).normalize();
      const dot = toTarget.dot(dir);
      if (dot > bestDot && this.hasLineOfSight(camPos, targetCenter)) {
        bestDot = dot;
        bestEnemyId = actorId;
      }
    });
    if (bestEnemyId) {
      const existing = this.cypherTaggedEnemies.find((t) => t.actorId === bestEnemyId);
      if (!existing) {
        this.cypherTaggedEnemies.push({ actorId: bestEnemyId, pingTimer: 0.1 });
      }
      this.revealEnemiesNear(camPos, 40, 2.2);
    }
    this.emitHud();
  }

  private fireChamberCustomWeapon() {
    if (!this.chamberWeaponEquipped || !this.playerAlive || this.chamberFireCooldown > 0) return;

    if (this.chamberWeaponEquipped === 'headhunter') {
      const state = this.abilities.find((a) => a.key === 'Q');
      const infiniteAbil =
        this.mode === 'practice'
          ? this.practiceController.getConfig().infiniteAbilities !== false
          : Boolean(this.customMatchConfig?.infiniteAbilities);
      if (!state || (state.charges <= 0 && !infiniteAbil)) {
        audioEngine.playUiClick(false);
        this.chamberWeaponEquipped = null;
        this.emitHud();
        return;
      }
      if (!infiniteAbil) {
        state.charges = Math.max(0, state.charges - 1);
      }
      this.chamberFireCooldown = 0.25;
      this.fireRayWeaponCustom({
        headDmg: SENTINEL_CONSTANTS.chamber.headhunterHeadDamage,
        bodyDmg: SENTINEL_CONSTANTS.chamber.headhunterBodyDamage,
        legDmg: SENTINEL_CONSTANTS.chamber.headhunterLegDamage,
        tracerColor: 0xfacc15,
        spawnSlowOnKill: false,
      });
      audioEngine.playGunshot('sheriff');
      if (!infiniteAbil && state.charges <= 0) {
        this.chamberWeaponEquipped = null;
      }
      this.emitHud();
      return;
    }

    if (this.chamberWeaponEquipped === 'tour_de_force') {
      if (this.chamberTourDeForceBullets <= 0) {
        this.chamberWeaponEquipped = null;
        this.isScoped = false;
        this.scopeZoomLevel = 1;
        this.updateCameraFov();
        this.emitHud();
        return;
      }
      this.chamberTourDeForceBullets = Math.max(0, this.chamberTourDeForceBullets - 1);
      this.chamberFireCooldown = 1.15;
      this.fireRayWeaponCustom({
        headDmg: SENTINEL_CONSTANTS.chamber.tourDeForceDamage,
        bodyDmg: SENTINEL_CONSTANTS.chamber.tourDeForceDamage,
        legDmg: SENTINEL_CONSTANTS.chamber.tourDeForceDamage,
        tracerColor: 0xf59e0b,
        spawnSlowOnKill: true,
      });
      audioEngine.playGunshot('operator');
      if (this.chamberTourDeForceBullets <= 0) {
        this.chamberWeaponEquipped = null;
        this.isScoped = false;
        this.scopeZoomLevel = 1;
        this.updateCameraFov();
      }
      this.emitHud();
    }
  }

  private fireRayWeaponCustom(opts: {
    headDmg: number;
    bodyDmg: number;
    legDmg: number;
    tracerColor: number;
    spawnSlowOnKill: boolean;
  }) {
    const eye = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
    const wallHit = this.raycastWorld(eye, dir, 120);
    const maxDist = wallHit ? wallHit.dist : 120;

    let bestHit: {
      actorId: string;
      actor: any;
      dist: number;
      zone: 'head' | 'body' | 'legs';
      point: THREE.Vector3;
    } | null = null;

    this.forEachEnemyActor((actorId, a) => {
      if (!a.alive) return;
      const toActor = a.pos.clone().sub(eye);
      const proj = toActor.dot(dir);
      if (proj < 0.3 || proj > maxDist) return;
      const rayPt = eye.clone().addScaledVector(dir, proj);
      const horizDist = Math.hypot(rayPt.x - a.pos.x, rayPt.z - a.pos.z);
      const relY = rayPt.y - a.pos.y;
      if (relY < -0.1 || relY > 1.85) return;
      const hitRadius = relY >= 1.32 ? 0.25 : 0.42;
      if (horizDist <= hitRadius) {
        const zone: 'head' | 'body' | 'legs' =
          relY >= 1.32 ? 'head' : relY >= 0.65 ? 'body' : 'legs';
        if (!bestHit || proj < bestHit.dist) {
          bestHit = { actorId, actor: a, dist: proj, zone, point: rayPt };
        }
      }
    });

    const hitRes = bestHit as {
      actorId: string;
      actor: any;
      dist: number;
      zone: 'head' | 'body' | 'legs';
      point: THREE.Vector3;
    } | null;
    const endPoint = hitRes ? hitRes.point : eye.clone().addScaledVector(dir, maxDist);
    this.spawnTracer(eye.clone().addScaledVector(dir, 0.35), endPoint, opts.tracerColor);
    this.vmKickPitchVel += 0.22;
    this.vmKickZVel += 0.14;

    if (bestHit) {
      const h = bestHit as {
        actorId: string;
        actor: any;
        dist: number;
        zone: 'head' | 'body' | 'legs';
        point: THREE.Vector3;
      };
      const dmg =
        h.zone === 'head' ? opts.headDmg : h.zone === 'body' ? opts.bodyDmg : opts.legDmg;
      const wasAlive = h.actor.alive;
      const killPos = h.actor.pos.clone();
      this.applyAbilityDamageToEnemy(h.actor, dmg, h.zone === 'head');
      if (wasAlive && !h.actor.alive && opts.spawnSlowOnKill) {
        this.spawnSlowField(
          killPos,
          SENTINEL_CONSTANTS.chamber.tourDeForceSlowRadius,
          SENTINEL_CONSTANTS.chamber.tourDeForceSlowDurationSec,
          0.45,
          0xf59e0b,
          this.playerTeam
        );
      }
    }
  }

  private triggerSentinelAbility(
    key: AbilityKey,
    def: (typeof AGENTS)[AgentId]['abilities'][number],
    state: AbilityChargeState,
    infiniteAbil: boolean
  ) {
    // 0. If currently viewing Cypher Spycam -> pressing E exits camera view cleanly
    if (def.id === 'cypher_e' && this.cypherSpycamState?.viewing) {
      this.exitCypherSpycam();
      audioEngine.playUiClick(true);
      return;
    }

    // 1. Cypher E Spycam already placed -> pressing E enters Spycam POV!
    if (def.id === 'cypher_e' && this.cypherSpycamState && !this.cypherSpycamState.viewing) {
      this.armedAbility = null;
      this.cypherSpycamState.viewing = true;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 2. Killjoy Q Alarmbot recall (re-press Q to recall with 20s CD)
    if (def.id === 'killjoy_q' && this.killjoyAlarmbotState) {
      this.disposeObj(this.killjoyAlarmbotState.mesh);
      this.killjoyAlarmbotState = null;
      state.cooldownRemaining = SENTINEL_CONSTANTS.killjoy.alarmbotRecallCooldownSec;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 3. Killjoy E Turret recall (re-press E to recall with 20s CD)
    if (def.id === 'killjoy_e' && this.killjoyTurretState) {
      this.disposeObj(this.killjoyTurretState.mesh);
      this.killjoyTurretState = null;
      state.cooldownRemaining = SENTINEL_CONSTANTS.killjoy.turretRecallCooldownSec;
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 4. Chamber C Trademark recall (re-press C to recall)
    if (def.id === 'chamber_c' && this.chamberTrademarkState) {
      this.disposeObj(this.chamberTrademarkState.mesh);
      this.chamberTrademarkState = null;
      state.charges = Math.min(def.maxCharges, state.charges + 1);
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 5. Chamber E Rendezvous -> if anchor placed and player is inside 13m radius, instant teleport!
    if (def.id === 'chamber_e' && this.chamberRendezvousAnchor) {
      const dist = Math.hypot(
        this.playerPos.x - this.chamberRendezvousAnchor.pos.x,
        this.playerPos.z - this.chamberRendezvousAnchor.pos.z
      );
      if (dist <= SENTINEL_CONSTANTS.chamber.rendezvousRadiusMeters) {
        const dest = this.chamberRendezvousAnchor.pos.clone();
        this.spawnTracer(
          this.playerPos.clone().setY(1.0),
          dest.clone().setY(1.0),
          0xfacc15
        );
        this.playerPos.set(dest.x, dest.y, dest.z);
        this.disposeObj(this.chamberRendezvousAnchor.mesh);
        this.chamberRendezvousAnchor = null;
        state.cooldownRemaining = SENTINEL_CONSTANTS.chamber.rendezvousRecallCooldownSec;
        state.charges = 0;
        audioEngine.playAbility('dash');
        this.emitHud();
        return;
      }
    }

    // 6. Chamber Q Headhunter toggle custom weapon
    if (def.id === 'chamber_q') {
      if (this.chamberWeaponEquipped === 'headhunter') {
        this.chamberWeaponEquipped = null;
        this.isAds = false;
        this.updateCameraFov();
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      if (state.charges <= 0 && !infiniteAbil) {
        audioEngine.playUiClick(false);
        return;
      }
      this.armedAbility = null;
      this.chamberWeaponEquipped = 'headhunter';
      this.isScoped = false;
      this.isAds = false;
      this.updateCameraFov();
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // 7. Chamber X Tour De Force custom 5-shot sniper
    if (def.id === 'chamber_x') {
      if (this.chamberWeaponEquipped === 'tour_de_force') {
        this.chamberWeaponEquipped = null;
        this.isScoped = false;
        this.scopeZoomLevel = 1;
        this.updateCameraFov();
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      if (this.chamberTourDeForceBullets > 0) {
        this.armedAbility = null;
        this.chamberWeaponEquipped = 'tour_de_force';
        audioEngine.playUiClick(true);
        this.emitHud();
        return;
      }
      if (this.ultPoints < this.ultMaxPoints && !infiniteAbil) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!infiniteAbil) {
        this.ultPoints = 0;
      }
      this.armedAbility = null;
      this.chamberTourDeForceBullets = SENTINEL_CONSTANTS.chamber.tourDeForceBullets;
      this.chamberWeaponEquipped = 'tour_de_force';
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // 8. Vyse C Razorvine -> if an unactivated razorvine is on ground and player is not arming, C recast activates it remotely!
    if (def.id === 'vyse_c' && !this.armedAbility) {
      const inactiveVine = this.sentinelRemoteDeployables.find(
        (d) => d.kind === 'vyse_razorvine' && !d.active
      );
      if (inactiveVine) {
        this.activateSentinelRemoteDeployable(inactiveVine);
        this.emitHud();
        return;
      }
    }

    // 9. Vyse E Arc Rose -> if Arc Rose is placed on wall, pressing E triggers flash through walls!
    if (def.id === 'vyse_e' && this.vyseArcRoseState) {
      if (
        this.vyseArcRoseState.rearmCd <= 0 &&
        this.vyseArcRoseState.flashingTimer <= 0
      ) {
        this.vyseArcRoseState.flashingTimer = SENTINEL_CONSTANTS.vyse.arcRoseWindupSec;
        audioEngine.playUiClick(true);
        this.emitHud();
      } else {
        audioEngine.playUiClick(false);
      }
      return;
    }

    // 10. Veto C Crosscut -> if looking at a placed vortex within 30m (even through walls), pressing C teleports immediately!
    if (def.id === 'veto_c' && this.vetoCrosscutVortices.length > 0) {
      const tpVortex = this.findLookedAtVetoVortex();
      if (tpVortex && tpVortex.armTimer <= 0) {
        this.teleportToVetoVortex(tpVortex);
        return;
      }
    }

    // 11. Veto E Interceptor -> if placed and not yet active, pressing E activates 9s anti-projectile field!
    if (def.id === 'veto_e' && this.vetoInterceptorState && !this.vetoInterceptorState.active) {
      this.vetoInterceptorState.active = true;
      this.vetoInterceptorState.activeTimer = SENTINEL_CONSTANTS.veto.interceptorActiveSec;
      audioEngine.playAbility('wall');
      this.emitHud();
      return;
    }

    // 12. Veto X Evolution -> immediate mutation on X press! (Lasts entire round, combat stim + OOC regen + ability debuff/damage immunity)
    if (def.id === 'veto_x') {
      if (this.vetoEvolutionActive) {
        audioEngine.playUiClick(false);
        return;
      }
      if (this.ultPoints < this.ultMaxPoints && !infiniteAbil) {
        audioEngine.playUiClick(false);
        return;
      }
      if (!infiniteAbil) {
        this.ultPoints = 0;
      }
      this.vetoEvolutionActive = true;
      this.playerAbilityImmuneTimer = Math.max(this.playerAbilityImmuneTimer, 180.0);
      this.playerStunTimer = 0;
      this.playerVulnerableTimer = 0;
      this.playerSuppressTimer = 0;
      this.playerDetainTimer = 0;
      this.playerDeafenTimer = 0;
      this.deadlockGravNetTrapped = false;
      this.clearPlayerBlindFlash();
      audioEngine.playAbility('shock');
      this.emitHud();
      return;
    }

    // Toggle off if pressing the same armed key again (except Sage C while holding for rotation)
    if (this.armedAbility && this.armedAbility.key === key) {
      this.armedAbility = null;
      this.disposeSageWallPreview();
      audioEngine.playUiClick(true);
      this.emitHud();
      return;
    }

    // Check ULT points or ability charges
    if (key === 'X') {
      if (this.ultPoints < this.ultMaxPoints && !infiniteAbil) {
        audioEngine.playUiClick(false);
        return;
      }
    } else {
      if ((state.charges <= 0 || state.cooldownRemaining > 0) && !infiniteAbil) {
        audioEngine.playUiClick(false);
        return;
      }
    }

    const ctrl = getSentinelControlConfig(def.id);
    this.chamberWeaponEquipped = null;
    this.disposeSageWallPreview();
    if (def.id === 'sage_c') {
      this.sageWallYawOffset = 0;
    }
    this.armedAbility = {
      key,
      abilityId: def.id,
      nameJa: def.nameJa,
      hintJa: ctrl?.hintJa ?? `${def.nameJa}を構え中：左クリックで発動`,
      expireTimer: 15.0,
    };
    audioEngine.playUiClick(true);
    this.emitHud();
  }

  private handleArmedSentinelFire(mode: 'primary' | 'secondary') {
    const armed = this.armedAbility;
    if (!armed) return;
    const agentCfg = AGENTS[this.playerAgent];
    const def = agentCfg.abilities.find((a) => a.key === armed.key);
    const state = this.abilities.find((a) => a.key === armed.key);
    if (!def || !state) {
      this.armedAbility = null;
      return;
    }
    const infiniteAbil =
      this.mode === 'practice'
        ? this.practiceController.getConfig().infiniteAbilities !== false
        : Boolean(this.customMatchConfig?.infiniteAbilities);

    const eye = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();

    const consumeAbility = () => {
      if (!infiniteAbil) {
        if (armed.key === 'X') {
          this.ultPoints = 0;
        } else {
          state.charges = Math.max(0, state.charges - 1);
          if (state.charges === 0 && def.cooldown > 0) {
            state.cooldownRemaining = def.cooldown;
          }
        }
      }
      this.armedAbility = null;
      this.disposeSageWallPreview();
      this.emitHud();
    };

    switch (def.id) {
      // ======================================================================
      // 1. SAGE (セージ)
      // ======================================================================
      case 'sage_c': {
        // RMB toggles horizontal (横) / vertical (縦) wall orientation
        if (mode === 'secondary') {
          this.sageWallHorizontal = !this.sageWallHorizontal;
          audioEngine.playUiClick(true);
          this.emitHud();
          return;
        }
        // LMB places solid opaque ice wall (400HP -> 800HP after 3.3s, 40s duration)
        const placeDist = 4.5;
        const wallPos = new THREE.Vector3(
          this.playerPos.x - Math.sin(this.playerYaw) * placeDist,
          0,
          this.playerPos.z - Math.cos(this.playerYaw) * placeDist
        );
        const wallYaw =
          this.playerYaw +
          (this.sageWallHorizontal ? 0 : Math.PI * 0.5) +
          this.sageWallYawOffset;
        this.spawnSageBarrierWall(wallPos, wallYaw);
        consumeAbility();
        return;
      }

      case 'sage_q': {
        if (mode === 'secondary') return;
        // LMB throws Slow Orb (bounces off walls, shatters on floor impact into 7s ice slow field)
        const spec = getAbilitySpec(def.id, def.effect);
        this.spawnProjectile(
          'slow_orb',
          this.playerPos,
          lookDir,
          19.5,
          this.playerTeam,
          'YOU',
          spec,
          6.5,
          true,
          armed.key,
          this.playerAgent
        );
        consumeAbility();
        return;
      }

      case 'sage_e': {
        // LMB heals wounded ally up to 100HP over 5s; RMB heals self up to 50HP over 5s
        if (mode === 'primary') {
          const ally = this.findTargetedWoundedAlly(18.0);
          if (!ally) {
            // If in solo/practice with no wounded ally in crosshair, inform click
            audioEngine.playUiClick(false);
            return;
          }
          ally.hp = Math.min(100, ally.hp + SENTINEL_CONSTANTS.sage.healAllyTotalHp);
          this.spawnTracer(
            eye.clone().setY(1.2),
            ally.pos.clone().setY(1.1),
            0x34d399
          );
          audioEngine.playAbility('heal');
          if (!infiniteAbil) {
            state.charges = 0;
            state.cooldownRemaining = SENTINEL_CONSTANTS.sage.healCooldownSec;
          }
          this.armedAbility = null;
          this.emitHud();
          return;
        } else {
          // RMB self-heal: 50 HP over 5s (10 HP/s)
          this.sageHealOverTimeTimer = SENTINEL_CONSTANTS.sage.healDurationSec;
          this.sageHealOverTimeRate =
            SENTINEL_CONSTANTS.sage.healSelfTotalHp / SENTINEL_CONSTANTS.sage.healDurationSec;
          audioEngine.playAbility('heal');
          if (!infiniteAbil) {
            state.charges = 0;
            state.cooldownRemaining = SENTINEL_CONSTANTS.sage.healCooldownSec;
          }
          this.armedAbility = null;
          this.emitHud();
          return;
        }
      }

      case 'sage_x': {
        if (mode === 'secondary') return;
        // LMB targets dead ally corpse -> 1.5s resurrection to 100 HP
        const corpsePos = this.findNearestDeadAllyCorpsePos(12.0);
        this.sageResurrectChannel = {
          corpsePos,
          targetName: 'ALLY',
          timer: SENTINEL_CONSTANTS.sage.resurrectChannelSec,
        };
        audioEngine.playAbility('heal');
        consumeAbility();
        return;
      }

      // ======================================================================
      // 2. CYPHER (サイファー)
      // ======================================================================
      case 'cypher_c': {
        if (mode === 'secondary') return;
        const hit = this.raycastWorld(eye, lookDir, 10.0);
        const pA = hit
          ? hit.point.clone()
          : this.playerPos
              .clone()
              .addScaledVector(
                new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)),
                3.2
              )
              .setY(0.85);
        const pB = pA
          .clone()
          .addScaledVector(
            new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw)),
            3.6
          );
        this.spawnSentinelRemoteDeployable('cypher_tripwire', pA, pB);
        consumeAbility();
        return;
      }

      case 'cypher_q': {
        if (mode === 'secondary') return;
        const tossPos = this.computeSentinelFloorTarget(9.5);
        this.spawnSentinelRemoteDeployable('cypher_cage', tossPos);
        consumeAbility();
        return;
      }

      case 'cypher_e': {
        if (mode === 'secondary') return;
        const hit = this.raycastWorld(eye, lookDir, 14.0);
        const camPos = hit
          ? hit.point.clone().addScaledVector(lookDir, -0.25)
          : eye.clone().addScaledVector(lookDir, 4.5);
        camPos.y = Math.max(1.8, camPos.y);
        const mesh = buildDeployableModel('cypher_spycam', 0x38bdf8, 0x0284c7);
        mesh.position.copy(camPos);
        mesh.rotation.y = this.playerYaw + Math.PI;
        this.scene.add(mesh);
        if (this.cypherSpycamState) {
          this.disposeObj(this.cypherSpycamState.mesh);
        }
        this.cypherSpycamState = {
          pos: camPos,
          normal: lookDir.clone().negate(),
          yaw: this.playerYaw + Math.PI,
          pitch: -0.15,
          viewing: false,
          dartCd: 0,
          mesh,
        };
        audioEngine.playAbility('recon');
        consumeAbility();
        return;
      }

      case 'cypher_x': {
        if (mode === 'secondary') return;
        // Neural Theft: target enemy corpse (or within range) -> after 2s reveals all living enemies twice
        this.cypherNeuralTheftPulseTimer = SENTINEL_CONSTANTS.cypher.neuralTheftDelaySec;
        this.cypherNeuralTheftPulsesLeft = SENTINEL_CONSTANTS.cypher.neuralTheftPulses;
        audioEngine.playAbility('recon');
        consumeAbility();
        return;
      }

      // ======================================================================
      // 3. KILLJOY (キルジョイ)
      // ======================================================================
      case 'killjoy_c': {
        // LMB overhand toss / RMB underhand toss stealth Nanoswarm on floor (F to activate)
        const maxDist = mode === 'secondary' ? 4.5 : 13.0;
        const pos = this.computeSentinelFloorTarget(maxDist);
        this.spawnSentinelRemoteDeployable('killjoy_nanoswarm', pos);
        consumeAbility();
        return;
      }

      case 'killjoy_q': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(7.5);
        if (this.killjoyAlarmbotState) {
          this.disposeObj(this.killjoyAlarmbotState.mesh);
        }
        const mesh = buildDeployableModel('killjoy_alarmbot', 0xfacc15, 0xca8a04);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.killjoyAlarmbotState = {
          pos,
          chasingTargetPos: null,
          hp: 50,
          mesh,
        };
        audioEngine.playAbility('recon');
        consumeAbility();
        return;
      }

      case 'killjoy_e': {
        // RMB flips turret 180 degrees before placement
        if (mode === 'secondary') {
          this.killjoyTurretFlip180 = !this.killjoyTurretFlip180;
          audioEngine.playUiClick(true);
          this.emitHud();
          return;
        }
        const pos = this.computeSentinelFloorTarget(7.0);
        if (this.killjoyTurretState) {
          this.disposeObj(this.killjoyTurretState.mesh);
        }
        const group = buildDeployableModel('killjoy_turret', 0xfacc15, 0xeab308);
        group.position.copy(pos);
        const facingYaw =
          this.playerYaw + (this.killjoyTurretFlip180 ? Math.PI : 0);
        group.rotation.y = facingYaw;
        this.scene.add(group);
        this.killjoyTurretState = {
          pos,
          facingYaw,
          hp: SENTINEL_CONSTANTS.killjoy.turretHp,
          maxHp: SENTINEL_CONSTANTS.killjoy.turretHp,
          burstCd: 0.4,
          mesh: group,
        };
        audioEngine.playAbility('wall');
        consumeAbility();
        return;
      }

      case 'killjoy_x': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(3.5);
        if (this.killjoyLockdownState) {
          this.disposeObj(this.killjoyLockdownState.mesh);
        }
        const group = buildDeployableModel('killjoy_lockdown', 0xfacc15, 0xeab308, undefined, {
          ringRadius: SENTINEL_CONSTANTS.killjoy.lockdownRadiusMeters,
        });
        group.position.copy(pos);
        this.scene.add(group);
        this.killjoyLockdownState = {
          pos,
          timer: SENTINEL_CONSTANTS.killjoy.lockdownWindupSec,
          hp: SENTINEL_CONSTANTS.killjoy.lockdownHp,
          maxHp: SENTINEL_CONSTANTS.killjoy.lockdownHp,
          ownerTeam: this.playerTeam,
          mesh: group,
        };
        audioEngine.playAbility('shock');
        consumeAbility();
        return;
      }

      // ======================================================================
      // 4. CHAMBER (チェンバー)
      // ======================================================================
      case 'chamber_c': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(7.5);
        if (this.chamberTrademarkState) {
          this.disposeObj(this.chamberTrademarkState.mesh);
        }
        const mesh = buildDeployableModel('chamber_trademark', 0xf59e0b, 0xd97706);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.chamberTrademarkState = {
          pos,
          triggeredTimer: 0,
          triggered: false,
          hp: 50,
          mesh,
        };
        audioEngine.playAbility('recon');
        consumeAbility();
        return;
      }

      case 'chamber_e': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(10.0);
        if (this.chamberRendezvousAnchor) {
          this.disposeObj(this.chamberRendezvousAnchor.mesh);
        }
        const group = buildDeployableModel('chamber_rendezvous', 0xfacc15, 0xf59e0b, undefined, {
          ringRadius: SENTINEL_CONSTANTS.chamber.rendezvousRadiusMeters,
        });
        group.position.copy(pos);
        this.scene.add(group);
        this.chamberRendezvousAnchor = {
          pos,
          hp: 50,
          mesh: group,
        };
        audioEngine.playAbility('dash');
        consumeAbility();
        return;
      }

      // ======================================================================
      // 5. DEADLOCK (デッドロック)
      // ======================================================================
      case 'deadlock_c': {
        // GravNet: LMB overhand / RMB underhand -> forces crouch + slow until F held 1.5s
        const dist = mode === 'secondary' ? 5.5 : 15.0;
        const pos = this.computeSentinelFloorTarget(dist);
        this.spawnSlowField(pos, 5.0, 6.0, 0.35, 0x94a3b8, this.playerTeam);
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) <= 5.0) {
            a.concussTimer = Math.max(a.concussTimer ?? 0, 4.5);
          }
        });
        audioEngine.playAbility('shock');
        consumeAbility();
        return;
      }

      case 'deadlock_q': {
        if (mode === 'secondary') return;
        const hit = this.raycastWorld(eye, lookDir, 9.0);
        const pos = hit ? hit.point.clone() : this.computeSentinelFloorTarget(5.0);
        const mesh = buildDeployableModel('deadlock_sonic_sensor', 0x38bdf8, 0x0284c7);
        mesh.position.copy(pos);
        mesh.rotation.y = this.playerYaw;
        this.scene.add(mesh);
        this.deadlockSonicSensors.push({
          pos,
          normal: lookDir.clone().negate(),
          triggeredTimer: 0,
          triggered: false,
          hp: 50,
          mesh,
        });
        audioEngine.playAbility('recon');
        consumeAbility();
        return;
      }

      case 'deadlock_e': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(12.0);
        this.spawnDeadlockBarrierMesh(pos);
        consumeAbility();
        return;
      }

      case 'deadlock_x': {
        if (mode === 'secondary') return;
        this.fireDeadlockAnnihilation(eye, lookDir);
        consumeAbility();
        return;
      }

      // ======================================================================
      // 6. VYSE (ヴァイス)
      // ======================================================================
      case 'vyse_c': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(12.0);
        this.spawnSentinelRemoteDeployable('vyse_razorvine', pos);
        consumeAbility();
        return;
      }

      case 'vyse_q': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(7.5);
        const mesh = buildDeployableModel('vyse_shear', 0xa855f7, 0x7e22ce);
        mesh.position.copy(pos);
        mesh.rotation.y = this.playerYaw;
        this.scene.add(mesh);
        this.vyseShearTraps.push({
          pos,
          yaw: this.playerYaw,
          triggered: false,
          wallTimer: 0,
          mesh,
        });
        audioEngine.playAbility('wall');
        consumeAbility();
        return;
      }

      case 'vyse_e': {
        // LMB places on near surface, RMB places through thin wall on opposite surface
        const hit = this.raycastWorld(eye, lookDir, 10.0);
        const throughOffset = mode === 'secondary' ? 0.55 : -0.15;
        const pos = hit
          ? hit.point.clone().addScaledVector(lookDir, throughOffset)
          : eye.clone().addScaledVector(lookDir, 3.8);
        if (this.vyseArcRoseState) {
          this.disposeObj(this.vyseArcRoseState.mesh);
        }
        const mesh = buildDeployableModel('vyse_arc_rose', 0xe879f9, 0xc026d3);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.vyseArcRoseState = {
          pos,
          flashingTimer: 0,
          rearmCd: 0,
          hp: 40,
          mesh,
        };
        audioEngine.playAbility('flash');
        consumeAbility();
        return;
      }

      case 'vyse_x': {
        if (mode === 'secondary') return;
        this.vyseSteelGardenTimer = SENTINEL_CONSTANTS.vyse.steelGardenWindupSec;
        this.vyseSteelGardenOrigin.copy(this.playerPos);
        const ring = buildDeployableModel('vyse_steel_garden', 0xc084fc, 0x7e22ce, undefined, {
          ringRadius: SENTINEL_CONSTANTS.vyse.steelGardenRadiusMeters,
        });
        ring.position.copy(this.playerPos).setY(this.playerPos.y + 0.04);
        this.scene.add(ring);
        this.deployables.push({
          id: `vyse_garden_${Date.now()}`,
          abilityId: 'vyse_x',
          ownerTeam: this.playerTeam,
          ownerName: 'YOU',
          pos: this.playerPos.clone(),
          hp: 9999,
          maxHp: 9999,
          life: SENTINEL_CONSTANTS.vyse.steelGardenWindupSec + 1.0,
          mesh: ring,
        });
        audioEngine.playAbility('shock');
        consumeAbility();
        return;
      }

      // ======================================================================
      // 7. VETO (ヴィトー)
      // ======================================================================
      case 'veto_c': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(11.0);
        const mesh = buildDeployableModel('veto_vortex', 0x38bdf8, 0x0284c7);
        mesh.position.copy(pos).setY(pos.y + 0.04);
        this.scene.add(mesh);
        this.vetoCrosscutVortices.push({
          id: `vortex_${Date.now()}_${Math.random()}`,
          pos,
          armTimer: SENTINEL_CONSTANTS.veto.crosscutArmDelaySec,
          hp: 50,
          mesh,
        });
        audioEngine.playAbility('dash');
        consumeAbility();
        return;
      }

      case 'veto_q': {
        // LMB overhand / RMB underhand Chokehold trap (deafen + 75 decay + snare)
        const dist = mode === 'secondary' ? 5.0 : 12.5;
        const pos = this.computeSentinelFloorTarget(dist);
        const mesh = buildDeployableModel('veto_chokehold', 0x6366f1, 0x4338ca);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.vetoChokeholdTraps.push({
          pos,
          hp: 40,
          mesh,
        });
        audioEngine.playAbility('shock');
        consumeAbility();
        return;
      }

      case 'veto_e': {
        if (mode === 'secondary') return;
        const pos = this.computeSentinelFloorTarget(9.0);
        if (this.vetoInterceptorState) {
          this.disposeObj(this.vetoInterceptorState.mesh);
        }
        const mesh = buildDeployableModel('veto_interceptor', 0x22d3ee, 0x0891b2);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.vetoInterceptorState = {
          pos,
          active: false,
          activeTimer: 0,
          hp: 60,
          mesh,
        };
        audioEngine.playAbility('wall');
        consumeAbility();
        return;
      }

      default: {
        const spec = getAbilitySpec(def.id, def.effect);
        this.spawnProjectile(
          'slow_orb',
          this.playerPos,
          lookDir,
          mode === 'secondary' ? 11.0 : 19.5,
          this.playerTeam,
          'YOU',
          spec,
          6.5,
          true,
          armed.key,
          this.playerAgent
        );
        consumeAbility();
      }
    }
  }

  private trySentinelInteractF(): boolean {
    const eye = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();

    // 1. Veto C Crosscut vortex: looking at vortex within 30m + pressing F teleports through walls!
    if (this.playerAgent === 'veto' && this.vetoCrosscutVortices.length > 0) {
      const vortex = this.findLookedAtVetoVortex();
      if (vortex) {
        if (this.phase === 'buy') {
          // During buy phase, F picks up vortex back into inventory
          const idx = this.vetoCrosscutVortices.indexOf(vortex);
          if (idx >= 0) this.vetoCrosscutVortices.splice(idx, 1);
          this.disposeObj(vortex.mesh);
          const st = this.abilities.find((a) => a.key === 'C');
          if (st) st.charges = Math.min(2, st.charges + 1);
          audioEngine.playUiClick(true);
          this.emitHud();
          return true;
        }
        if (vortex.armTimer <= 0) {
          this.teleportToVetoVortex(vortex);
          return true;
        }
      }
    }

    // 2. Veto E Interceptor recall with F (20s CD)
    if (this.playerAgent === 'veto' && this.vetoInterceptorState) {
      if (this.playerPos.distanceTo(this.vetoInterceptorState.pos) <= 5.5) {
        this.disposeObj(this.vetoInterceptorState.mesh);
        this.vetoInterceptorState = null;
        const st = this.abilities.find((a) => a.key === 'E');
        if (st) st.cooldownRemaining = SENTINEL_CONSTANTS.veto.interceptorRecallCooldownSec;
        audioEngine.playUiClick(true);
        this.emitHud();
        return true;
      }
    }

    // 3. Remote activation through walls: Cypher Q Cyber Cage, Killjoy C Nanoswarm, Vyse C Razorvine
    for (let i = 0; i < this.sentinelRemoteDeployables.length; i++) {
      const d = this.sentinelRemoteDeployables[i];
      if (d.active) continue;
      if (
        d.kind === 'cypher_cage' ||
        d.kind === 'killjoy_nanoswarm' ||
        d.kind === 'vyse_razorvine'
      ) {
        const toDep = d.pos.clone().sub(eye).normalize();
        if (toDep.dot(lookDir) >= 0.9) {
          this.activateSentinelRemoteDeployable(d);
          this.emitHud();
          return true;
        }
      }
      // Cypher C Tripwire pickup with F
      if (d.kind === 'cypher_tripwire' && this.playerPos.distanceTo(d.pos) <= 4.5) {
        this.disposeObj(d.mesh);
        this.sentinelRemoteDeployables.splice(i, 1);
        const st = this.abilities.find((a) => a.key === 'C');
        if (st) st.charges = Math.min(2, st.charges + 1);
        audioEngine.playUiClick(true);
        this.emitHud();
        return true;
      }
    }

    // 4. Cypher E Spycam pickup with F (15s recall cooldown)
    if (this.playerAgent === 'cypher' && this.cypherSpycamState) {
      const toCam = this.cypherSpycamState.pos.clone().sub(eye).normalize();
      if (
        this.playerPos.distanceTo(this.cypherSpycamState.pos) <= 9.0 ||
        toCam.dot(lookDir) >= 0.92
      ) {
        this.disposeObj(this.cypherSpycamState.mesh);
        this.cypherSpycamState = null;
        const st = this.abilities.find((a) => a.key === 'E');
        if (st) st.cooldownRemaining = SENTINEL_CONSTANTS.cypher.spycamRecallCooldownSec;
        audioEngine.playUiClick(true);
        this.emitHud();
        return true;
      }
    }

    // 5. Chamber E Rendezvous recall with F (30s cooldown)
    if (this.playerAgent === 'chamber' && this.chamberRendezvousAnchor) {
      const toAnc = this.chamberRendezvousAnchor.pos.clone().sub(eye).normalize();
      if (
        this.playerPos.distanceTo(this.chamberRendezvousAnchor.pos) <= 6.0 ||
        toAnc.dot(lookDir) >= 0.92
      ) {
        this.disposeObj(this.chamberRendezvousAnchor.mesh);
        this.chamberRendezvousAnchor = null;
        const st = this.abilities.find((a) => a.key === 'E');
        if (st) {
          st.charges = 0;
          st.cooldownRemaining = SENTINEL_CONSTANTS.chamber.rendezvousRecallCooldownSec;
        }
        audioEngine.playUiClick(true);
        this.emitHud();
        return true;
      }
    }

    // 6. Vyse E Arc Rose pickup with F when nearby (20s cooldown)
    if (this.playerAgent === 'vyse' && this.vyseArcRoseState) {
      if (this.playerPos.distanceTo(this.vyseArcRoseState.pos) <= 5.5) {
        this.disposeObj(this.vyseArcRoseState.mesh);
        this.vyseArcRoseState = null;
        const st = this.abilities.find((a) => a.key === 'E');
        if (st) {
          st.charges = 0;
          st.cooldownRemaining = SENTINEL_CONSTANTS.vyse.arcRoseRecallCooldownSec;
        }
        audioEngine.playUiClick(true);
        this.emitHud();
        return true;
      }
    }

    // 7. Deadlock Q Sonic Sensor pickup with F
    if (this.playerAgent === 'deadlock' && this.deadlockSonicSensors.length > 0) {
      for (let i = 0; i < this.deadlockSonicSensors.length; i++) {
        const s = this.deadlockSonicSensors[i];
        if (!s.triggered && this.playerPos.distanceTo(s.pos) <= 4.5) {
          this.disposeObj(s.mesh);
          this.deadlockSonicSensors.splice(i, 1);
          const st = this.abilities.find((a) => a.key === 'Q');
          if (st) st.charges = Math.min(2, st.charges + 1);
          audioEngine.playUiClick(true);
          this.emitHud();
          return true;
        }
      }
    }

    return false;
  }

  private computeSentinelFloorTarget(maxDist: number): THREE.Vector3 {
    const eye = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
    const hit = this.raycastWorld(eye, dir, maxDist);
    if (hit) {
      return new THREE.Vector3(hit.point.x, 0, hit.point.z);
    }
    const activeBounds = this.getActiveMapBounds();
    const horizDist = Math.min(maxDist, 5.5);
    const tx = THREE.MathUtils.clamp(
      this.playerPos.x - Math.sin(this.playerYaw) * horizDist,
      activeBounds.minX + 1.0,
      activeBounds.maxX - 1.0
    );
    const tz = THREE.MathUtils.clamp(
      this.playerPos.z - Math.cos(this.playerYaw) * horizDist,
      activeBounds.minZ + 1.0,
      activeBounds.maxZ - 1.0
    );
    const gy = this.getSupportHeight(tx, tz, this.playerPos.y + 2.0, 0.3);
    return new THREE.Vector3(tx, Math.max(0, gy), tz);
  }

  private spawnSageBarrierWall(pos: THREE.Vector3, yaw: number) {
    const len = 7.2;
    const thick = 0.72;
    const height = 2.65;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(len, height, thick),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    mesh.add(buildAbilityWallModel('sage_ice', len, height, thick, 0x38bdf8, 0x0284c7));
    mesh.position.set(pos.x, pos.y + height * 0.5, pos.z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);

    // Register solid dynamic collider so bullets and player movement are blocked
    const halfX = Math.max(Math.abs(Math.cos(yaw)) * (len * 0.5), thick * 0.5);
    const halfZ = Math.max(Math.abs(Math.sin(yaw)) * (len * 0.5), thick * 0.5);
    let colRef: any = undefined;
    if (this.map) {
      colRef = {
        minX: pos.x - halfX,
        maxX: pos.x + halfX,
        minY: pos.y,
        maxY: pos.y + height,
        minZ: pos.z - halfZ,
        maxZ: pos.z + halfZ,
        isDynamicWall: true,
        hp: SENTINEL_CONSTANTS.sage.barrierInitialHp,
        mesh,
      };
      this.map.staticColliders.push(colRef);
      this.map.raycastMeshes.push(mesh);
    }

    this.sageActiveWalls.push({
      pos: pos.clone(),
      yaw,
      age: 0,
      life: SENTINEL_CONSTANTS.sage.barrierDurationSec,
      fortified: false,
      hp: SENTINEL_CONSTANTS.sage.barrierInitialHp,
      maxHp: SENTINEL_CONSTANTS.sage.barrierInitialHp,
      colliderRef: colRef,
      mesh,
    });
    audioEngine.playAbility('wall');
  }

  private spawnSentinelRemoteDeployable(
    kind: 'cypher_tripwire' | 'cypher_cage' | 'killjoy_nanoswarm' | 'vyse_razorvine',
    pos: THREE.Vector3,
    posB?: THREE.Vector3
  ) {
    let mesh: THREE.Object3D;
    if (kind === 'cypher_tripwire' && posB) {
      mesh = buildCypherTripwireModel(pos, posB);
    } else {
      const color =
        kind === 'cypher_cage'
          ? 0xe2e8f0
          : kind === 'killjoy_nanoswarm'
          ? 0xfacc15
          : 0xc084fc;
      mesh = buildDeployableModel(
        kind === 'cypher_cage'
          ? 'cypher_cage'
          : kind === 'killjoy_nanoswarm'
          ? 'killjoy_nanoswarm'
          : 'vyse_razorvine',
        color
      );
      mesh.position.copy(pos);
    }
    this.scene.add(mesh);
    this.sentinelRemoteDeployables.push({
      id: `${kind}_${Date.now()}_${Math.random()}`,
      kind,
      pos: pos.clone(),
      posB: posB?.clone(),
      active: false,
      activeTimer: 0,
      hp: 30,
      mesh,
    });
    audioEngine.playAbility('recon');
  }

  private activateSentinelRemoteDeployable(
    d: {
      id: string;
      kind: 'cypher_tripwire' | 'cypher_cage' | 'killjoy_nanoswarm' | 'vyse_razorvine';
      pos: THREE.Vector3;
      active: boolean;
      activeTimer: number;
      mesh: THREE.Object3D;
    }
  ) {
    d.active = true;
    if (d.kind === 'cypher_cage') {
      d.activeTimer = SENTINEL_CONSTANTS.cypher.cyberCageDurationSec;
      // Spawn hollow white cylinder cage blocking vision
      this.spawnSmokeSphere(
        d.pos.clone(),
        3.6,
        SENTINEL_CONSTANTS.cypher.cyberCageDurationSec,
        0xf8fafc,
        0xcbd5e1
      );
      audioEngine.playAbility('smoke');
    } else if (d.kind === 'killjoy_nanoswarm') {
      d.activeTimer = SENTINEL_CONSTANTS.killjoy.nanoswarmDurationSec;
      this.spawnDotPool(
        d.pos.clone(),
        3.8,
        SENTINEL_CONSTANTS.killjoy.nanoswarmDurationSec,
        SENTINEL_CONSTANTS.killjoy.nanoswarmDps,
        this.playerTeam,
        'YOU',
        0xfacc15,
        false,
        undefined,
        true
      );
      audioEngine.playAbility('shock');
    } else if (d.kind === 'vyse_razorvine') {
      d.activeTimer = SENTINEL_CONSTANTS.vyse.razorvineDurationSec;
      this.spawnSlowField(
        d.pos.clone(),
        4.2,
        SENTINEL_CONSTANTS.vyse.razorvineDurationSec,
        0.5,
        0xc084fc,
        this.playerTeam
      );
      this.spawnDotPool(
        d.pos.clone(),
        4.2,
        SENTINEL_CONSTANTS.vyse.razorvineDurationSec,
        SENTINEL_CONSTANTS.vyse.razorvineMoveDps,
        this.playerTeam,
        'YOU',
        0xa855f7,
        false,
        undefined,
        true
      );
      audioEngine.playAbility('shock');
    }
  }

  private spawnDeadlockBarrierMesh(pos: THREE.Vector3) {
    const group = buildDeployableModel('deadlock_barrier_mesh', 0x38bdf8, 0x0284c7);
    group.position.copy(pos);
    this.scene.add(group);
    this.deadlockBarrierMeshes.push({
      pos: pos.clone(),
      life: SENTINEL_CONSTANTS.deadlock.barrierMeshDurationSec,
      hp: SENTINEL_CONSTANTS.deadlock.barrierMeshCoreHp,
      colliders: [],
      mesh: group,
    });
    audioEngine.playAbility('wall');
  }

  private fireDeadlockAnnihilation(eye: THREE.Vector3, dir: THREE.Vector3) {
    const end = eye.clone().addScaledVector(dir, 26);
    this.spawnTracer(eye, end, 0x38bdf8);
    audioEngine.playAbility('shock');
    let hitId: string | null = null;
    let hitActor: any = null;
    let bestDist = 26;
    this.forEachEnemyActor((actorId, a) => {
      if (!a.alive) return;
      const d = a.pos.distanceTo(eye);
      if (d > bestDist) return;
      const toA = a.pos.clone().setY(eye.y).sub(eye).normalize();
      if (toA.dot(dir) >= 0.92) {
        bestDist = d;
        hitId = actorId;
        hitActor = a;
      }
    });
    if (hitId && hitActor) {
      const mesh = buildDeployableModel('deadlock_cocoon', 0x38bdf8, 0x0284c7);
      mesh.position.copy(hitActor.pos).setY(hitActor.pos.y + 1.0);
      this.scene.add(mesh);
      if (this.deadlockCocoonState) {
        this.disposeObj(this.deadlockCocoonState.mesh);
      }
      this.deadlockCocoonState = {
        targetActorId: hitId,
        startPos: hitActor.pos.clone(),
        endPos: this.playerPos.clone(),
        timer: SENTINEL_CONSTANTS.deadlock.annihilationPullSec,
        duration: SENTINEL_CONSTANTS.deadlock.annihilationPullSec,
        hp: 300,
        mesh,
      };
    }
  }

  private findLookedAtVetoVortex() {
    const eye = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
    let best: (typeof this.vetoCrosscutVortices)[number] | null = null;
    let bestDot = 0.88;
    for (const v of this.vetoCrosscutVortices) {
      const dist = this.playerPos.distanceTo(v.pos);
      if (dist > SENTINEL_CONSTANTS.veto.crosscutMaxRangeMeters) continue;
      const toV = v.pos.clone().setY(eye.y - 0.5).sub(eye).normalize();
      const dot = toV.dot(lookDir);
      if (dot > bestDot) {
        bestDot = dot;
        best = v;
      }
    }
    return best;
  }

  private teleportToVetoVortex(vortex: (typeof this.vetoCrosscutVortices)[number]) {
    const dest = vortex.pos.clone();
    this.spawnTracer(
      this.playerPos.clone().setY(1.0),
      dest.clone().setY(1.0),
      0x38bdf8
    );
    this.playerPos.set(dest.x, dest.y, dest.z);
    const idx = this.vetoCrosscutVortices.indexOf(vortex);
    if (idx >= 0) this.vetoCrosscutVortices.splice(idx, 1);
    this.disposeObj(vortex.mesh);
    this.armedAbility = null;
    audioEngine.playAbility('dash');
    this.emitHud();
  }

  private findTargetedWoundedAlly(maxRange: number): any | null {
    const eye = new THREE.Vector3(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight,
      this.playerPos.z
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
    let bestAlly: any = null;
    let bestDot = 0.86;
    for (const b of this.actors) {
      if (!b.alive || b.team !== this.playerTeam || b.hp >= 100) continue;
      if (this.playerPos.distanceTo(b.pos) > maxRange) continue;
      const toB = b.pos.clone().setY(eye.y).sub(eye).normalize();
      const dot = toB.dot(dir);
      if (dot > bestDot) {
        bestDot = dot;
        bestAlly = b;
      }
    }
    return bestAlly;
  }

  private findNearestDeadAllyCorpsePos(maxRange: number): THREE.Vector3 {
    for (const b of this.actors) {
      if (!b.alive && b.team === this.playerTeam && this.playerPos.distanceTo(b.pos) <= maxRange) {
        return b.pos.clone();
      }
    }
    return this.playerPos
      .clone()
      .addScaledVector(
        new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)),
        2.5
      );
  }

  private updateSentinelStates(dt: number) {
    if (this.chamberFireCooldown > 0) {
      this.chamberFireCooldown = Math.max(0, this.chamberFireCooldown - dt);
    }

    // 1. Sage C Barrier Orb preview mesh & active walls hardening (3.3s -> 400HP to 800HP)
    if (this.armedAbility?.abilityId === 'sage_c' && this.playerAlive) {
      if (!this.sageWallPreviewMesh) {
        this.sageWallPreviewMesh = buildAbilityWallModel('sage_ice', 7.2, 2.65, 0.72, 0x38bdf8, 0x0284c7, true);
        this.scene.add(this.sageWallPreviewMesh);
      }
      const placeDist = 4.5;
      this.sageWallPreviewMesh.position.set(
        this.playerPos.x - Math.sin(this.playerYaw) * placeDist,
        this.playerPos.y + 1.325,
        this.playerPos.z - Math.cos(this.playerYaw) * placeDist
      );
      this.sageWallPreviewMesh.rotation.y =
        this.playerYaw +
        (this.sageWallHorizontal ? 0 : Math.PI * 0.5) +
        this.sageWallYawOffset;
    } else if (this.sageWallPreviewMesh) {
      this.disposeSageWallPreview();
    }

    for (let i = this.sageActiveWalls.length - 1; i >= 0; i--) {
      const w = this.sageActiveWalls[i];
      w.age += dt;
      w.life -= dt;
      const newMax = computeSageBarrierMaxHp(w.age);
      if (!w.fortified && newMax > w.maxHp) {
        w.fortified = true;
        w.hp += newMax - w.maxHp;
        w.maxHp = newMax;
        if (w.colliderRef) w.colliderRef.hp = w.hp;
      }
      if (w.colliderRef && typeof w.colliderRef.hp === 'number') {
        w.hp = w.colliderRef.hp;
      }
      if (w.life <= 0 || w.hp <= 0) {
        this.disposeObj(w.mesh);
        if (this.map) {
          const rIdx = this.map.raycastMeshes.indexOf(w.mesh as THREE.Mesh);
          if (rIdx >= 0) this.map.raycastMeshes.splice(rIdx, 1);
          if (w.colliderRef) {
            const idx = this.map.staticColliders.indexOf(w.colliderRef);
            if (idx >= 0) this.map.staticColliders.splice(idx, 1);
          }
        }
        this.sageActiveWalls.splice(i, 1);
      }
    }

    // Sage E Self-Heal over time (50 HP over 5s)
    if (this.sageHealOverTimeTimer > 0 && this.playerAlive) {
      const step = Math.min(this.sageHealOverTimeTimer, dt);
      this.sageHealOverTimeTimer = Math.max(0, this.sageHealOverTimeTimer - dt);
      this.hp = Math.min(this.maxHp, this.hp + this.sageHealOverTimeRate * step);
    }

    // Sage X Resurrection 1.5s channel -> revives dead ally bot at full 100 HP
    if (this.sageResurrectChannel) {
      this.sageResurrectChannel.timer -= dt;
      if (this.sageResurrectChannel.timer <= 0) {
        const deadAlly = this.actors.find((b) => !b.alive && b.team === this.playerTeam);
        if (deadAlly) {
          deadAlly.alive = true;
          deadAlly.hp = 100;
          deadAlly.pos.copy(this.sageResurrectChannel.corpsePos);
          deadAlly.model.root.visible = true;
        }
        this.sageResurrectChannel = null;
      }
    }

    // 2. Cypher Spycam dart cooldown, tagged enemies periodic pings & Neural Theft 2 pulses
    if (this.cypherSpycamState && this.cypherSpycamState.dartCd > 0) {
      this.cypherSpycamState.dartCd = Math.max(0, this.cypherSpycamState.dartCd - dt);
    }
    for (let i = this.cypherTaggedEnemies.length - 1; i >= 0; i--) {
      const t = this.cypherTaggedEnemies[i];
      t.pingTimer -= dt;
      if (t.pingTimer <= 0) {
        t.pingTimer = 2.0;
        this.forEachEnemyActor((actorId, a) => {
          if (actorId === t.actorId && a.alive) {
            this.revealEnemiesNear(a.pos, 4.0, 1.2);
          }
        });
      }
    }
    if (this.cypherNeuralTheftPulsesLeft > 0) {
      this.cypherNeuralTheftPulseTimer -= dt;
      if (this.cypherNeuralTheftPulseTimer <= 0) {
        this.cypherNeuralTheftPulsesLeft--;
        this.cypherNeuralTheftPulseTimer = 2.0;
        this.revealEnemiesNear(this.playerPos, 150, 1.6);
        audioEngine.playAbility('recon');
      }
    }

    // 3. Killjoy E Turret 180-degree front cone 3-round burst & Q Alarmbot chase + 4s Vulnerable
    if (this.killjoyTurretState) {
      const tur = this.killjoyTurretState;
      tur.burstCd = Math.max(0, tur.burstCd - dt);
      if (tur.burstCd <= 0) {
        const fwd = new THREE.Vector3(-Math.sin(tur.facingYaw), 0, -Math.cos(tur.facingYaw));
        let targetEnemy: any = null;
        let bestDist = 28.0;
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          const dist = a.pos.distanceTo(tur.pos);
          if (dist > bestDist) return;
          const toE = a.pos.clone().sub(tur.pos).setY(0).normalize();
          // 180-degree frontal cone: dot >= 0
          if (
            toE.dot(fwd) >= 0 &&
            this.hasLineOfSight(
              tur.pos.clone().setY(0.65),
              a.pos.clone().setY(1.0)
            )
          ) {
            bestDist = dist;
            targetEnemy = a;
          }
        });
        if (targetEnemy) {
          tur.burstCd = 0.75;
          const from = tur.pos.clone().setY(0.65);
          const to = targetEnemy.pos.clone().setY(1.0);
          this.spawnTracer(from, to, 0xfacc15);
          this.applyAbilityDamageToEnemy(
            targetEnemy,
            SENTINEL_CONSTANTS.killjoy.turretBurstDamage * 3,
            false
          );
          audioEngine.playGunshot('classic');
        }
      }
    }

    if (this.killjoyAlarmbotState) {
      const ab = this.killjoyAlarmbotState;
      let triggeredEnemy: any = null;
      this.forEachEnemyActor((_, a) => {
        if (!a.alive) return;
        if (a.pos.distanceTo(ab.pos) <= 6.5) {
          triggeredEnemy = a;
        }
      });
      if (triggeredEnemy) {
        this.applyAbilityDamageToEnemy(triggeredEnemy, 30, false);
        triggeredEnemy.vulnerableTimer = Math.max(
          triggeredEnemy.vulnerableTimer ?? 0,
          SENTINEL_CONSTANTS.killjoy.alarmbotVulnerableSec
        );
        audioEngine.playAbility('shock');
        this.disposeObj(ab.mesh);
        this.killjoyAlarmbotState = null;
      }
    }

    // Killjoy X Lockdown 13s windup -> detains all enemies in 22m for 8s
    if (this.killjoyLockdownState) {
      const ld = this.killjoyLockdownState;
      ld.timer -= dt;
      if (ld.timer <= 0) {
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (a.pos.distanceTo(ld.pos) <= SENTINEL_CONSTANTS.killjoy.lockdownRadiusMeters) {
            a.detainTimer = Math.max(
              a.detainTimer ?? 0,
              SENTINEL_CONSTANTS.killjoy.lockdownDetainSec
            );
          }
        });
        audioEngine.playAbility('shock');
        this.disposeObj(ld.mesh);
        this.killjoyLockdownState = null;
      }
    }

    // 4. Chamber C Trademark proximity -> 0.85s countdown -> 4s slow field
    if (this.chamberTrademarkState) {
      const tm = this.chamberTrademarkState;
      if (!tm.triggered) {
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (
            a.pos.distanceTo(tm.pos) <= 8.5 &&
            this.hasLineOfSight(tm.pos.clone().setY(0.5), a.pos.clone().setY(1.0))
          ) {
            tm.triggered = true;
            tm.triggeredTimer = SENTINEL_CONSTANTS.chamber.trademarkCountdownSec;
          }
        });
      } else {
        tm.triggeredTimer -= dt;
        if (tm.triggeredTimer <= 0) {
          this.spawnSlowField(
            tm.pos.clone(),
            5.0,
            SENTINEL_CONSTANTS.chamber.trademarkSlowDurationSec,
            0.45,
            0xf59e0b,
            this.playerTeam
          );
          audioEngine.playAbility('shock');
          this.disposeObj(tm.mesh);
          this.chamberTrademarkState = null;
        }
      }
    }

    // 5. Deadlock Q Sonic Sensors, E Barrier Mesh & X Annihilation Cocoon pull
    for (let i = this.deadlockSonicSensors.length - 1; i >= 0; i--) {
      const s = this.deadlockSonicSensors[i];
      if (!s.triggered) {
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (a.pos.distanceTo(s.pos) <= 7.0) {
            s.triggered = true;
            s.triggeredTimer = SENTINEL_CONSTANTS.deadlock.sonicSensorWindupSec;
          }
        });
      } else {
        s.triggeredTimer -= dt;
        if (s.triggeredTimer <= 0) {
          this.forEachEnemyActor((_, a) => {
            if (!a.alive) return;
            if (a.pos.distanceTo(s.pos) <= 7.5) {
              a.concussTimer = Math.max(
                a.concussTimer ?? 0,
                SENTINEL_CONSTANTS.deadlock.sonicSensorConcussSec
              );
            }
          });
          audioEngine.playAbility('shock');
          this.disposeObj(s.mesh);
          this.deadlockSonicSensors.splice(i, 1);
        }
      }
    }

    for (let i = this.deadlockBarrierMeshes.length - 1; i >= 0; i--) {
      const bm = this.deadlockBarrierMeshes[i];
      bm.life -= dt;
      // Block enemy actors from crossing the barrier mesh radius
      this.forEachEnemyActor((_, a) => {
        if (!a.alive) return;
        const dx = a.pos.x - bm.pos.x;
        const dz = a.pos.z - bm.pos.z;
        if (Math.abs(dx) < 3.4 && Math.abs(dz) < 0.65) {
          a.pos.z = bm.pos.z + (dz >= 0 ? 0.68 : -0.68);
        } else if (Math.abs(dz) < 3.4 && Math.abs(dx) < 0.65) {
          a.pos.x = bm.pos.x + (dx >= 0 ? 0.68 : -0.68);
        }
      });
      if (bm.life <= 0 || bm.hp <= 0) {
        this.disposeObj(bm.mesh);
        this.deadlockBarrierMeshes.splice(i, 1);
      }
    }

    if (this.deadlockCocoonState) {
      const cc = this.deadlockCocoonState;
      cc.timer -= dt;
      const alpha = 1 - Math.max(0, cc.timer / cc.duration);
      const curPos = cc.startPos.clone().lerp(cc.endPos, alpha);
      cc.mesh.position.copy(curPos).setY(1.0);
      this.forEachEnemyActor((actorId, a) => {
        if (actorId === cc.targetActorId && a.alive) {
          a.pos.copy(curPos);
          if (cc.timer <= 0) {
            this.applyAbilityDamageToEnemy(a, 999, false);
          }
        }
      });
      if (cc.timer <= 0 || cc.hp <= 0) {
        this.disposeObj(cc.mesh);
        this.deadlockCocoonState = null;
      }
    }

    // Player holding F to remove Cypher Spycam Dart or Deadlock GravNet
    if ((this.playerCypherDartTagged || this.deadlockGravNetTrapped) && this.keys['KeyF']) {
      if (this.playerCypherDartTagged) {
        this.playerCypherDartRemoveProgress +=
          dt / SENTINEL_CONSTANTS.cypher.spycamDartRemoveHoldSec;
        if (this.playerCypherDartRemoveProgress >= 1) {
          this.playerCypherDartTagged = false;
          this.playerCypherDartRemoveProgress = 0;
        }
      }
      if (this.deadlockGravNetTrapped) {
        this.deadlockGravNetRemoveProgress +=
          dt / SENTINEL_CONSTANTS.deadlock.gravNetRemoveHoldSec;
        if (this.deadlockGravNetRemoveProgress >= 1) {
          this.deadlockGravNetTrapped = false;
          this.deadlockGravNetRemoveProgress = 0;
        }
      }
    } else {
      this.playerCypherDartRemoveProgress = 0;
      this.deadlockGravNetRemoveProgress = 0;
    }

    // 6. Vyse Q Shear indestructible 6s wall trap, E Arc Rose flash & X Steel Garden primary jam
    for (let i = this.vyseShearTraps.length - 1; i >= 0; i--) {
      const st = this.vyseShearTraps[i];
      if (!st.triggered) {
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (a.pos.distanceTo(st.pos) <= 2.4) {
            st.triggered = true;
            st.wallTimer = SENTINEL_CONSTANTS.vyse.shearWallDurationSec;
            this.disposeObj(st.mesh);
            const wallMesh = buildAbilityWallModel('vyse_shear_wall', 5.5, 2.5, 0.55, 0x7e22ce, 0x581c87);
            wallMesh.position.set(st.pos.x, st.pos.y + 1.25, st.pos.z);
            wallMesh.rotation.y = st.yaw;
            this.scene.add(wallMesh);
            st.mesh = wallMesh;
            audioEngine.playAbility('wall');
          }
        });
      } else {
        st.wallTimer -= dt;
        if (st.wallTimer <= 0) {
          this.disposeObj(st.mesh);
          this.vyseShearTraps.splice(i, 1);
        }
      }
    }

    if (this.vyseArcRoseState) {
      const ar = this.vyseArcRoseState;
      if (ar.rearmCd > 0) {
        ar.rearmCd = Math.max(0, ar.rearmCd - dt);
      }
      if (ar.flashingTimer > 0) {
        ar.flashingTimer -= dt;
        if (ar.flashingTimer <= 0) {
          ar.rearmCd = SENTINEL_CONSTANTS.vyse.arcRoseCooldownSec;
          this.detonateFlash(
            ar.pos,
            0xa855f7,
            SENTINEL_CONSTANTS.vyse.arcRoseBlindSec,
            undefined,
            'vyse'
          );
          audioEngine.playAbility('flash');
        }
      }
    }

    if (this.vyseSteelGardenTimer > 0) {
      this.vyseSteelGardenTimer -= dt;
      if (this.vyseSteelGardenTimer <= 0) {
        this.forEachEnemyActor((_, a) => {
          if (!a.alive) return;
          if (
            a.pos.distanceTo(this.vyseSteelGardenOrigin) <=
            SENTINEL_CONSTANTS.vyse.steelGardenRadiusMeters
          ) {
            a.disarmPrimaryTimer = Math.max(
              a.disarmPrimaryTimer ?? 0,
              SENTINEL_CONSTANTS.vyse.steelGardenJamSec
            );
          }
        });
        audioEngine.playAbility('shock');
      }
    }

    // 7. Veto C Crosscut arming, Q Chokehold trap, E Interceptor anti-projectile & X Evolution regen
    for (const v of this.vetoCrosscutVortices) {
      if (v.armTimer > 0) {
        v.armTimer = Math.max(0, v.armTimer - dt);
      }
      v.mesh.rotation.z += dt * 2.5;
    }

    for (let i = this.vetoChokeholdTraps.length - 1; i >= 0; i--) {
      const ct = this.vetoChokeholdTraps[i];
      let trapped: any = null;
      this.forEachEnemyActor((_, a) => {
        if (!a.alive) return;
        if (a.pos.distanceTo(ct.pos) <= 3.2) {
          trapped = a;
        }
      });
      if (trapped) {
        this.applyAbilityDamageToEnemy(
          trapped,
          SENTINEL_CONSTANTS.veto.chokeholdDecayAmount,
          false
        );
        trapped.deafenTimer = Math.max(
          trapped.deafenTimer ?? 0,
          SENTINEL_CONSTANTS.veto.chokeholdDeafenSec
        );
        this.spawnSlowField(ct.pos.clone(), 3.6, 4.0, 0.2, 0x6366f1, this.playerTeam);
        audioEngine.playAbility('shock');
        this.disposeObj(ct.mesh);
        this.vetoChokeholdTraps.splice(i, 1);
      }
    }

    if (this.vetoInterceptorState?.active) {
      this.vetoInterceptorState.activeTimer -= dt;
      this.vetoInterceptorState.mesh.rotation.y += dt * 5.0;
      // Automatically intercept and destroy incoming enemy projectiles within 9.5m
      for (let pIdx = this.projectiles.length - 1; pIdx >= 0; pIdx--) {
        const p = this.projectiles[pIdx];
        if (p.ownerTeam !== this.playerTeam) {
          if (
            p.pos.distanceTo(this.vetoInterceptorState.pos) <=
            SENTINEL_CONSTANTS.veto.interceptorRadiusMeters
          ) {
            this.spawnTracer(this.vetoInterceptorState.pos, p.pos.clone(), 0x22d3ee);
            p.life = 0;
          }
        }
      }
      if (this.vetoInterceptorState.activeTimer <= 0) {
        this.disposeObj(this.vetoInterceptorState.mesh);
        this.vetoInterceptorState = null;
      }
    }

    if (this.vetoEvolutionActive && this.playerAlive) {
      this.vetoLastCombatTimer += dt;
      this.playerAbilityImmuneTimer = 10.0;
      if (this.vetoLastCombatTimer >= 2.5 && this.hp < this.maxHp) {
        this.hp = Math.min(
          this.maxHp,
          this.hp + SENTINEL_CONSTANTS.veto.evolutionRegenPerSec * dt
        );
      }
    }

    // 8. Cypher Tripwire proximity tether -> 0.7s concuss + reveal, and remote deployable expiry
    for (let i = this.sentinelRemoteDeployables.length - 1; i >= 0; i--) {
      const d = this.sentinelRemoteDeployables[i];
      if (d.kind === 'cypher_tripwire') {
        if (!d.tetheredActorId) {
          this.forEachEnemyActor((actorId, a) => {
            if (!a.alive) return;
            const mid = d.posB
              ? d.pos.clone().add(d.posB).multiplyScalar(0.5)
              : d.pos;
            if (a.pos.distanceTo(mid) <= 2.3) {
              d.tetheredActorId = actorId;
              d.tetherTimer = SENTINEL_CONSTANTS.cypher.tripwireConcussDelaySec;
              this.revealEnemiesNear(a.pos, 3.5, 2.0);
              audioEngine.playAbility('shock');
            }
          });
        } else {
          d.tetherTimer = (d.tetherTimer ?? 0) - dt;
          if ((d.tetherTimer ?? 0) <= 0) {
            this.forEachEnemyActor((actorId, a) => {
              if (actorId === d.tetheredActorId && a.alive) {
                a.concussTimer = Math.max(a.concussTimer ?? 0, 3.0);
              }
            });
            this.disposeObj(d.mesh);
            this.sentinelRemoteDeployables.splice(i, 1);
            continue;
          }
        }
      } else if (d.active) {
        d.activeTimer -= dt;
        if (d.activeTimer <= 0) {
          this.disposeObj(d.mesh);
          this.sentinelRemoteDeployables.splice(i, 1);
        }
      }
    }
  }

  private updatePlayerMovement(dt: number) {
    // Astra Astral Form top-down free-flight camera (WASD moves overhead camera across the map)
    if (this.astraAstralForm && this.playerAlive) {
      this.playerVel.set(0, 0, 0);
      const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
      const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);
      _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      _vecA.set(0, 0, 0).addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX);
      if (_vecA.lengthSq() > 0.001) {
        _vecA.normalize();
        const activeBounds = this.getActiveMapBounds();
        this.astraCamPos.x = THREE.MathUtils.clamp(
          this.astraCamPos.x + _vecA.x * 24.0 * dt,
          activeBounds.minX + 1.5,
          activeBounds.maxX - 1.5
        );
        this.astraCamPos.z = THREE.MathUtils.clamp(
          this.astraCamPos.z + _vecA.z * 24.0 * dt,
          activeBounds.minZ + 1.5,
          activeBounds.maxZ - 1.5
        );
      }
      this.camera.position.set(this.astraCamPos.x, 19.5, this.astraCamPos.z);
      _euler.set(-Math.PI * 0.44, this.playerYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    // Omen X From the Shadows 4s Shade Form channel freezes Omen at destination while looking around
    if (this.omenShadowState && this.playerAlive) {
      this.playerVel.set(0, 0, 0);
      this.camera.position.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);
      _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    // Controlled Initiator Drone / Creature POV movement (freezes player body & moves drone safely in 3D bounds)
    if (this.controlledDrone && this.playerAlive) {
      const dr = this.controlledDrone;
      const moveRight = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
      const moveForward = (this.isActionHeld('moveForward') ? 1 : 0) - (this.isActionHeld('moveBackward') ? 1 : 0);
      const climb = (this.isActionHeld('jump') ? 1 : 0) - (this.isActionHeld('crouch') ? 1 : 0);

      const spd =
        dr.kind === 'sova_c'
          ? INITIATOR_CONSTANTS.sova.droneSpeed
          : dr.kind === 'skye_q'
          ? INITIATOR_CONSTANTS.skye.trailblazerSpeed
          : dr.kind === 'gekko_x'
          ? INITIATOR_CONSTANTS.gekko.thrashSpeed
          : INITIATOR_CONSTANTS.tejo.droneSpeed;

      stepControlledDronePhysics(
        {
          kind: dr.kind,
          pos: dr.pos,
          yaw: dr.yaw,
          moveForward,
          moveRight,
          climb,
          speed: spd,
          dt,
        },
        this.buildDroneWorldAdapter()
      );
      dr.mesh.position.copy(dr.pos);
      dr.mesh.rotation.y = dr.yaw;
      animateAbilityObject(dr.mesh, dt, performance.now() * 0.001);

      // Override camera to drone POV
      this.camera.position.copy(dr.pos);
      _euler.set(dr.pitch, dr.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      if (this.viewModelCamera) {
        this.viewModelCamera.position.copy(this.camera.position);
        this.viewModelCamera.quaternion.copy(this.camera.quaternion);
        this.viewModelCamera.updateMatrixWorld();
      }
      return;
    }

    // Cypher E Spycam POV camera override (freezes player movement while looking through Spycam)
    if (this.cypherSpycamState?.viewing && this.playerAlive) {
      this.playerVel.set(0, 0, 0);
      this.camera.position.copy(this.cypherSpycamState.pos);
      _euler.set(this.cypherSpycamState.pitch, this.cypherSpycamState.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    // KAY/O Downed state freezes player movement cleanly
    if (this.kayoDownedTimer > 0 && this.playerAlive) {
      this.playerVel.set(0, 0, 0);
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 0.65, this.playerPos.z);
      _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      return;
    }

    const wId = this.getCurrentWeaponId();
    const weaponCfg = WEAPONS[wId];
    const isWalking = this.isActionHeld('walk');
    const isCrouching = this.isActionHeld('crouch') || this.deadlockGravNetTrapped;
    const activePlayerHeight = isCrouching ? CROUCH_PLAYER_HEIGHT : PLAYER_HEIGHT;

    const targetEye = isCrouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    const crouchStep = dt / AIMPRO_MOVEMENT.crouch.transitionSeconds;
    this.vmCrouchAlpha = isCrouching
      ? Math.min(1, this.vmCrouchAlpha + crouchStep)
      : Math.max(0, this.vmCrouchAlpha - crouchStep);
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 22, dt);

    let slowMult = 1.0;
    let inSlowField = false;
    for (const f of this.slowFields) {
      if (Math.hypot(this.playerPos.x - f.pos.x, this.playerPos.z - f.pos.z) <= f.radius) {
        inSlowField = true;
        slowMult = Math.min(slowMult, STATUS_CONSTANTS.SLOW_MOVE_SPEED_MULT);
      }
    }

    if (this.sprintTimer > 0) this.sprintTimer = Math.max(0, this.sprintTimer - dt);
    if (this.teleporterCooldown > 0) this.teleporterCooldown = Math.max(0, this.teleporterCooldown - dt);
    if (this.ropeCooldown > 0) this.ropeCooldown = Math.max(0, this.ropeCooldown - dt);

    // Active Yellow Ascender Rope / Zipline Traversal (bypasses gravity & chasm clamping so Fracture chasms cross smoothly)
    if (this.activeRope) {
      const stepRes = stepRopeTraversal(
        this.activeRope.rope,
        this.activeRope.t,
        {
          forward: this.isActionHeld('moveForward'),
          back: this.isActionHeld('moveBackward'),
          left: this.isActionHeld('moveLeft'),
          right: this.isActionHeld('moveRight'),
          shift: isWalking,
          lookYaw: this.playerYaw,
          lookPitch: this.playerPitch,
        },
        dt
      );
      this.activeRope.t = stepRes.t;
      this.playerPos.set(stepRes.pos.x, stepRes.pos.y, stepRes.pos.z);
      this.playerVel.set(0, 0, 0);
      this.playerGrounded = false;

      if (stepRes.speed > 0.5 && !isWalking) {
        this.ropeSoundTimer -= dt;
        if (this.ropeSoundTimer <= 0) {
          audioEngine.playFootstep('metal', 0, 0, false);
          this.ropeSoundTimer = this.activeRope.rope.kind === 'zipline' ? 0.22 : 0.34;
        }
      }

      if (stepRes.dismounted) {
        this.activeRope = null;
        this.ropeCooldown = 0.3;
        if (this.driveArena) {
          const gy = this.driveArena.physics.getGroundHeight(
            this.playerPos.x,
            this.playerPos.z,
            this.playerPos.y + 0.65,
            0.85
          );
          if (gy !== null) {
            this.playerPos.y = gy;
            this.playerGrounded = true;
          }
        }
        this.lastSafePlayerPos.copy(this.playerPos);
        this.hasLastSafePlayerPos = true;
        audioEngine.playUiClick(false);
      }

      this.camera.position.set(
        this.playerPos.x,
        this.playerPos.y + this.eyeHeight,
        this.playerPos.z
      );
      _euler.set(
        THREE.MathUtils.clamp(this.playerPitch + this.recoilPitchKick, -Math.PI * 0.48, Math.PI * 0.48),
        this.playerYaw + this.recoilYawKick,
        this.cameraRecoilRoll,
        'YXZ'
      );
      this.camera.quaternion.setFromEuler(_euler);
      if (this.viewModelCamera) {
        this.viewModelCamera.position.copy(this.camera.position);
        this.viewModelCamera.quaternion.copy(this.camera.quaternion);
        this.viewModelCamera.updateMatrixWorld();
      }
      return;
    }

    if (this.neonSlideTimer > 0) {
      this.playerVel.x = this.neonSlideDir.x * DUELIST_CONSTANTS.neon.slideSpeed;
      this.playerVel.z = this.neonSlideDir.z * DUELIST_CONSTANTS.neon.slideSpeed;
    } else if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      // Hush Flow (C): allow WASD air steering during leap while preserving momentum
      if (this.hushFlowLeapTimer > 0) {
        const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
        const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);
        if (moveX !== 0 || moveZ !== 0) {
          _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
          _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
          _vecA.set(0, 0, 0).addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX).normalize();
          const speed = Math.max(12, Math.hypot(this.dashVel.x, this.dashVel.z));
          this.dashVel.lerp(_vecA.multiplyScalar(speed), Math.min(1, dt * 6.5));
        }
      }
      this.playerVel.x = this.dashVel.x;
      this.playerVel.z = this.dashVel.z;
    } else {
      const moveX = (this.isActionHeld('moveRight') ? 1 : 0) - (this.isActionHeld('moveLeft') ? 1 : 0);
      const moveZ = (this.isActionHeld('moveBackward') ? 1 : 0) - (this.isActionHeld('moveForward') ? 1 : 0);

      _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      _vecA.set(0, 0, 0).addScaledVector(_forward, -moveZ).addScaledVector(_right, moveX);
      if (_vecA.lengthSq() > 0) _vecA.normalize();

      // Exact AimPro 128Hz weapon-weight movement speeds & ADS/crouch/walk multipliers
      const weaponRunSpeed =
        this.neonHighGearActive || this.neonOverdriveTimer > 0
          ? AIMPRO_WEAPON_RUN_SPEEDS.knife
          : AIMPRO_WEAPON_RUN_SPEEDS[wId] ?? weaponCfg.baseMoveSpeed ?? 5.4;
      const scopeMult = this.isScoped ? 0.6 : this.isAds ? 0.76 : 1.0;
      // Patch 13.11: Neon High Gear / Overdrive sprint boost applies ONLY while grounded (not while jumping!)
      const neonSprintMult =
        (this.neonHighGearActive || this.neonOverdriveTimer > 0) && this.playerGrounded
          ? DUELIST_CONSTANTS.neon.highGearSpeedMult
          : 1.0;
      const duelistSpeedMult =
        neonSprintMult *
        (this.reynaDismissTimer > 0 ? DUELIST_CONSTANTS.reyna.dismissSpeedMult : 1.0) *
        (this.yoruDriftTimer > 0 ? DUELIST_CONSTANTS.yoru.driftSpeedMult : 1.0) *
        (this.waylaySpeedBoostTimer > 0 ? DUELIST_CONSTANTS.waylay.convergentSelfSpeedMult : 1.0);
      const controllerSpeedMult =
        (this.brimstoneStimTimer > 0 ? CONTROLLER_CONSTANTS.brimstone.stimMoveSpeedBonus : 1.0) *
        (this.cloveOverhealTimer > 0 ? CONTROLLER_CONSTANTS.clove.pickMeUpSpeedBonus : 1.0) *
        (this.cloveGhostTimer > 0 ? 1.25 : 1.0);
      const stimMult = Math.max(
        duelistSpeedMult * controllerSpeedMult,
        this.sprintTimer > 0 ? 1.48 : this.overclockTimer > 0 ? 1.2 : 1.0
      );
      const statusSlow =
        this.playerAbilityImmuneTimer > 0
          ? 1.0
          : this.playerLevitateTimer > 0
          ? 0.18
          : this.playerDetainTimer > 0
          ? 0.2
          : this.playerStunTimer > 0
          ? STATUS_CONSTANTS.CONCUSS_MOVE_SPEED_MULT
          : this.playerHinderTimer > 0
          ? 0.62
          : 1.0;
      const effectiveSlow =
        this.customModsCache.debuffImmune || this.playerAbilityImmuneTimer > 0
          ? 1.0
          : Math.min(slowMult, statusSlow);
      const extraSpeedMult = scopeMult * effectiveSlow * stimMult * this.customModsCache.moveSpeedMult;

      const stepped = stepAimProHorizontalVelocity({
        vx: this.playerVel.x,
        vz: this.playerVel.z,
        wishX: _vecA.x,
        wishZ: _vecA.z,
        runSpeed: weaponRunSpeed,
        grounded: this.playerGrounded,
        walking: isWalking,
        crouching: isCrouching,
        extraSpeedMult,
        dt,
      });
      this.playerVel.x = stepped.vx;
      this.playerVel.z = stepped.vz;

      const horizSpeed = stepped.speed;
      // Walking (Shift) & Crouching (Ctrl) produce ZERO footsteps like VALORANT; Slow fields make footsteps louder
      if (this.playerGrounded && (horizSpeed > weaponRunSpeed * 0.62 || (inSlowField && horizSpeed > 1.2)) && !isWalking && !isCrouching) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          audioEngine.playFootstep(this.getMapFootstepSurface(), 0, 0, false);
          this.botSoundSystem.emit(
            'footstep',
            'player',
            this.playerTeam,
            { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
            performance.now() * 0.001,
            inSlowField ? 24.0 * STATUS_CONSTANTS.SLOW_FOOTSTEP_RADIUS_MULT : undefined
          );
          this.footstepTimer = inSlowField ? 0.28 : 0.34;
        }
      }
    }

    // Expose live stopping debug snapshot for DevTools console & testing
    if (typeof window !== 'undefined') {
      const stopInfo = this.computeMovementInaccuracy(wId);
      const dbgWin = window as Window & {
        __stoppingDebug?: {
          horizontalSpeed: number;
          maxRunSpeed: number;
          speedPct: number;
          movementError: number;
          firingError: number;
          isStoppingAccurate: boolean;
          grounded: boolean;
          dashing: boolean;
        };
        __setStoppingConsoleDebug?: (enabled: boolean) => void;
      };
      dbgWin.__stoppingDebug = {
        horizontalSpeed: Math.round(stopInfo.horizontalSpeed * 100) / 100,
        maxRunSpeed: Math.round(stopInfo.maxRunSpeed * 100) / 100,
        speedPct: Math.round((stopInfo.horizontalSpeed / Math.max(0.01, stopInfo.maxRunSpeed)) * 100),
        movementError: Math.round(stopInfo.moveSpread * 10000) / 10000,
        firingError: Math.round(this.recoilSpread * 10000) / 10000,
        isStoppingAccurate: stopInfo.isAccurate,
        grounded: this.playerGrounded,
        dashing: this.dashTimer > 0,
      };
      if (!dbgWin.__setStoppingConsoleDebug) {
        dbgWin.__setStoppingConsoleDebug = (enabled: boolean) => {
          this.stoppingConsoleLogEnabled = Boolean(enabled);
        };
      }
      if (this.stoppingConsoleLogEnabled) {
        this.stoppingDebugLogTimer += dt;
        if (this.stoppingDebugLogTimer >= 0.2) {
          this.stoppingDebugLogTimer = 0;
          const d = dbgWin.__stoppingDebug;
          console.log(
            `[STOPPING] speed=${d.horizontalSpeed.toFixed(2)}m/s (${d.speedPct}%) | moveErr=${d.movementError.toFixed(4)} | fireErr=${d.firingError.toFixed(4)} | ${d.isStoppingAccurate ? 'STOP OK' : 'MOVING'}`
          );
        }
      }
    }

    const wasGrounded = this.playerGrounded;
    const prevVelY = this.playerVel.y;
    const preSlideY = this.playerPos.y;
    if (this.hushFlowHover) {
      this.playerVel.y = 0;
    } else {
      this.playerVel.y -= GRAVITY * dt;
    }
    // Jett Passive (Drift): hold Jump in midair to glide softly downward
    if (
      this.playerAgent === 'jett' &&
      !this.playerGrounded &&
      this.playerVel.y < DUELIST_CONSTANTS.jett.driftMaxFallSpeed &&
      this.isActionHeld('jump')
    ) {
      this.playerVel.y = DUELIST_CONSTANTS.jett.driftMaxFallSpeed;
    }
    this.moveAndSlide(
      this.playerPos,
      this.playerVel.x * dt,
      this.playerVel.z * dt,
      PLAYER_RADIUS,
      this.playerVel,
      activePlayerHeight,
      wasGrounded
    );

    const steppedUpThisFrame = this.playerPos.y > preSlideY + 0.01;
    if (steppedUpThisFrame && this.playerVel.y < 0) {
      this.playerVel.y = 0;
    }

    let nextY = this.playerPos.y + this.playerVel.y * dt;
    // Prevent jumping head through low ceilings or arch lintels on 3D GLB maps
    if (this.driveArena && this.playerVel.y > 0) {
      _vecA.set(this.playerPos.x, this.playerPos.y + 0.5, this.playerPos.z);
      _dir.set(0, 1, 0);
      const headClear = activePlayerHeight - 0.5 + this.playerVel.y * dt + 0.08;
      const ceilHit = this.driveArena.physics.raycast(_vecA, _dir, headClear);
      if (ceilHit && ceilHit.dist < activePlayerHeight - 0.42) {
        nextY = Math.min(nextY, this.playerPos.y);
        this.playerVel.y = 0;
      }
    }
    this.playerPos.y = nextY;

    const isRisingJump = !wasGrounded && this.playerVel.y > 0.25;
    const stepAllowance = this.driveArena
      ? isRisingJump
        ? 0.04
        : wasGrounded
        ? DRIVE_3D_STEP_HEIGHT
        : 0.24
      : PLAYER_STEP_HEIGHT;
    const sweepTopY = Math.max(preSlideY, this.playerPos.y);
    const sweepMaxSupportY = sweepTopY + stepAllowance;
    const supportY = this.getSupportHeight(
      this.playerPos.x,
      this.playerPos.z,
      sweepMaxSupportY,
      PLAYER_RADIUS,
      this.playerPos.y,
      wasGrounded
    );
    // Stick smoothly when descending ramps/stairs while grounded (within 0.42m), and land cleanly on crates/slopes
    const stickDownSlope =
      this.driveArena !== null &&
      wasGrounded &&
      this.playerVel.y <= 0.05 &&
      this.playerPos.y > supportY &&
      this.playerPos.y - supportY <= 0.42;
    if (this.playerPos.y <= supportY || stickDownSlope) {
      this.playerPos.y = supportY;
      this.playerVel.y = 0;
      this.playerGrounded = true;
      if (!wasGrounded && prevVelY < -3.6) {
        audioEngine.playLand(this.getMapFootstepSurface(), 0, 0);
      }
    } else {
      this.playerGrounded = false;
    }

    // Anti-sink & unstuck recovery on Drive 3D GLB maps:
    // Lift capsule back onto walkable surface if it sank into floor slab thickness,
    // and track last validated grounded position as fallback against polygon seams/voids.
    if (this.driveArena) {
      const sunkTopY = this.driveArena.physics.recoverSunkSurfaceY(
        this.playerPos.x,
        this.playerPos.z,
        this.playerPos.y,
        activePlayerHeight
      );
      if (sunkTopY !== null) {
        this.playerPos.y = sunkTopY + 0.02;
        if (this.playerVel.y < 0) this.playerVel.y = 0;
        this.playerGrounded = true;
      }

      if (this.playerGrounded) {
        const directFloorY = this.driveArena.physics.getGroundHeight(
          this.playerPos.x,
          this.playerPos.z,
          this.playerPos.y + 0.12,
          0.26
        );
        if (
          directFloorY !== null &&
          Math.abs(directFloorY - this.playerPos.y) <= 0.25 &&
          this.driveArena.physics.isPointInPlayableArea(
            this.playerPos.x,
            this.playerPos.y,
            this.playerPos.z,
            false
          )
        ) {
          this.lastSafePlayerPos.copy(this.playerPos);
          this.hasLastSafePlayerPos = true;
        }
      }
    }

    // Bind One-Way Teleporters (works in Combat, Planted, Deathmatch & Practice; respects 3D elevation)
    if (
      this.teleporterCooldown <= 0 &&
      this.map.teleporters.length > 0 &&
      (this.phase !== 'buy' || this.mode !== 'tactical')
    ) {
      for (const tp of this.map.teleporters) {
        const horizDist = Math.hypot(this.playerPos.x - tp.fromX, this.playerPos.z - tp.fromZ);
        const vertOk = tp.fromY === undefined || Math.abs(this.playerPos.y - tp.fromY) <= 2.6;
        if (horizDist <= tp.radius && vertOk) {
          let destY = tp.toY ?? 0.06;
          if (this.driveArena) {
            const gY = this.driveArena.physics.getGroundHeight(tp.toX, tp.toZ, destY + 0.65, 0.85);
            if (gY !== null) destY = gY + 0.02;
          }
          this.activeRope = null;
          this.playerPos.set(tp.toX, destY, tp.toZ);
          this.lastSafePlayerPos.copy(this.playerPos);
          this.hasLastSafePlayerPos = true;
          this.playerYaw = tp.toYaw;
          this.playerVel.set(0, 0, 0);
          this.playerGrounded = true;
          this.teleporterCooldown = 1.25;
          audioEngine.playAbility('dash');
          audioEngine.playUiClick(true);
          this.botSoundSystem.emit(
            'ability',
            'player',
            this.playerTeam,
            { x: tp.toX, y: destY, z: tp.toZ },
            performance.now() * 0.001,
            45.0
          );
          break;
        }
      }
    }

    // Chasm / Out-of-bounds Drop handling
    const minDropY = this.driveArena ? this.driveArena.meta.bounds.floorY - 9.0 : -4.5;
    if (this.playerPos.y < minDropY) {
      if (this.currentMapId === 'abyss') {
        const enemyTeam: Team = this.playerTeam === 'attackers' ? 'defenders' : 'attackers';
        this.applyDamageToPlayer(999, false, 'ABYSS', enemyTeam, 'ability');
      } else {
        // Safely recover onto last grounded safe spot (or team spawn) if stepping into an exterior seam
        const sp =
          this.playerTeam === 'attackers'
            ? this.map.attackerSpawns[0]
            : this.map.defenderSpawns[0];
        if (this.hasLastSafePlayerPos) {
          this.playerPos.copy(this.lastSafePlayerPos);
          this.playerPos.y += 0.05;
          this.playerVel.set(0, 0, 0);
        } else if (sp) {
          this.playerPos.copy(sp);
          this.playerVel.set(0, 0, 0);
        }
      }
    }

    if (
      this.mode === 'tactical' &&
      this.playerTeam === 'attackers' &&
      this.spikeState === 'dropped' &&
      Math.hypot(this.playerPos.x - this.spikePos.x, this.playerPos.z - this.spikePos.z) < 1.6
    ) {
      if (this.isMultiplayer) {
        this.netClient?.send({
          type: 'spike:action',
          action: 'pickup',
          pos: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
        });
      } else {
        this.spikeState = 'carried';
        this.spikeCarrierId = 'player';
        this.spikeMesh.visible = false;
      }
      audioEngine.playUiClick(true);
    }

    // Subtle VALORANT head bob while running (greatly damped on Shift walk, zero when ADS/scoped/still)
    const moveSpdForBob = this.playerGrounded ? Math.hypot(this.playerVel.x, this.playerVel.z) : 0;
    const headBobAmp =
      this.isAds || this.isScoped || moveSpdForBob < 0.45
        ? 0
        : isWalking
        ? 0.008
        : isCrouching
        ? 0.006
        : 0.018 * Math.min(1, moveSpdForBob / 5.4);
    const headBobY = Math.sin(this.weaponBobPhase * 2) * headBobAmp;

    // Detain / Tether constraint: clamp player within 2.5m of detain anchor
    if (this.playerDetainTimer > 0 && this.playerAbilityImmuneTimer <= 0) {
      const dx = this.playerPos.x - this.playerDetainAnchorPos.x;
      const dz = this.playerPos.z - this.playerDetainAnchorPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.5) {
        this.playerPos.x = this.playerDetainAnchorPos.x + (dx / d) * 2.5;
        this.playerPos.z = this.playerDetainAnchorPos.z + (dz / d) * 2.5;
      }
    }

    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight + headBobY,
      this.playerPos.z
    );
    // Task 1: Concuss / Stun applies camera shake sway
    const nowS = performance.now() * 0.001;
    const concussShakeActive = this.playerStunTimer > 0 && this.playerAbilityImmuneTimer <= 0;
    const concussPitchShake = concussShakeActive ? Math.sin(nowS * 9.5) * 0.032 : 0;
    const concussYawShake = concussShakeActive ? Math.cos(nowS * 7.8) * 0.038 : 0;
    const concussRollShake = concussShakeActive ? Math.sin(nowS * 6.4) * 0.045 : 0;

    _euler.set(
      THREE.MathUtils.clamp(
        this.playerPitch + this.recoilPitchKick + concussPitchShake,
        -Math.PI * 0.48,
        Math.PI * 0.48
      ),
      this.playerYaw + this.recoilYawKick + concussYawShake,
      this.cameraRecoilRoll + concussRollShake,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);
    if (this.viewModelCamera) {
      this.viewModelCamera.position.copy(this.camera.position);
      this.viewModelCamera.quaternion.copy(this.camera.quaternion);
      this.viewModelCamera.updateMatrixWorld();
    }
  }

  private tryGrabNearestRope(): boolean {
    const ropes = this.map?.ropes;
    if (!ropes || ropes.length === 0) return false;
    const cand = findNearestGrabbableRope(this.playerPos, ropes);
    if (!cand) return false;
    this.activeRope = { rope: cand.rope, t: cand.t };
    this.playerVel.set(0, 0, 0);
    this.playerGrounded = false;
    this.ropeSoundTimer = 0.1;
    audioEngine.playUiClick(true);
    this.emitHud();
    return true;
  }

  private detachFromRope(withJump: boolean) {
    if (!this.activeRope) return;
    const { rope, t } = this.activeRope;
    this.activeRope = null;
    this.ropeCooldown = 0.28;
    this.playerGrounded = false;

    if (!withJump) {
      if (t <= 0.08 && rope.startExit) {
        this.playerPos.set(rope.startExit.x, rope.startExit.y, rope.startExit.z);
      } else if (t >= 0.92 && rope.endExit) {
        this.playerPos.set(rope.endExit.x, rope.endExit.y, rope.endExit.z);
      }
      this.playerVel.set(0, 0, 0);
      if (this.driveArena) {
        const gy = this.driveArena.physics.getGroundHeight(
          this.playerPos.x,
          this.playerPos.z,
          this.playerPos.y + 0.55,
          0.7
        );
        if (gy !== null && Math.abs(gy - this.playerPos.y) <= 0.65) {
          this.playerPos.y = gy;
          this.playerGrounded = true;
          this.lastSafePlayerPos.copy(this.playerPos);
          this.hasLastSafePlayerPos = true;
        }
      }
    } else {
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      this.playerVel.set(fwdX * 3.4, JUMP_VELOCITY * 0.88, fwdZ * 3.4);
    }
    audioEngine.playUiClick(false);
    this.emitHud();
  }

  private computeInteractPrompt(): string | null {
    if (this.myRole !== 'player' || !this.playerAlive) return null;
    if (this.activeRope) {
      return this.activeRope.rope.kind === 'zipline'
        ? 'ジップラインを離す（W/S 移動 · Space ジャンプ）'
        : 'ロープを離す（W 上昇 / S 下降 · Shift 静音）';
    }
    const ropes = this.map?.ropes;
    if (ropes && ropes.length > 0) {
      const cand = findNearestGrabbableRope(this.playerPos, ropes);
      if (cand) {
        return cand.rope.kind === 'zipline'
          ? `${cand.rope.labelJa}につかまる（向こう岸へ渡る）`
          : `${cand.rope.labelJa}につかまる（上り下り）`;
      }
    }
    return null;
  }

  private constrainTeleportDestination(
    dest: THREE.Vector3,
    origin: THREE.Vector3,
    radius = PLAYER_RADIUS
  ) {
    if (this.driveArena) {
      const phys = this.driveArena.physics;
      const bnd = this.driveArena.meta.bounds;
      dest.x = THREE.MathUtils.clamp(dest.x, bnd.minX + 1.2, bnd.maxX - 1.2);
      dest.z = THREE.MathUtils.clamp(dest.z, bnd.minZ + 1.2, bnd.maxZ - 1.2);
      if (!phys.isPointInPlayableArea(dest.x, dest.y, dest.z, false)) {
        for (let step = 7; step >= 0; step--) {
          const t = step / 8;
          const tx = origin.x + (dest.x - origin.x) * t;
          const tz = origin.z + (dest.z - origin.z) * t;
          if (phys.isPointInPlayableArea(tx, origin.y, tz, false)) {
            dest.x = tx;
            dest.z = tz;
            break;
          }
        }
      }
      phys.constrainToPlayableArea(dest, origin.x, origin.z, radius);
      return;
    }

    dest.x = THREE.MathUtils.clamp(dest.x, MAP_BOUNDS.minX + 1.2, MAP_BOUNDS.maxX - 1.2);
    dest.z = THREE.MathUtils.clamp(dest.z, MAP_BOUNDS.minZ + 1.2, MAP_BOUNDS.maxZ - 1.2);
    if (!isPointInPlayableProceduralMap(dest.x, dest.z, this.map.definition)) {
      for (let step = 7; step >= 0; step--) {
        const t = step / 8;
        const tx = origin.x + (dest.x - origin.x) * t;
        const tz = origin.z + (dest.z - origin.z) * t;
        if (isPointInPlayableProceduralMap(tx, tz, this.map.definition)) {
          dest.x = tx;
          dest.z = tz;
          break;
        }
      }
    }
  }

  private moveAndSlide(
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    radius: number,
    velToSlide?: THREE.Vector3,
    capsuleHeight = PLAYER_HEIGHT,
    isGrounded = true
  ) {
    if (this.driveArena) {
      const slide = this.driveArena.physics.resolveCapsuleSlide(
        pos,
        dx,
        dz,
        radius,
        capsuleHeight,
        DRIVE_3D_STEP_HEIGHT - 0.02,
        isGrounded
      );

      // Project horizontal velocity onto wall tangent so diagonal contact slides smoothly without snagging
      if (velToSlide && slide.hitWall) {
        const intoWall = velToSlide.x * slide.normalX + velToSlide.z * slide.normalZ;
        if (intoWall < 0) {
          velToSlide.x -= intoWall * slide.normalX;
          velToSlide.z -= intoWall * slide.normalZ;
        }
      }

      // Keep teams within their spawn staging perimeter during Buy Phase
      if (this.phase === 'buy' && this.mode === 'tactical') {
        const refSpawn =
          pos === this.playerPos
            ? this.playerTeam === 'attackers'
              ? this.map.attackerSpawns[0]
              : this.map.defenderSpawns[0]
            : null;
        if (refSpawn) {
          const dSpawn = Math.hypot(pos.x - refSpawn.x, pos.z - refSpawn.z);
          if (dSpawn > 14.5) {
            const scale = 14.5 / dSpawn;
            pos.x = refSpawn.x + (pos.x - refSpawn.x) * scale;
            pos.z = refSpawn.z + (pos.z - refSpawn.z) * scale;
          }
        }
      }

      // Dynamic Sage barrier walls still collide on top of real Drive maps
      for (const c of this.map.staticColliders) {
        if (!c.isDynamicWall) continue;
        if (pos.y + capsuleHeight <= c.minY || pos.y >= c.maxY - PLAYER_STEP_HEIGHT) continue;
        if (
          pos.x + radius > c.minX &&
          pos.x - radius < c.maxX &&
          pos.z + radius > c.minZ &&
          pos.z - radius < c.maxZ
        ) {
          const cx = (c.minX + c.maxX) * 0.5;
          const cz = (c.minZ + c.maxZ) * 0.5;
          const halfW = (c.maxX - c.minX) * 0.5;
          const halfD = (c.maxZ - c.minZ) * 0.5;
          const lx = pos.x - cx;
          const lz = pos.z - cz;
          const penX = halfW + radius - Math.abs(lx);
          const penZ = halfD + radius - Math.abs(lz);
          if (penX < penZ) pos.x = cx + (lx >= 0 ? halfW + radius : -halfW - radius);
          else pos.z = cz + (lz >= 0 ? halfD + radius : -halfD - radius);
        }
      }
      this.customAbilities?.resolveWallCollision(pos, radius);
      (this.driveArena?.traversalVisuals ?? this.map?.traversalVisuals)?.resolveDoorCollisions(
        pos,
        radius,
        capsuleHeight
      );
      return;
    }

    const prevX = pos.x;
    const prevZ = pos.z;
    const colliders = this.getActiveColliders();

    pos.x = THREE.MathUtils.clamp(pos.x + dx, MAP_BOUNDS.minX + radius, MAP_BOUNDS.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z + dz, MAP_BOUNDS.minZ + radius, MAP_BOUNDS.maxZ - radius);

    // 2-pass Circle-vs-OBB/AABB resolution so angled rotY walls and chamfered perimeters slide smoothly
    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) {
        if (pos.y + capsuleHeight <= c.minY || pos.y >= c.maxY - PLAYER_STEP_HEIGHT) continue;
        if (c.rotY && c.cx !== undefined && c.cz !== undefined && c.halfW !== undefined && c.halfD !== undefined) {
          if (
            pos.x + radius <= c.minX ||
            pos.x - radius >= c.maxX ||
            pos.z + radius <= c.minZ ||
            pos.z - radius >= c.maxZ
          ) {
            continue;
          }
          const cos = Math.cos(c.rotY);
          const sin = Math.sin(c.rotY);
          const vx = pos.x - c.cx;
          const vz = pos.z - c.cz;
          const lx = vx * cos - vz * sin;
          const lz = vx * sin + vz * cos;
          const clampedX = Math.max(-c.halfW, Math.min(c.halfW, lx));
          const clampedZ = Math.max(-c.halfD, Math.min(c.halfD, lz));
          const diffX = lx - clampedX;
          const diffZ = lz - clampedZ;
          const distSq = diffX * diffX + diffZ * diffZ;
          if (distSq >= radius * radius) continue;

          let newLx = lx;
          let newLz = lz;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            newLx += (diffX / dist) * push;
            newLz += (diffZ / dist) * push;
          } else {
            const penX = c.halfW - Math.abs(lx);
            const penZ = c.halfD - Math.abs(lz);
            if (penX < penZ) {
              newLx = lx >= 0 ? c.halfW + radius : -c.halfW - radius;
            } else {
              newLz = lz >= 0 ? c.halfD + radius : -c.halfD - radius;
            }
          }
          pos.x = c.cx + newLx * cos + newLz * sin;
          pos.z = c.cz - newLx * sin + newLz * cos;
        } else {
          if (
            pos.x + radius > c.minX &&
            pos.x - radius < c.maxX &&
            pos.z + radius > c.minZ &&
            pos.z - radius < c.maxZ
          ) {
            const cx = (c.minX + c.maxX) * 0.5;
            const cz = (c.minZ + c.maxZ) * 0.5;
            const halfW = (c.maxX - c.minX) * 0.5;
            const halfD = (c.maxZ - c.minZ) * 0.5;
            const lx = pos.x - cx;
            const lz = pos.z - cz;
            const clampedX = Math.max(-halfW, Math.min(halfW, lx));
            const clampedZ = Math.max(-halfD, Math.min(halfD, lz));
            const diffX = lx - clampedX;
            const diffZ = lz - clampedZ;
            const distSq = diffX * diffX + diffZ * diffZ;
            if (distSq >= radius * radius) continue;
            if (distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const push = radius - dist;
              pos.x += (diffX / dist) * push;
              pos.z += (diffZ / dist) * push;
            } else {
              const penX = halfW - Math.abs(lx);
              const penZ = halfD - Math.abs(lz);
              if (penX < penZ) {
                pos.x = cx + (lx >= 0 ? halfW + radius : -halfW - radius);
              } else {
                pos.z = cz + (lz >= 0 ? halfD + radius : -halfD - radius);
              }
            }
          }
        }
      }
      pos.x = THREE.MathUtils.clamp(pos.x, MAP_BOUNDS.minX + radius, MAP_BOUNDS.maxX - radius);
      pos.z = THREE.MathUtils.clamp(pos.z, MAP_BOUNDS.minZ + radius, MAP_BOUNDS.maxZ - radius);
    }

    // Strict procedural map playable silhouette guard (except Abyss outer cliff dropoff edges)
    const isAbyssDropoff =
      this.currentMapId === 'abyss' && Math.abs(pos.x) > 36.0 && Math.abs(pos.z) < 16.5;
    if (
      !isAbyssDropoff &&
      !isPointInPlayableProceduralMap(pos.x, pos.z, this.map.definition)
    ) {
      if (isPointInPlayableProceduralMap(pos.x, prevZ, this.map.definition)) {
        pos.z = prevZ;
      } else if (isPointInPlayableProceduralMap(prevX, pos.z, this.map.definition)) {
        pos.x = prevX;
      } else if (isPointInPlayableProceduralMap(prevX, prevZ, this.map.definition)) {
        pos.x = prevX;
        pos.z = prevZ;
      }
    }

    this.customAbilities?.resolveWallCollision(pos, radius);
  }

  private getSupportHeight(
    x: number,
    z: number,
    maxStepY: number,
    radius: number,
    fallMinY?: number,
    allowStepRetry = true
  ): number {
    if (this.driveArena) {
      const footY = maxStepY - DRIVE_3D_STEP_HEIGHT;
      const lowY = fallMinY !== undefined ? Math.min(footY, fallMinY) : footY;
      const triY = this.driveArena.physics.getGroundHeight(x, z, footY, DRIVE_3D_STEP_HEIGHT, lowY);
      if (triY !== null) return triY;
      if (allowStepRetry) {
        const gentleStepRetry = this.driveArena.physics.getGroundHeight(
          x,
          z,
          footY + 0.3,
          DRIVE_3D_STEP_HEIGHT + 0.35,
          lowY
        );
        if (gentleStepRetry !== null) return gentleStepRetry;
      }
      // Hold safe grounded elevation across tiny mesh seams so player never falls through the world
      if (this.hasLastSafePlayerPos) {
        return Math.max(lowY, this.lastSafePlayerPos.y);
      }
      return Math.max(this.driveArena.meta.bounds.floorY - 2.0, lowY);
    }

    let inChasm = false;
    for (const cz of this.map.chasmZones) {
      if (Math.abs(x - cz.x) < cz.w / 2 && Math.abs(z - cz.z) < cz.d / 2) {
        inChasm = true;
        break;
      }
    }
    let bestY = inChasm ? -12 : 0;
    for (const c of this.map.staticColliders) {
      if (c.maxY > maxStepY) continue;
      if (c.rotY && c.cx !== undefined && c.cz !== undefined && c.halfW !== undefined && c.halfD !== undefined) {
        const cos = Math.cos(c.rotY);
        const sin = Math.sin(c.rotY);
        const vx = x - c.cx;
        const vz = z - c.cz;
        const lx = vx * cos - vz * sin;
        const lz = vx * sin + vz * cos;
        if (Math.abs(lx) < c.halfW + radius * 0.6 && Math.abs(lz) < c.halfD + radius * 0.6) {
          if (c.maxY > bestY) bestY = c.maxY;
        }
      } else if (
        x + radius * 0.6 > c.minX &&
        x - radius * 0.6 < c.maxX &&
        z + radius * 0.6 > c.minZ &&
        z - radius * 0.6 < c.maxZ
      ) {
        if (c.maxY > bestY) bestY = c.maxY;
      }
    }
    return bestY;
  }

  private getActiveColliders() {
    if (this.phase === 'buy') {
      return [...this.map.staticColliders, ...this.map.barrierColliders];
    }
    return this.map.staticColliders;
  }

  private updatePlayerCombat(dt: number) {
    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];

    if (this.equipTimer > 0) this.equipTimer = Math.max(0, this.equipTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.neonOverdriveBeamCooldown > 0) {
      this.neonOverdriveBeamCooldown = Math.max(0, this.neonOverdriveBeamCooldown - dt);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = cfg.magSize - this.magAmmo[wId];
        const loaded = Math.min(needed, this.reserveAmmo[wId]);
        this.magAmmo[wId] += loaded;
        this.reserveAmmo[wId] -= loaded;
        this.isReloading = false;
      }
    }

    if (this.mouseDownLeft && this.pointerLocked && this.neonOverdriveTimer > 0 && this.playerAlive) {
      this.fireNeonOverdriveBeam();
    } else if (
      this.mouseDownLeft &&
      cfg.fireMode === 'auto' &&
      this.pointerLocked &&
      !this.armedAbility &&
      !this.jettKnivesEquipped &&
      !this.razeRocketEquipped &&
      !this.neonHighGearActive &&
      this.reynaDismissTimer <= 0 &&
      this.yoruDriftTimer <= 0 &&
      this.playerLevitateTimer <= 0
    ) {
      this.tryPlayerFire(false);
    }

    this.timeSinceLastShot += dt;
    this.sprayTimeSinceSwitch += dt;
    const ballistics = AIMPRO_WEAPON_BALLISTICS[wId];
    const recSec = ballistics
      ? evalAimProCurve(ballistics.recoveryCurve, this.recoilProgress)
      : cfg.recoilRecoverySec ?? 0.375;

    if (ballistics) {
      this.recoilProgress = recoverAimProProgress(ballistics.recoveryCurve, this.recoilProgress, dt);
      const adsErrMult = this.isAds ? ballistics.ads.errorMultiplier : 1.0;
      const crouchErrMult = this.isActionHeld('crouch') ? 0.78 : 1.0;
      const errDeg = Math.max(0, evalAimProCurve(ballistics.errorCurve, this.recoilProgress) - ballistics.firstShotErrorDeg);
      this.recoilSpread = THREE.MathUtils.clamp(
        THREE.MathUtils.degToRad(errDeg * adsErrMult * crouchErrMult),
        0,
        cfg.maxRecoil
      );
      if (this.recoilProgress <= 0.02) {
        this.consecutiveShots = 0;
        this.recoilProgress = 0;
        this.recoilSpread = 0;
      }
    } else {
      const spreadDecayPerSec = cfg.maxRecoil / Math.max(0.12, recSec);
      this.recoilSpread = Math.max(0, this.recoilSpread - spreadDecayPerSec * dt);
      if (this.timeSinceLastShot >= recSec) {
        this.consecutiveShots = 0;
        this.recoilSpread = 0;
      }
    }

    const activeSprayHoldWindow = Math.max(0.11, this.lastActiveFireInterval * 1.18);
    const isActivelyFiring = this.timeSinceLastShot < activeSprayHoldWindow;
    const kickRecBase = Math.max(0.24, cfg.recoilRecoverySec ?? 0.36, recSec);
    const kickLambda = isActivelyFiring ? 1.15 : 5.2 / kickRecBase;
    this.recoilPitchKick = THREE.MathUtils.damp(this.recoilPitchKick, 0, kickLambda, dt);
    this.recoilYawKick = THREE.MathUtils.damp(this.recoilYawKick, 0, kickLambda, dt);
    this.cameraRecoilRoll = THREE.MathUtils.damp(this.cameraRecoilRoll, 0, 17, dt);
    this.weaponRecoilOffset = THREE.MathUtils.damp(this.weaponRecoilOffset, 0, 24, dt);
    this.boltKick = THREE.MathUtils.damp(this.boltKick, 0, 26, dt);
    this.vmKickAlpha = Math.max(0, this.vmKickAlpha - dt / 0.11);
    this.vmKickAlpha2 = THREE.MathUtils.damp(this.vmKickAlpha2, 0, 18, dt);
    this.adsKickCm = THREE.MathUtils.damp(this.adsKickCm, 0, 26, dt);
    this.vmNoiseX = THREE.MathUtils.damp(this.vmNoiseX, 0, 22, dt);
    this.vmNoiseY = THREE.MathUtils.damp(this.vmNoiseY, 0, 22, dt);
    this.vmNoiseZ = THREE.MathUtils.damp(this.vmNoiseZ, 0, 22, dt);
    this.vmNoiseRoll = THREE.MathUtils.damp(this.vmNoiseRoll, 0, 22, dt);
    this.vmNoisePitch = THREE.MathUtils.damp(this.vmNoisePitch, 0, 22, dt);
    this.vmNoiseYaw = THREE.MathUtils.damp(this.vmNoiseYaw, 0, 22, dt);

    // Second-order snappy spring return for firing kickback (clamped step for frame-rate stability)
    const springDt = Math.min(dt, 0.033);
    const kZ = 520;
    const dZ = 28;
    this.vmKickZVel += (-kZ * this.vmKickZPos - dZ * this.vmKickZVel) * springDt;
    this.vmKickZPos = THREE.MathUtils.clamp(this.vmKickZPos + this.vmKickZVel * springDt, -0.022, 0.145);

    const kP = 440;
    const dP = 26;
    this.vmKickPitchVel += (-kP * this.vmKickPitchPos - dP * this.vmKickPitchVel) * springDt;
    this.vmKickPitchPos = THREE.MathUtils.clamp(this.vmKickPitchPos + this.vmKickPitchVel * springDt, -0.042, 0.26);

    const kR = 360;
    const dR = 24;
    this.vmKickRollVel += (-kR * this.vmKickRollPos - dR * this.vmKickRollVel) * springDt;
    this.vmKickRollPos = THREE.MathUtils.clamp(this.vmKickRollPos + this.vmKickRollVel * springDt, -0.18, 0.18);

    this.vmSpringPrimary.step(dt);
    this.vmSpringSecondary.step(dt);
    this.viewModelSwayX = THREE.MathUtils.damp(this.viewModelSwayX, 0, 17, dt);
    this.viewModelSwayY = THREE.MathUtils.damp(this.viewModelSwayY, 0, 17, dt);
    this.mouseSwayX = THREE.MathUtils.damp(this.mouseSwayX, 0, 13, dt);
    this.mouseSwayY = THREE.MathUtils.damp(this.mouseSwayY, 0, 13, dt);
    this.mouseSwayRoll = THREE.MathUtils.damp(this.mouseSwayRoll, 0, 13, dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const dur = Math.max(0.012, this.muzzleFlashDuration);
      const tNorm = Math.min(1, this.muzzleFlashTimer / dur);
      if (this.activeViewModel) {
        const mf = this.activeViewModel.muzzleFlash;
        const mat = mf.material as THREE.MeshBasicMaterial;
        mat.opacity = this.muzzleFlashTimer > 0 ? Math.min(1.0, 0.25 + tNorm * 0.75) : 0;
        mf.visible = this.muzzleFlashTimer > 0;
        mf.rotation.z += dt * 22;
        const coreMesh = mf.userData.coreMesh as THREE.Mesh | undefined;
        if (coreMesh) {
          const coreMat = coreMesh.material as THREE.MeshBasicMaterial;
          coreMat.opacity = this.muzzleFlashTimer > 0 ? tNorm * this.muzzleFlashCoreOpacity : 0;
          coreMesh.visible = this.muzzleFlashTimer > 0;
        }
      }
      if (this.muzzleLight) {
        this.muzzleLight.intensity =
          this.muzzleFlashTimer > 0 ? tNorm * tNorm * this.muzzleFlashPeakLight : 0;
      }
    } else {
      if (this.activeViewModel) {
        const mf = this.activeViewModel.muzzleFlash;
        const mat = mf.material as THREE.MeshBasicMaterial;
        if (mat.opacity !== 0) mat.opacity = 0;
        if (mf.visible) mf.visible = false;
        const coreMesh = mf.userData.coreMesh as THREE.Mesh | undefined;
        if (coreMesh) {
          const coreMat = coreMesh.material as THREE.MeshBasicMaterial;
          if (coreMat.opacity !== 0) coreMat.opacity = 0;
          if (coreMesh.visible) coreMesh.visible = false;
        }
      }
      if (this.muzzleLight && this.muzzleLight.intensity > 0) {
        this.muzzleLight.intensity = 0;
      }
    }

    const ensuredActive = this.ensureViewModel(wId, AssetPriority.CRITICAL);
    this.activeViewModel = ensuredActive;
    const vmEnabled = this.isViewModelEnabled();
    (Object.keys(this.viewModels) as WeaponId[]).forEach((k) => {
      const vm = this.viewModels[k];
      if (vm) vm.group.visible = k === wId && !this.isScoped && vmEnabled;
    });

    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    }
    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
    }

    if (this.activeViewModel) {
      const vm = this.activeViewModel;
      const handSign = this.isLeftHanded() ? -1 : 1;
      const easedAds = this.adsBlend * this.adsBlend * (3 - 2 * this.adsBlend);
      const isWalking = this.isActionHeld('walk');
      const isCrouching = this.isActionHeld('crouch');
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const isKnifeSprint = wId === 'knife' && horizSpeed > 5.5 && !isWalking && !isCrouching;

      // Differentiated walk / sprint / crouch-walk figure-8 locomotion bob with smooth stop & ADS attenuation
      if (this.playerGrounded && horizSpeed > 0.28) {
        const paceFreq = isCrouching ? 1.15 : isWalking ? 1.32 : isKnifeSprint ? 1.98 : 1.78;
        this.weaponBobPhase += dt * horizSpeed * paceFreq;
      }
      const targetBobAmp =
        !this.playerGrounded || horizSpeed < 0.25
          ? 0.0
          : Math.min(1.22, horizSpeed / 5.4) *
            (isCrouching ? 0.36 : isWalking ? 0.44 : isKnifeSprint ? 1.18 : 1.0) *
            (1 - easedAds * 0.9);
      this.vmBobAmp = THREE.MathUtils.damp(this.vmBobAmp, targetBobAmp, 11, dt);
      const bobX = Math.sin(this.weaponBobPhase) * 0.015 * this.vmBobAmp;
      const bobY = Math.sin(this.weaponBobPhase * 2) * 0.0098 * this.vmBobAmp;
      const bobRoll = Math.sin(this.weaponBobPhase) * 0.025 * this.vmBobAmp;

      // A/D Strafe Tilt: crisp lateral roll & micro counter-shift (suppressed cleanly during ADS)
      const camRightX = Math.cos(this.playerYaw);
      const camRightZ = -Math.sin(this.playerYaw);
      const lateralSpeedNorm = THREE.MathUtils.clamp(
        (this.playerVel.x * camRightX + this.playerVel.z * camRightZ) / 5.4,
        -1.2,
        1.2
      );
      const strafeAdsMult = 1 - easedAds * 0.88;
      const targetStrafeRoll = -lateralSpeedNorm * 0.050 * strafeAdsMult;
      const targetStrafeX = -lateralSpeedNorm * 0.016 * strafeAdsMult;
      this.strafeTiltRoll = THREE.MathUtils.damp(this.strafeTiltRoll, targetStrafeRoll, 12, dt);
      this.strafeTiltX = THREE.MathUtils.damp(this.strafeTiltX, targetStrafeX, 12, dt);

      // Crouched arm compression + airborne jump/landing dip kinematics
      if (!this.wasPlayerGrounded && this.playerGrounded) {
        this.vmLandDip = Math.min(0.036, this.vmLandDip + 0.028);
      }
      this.wasPlayerGrounded = this.playerGrounded;
      this.vmAirAlpha = THREE.MathUtils.damp(this.vmAirAlpha, this.playerGrounded ? 0 : 1, 14, dt);
      this.vmLandDip = THREE.MathUtils.damp(this.vmLandDip, 0, 18, dt);

      const crouchCompressionY = -this.vmCrouchAlpha * 0.020 * (1 - easedAds * 0.88);
      const crouchRollTilt = this.vmCrouchAlpha * 0.028 * (1 - easedAds);
      const airOffsetY =
        (THREE.MathUtils.clamp(-this.playerVel.y * 0.0028, -0.026, 0.020) * this.vmAirAlpha - this.vmLandDip) *
        (1 - easedAds * 0.82);
      const airPitchTilt = this.vmAirAlpha * -0.036 * (1 - easedAds * 0.82);

      // RK4 spring mouse-look offset + secondary lag (strongly suppressed in ADS)
      const springAdsPosMult = 1 - easedAds * 0.84;
      const springAdsRotMult = 1 - easedAds * 0.86;
      const springX = THREE.MathUtils.clamp(-this.vmSpringPrimary.yaw * 0.0028, -0.034, 0.034) * springAdsPosMult;
      const springY = THREE.MathUtils.clamp(-this.vmSpringPrimary.pitch * 0.0022, -0.028, 0.028) * springAdsPosMult;
      const springYawRot = THREE.MathUtils.clamp(-this.vmSpringSecondary.yaw * 0.0052, -0.068, 0.068) * springAdsRotMult;
      const springPitchRot = THREE.MathUtils.clamp(this.vmSpringSecondary.pitch * 0.0046, -0.056, 0.056) * springAdsRotMult;

      // Per-weapon resting & ADS sight-aligned pose interpolation with eased ADS alpha
      const restPos = vm.restPos;
      const adsPos = vm.adsPos;
      const baseX = THREE.MathUtils.lerp(restPos[0], adsPos[0], easedAds);
      const baseY = THREE.MathUtils.lerp(restPos[1], adsPos[1], easedAds);
      const baseZ = THREE.MathUtils.lerp(restPos[2], adsPos[2], easedAds);
      const baseRotX = THREE.MathUtils.lerp(vm.restRot[0], vm.adsRot[0], easedAds);
      const baseRotY = THREE.MathUtils.lerp(vm.restRot[1], vm.adsRot[1], easedAds);
      const baseRotZ = THREE.MathUtils.lerp(vm.restRot[2], vm.adsRot[2], easedAds);

      // Advance embedded weapon GLB AnimationMixer (draw / fire / reload / inspect / idle clips)
      vm.updateGlbMixer?.(dt);
      const hasGlbDrawClip = Boolean(vm.hasGlbClip?.('draw'));
      const hasGlbReloadClip = Boolean(vm.hasGlbClip?.('reload'));
      const hasGlbInspectClip = Boolean(vm.hasGlbClip?.('inspect'));

      // Crisp Draw / Equip diagonal raise + visible slide/bolt cocking on boltGroup (or knife flourish)
      const equipDuration = Math.max(0.25, cfg.equipTime || 0.75);
      const equipNorm =
        !hasGlbDrawClip && this.equipTimer > 0
          ? THREE.MathUtils.clamp(this.equipTimer / equipDuration, 0, 1)
          : 0;
      const equipRaise = Math.pow(equipNorm, 2.05);
      const equipDropY = -equipRaise * 0.40;
      const equipShiftX = equipRaise * 0.105;
      let equipPitch = -equipRaise * 0.82;
      let equipRoll = -equipRaise * 0.34;
      const knifeEquipSpin = wId === 'knife' && equipNorm > 0 ? (1 - equipNorm) * Math.PI * 2 : 0;

      // Multi-stage VALORANT Reload choreography + clean instant reset on cancel
      let relRotX = 0;
      let relRotY = 0;
      let relRotZ = 0;
      let relShiftX = 0;
      let relShiftY = 0;
      let magOffsetY = 0;
      let magOffsetZ = 0;
      let magRotX = 0;
      let magRotZ = 0;
      let magVisible = true;
      let showDetachedMag = false;
      let leftArmRelX = 0;
      let leftArmRelY = 0;
      let leftArmRelZ = 0;
      let boltPull = this.boltKick * (vm.weaponCategory === 'sidearm' ? 0.064 : 0.092);

      const justCancelledReload = !this.isReloading && this.prevReloading;
      this.prevReloading = this.isReloading;

      if (this.isReloading && wId !== 'knife' && !hasGlbReloadClip) {
        const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.35, this.reloadTotalDuration), 0, 1);
        const tiltIn = Math.sin(Math.min(1, p / 0.15) * Math.PI * 0.5);
        const tiltOut = p > 0.88 ? Math.cos(((p - 0.88) / 0.12) * Math.PI * 0.5) : 1;
        const tiltEnv = tiltIn * tiltOut;
        relRotX = -0.33 * tiltEnv;
        relRotY = 0.40 * tiltEnv;
        relRotZ = 0.64 * tiltEnv;
        relShiftX = -0.070 * tiltEnv;
        relShiftY = -0.056 * tiltEnv;

        if (p < 0.18) {
          const t = p / 0.18;
          const e = 1 - (1 - t) * (1 - t);
          leftArmRelX = 0.056 * e;
          leftArmRelY = -0.068 * e;
          leftArmRelZ = 0.155 * e;
        } else if (p < 0.44) {
          // Crisp mag eject downward with subtle cant
          const t = (p - 0.18) / 0.26;
          const e = t * t;
          showDetachedMag = t < 0.86;
          magOffsetY = -0.36 * e;
          magOffsetZ = 0.048 * e;
          magRotX = -0.24 * e;
          magRotZ = 0.18 * e;
          leftArmRelX = 0.056;
          leftArmRelY = -0.068 - 0.25 * e;
          leftArmRelZ = 0.155 + 0.052 * e;
          if (t > 0.86) magVisible = false;
        } else if (p < 0.72) {
          // Snappy fresh mag insert upward + seated slap impulse
          const t = (p - 0.44) / 0.28;
          const easeOut = 1 - Math.pow(1 - t, 3);
          showDetachedMag = t > 0.08 && t < 0.94;
          magOffsetY = -0.36 * (1 - easeOut);
          magOffsetZ = 0.036 * (1 - easeOut);
          magRotX = -0.20 * (1 - easeOut);
          magRotZ = 0.14 * (1 - easeOut);
          leftArmRelX = 0.056;
          leftArmRelY = -0.318 + 0.25 * easeOut;
          leftArmRelZ = 0.207 - 0.052 * easeOut;
          if (t > 0.80) {
            const slap = Math.sin(((t - 0.80) / 0.20) * Math.PI);
            relShiftY += slap * 0.042;
            relRotX += slap * 0.105;
          }
        } else if (p < 0.90) {
          // Bold charging-handle / slide rack on boltGroup
          const t = (p - 0.72) / 0.18;
          const rackWave = Math.pow(Math.sin(t * Math.PI), 1.15);
          boltPull = Math.max(boltPull, rackWave * 0.12);
          leftArmRelX = -0.020 * rackWave;
          leftArmRelY = 0.062 * rackWave;
          leftArmRelZ = 0.102 * rackWave;
          relRotZ -= rackWave * 0.20;
          relRotX += rackWave * 0.068;
        } else {
          const t = (p - 0.90) / 0.10;
          const e = 1 - t * t;
          leftArmRelX = 0.024 * e;
          leftArmRelY = -0.024 * e;
          leftArmRelZ = 0.052 * e;
        }
      } else if (equipNorm > 0.14 && equipNorm < 0.64 && wId !== 'knife') {
        // Snappy draw cocking / slide rack pulse on boltGroup + subtle left support rack reach
        const rackT = (equipNorm - 0.14) / 0.50;
        const rackWave = Math.pow(Math.sin(rackT * Math.PI), 1.25);
        boltPull = Math.max(boltPull, rackWave * 0.105);
        equipPitch += rackWave * 0.058;
        equipRoll += rackWave * 0.095;
        leftArmRelY += rackWave * 0.036;
        leftArmRelZ += rackWave * 0.066;
      }

      if (justCancelledReload) {
        this.resetViewModelReloadPose(vm);
        vm.weaponBodyGroup.position.z = 0;
        vm.weaponBodyGroup.rotation.z = 0;
      } else {
        if (vm.magazineGroup) {
          vm.magazineGroup.visible = magVisible;
          vm.magazineGroup.position.set(0, magOffsetY, magOffsetZ);
          vm.magazineGroup.rotation.set(magRotX, 0, magRotZ);
          const useLegacyDummyMag = Boolean(vm.hasRealVmesh && !vm.hasRealGlb);
          for (let i = 0; i < vm.magazineGroup.children.length; i++) {
            const ch = vm.magazineGroup.children[i];
            if (ch.userData.isReloadMag) {
              ch.visible = useLegacyDummyMag && showDetachedMag;
            }
          }
        }
        if (vm.boltGroup) {
          vm.boltGroup.position.z = boltPull;
        }
        if (vm.hasRealVmesh) {
          // Crisp physical blowback/bolt-rack impulse on single-mesh .vmesh body so shots & reloads feel tactile
          vm.weaponBodyGroup.position.z = boltPull * 0.28;
          vm.weaponBodyGroup.rotation.z = boltPull * 0.20;
        } else {
          vm.weaponBodyGroup.position.z = 0;
          vm.weaponBodyGroup.rotation.z = 0;
        }
        if (vm.leftArmGroup) {
          vm.leftArmGroup.position.set(
            vm.leftArmBasePos.x + leftArmRelX,
            vm.leftArmBasePos.y + leftArmRelY,
            vm.leftArmBasePos.z + leftArmRelZ
          );
        }
      }

      const inspProgress =
        !hasGlbInspectClip && this.inspectTimer > 0
          ? Math.sin((1 - this.inspectTimer / 2.6) * Math.PI)
          : 0;
      const inspectShiftX = inspProgress * -0.085;
      const inspectShiftY = inspProgress * 0.065;
      const inspectRotY = inspProgress * 0.62;
      const inspectRotZ = inspProgress * -0.42;

      let meleeX = 0;
      let meleeY = 0;
      let meleeZ = 0;
      let meleeRotX = 0;
      let meleeRotY = 0;
      let meleeRotZ = 0;
      if (wId === 'knife' && this.meleeSwingTimer > 0) {
        const p = 1 - this.meleeSwingTimer / Math.max(0.15, this.meleeSwingDuration);
        const arc = Math.sin(p * Math.PI);
        if (this.meleeSwingHeavy) {
          const windup = p < 0.28 ? -Math.sin((p / 0.28) * Math.PI * 0.5) : 0;
          const thrust = p >= 0.28 ? Math.sin(((p - 0.28) / 0.72) * Math.PI) : 0;
          meleeX = -0.09 * thrust;
          meleeY = 0.08 * windup - 0.06 * thrust;
          meleeZ = 0.06 * windup - 0.26 * thrust;
          meleeRotX = 0.52 * windup - 0.68 * thrust;
          meleeRotY = 0.38 * thrust;
          meleeRotZ = -0.35 * thrust;
        } else {
          const sweep = (p * 2 - 1) * this.meleeSwingDir;
          meleeX = -0.14 * arc - sweep * 0.14 * arc;
          meleeY = -0.05 * arc;
          meleeZ = -0.16 * arc;
          meleeRotX = -0.38 * arc;
          meleeRotY = sweep * 0.85 * arc;
          meleeRotZ = -this.meleeSwingDir * 0.72 * arc;
        }
      }

      // Snappy spring-return firing kickback + multi-stage punch (ADS stays sightline-locked)
      const primaryKickEnv = this.vmKickAlpha * this.vmKickAlpha;
      const secondaryKickEnv = this.vmKickAlpha2;
      const adsKickZ = this.adsKickCm * 0.015 * easedAds;
      const recoilKickZ =
        (this.vmKickZPos + this.weaponRecoilOffset * 0.52 + primaryKickEnv * 0.022 + secondaryKickEnv * 0.010 + adsKickZ) *
        (this.isAds ? 0.65 : 1.0);
      const recoilKickPitch =
        (this.vmKickPitchPos + this.weaponRecoilOffset * 0.48 + primaryKickEnv * 0.030 + this.vmNoisePitch) *
        (this.isAds ? 0.34 : 1.0);
      const recoilKickRoll = (this.vmKickRollPos + this.vmNoiseRoll) * (this.isAds ? 0.32 : 1.0);

      // Multiply screen-space lateral/roll motion by handSign so mouse sway & strafe tilt feel identical in Left & Right hand
      const screenSpaceX = (bobX + springX + this.strafeTiltX + this.viewModelSwayX + this.mouseSwayX + this.vmNoiseX) * handSign;
      const screenSpaceYaw = (springYawRot + this.vmNoiseYaw) * handSign;
      const screenSpaceRoll = (bobRoll + this.strafeTiltRoll + this.mouseSwayRoll + recoilKickRoll) * handSign;

      vm.group.position.set(
        baseX + equipShiftX + screenSpaceX + inspectShiftX + relShiftX + meleeX,
        baseY + bobY + crouchCompressionY + airOffsetY + springY + equipDropY + inspectShiftY + relShiftY + meleeY + this.viewModelSwayY + this.mouseSwayY + this.vmNoiseY,
        baseZ + recoilKickZ + this.vmNoiseZ + meleeZ
      );
      const rotLambda = justCancelledReload ? 36 : 26;
      vm.group.rotation.x = THREE.MathUtils.damp(
        vm.group.rotation.x,
        baseRotX + equipPitch + airPitchTilt + relRotX + recoilKickPitch + springPitchRot + inspProgress * 0.18 + meleeRotX,
        rotLambda,
        dt
      );
      vm.group.rotation.y = THREE.MathUtils.damp(
        vm.group.rotation.y,
        baseRotY + relRotY + screenSpaceYaw + inspectRotY + knifeEquipSpin + meleeRotY,
        rotLambda,
        dt
      );
      vm.group.rotation.z = THREE.MathUtils.damp(
        vm.group.rotation.z,
        baseRotZ + equipRoll + relRotZ + crouchRollTilt + screenSpaceRoll + inspectRotZ + meleeRotZ,
        rotLambda,
        dt
      );
      updateWeaponViewModelSkinAnimation(vm, performance.now() * 0.001, inspProgress);
    }
  }

  private updateSpikeInteraction(dt: number) {
    if (this.mode !== 'tactical') return;
    const holdingInteract =
      this.isActionHeld('equipSpike') ||
      this.isActionHeld('signatureAbility') ||
      Boolean(this.keys['KeyF']) ||
      Boolean(this.keys['Digit4']);

    if (holdingInteract && this.canPlayerPlant()) {
      this.actionLabel = 'スパイク設置中 (4.0s)';
      this.actionProgress += dt / 4.0;
      this.playerActionSoundTimer -= dt;
      if (this.playerActionSoundTimer <= 0) {
        this.playerActionSoundTimer = 0.85;
        this.botSoundSystem.emit(
          'plant',
          'player',
          this.playerTeam,
          { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          performance.now() * 0.001
        );
      }
      if (this.actionProgress >= 1) {
        const site = findPlantSiteAt(this.playerPos.x, this.playerPos.z, this.map.sites);
        if (this.isMultiplayer) {
          const groundY = this.resolveSpikeGroundY(
            this.playerPos.x,
            this.playerPos.y,
            this.playerPos.z
          );
          this.spikePos.set(this.playerPos.x, groundY, this.playerPos.z);
          this.spikeMesh.position.copy(this.spikePos);
          this.spikeMesh.visible = true;
          this.netClient?.send({
            type: 'spike:action',
            action: 'plant_complete',
            pos: { x: this.playerPos.x, y: groundY, z: this.playerPos.z },
            site: site ? site.id : 'A',
          });
          this.actionProgress = 0;
          this.actionLabel = null;
          this.matchSpikePlants += 1;
          this.currentRoundSpikePlanted = true;
          this.currentRoundEvents.push({
            kind: 'plant',
            description: `YOU が サイト ${site ? site.id : 'A'} にスパイクを設置`,
          });
        } else {
          this.matchSpikePlants += 1;
          this.completeSoloSpikePlant(this.playerPos.clone(), 'YOU');
        }
      }
    } else if (holdingInteract && this.canPlayerDefuse()) {
      if (this.spikeHalfDefused && this.actionProgress < 0.5) {
        this.actionProgress = 0.5;
      }
      this.actionLabel = this.spikeHalfDefused
        ? 'スパイク解除中 (ハーフ到達)'
        : 'スパイク解除中';
      this.actionProgress += dt / 7.0;
      // Broadcast audible defuse sound so post-plant Attacking Bots hear it & peek!
      this.playerActionSoundTimer -= dt;
      if (this.playerActionSoundTimer <= 0) {
        this.playerActionSoundTimer = 0.75;
        this.botSoundSystem.emit(
          'defuse',
          'player',
          this.playerTeam,
          { x: this.spikePos.x, y: this.spikePos.y, z: this.spikePos.z },
          performance.now() * 0.001
        );
      }
      if (!this.spikeHalfDefused && this.actionProgress >= 0.5) {
        this.spikeHalfDefused = true;
        audioEngine.playUiClick(true);
        if (this.isMultiplayer) {
          this.netClient?.send({
            type: 'spike:action',
            action: 'defuse_half',
            pos: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
          });
        }
      }
      if (this.actionProgress >= 1) {
        this.actionProgress = 0;
        this.actionLabel = null;
        if (this.isMultiplayer) {
          this.netClient?.send({
            type: 'spike:action',
            action: 'defuse_complete',
            pos: { x: this.playerPos.x, y: 0, z: this.playerPos.z },
          });
          this.matchSpikeDefuses += 1;
          this.currentRoundSpikeDefused = true;
          this.currentRoundEvents.push({
            kind: 'defuse',
            description: 'YOU が スパイクを解除成功',
          });
        } else {
          this.spikeState = 'defused';
          this.matchSpikeDefuses += 1;
          this.currentRoundSpikeDefused = true;
          this.currentRoundEvents.push({
            kind: 'defuse',
            description: 'YOU が スパイクを解除成功',
          });
          this.endSoloRound('defenders', 'スパイク解除成功');
        }
      }
    } else {
      this.actionLabel = null;
      this.actionProgress = 0;
      this.playerActionSoundTimer = 0;
    }
  }

  private completeSoloSpikePlant(pos: THREE.Vector3, planterName = 'ATTACKER') {
    const site = findPlantSiteAt(pos.x, pos.z, this.map.sites);
    this.spikeSite = site ? site.id : 'A';
    this.spikeState = 'planted';
    this.currentRoundSpikePlanted = true;
    this.currentRoundEvents.push({
      kind: 'plant',
      description: `${planterName} が サイト ${this.spikeSite} にスパイクを設置`,
    });
    this.spikeCarrierId = null;
    const groundY = this.resolveSpikeGroundY(pos.x, pos.y, pos.z);
    this.spikePos.set(pos.x, groundY, pos.z);
    this.spikeMesh.position.copy(this.spikePos);
    this.spikeMesh.visible = true;
    this.phase = 'planted';
    this.spikeFuseRemaining = MATCH_RULE_CONSTANTS.POST_PLANT_DURATION_SEC;
    this.spikeBeepTimer = 0.1;
    this.actionProgress = 0;
    this.actionLabel = null;

    // Task 1: All Attackers receive +300 credits on Spike plant
    if (this.playerTeam === 'attackers') {
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.plantReward);
    }
    this.actors.forEach((b) => {
      if (b.team === 'attackers') {
        b.credits = Math.min(ECONOMY.maxCredits, b.credits + ECONOMY.plantReward);
      }
    });

    this.roundBanner = {
      title: 'SPIKE PLANTED',
      subtitle: `${this.spikeSite}サイトにスパイクが設置された`,
      tone: 'attackers',
    };
    this.roundBannerTimer = 2.6;
    audioEngine.playSpikeBeep(true);
  }

  private assignUniqueBotPersonalitiesForRound() {
    const rolePool: ActorEntity['botRole'][] = ['entry', 'midControl', 'anchor', 'lurker', 'support'];
    const lanePool = [-1, 0, 1, -0.65, 0.65];
    const siteCount = Math.max(1, this.map.sites.length);

    const shuffle = <T,>(arr: T[]): T[] => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    };

    const assignGroup = (group: ActorEntity[]) => {
      const roles = shuffle(rolePool);
      const lanes = shuffle(lanePool);
      const baseSiteOffset = Math.floor(Math.random() * siteCount);

      group.forEach((bot, idx) => {
        const role = roles[idx % roles.length];
        bot.botRole = role;
        bot.laneBias = lanes[idx % lanes.length];
        bot.assignedSiteIdx = (baseSiteOffset + idx) % siteCount;
        bot.scanPhase = Math.random() * Math.PI * 2;
        bot.holdTimer = 0;
        bot.crouching = false;
        bot.wpOffsetX = (Math.random() - 0.5) * 2.2;
        bot.wpOffsetZ = (Math.random() - 0.5) * 2.2;

        if (role === 'entry') {
          bot.speedMult = 1.04 + Math.random() * 0.08;
          bot.startDelayTimer = Math.random() * 0.12;
          bot.combatStyle = Math.random() < 0.55 ? 'push' : 'strafe';
        } else if (role === 'midControl') {
          bot.speedMult = 0.96 + Math.random() * 0.08;
          bot.startDelayTimer = Math.random() * 0.18;
          bot.combatStyle = Math.random() < 0.6 ? 'jiggle' : 'strafe';
          bot.laneBias = (Math.random() - 0.5) * 0.4;
        } else if (role === 'anchor') {
          bot.speedMult = 0.90 + Math.random() * 0.08;
          bot.startDelayTimer = Math.random() * 0.15;
          bot.combatStyle = Math.random() < 0.62 ? 'crouch' : 'strafe';
        } else if (role === 'lurker') {
          bot.speedMult = 0.88 + Math.random() * 0.09;
          bot.startDelayTimer = Math.random() * 0.25;
          bot.combatStyle = Math.random() < 0.52 ? 'crouch' : 'jiggle';
          // Lurker deliberately takes the opposite site from the entry fragger
          bot.assignedSiteIdx = (baseSiteOffset + 1) % siteCount;
        } else {
          // support
          bot.speedMult = 0.92 + Math.random() * 0.08;
          bot.startDelayTimer = Math.random() * 0.2;
          bot.combatStyle = Math.random() < 0.5 ? 'strafe' : 'crouch';
        }
      });
    };

    if (this.mode === 'deathmatch') {
      assignGroup(this.actors);
    } else {
      assignGroup(this.actors.filter((b) => b.team === 'attackers'));
      const defBots = this.actors.filter((b) => b.team === 'defenders');
      assignGroup(defBots);
      // Task 3 Priority 4: Defenders spread 2 on Site A (idx 0), 1 on Mid (midControl), 2 on Site B (idx 1)
      const siteBIdx = Math.min(1, siteCount - 1);
      const defLayout: Array<{ role: ActorEntity['botRole']; siteIdx: number }> = [
        { role: 'anchor', siteIdx: 0 },
        { role: 'support', siteIdx: 0 },
        { role: 'midControl', siteIdx: 0 },
        { role: 'anchor', siteIdx: siteBIdx },
        { role: 'support', siteIdx: siteBIdx },
      ];
      defBots.forEach((bot, idx) => {
        const spec = defLayout[idx % defLayout.length];
        bot.botRole = spec.role;
        bot.assignedSiteIdx = spec.siteIdx;
      });
    }
  }

  /**
   * Snaps a Bot's feet onto the exact walkable 3D floor beneath it every movement frame.
   * Prevents floating, sinking, or stepping off into non-walkable void/interior geometry.
   * Returns false (and reverts XZ/Y) if the target spot has no valid walkable ground.
   */
  private groundBotToWorld(bot: ActorEntity, prevX: number, prevY: number, prevZ: number): boolean {
    if (this.driveArena) {
      const refY = Math.max(prevY, bot.pos.y);
      let groundY = this.driveArena.physics.getGroundHeight(
        bot.pos.x,
        bot.pos.z,
        refY,
        DRIVE_3D_STEP_HEIGHT + 0.35
      );
      if (groundY === null) {
        groundY = this.driveArena.physics.getGroundHeight(
          bot.pos.x,
          bot.pos.z,
          refY + 0.75,
          DRIVE_3D_STEP_HEIGHT + 1.1
        );
      }
      if (groundY === null) {
        return true;
      }
      if (refY - groundY > 2.4 || groundY - prevY > DRIVE_3D_STEP_HEIGHT + 0.38) {
        bot.pos.set(prevX, prevY, prevZ);
        return false;
      }
      bot.pos.y = groundY;
      return true;
    }
    const supportY = this.getSupportHeight(bot.pos.x, bot.pos.z, prevY + PLAYER_STEP_HEIGHT, PLAYER_RADIUS);
    if (supportY < -4.0 || prevY - supportY > 1.85) {
      bot.pos.set(prevX, prevY, prevZ);
      return false;
    }
    if (Math.abs(supportY - prevY) <= 1.45) {
      bot.pos.y = supportY;
    }
    return true;
  }

  private executeBotTacticalUtility(
    bot: ActorEntity,
    kind: BotUtilityKind,
    targetPos: Vec3Like | null,
    nowSec: number
  ): void {
    if (bot.utility[kind] <= 0 || bot.utilityCooldown > 0) return;
    if ((bot.suppressTimer ?? 0) > 0) return;
    bot.utility[kind] = Math.max(0, bot.utility[kind] - 1);
    bot.utilityCooldown = 4.2;
    bot.actionAnimTimer = 0.45;
    bot.actionAnimKind = 'ability';

    const aimPos = targetPos
      ? new THREE.Vector3(targetPos.x, Math.max(bot.pos.y, targetPos.y), targetPos.z)
      : bot.pos.clone().add(new THREE.Vector3(-Math.sin(bot.yaw) * 8, 0, -Math.cos(bot.yaw) * 8));
    const accentNum = parseInt((AGENTS[bot.agentId]?.accentHex || '#38bdf8').replace('#', ''), 16) || 0x38bdf8;

    if (kind === 'smoke') {
      this.spawnSmokeSphere(new THREE.Vector3(aimPos.x, aimPos.y + 1.5, aimPos.z), 3.6, 13.5, accentNum, 0x0f172a);
      audioEngine.playAbility('smoke');
    } else if (kind === 'flash') {
      const flashCenter = new THREE.Vector3(aimPos.x, aimPos.y + 2.0, aimPos.z);
      const botFlashSpec =
        getAbilitySpec(`${bot.agentId}_q`, 'flash').mechanic === 'flash'
          ? getAbilitySpec(`${bot.agentId}_q`, 'flash')
          : getAbilitySpec(`${bot.agentId}_e`, 'flash');
      this.detonateFlash(flashCenter, botFlashSpec.color ?? accentNum, 2.2, undefined, bot.agentId);
      audioEngine.playAbility('flash');
    } else if (kind === 'recon') {
      this.spawnReconWave(aimPos, bot.team, accentNum, 4.5);
      audioEngine.playAbility('recon');
    } else if (kind === 'delay') {
      if (bot.team === 'defenders') {
        this.spawnSlowField(aimPos, 4.4, 7.0, 0.45, accentNum, bot.team);
      } else {
        this.spawnDotPool(aimPos, 4.0, 5.5, 22, bot.team, bot.name, 0xf97316);
      }
      audioEngine.playAbility('shock');
    }

    this.botSoundSystem.emit('ability', bot.id, bot.team, { x: aimPos.x, y: aimPos.y, z: aimPos.z }, nowSec);
  }

  private collectVisibleEnemiesForBot(
    bot: ActorEntity
  ): Array<{ id: string; pos: Vec3Like; isSpikeCarrier: boolean }> {
    const visible: Array<{ id: string; pos: Vec3Like; isSpikeCarrier: boolean }> = [];
    // Task 1: Nearsight restricts vision radius to 5m
    const maxSight = (bot.nearsightTimer ?? 0) > 0 ? STATUS_CONSTANTS.NEARSIGHT_MAX_SIGHT_METERS : 32;
    if (this.playerAlive && bot.team !== this.playerTeam) {
      const dist = bot.pos.distanceTo(this.playerPos);
      if (
        dist < maxSight &&
        this.isTargetInBotPerception(bot, this.playerPos, dist) &&
        this.hasLineOfSight(bot.pos, this.playerPos)
      ) {
        visible.push({
          id: 'player',
          pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          isSpikeCarrier: this.spikeCarrierId === 'player' && this.spikeState === 'carried',
        });
      }
    }
    for (const other of this.actors) {
      if (!other.alive || other.team === bot.team) continue;
      const dist = bot.pos.distanceTo(other.pos);
      if (
        dist < Math.min(30, maxSight) &&
        this.isTargetInBotPerception(bot, other.pos, dist) &&
        this.hasLineOfSight(bot.pos, other.pos)
      ) {
        visible.push({
          id: other.id,
          pos: { x: other.pos.x, y: other.pos.y, z: other.pos.z },
          isSpikeCarrier: this.spikeCarrierId === other.id && this.spikeState === 'carried',
        });
      }
    }
    // Active enemy Yoru Fakeout decoys look identical to a real Yoru player so bots spot them as enemies
    for (const sk of this.seekers) {
      if (
        !sk.isYoruDecoy ||
        sk.dormant ||
        (sk.decoyFlashWindup ?? 0) > 0 ||
        sk.ownerTeam === bot.team ||
        !sk.deployableId
      ) {
        continue;
      }
      const dist = bot.pos.distanceTo(sk.pos);
      if (
        dist < Math.min(30, maxSight) &&
        this.isTargetInBotPerception(bot, sk.pos, dist) &&
        this.hasLineOfSight(bot.pos, sk.pos)
      ) {
        visible.push({
          id: sk.deployableId,
          pos: { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z },
          isSpikeCarrier: false,
        });
      }
    }
    return visible;
  }

  private updateSoloBots(dt: number) {
    if (this.mode === 'practice') {
      this.updatePracticeBots(dt);
      return;
    }

    const nowSec = performance.now() * 0.001;
    this.botSoundSystem.prune(nowSec);

    // Precompute map mid coordinate for tactical staging & flanking calculations
    let midX = 0;
    let midZ = 0;
    if (this.map.waypoints.length > 0) {
      for (const w of this.map.waypoints) {
        midX += w.x;
        midZ += w.z;
      }
      midX /= this.map.waypoints.length;
      midZ /= this.map.waypoints.length;
    }
    const mapMid: Vec3Like = { x: midX, y: 0, z: midZ };

    // Build reusable lightweight BotEntityView arrays per team
    const buildAlliesView = (team: Team): BotEntityView[] => {
      const list: BotEntityView[] = this.actors
        .filter((a) => a.team === team)
        .map((a) => ({
          id: a.id,
          team: a.team,
          agentId: a.agentId,
          alive: a.alive,
          isBot: true,
          hp: a.hp,
          pos: { x: a.pos.x, y: a.pos.y, z: a.pos.z },
          botRole: a.botRole,
          assignedSiteIdx: a.assignedSiteIdx,
          laneBias: a.laneBias,
          utility: a.utility,
          utilityCooldown: a.utilityCooldown,
          defusingProgress: a.defusingProgress,
          plantingProgress: a.plantingProgress,
        }));
      if (this.playerTeam === team) {
        list.push({
          id: 'player',
          team: this.playerTeam,
          agentId: this.playerAgent,
          alive: this.playerAlive,
          isBot: false,
          hp: this.hp,
          pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          botRole: 'entry',
          assignedSiteIdx: 0,
          laneBias: 0,
          utility: { smoke: 0, flash: 0, recon: 0, delay: 0 },
          utilityCooldown: 99,
          defusingProgress: this.actionLabel?.includes('解除') ? this.actionProgress : 0,
          plantingProgress: this.actionLabel?.includes('設置') ? this.actionProgress : 0,
        });
      }
      return list;
    };

    const attackerAllies = buildAlliesView('attackers');
    const defenderAllies = buildAlliesView('defenders');
    const aliveAttackersCount = attackerAllies.filter((a) => a.alive).length;
    const aliveDefendersCount = defenderAllies.filter((a) => a.alive).length;

    for (const bot of this.actors) {
      if (!bot.alive) {
        bot.model.updateHitFlash?.(dt);
        bot.model.updateMuzzleFlash?.(dt);
        // Smooth ragdoll collapse animation before transitioning into the 2.0s dog-tag pillar
        if (bot.deathAnimTimer && bot.deathAnimTimer > 0) {
          bot.deathAnimTimer += dt;
          const fallT = THREE.MathUtils.clamp(bot.deathAnimTimer / 0.42, 0, 1);
          const easeOut = 1 - (1 - fallT) * (1 - fallT);
          this.applyActorDeathCollapse(bot, dt, easeOut, 0.28, 0.16, -1);
          if (bot.deathAnimTimer >= 2.0) {
            bot.model.root.visible = false;
            bot.deathAnimTimer = 0;
          }
        }
        if (this.mode === 'deathmatch') {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            const sp =
              this.map.deathmatchSpawns[Math.floor(Math.random() * this.map.deathmatchSpawns.length)];
            const occupied = [
              ...(this.playerAlive ? [{ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z }] : []),
              ...this.actors
                .filter((a) => a.id !== bot.id && a.alive)
                .map((a) => ({ x: a.pos.x, y: a.pos.y, z: a.pos.z })),
            ];
            const safe = this.resolveSafeArenaSpawn(sp, occupied, 1.8);
            bot.pos.copy(safe);
            bot.hp = 100;
            bot.shield = 25;
            bot.alive = true;
            bot.crouching = false;
            bot.holdTimer = 0;
            bot.flinchTimer = 0;
            bot.deathAnimTimer = 0;
            bot.velX = 0;
            bot.velZ = 0;
            bot.walkPhase = Math.random() * Math.PI * 2;
            bot.idleOffset = Math.random() * 12;
            bot.waypointTarget = null;
            bot.lastWaypointId = null;
            bot.model.root.visible = true;
            bot.model.root.position.copy(bot.pos);
            bot.model.root.rotation.set(0, bot.yaw, 0);
            bot.model.updateLocomotion?.({
              walkPhase: bot.walkPhase,
              speedRatio: 0,
              localMoveX: 0,
              localMoveZ: -1,
              idleTime: bot.idleOffset,
              dt: 0.016,
              isDead: false,
              weaponCategory: getWeaponAnimCategory(bot.weaponId),
            });
            this.deathMarkers?.removeForActor(bot.id);
          }
        }
        continue;
      }

      // Subtle root pitch assist during hit flinch (primary recoil handled smoothly by CharacterAnimationController)
      if (bot.flinchTimer && bot.flinchTimer > 0) {
        const fRatio = THREE.MathUtils.clamp(bot.flinchTimer / 0.28, 0, 1);
        bot.model.root.rotation.x = THREE.MathUtils.damp(
          bot.model.root.rotation.x,
          -Math.sin(fRatio * Math.PI) * 0.08,
          18,
          dt
        );
      } else if (Math.abs(bot.model.root.rotation.x) > 0.002) {
        bot.model.root.rotation.x = THREE.MathUtils.damp(bot.model.root.rotation.x, 0, 14, dt);
      }

      if (bot.reconTimer > 0) bot.reconTimer = Math.max(0, bot.reconTimer - dt);
      if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);
      if (bot.alertTimer > 0) bot.alertTimer = Math.max(0, bot.alertTimer - dt);
      if (bot.utilityCooldown > 0) bot.utilityCooldown = Math.max(0, bot.utilityCooldown - dt);
      if ((bot.vulnerableTimer ?? 0) > 0) bot.vulnerableTimer = Math.max(0, (bot.vulnerableTimer ?? 0) - dt);
      if ((bot.stunTimer ?? 0) > 0) bot.stunTimer = Math.max(0, (bot.stunTimer ?? 0) - dt);
      if ((bot.suppressTimer ?? 0) > 0) bot.suppressTimer = Math.max(0, (bot.suppressTimer ?? 0) - dt);
      if ((bot.hinderTimer ?? 0) > 0) bot.hinderTimer = Math.max(0, (bot.hinderTimer ?? 0) - dt);
      if ((bot.disarmPrimaryTimer ?? 0) > 0) bot.disarmPrimaryTimer = Math.max(0, (bot.disarmPrimaryTimer ?? 0) - dt);
      if ((bot.nearsightTimer ?? 0) > 0) bot.nearsightTimer = Math.max(0, (bot.nearsightTimer ?? 0) - dt);
      if ((bot.deafenTimer ?? 0) > 0) bot.deafenTimer = Math.max(0, (bot.deafenTimer ?? 0) - dt);
      if ((bot.detainTimer ?? 0) > 0) bot.detainTimer = Math.max(0, (bot.detainTimer ?? 0) - dt);
      if ((bot.decayTimer ?? 0) > 0) {
        bot.decayTimer = Math.max(0, (bot.decayTimer ?? 0) - dt);
      } else if ((bot.decayAmount ?? 0) > 0 && bot.alive) {
        const rec = Math.min(bot.decayAmount ?? 0, STATUS_CONSTANTS.DECAY_RECOVERY_PER_SEC * dt);
        bot.decayAmount = Math.max(0, (bot.decayAmount ?? 0) - rec);
        bot.hp = Math.min(bot.maxHp, bot.hp + rec);
      }
      if ((bot.dashTimer ?? 0) > 0) {
        bot.dashTimer = Math.max(0, (bot.dashTimer ?? 0) - dt);
        const prevDX = bot.pos.x;
        const prevDY = bot.pos.y;
        const prevDZ = bot.pos.z;
        this.moveAndSlide(bot.pos, (bot.dashVelX ?? 0) * dt, (bot.dashVelZ ?? 0) * dt, PLAYER_RADIUS);
        this.groundBotToWorld(bot, prevDX, prevDY, prevDZ);
      }

      if (!this.isSpectating()) {
        bot.model.reconShell.visible = bot.reconTimer > 0;
      }

      if (this.phase === 'buy') {
        bot.tacticalState = BotTacticalState.BUY_PHASE;
        bot.velX = 0;
        bot.velZ = 0;
        // Each bot looks around & shifts stance independently during buy phase
        const lookWave = Math.sin(nowSec * (0.55 + (bot.speedMult - 0.8) * 1.4) + bot.scanPhase);
        bot.yaw = this.lerpAngle(bot.yaw, bot.scanBaseYaw + lookWave * 0.36, dt * 2.5);
        bot.pitch = THREE.MathUtils.damp(bot.pitch, 0, 6, dt);
        bot.crouching = bot.botRole === 'anchor' && lookWave > 0.65;
        this.applyActorLocomotion(bot, 0, 0, dt, false);
        continue;
      }

      // Levitated enemies (Hush X Suspension) cannot shoot or move horizontally while airborne!
      if (this.levitateTimers.has(bot.id)) {
        this.applyActorLocomotion(bot, 0, 0, dt, false);
        continue;
      }

      const prevX = bot.pos.x;
      const prevY = bot.pos.y;
      const prevZ = bot.pos.z;

      const visibleEnemies = this.collectVisibleEnemiesForBot(bot);
      // Task 1: Deafen blocks audio perception
      const heardEnemySounds =
        (bot.deafenTimer ?? 0) > 0
          ? []
          : this.botSoundSystem.queryAudibleForBot(
              { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
              bot.team,
              nowSec
            );
      if (heardEnemySounds.length > 0) {
        bot.alertTimer = Math.max(bot.alertTimer, 1.8);
      }

      const alliesView = bot.team === 'attackers' ? attackerAllies : defenderAllies;
      const selfView = alliesView.find((a) => a.id === bot.id) || {
        id: bot.id,
        team: bot.team,
        agentId: bot.agentId,
        alive: bot.alive,
        hp: bot.hp,
        pos: { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
        botRole: bot.botRole,
        assignedSiteIdx: bot.assignedSiteIdx,
        laneBias: bot.laneBias,
        utility: bot.utility,
        utilityCooldown: bot.utilityCooldown,
        defusingProgress: bot.defusingProgress,
        plantingProgress: bot.plantingProgress,
      };

      const activeHazards = [
        ...this.dotPools.map((p) => ({
          pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
          radius: p.radius,
          ownerTeam: p.ownerTeam,
          dps: p.dps,
        })),
        ...this.slowFields.map((s) => ({
          pos: { x: s.pos.x, y: s.pos.y, z: s.pos.z },
          radius: s.radius,
          ownerTeam: s.ownerTeam || bot.team,
          dps: 12,
        })),
      ];
      const incomingFlashes = this.projectiles
        .filter((p) => p.kind === 'flash' || p.kind === 'wave_blind')
        .map((p) => ({
          pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
          ownerTeam: p.ownerTeam,
          detonateAtSec: nowSec + p.life,
        }));
      const enemyDeployables = this.deployables
        .filter((d) => d.hp > 0 && d.ownerTeam !== bot.team)
        .map((d) => ({
          id: d.id,
          pos: { x: d.pos.x, y: d.pos.y, z: d.pos.z },
          ownerTeam: d.ownerTeam,
          hp: d.hp,
        }));

      // Compute human ally leadership & co-op spotted enemies so ally bots accompany the player
      // and fight enemies together without copying the player's exact path/inputs!
      let allyHumanLeader: BotWorldContext['allyHumanLeader'] = null;
      let allySpottedEnemies: BotWorldContext['allySpottedEnemies'] = undefined;
      if (this.mode === 'tactical' && bot.team === this.playerTeam && this.playerAlive) {
        const spotted: Array<{ id: string; pos: Vec3Like }> = [];
        let playerCombatTarget: Vec3Like | null = null;
        let closestEnemyToPlayer = 26.0;
        for (const candidate of this.actors) {
          if (!candidate.alive || candidate.team === this.playerTeam) continue;
          const dPlayer = candidate.pos.distanceTo(this.playerPos);
          if (dPlayer < 30 && this.hasLineOfSight(this.playerPos, candidate.pos)) {
            const p = { x: candidate.pos.x, y: candidate.pos.y, z: candidate.pos.z };
            spotted.push({ id: candidate.id, pos: p });
            if (dPlayer < closestEnemyToPlayer) {
              closestEnemyToPlayer = dPlayer;
              playerCombatTarget = p;
            }
          }
        }
        allyHumanLeader = {
          id: 'player',
          pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          yaw: this.playerYaw,
          alive: true,
          combatTargetPos: playerCombatTarget,
          inCombat: Boolean(playerCombatTarget),
        };
        if (spotted.length > 0) {
          allySpottedEnemies = spotted;
        }
      }

      const worldCtx: BotWorldContext = {
        mode: this.mode,
        phase: this.phase === 'lobby' ? 'buy' : this.phase,
        nowSec,
        roundNumber: this.roundNumber,
        mapId: this.currentMapId,
        sites: this.map.sites,
        waypoints: this.map.waypoints,
        mapMid,
        spikeState: this.spikeState,
        spikeCarrierId: this.spikeCarrierId,
        spikePos: { x: this.spikePos.x, y: this.spikePos.y, z: this.spikePos.z },
        spikeSite: this.spikeSite,
        spikeFuseRemaining: this.spikeFuseRemaining,
        spikeHalfDefused: this.spikeHalfDefused,
        allies: alliesView,
        visibleEnemies,
        aliveEnemyCount: bot.team === 'attackers' ? aliveDefendersCount : aliveAttackersCount,
        heardEnemySounds,
        activeHazards,
        incomingFlashes,
        enemyDeployables,
        allyHumanLeader,
        allySpottedEnemies,
      };

      const decision = BotTacticalDecisionEngine.decide(
        selfView,
        worldCtx,
        this.teamBlackboards[bot.team],
        this.botSoundSystem
      );

      bot.tacticalState = decision.state;
      bot.tacticalGoalPos = decision.goalPos;
      bot.tacticalLookPos = decision.lookAtPos;
      bot.isWalking = decision.shouldWalk;

      // Task 3 Priority 2: 180-degree flash turn-away takes instant look override
      if (decision.evadingFlashPos && decision.lookAtPos) {
        const turnAwayYaw = Math.atan2(
          -(decision.lookAtPos.x - bot.pos.x),
          -(decision.lookAtPos.z - bot.pos.z)
        );
        bot.yaw = this.lerpAngle(bot.yaw, turnAwayYaw, dt * 16.0);
      }

      // Task 3 Priority 4: Duelist synchronized entry dash into site after Smoke -> Flash
      if (
        decision.wantEntryDash &&
        decision.goalPos &&
        (bot.dashTimer ?? 0) <= 0 &&
        (bot.suppressTimer ?? 0) <= 0 &&
        (bot.detainTimer ?? 0) <= 0
      ) {
        const ddx = decision.goalPos.x - bot.pos.x;
        const ddz = decision.goalPos.z - bot.pos.z;
        const dLen = Math.hypot(ddx, ddz);
        if (dLen > 0.5) {
          bot.dashTimer = 0.28;
          bot.dashVelX = (ddx / dLen) * 16.5;
          bot.dashVelZ = (ddz / dLen) * 16.5;
          audioEngine.playAbility('dash');
        }
      }

      // Deploy real tactical utility (Smoke / Flash / Recon / Delay) when ordered by the tactical tree
      if (decision.wantUtility && bot.blindTimer <= 0) {
        this.executeBotTacticalUtility(bot, decision.wantUtility, decision.utilityTargetPos, nowSec);
      }

      // Pick up dropped spike when attacker reaches it
      if (
        this.mode === 'tactical' &&
        bot.team === 'attackers' &&
        this.spikeState === 'dropped' &&
        Math.hypot(bot.pos.x - this.spikePos.x, bot.pos.z - this.spikePos.z) < 1.85
      ) {
        this.spikeState = 'carried';
        this.spikeCarrierId = bot.id;
        this.spikeMesh.visible = false;
      }

      const target = this.findBestTargetForBot(bot);
      bot.spottedByPlayer = this.canPlayerSeeActor(bot);
      const diff = this.customMatchConfig?.botDifficulty ?? this.settings.botDifficulty ?? 'normal';

      // Task 3 Priority 2: If no enemy player/bot is visible, shoot and destroy detected enemy deployables (eyes/recon darts/cameras/turrets)
      if (!target && decision.targetDeployableId && bot.blindTimer <= 0) {
        const dep = this.deployables.find((d) => d.id === decision.targetDeployableId);
        if (dep && dep.hp > 0) {
          const dx = dep.pos.x - bot.pos.x;
          const dz = dep.pos.z - bot.pos.z;
          bot.yaw = this.lerpAngle(bot.yaw, Math.atan2(-dx, -dz), dt * 8.0);
          bot.fireCooldown -= dt;
          if (bot.fireCooldown <= 0) {
            bot.fireCooldown = 0.22;
            const origin = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.42, bot.pos.z);
            this.spawnTracer(origin, dep.pos, 0xff9466);
            this.damageDeployable(dep.id, WEAPONS[bot.weaponId].damageBody);
          }
        }
      }

      if (
        target &&
        !decision.evadingFlashPos &&
        decision.state !== BotTacticalState.SURVIVAL_EVADE_HAZARD &&
        bot.blindTimer <= 0 &&
        (bot.detainTimer ?? 0) <= 0 &&
        (bot.stunTimer ?? 0) <= 0.6
      ) {
        // Engage with strict VALORANT Stop-and-Shoot (Counter-Strafing)
        bot.tacticalState = BotTacticalState.COMBAT_STOP_AND_SHOOT;
        bot.holdTimer = 0;
        bot.startDelayTimer = 0;
        bot.plantingProgress = 0;
        bot.defusingProgress = 0;

        const dx = target.pos.x - bot.pos.x;
        const dz = target.pos.z - bot.pos.z;
        const targetYaw = Math.atan2(-dx, -dz);
        const baseTurn =
          diff === 'radiant' ? 6.4 : diff === 'hard' ? 5.0 : diff === 'easy' ? 2.6 : 3.4;
        const turnSpeed = baseTurn * (0.88 + (bot.speedMult - 0.8) * 0.6);
        bot.yaw = this.lerpAngle(bot.yaw, targetYaw, dt * turnSpeed);

        // Lock vertical aim strictly on enemy headshot height (accounting for elevation & crouch)
        const targetPitch = BotAimHeadliner.computeHeadlinePitch(
          { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
          bot.crouching,
          { x: target.pos.x, y: target.pos.y, z: target.pos.z },
          target.crouching
        );
        bot.pitch = THREE.MathUtils.damp(bot.pitch, targetPitch, turnSpeed * 1.25, dt);

        bot.reactionTimer -= dt;
        const reactionReady = bot.reactionTimer <= 0;
        const dist = Math.hypot(dx, dz);

        const motionState = {
          velX: bot.velX,
          velZ: bot.velZ,
          strafeDir: bot.strafeDir,
          strafeTimer: bot.strafeTimer,
          burstPause: bot.burstPause,
          isStoppingForShot: bot.isStoppingForShot,
        };
        const stopStep = BotStopAndShootController.stepCombatMotion(
          motionState,
          bot.yaw,
          dist,
          bot.combatStyle,
          bot.weaponId,
          bot.speedMult,
          reactionReady,
          dt
        );
        bot.velX = motionState.velX;
        bot.velZ = motionState.velZ;
        bot.strafeDir = motionState.strafeDir;
        bot.strafeTimer = motionState.strafeTimer;
        bot.isStoppingForShot = motionState.isStoppingForShot;
        bot.crouching = stopStep.crouching;

        if (Math.hypot(stopStep.stepX, stopStep.stepZ) > 0.001) {
          this.moveAndSlide(bot.pos, stopStep.stepX, stopStep.stepZ, PLAYER_RADIUS);
          const grounded = this.groundBotToWorld(bot, prevX, prevY, prevZ);
          const actualMoved = Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ);
          if (!grounded || actualMoved < Math.hypot(stopStep.stepX, stopStep.stepZ) * 0.25) {
            bot.strafeDir *= -1;
            bot.velX = 0;
            bot.velZ = 0;
          }
        }

        // Strict Stop-and-Shoot: bot MUST reach stopped speed (<= 0.25 m/s) before pulling the trigger!
        if (reactionReady) {
          if (bot.burstPause > 0) {
            bot.burstPause = Math.max(0, bot.burstPause - dt);
          } else if (stopStep.isStopped) {
            this.updateBotFiring(bot, target, dt, false, stopStep.movementSpread);
          }
        }

        const emitCombatSteps = stopStep.horizSpeed > 3.1 && !bot.crouching;
        this.applyActorLocomotion(bot, bot.pos.x - prevX, bot.pos.z - prevZ, dt, emitCombatSteps);
        continue;
      } else {
        // Approachable reaction speed so players comfortably react and win gunfights
        const baseReact =
          diff === 'radiant' ? 0.36 : diff === 'hard' ? 0.58 : diff === 'easy' ? 1.25 : 0.92;
        const reactJitter =
          diff === 'radiant' ? 0.14 : diff === 'hard' ? 0.24 : diff === 'easy' ? 0.45 : 0.38;
        const roleReactBonus =
          bot.botRole === 'anchor' || decision.holdPosition ? -0.05 : bot.botRole === 'lurker' ? 0.05 : 0;
        const minReact = diff === 'radiant' ? 0.2 : 0.35;
        bot.reactionTimer = Math.max(minReact, baseReact + roleReactBonus + Math.random() * reactJitter);
        bot.duelShotsFired = 0;
        this.updateBotNavigation(bot, dt, decision, nowSec);
      }

      const movedX = bot.pos.x - prevX;
      const movedZ = bot.pos.z - prevZ;
      const actualSpeed = Math.hypot(movedX, movedZ) / Math.max(dt, 0.001);
      bot.velX = movedX / Math.max(dt, 0.001);
      bot.velZ = movedZ / Math.max(dt, 0.001);

      // Shift-Walking & Crouching emit ZERO footsteps (both audio & BotSoundSystem)
      const isAudibleRunning = !bot.isWalking && !bot.crouching && actualSpeed > 3.1;
      const prevStride = Math.floor(bot.walkPhase / Math.PI);
      this.applyActorLocomotion(bot, movedX, movedZ, dt, isAudibleRunning);
      const nextStride = Math.floor(bot.walkPhase / Math.PI);
      if (isAudibleRunning && nextStride !== prevStride) {
        this.botSoundSystem.emit(
          'footstep',
          bot.id,
          bot.team,
          { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
          nowSec
        );
      }
    }
  }

  private updatePracticeBots(dt: number) {
    const cfg = this.practiceController.getConfig();
    const timerJustCompleted = this.practiceController.tick(dt);
    if (timerJustCompleted) {
      const st = this.practiceController.getStats();
      this.roundBanner = {
        title: 'SESSION COMPLETE',
        subtitle: `SCORE ${st.score} | KILLS ${st.kills} | ACC ${st.accuracyPct}% | HS ${st.headshotPct}%`,
        tone: 'neutral',
      };
      this.roundBannerTimer = 4.2;
      audioEngine.playRoundResult(true);
    }

    const total = this.actors.length;
    const rightX = -this.practiceForwardDir.z;
    const rightZ = this.practiceForwardDir.x;

    for (let idx = 0; idx < total; idx++) {
      const bot = this.actors[idx];
      if (!bot.alive) {
        bot.model.updateHitFlash?.(dt);
        bot.model.updateMuzzleFlash?.(dt);
        if (bot.deathAnimTimer && bot.deathAnimTimer > 0) {
          bot.deathAnimTimer += dt;
          const fallT = THREE.MathUtils.clamp(bot.deathAnimTimer / 0.27, 0, 1);
          const easeOut = 1 - (1 - fallT) * (1 - fallT);
          this.applyActorDeathCollapse(bot, dt, easeOut, 0.30, 0.14, -1);
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          this.placePracticeBotAtSlot(bot, idx, total);
          if (cfg.botMotion === 'corner_peek') {
            this.rebuildPracticePeekCovers();
          }
        }
        continue;
      }

      if (bot.reconTimer > 0) bot.reconTimer = Math.max(0, bot.reconTimer - dt);
      if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);
      bot.model.reconShell.visible = bot.reconTimer > 0;
      bot.spottedByPlayer = true;

      // Always face player cleanly (both horizontal yaw and vertical elevation pitch)
      const dx = this.playerPos.x - bot.pos.x;
      const dz = this.playerPos.z - bot.pos.z;
      bot.yaw = Math.atan2(-dx, -dz);
      const botEyeY = bot.pos.y + (bot.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT);
      const playerEyeY = this.playerPos.y + this.eyeHeight;
      const targetPracticePitch = THREE.MathUtils.clamp(
        Math.atan2(playerEyeY - botEyeY, Math.max(0.5, Math.hypot(dx, dz))),
        -1.0,
        1.0
      );
      bot.pitch = THREE.MathUtils.damp(bot.pitch, targetPracticePitch, 8, dt);

      const prevX = bot.pos.x;
      const prevY = bot.pos.y;
      const prevZ = bot.pos.z;
      const slot = this.practiceController.getSlot(bot.id);
      if (slot && (cfg.subMode === 'flick' || cfg.subMode === 'random')) {
        const diffMeta = PRACTICE_DIFFICULTY_PRESETS[cfg.difficulty ?? 'medium'];
        const exposureLimitMs =
          diffMeta.exposureSec * 1000 * (cfg.subMode === 'flick' ? 1.15 : 2.35);
        if (performance.now() - slot.spawnedAtMs > exposureLimitMs) {
          this.placePracticeBotAtSlot(bot, idx, total);
          continue;
        }
      }

      // Independent Random Crouch toggle during gunfights & practice movement
      if (slot) {
        if (cfg.randomCrouch) {
          slot.crouchTimer -= dt;
          if (slot.crouchTimer <= 0) {
            const shouldCrouch = bot.crouching ? Math.random() < 0.22 : Math.random() < 0.65;
            bot.crouching = shouldCrouch;
            slot.crouchTimer = shouldCrouch
              ? 0.42 + Math.random() * 0.58
              : 0.72 + Math.random() * 1.18;
          }
        } else if (bot.crouching) {
          bot.crouching = false;
        }
      }

      const crouchSpeedMult = bot.crouching ? 0.56 : 1.0;

      if (slot && cfg.botMotion === 'strafe_shoot') {
        // Practical Strafe Shooting: sprint strafe (audible 3D footsteps when standing & >= 2.7 m/s) -> crisp counter-strafe stop (silent) -> burst fire -> reverse strafe
        const strafePace = cfg.botSpeed >= 2.7 ? Math.max(cfg.botSpeed, 3.55) : cfg.botSpeed;
        const baseSpeed = strafePace * (0.94 + (idx % 5) * 0.04) * crouchSpeedMult;
        slot.phaseTimer -= dt;
        if (slot.behaviorPhase !== 'pause_shoot') {
          bot.isStoppingForShot = false;
          const moveStep = baseSpeed * dt * slot.strafeDir;
          this.moveAndSlide(bot.pos, rightX * moveStep, rightZ * moveStep, PLAYER_RADIUS);
          const grounded = this.groundBotToWorld(bot, prevX, prevY, prevZ);
          const dFromAnchor = Math.hypot(bot.pos.x - slot.anchorX, bot.pos.z - slot.anchorZ);
          if (!grounded || dFromAnchor > 3.4 + (idx % 3) * 0.4) {
            slot.strafeDir *= -1;
          }
          if (slot.phaseTimer <= 0) {
            slot.behaviorPhase = 'pause_shoot';
            slot.phaseTimer = 0.44 + Math.random() * 0.34;
            slot.burstShotsRemaining = 2 + Math.floor(Math.random() * 2);
            slot.shotCooldown = 0.07;
          }
        } else {
          // Crisp counter-strafe hold & burst fire
          bot.isStoppingForShot = true;
          slot.shotCooldown -= dt;
          if (slot.burstShotsRemaining > 0 && slot.shotCooldown <= 0) {
            this.firePracticeBotShot(bot);
            slot.burstShotsRemaining -= 1;
            slot.shotCooldown = 0.125;
          }
          if (slot.phaseTimer <= 0) {
            slot.behaviorPhase = 'move';
            slot.strafeDir *= -1;
            slot.phaseTimer = 0.6 + (idx % 4) * 0.14 + Math.random() * 0.5;
          }
        }
      } else if (slot && cfg.botMotion === 'corner_peek') {
        // Practical Corner Peek / Swing: hide behind virtual cover -> wide/jiggle swing out -> stop & shoot -> retreat
        const peekSpeed = Math.max(cfg.botSpeed, 3.6) * (0.94 + (idx % 3) * 0.08) * crouchSpeedMult;
        const hideX = slot.cornerCoverX - rightX * slot.peekSide * 0.2;
        const hideZ = slot.cornerCoverZ - rightZ * slot.peekSide * 0.2;
        const swingX = slot.cornerCoverX + rightX * slot.peekSide * slot.peekSwingDist;
        const swingZ = slot.cornerCoverZ + rightZ * slot.peekSide * slot.peekSwingDist;

        if (slot.behaviorPhase === 'corner_hide') {
          bot.isStoppingForShot = false;
          slot.phaseTimer -= dt;
          const toHideX = hideX - bot.pos.x;
          const toHideZ = hideZ - bot.pos.z;
          const distHide = Math.hypot(toHideX, toHideZ);
          if (distHide > 0.12) {
            const step = Math.min(distHide, peekSpeed * dt);
            this.moveAndSlide(bot.pos, (toHideX / distHide) * step, (toHideZ / distHide) * step, PLAYER_RADIUS);
            this.groundBotToWorld(bot, prevX, prevY, prevZ);
          }
          if (slot.phaseTimer <= 0) {
            // Mix wide-swings and tight jiggle peeks
            slot.peekSwingDist = Math.random() < 0.35 ? 1.2 : 1.85 + Math.random() * 0.55;
            slot.behaviorPhase = 'corner_swing';
            slot.phaseTimer = 1.1;
          }
        } else if (slot.behaviorPhase === 'corner_swing') {
          bot.isStoppingForShot = false;
          slot.phaseTimer -= dt;
          const toSwingX = swingX - bot.pos.x;
          const toSwingZ = swingZ - bot.pos.z;
          const distSwing = Math.hypot(toSwingX, toSwingZ);
          if (distSwing > 0.14 && slot.phaseTimer > 0) {
            const step = Math.min(distSwing, peekSpeed * 1.18 * dt);
            this.moveAndSlide(
              bot.pos,
              (toSwingX / distSwing) * step,
              (toSwingZ / distSwing) * step,
              PLAYER_RADIUS
            );
            this.groundBotToWorld(bot, prevX, prevY, prevZ);
          } else {
            slot.behaviorPhase = 'corner_hold';
            slot.phaseTimer = 0.62 + Math.random() * 0.52;
            slot.burstShotsRemaining = 2;
            slot.shotCooldown = 0.09;
          }
        } else if (slot.behaviorPhase === 'corner_hold') {
          bot.isStoppingForShot = true;
          slot.phaseTimer -= dt;
          slot.shotCooldown -= dt;
          if (slot.burstShotsRemaining > 0 && slot.shotCooldown <= 0) {
            this.firePracticeBotShot(bot);
            slot.burstShotsRemaining -= 1;
            slot.shotCooldown = 0.13;
          }
          if (slot.phaseTimer <= 0) {
            slot.behaviorPhase = 'corner_retreat';
            slot.phaseTimer = 1.1;
          }
        } else {
          // corner_retreat
          bot.isStoppingForShot = false;
          slot.phaseTimer -= dt;
          const toHideX = hideX - bot.pos.x;
          const toHideZ = hideZ - bot.pos.z;
          const distHide = Math.hypot(toHideX, toHideZ);
          if (distHide > 0.14 && slot.phaseTimer > 0) {
            const step = Math.min(distHide, peekSpeed * 1.05 * dt);
            this.moveAndSlide(
              bot.pos,
              (toHideX / distHide) * step,
              (toHideZ / distHide) * step,
              PLAYER_RADIUS
            );
            this.groundBotToWorld(bot, prevX, prevY, prevZ);
          } else {
            slot.behaviorPhase = 'corner_hide';
            slot.phaseTimer = 0.52 + Math.random() * 0.65;
          }
        }
      } else if (slot && cfg.botSpeed > 0.05 && cfg.botMotion !== 'static') {
        bot.isStoppingForShot = false;
        slot.strafeTimer -= dt;
        if (slot.strafeTimer <= 0) {
          slot.strafeDir =
            cfg.botMotion === 'random' ? (Math.random() < 0.5 ? -1 : 1) : -slot.strafeDir;
          // Distinct timing per bot so practice targets never sway in lockstep
          slot.strafeTimer =
            cfg.botMotion === 'random'
              ? 0.32 + Math.random() * 0.9
              : 0.72 + (idx % 4) * 0.18 + Math.random() * 0.42;
        }
        const individualSpeed = cfg.botSpeed * (0.86 + (idx % 5) * 0.075) * crouchSpeedMult;
        const moveStep = individualSpeed * dt * slot.strafeDir;
        let mx = rightX * moveStep;
        let mz = rightZ * moveStep;
        if (cfg.botMotion === 'random') {
          const depthOsc =
            Math.sin(performance.now() * (0.0017 + (idx % 3) * 0.0004) + idx * 1.9) *
            individualSpeed *
            0.28 *
            dt;
          mx += this.practiceForwardDir.x * depthOsc;
          mz += this.practiceForwardDir.z * depthOsc;
        }
        this.moveAndSlide(bot.pos, mx, mz, PLAYER_RADIUS);
        const grounded = this.groundBotToWorld(bot, prevX, prevY, prevZ);
        const dFromAnchor = Math.hypot(bot.pos.x - slot.anchorX, bot.pos.z - slot.anchorZ);
        if (!grounded || dFromAnchor > 3.6 + (idx % 3) * 0.45) {
          slot.strafeDir *= -1;
        }
      } else {
        bot.isStoppingForShot = true;
      }

      const pDx = bot.pos.x - prevX;
      const pDz = bot.pos.z - prevZ;
      const pSpeed = Math.hypot(pDx, pDz) / Math.max(dt, 0.001);
      bot.isWalking =
        !bot.crouching &&
        !bot.isStoppingForShot &&
        pSpeed > 0.15 &&
        pSpeed <= SPRINT_FOOTSTEP_SPEED_THRESHOLD;
      const emitPracticeFootsteps = shouldEmitActorFootstep({
        isMoving: pSpeed > 0.15,
        isCrouching: bot.crouching,
        isWalking: bot.isWalking,
        moveSpeed: pSpeed,
        isStoppingForShot: bot.isStoppingForShot,
      });
      this.applyActorLocomotion(bot, pDx, pDz, dt, emitPracticeFootsteps);
    }
  }

  private isTargetInBotPerception(bot: ActorEntity, targetPos: THREE.Vector3, dist: number): boolean {
    if (dist < 7.5 || bot.alertTimer > 0) return true;
    const dx = targetPos.x - bot.pos.x;
    const dz = targetPos.z - bot.pos.z;
    const horiz = Math.hypot(dx, dz);
    if (horiz < 0.01) return true;
    // Character forward vector is (-sin(yaw), -cos(yaw)); ~135° human forward FOV
    const fwdX = -Math.sin(bot.yaw);
    const fwdZ = -Math.cos(bot.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / horiz;
    return dot > -0.18;
  }

  private findBestTargetForBot(
    bot: ActorEntity
  ): {
    id: string;
    pos: THREE.Vector3;
    isPlayer: boolean;
    crouching: boolean;
    isDecoy?: boolean;
    deployableId?: string;
  } | null {
    let best: {
      id: string;
      pos: THREE.Vector3;
      isPlayer: boolean;
      crouching: boolean;
      isDecoy?: boolean;
      deployableId?: string;
      dist: number;
    } | null = null;

    // Task 1: Nearsight restricts vision radius to 5m
    const maxSight = (bot.nearsightTimer ?? 0) > 0 ? STATUS_CONSTANTS.NEARSIGHT_MAX_SIGHT_METERS : 32;

    const playerInvisible =
      this.yoruDriftTimer > 0 || (this.reynaDismissTimer > 0 && this.reynaEmpressTimer > 0);
    if (this.playerAlive && !playerInvisible && bot.team !== this.playerTeam) {
      const dist = bot.pos.distanceTo(this.playerPos);
      if (
        dist < maxSight &&
        this.isTargetInBotPerception(bot, this.playerPos, dist) &&
        this.hasLineOfSight(bot.pos, this.playerPos)
      ) {
        best = {
          id: 'player',
          pos: this.playerPos,
          isPlayer: true,
          crouching: this.isActionHeld('crouch'),
          dist,
        };
      }
    }

    for (const other of this.actors) {
      if (!other.alive || other.team === bot.team) continue;
      const dist = bot.pos.distanceTo(other.pos);
      if (
        dist < Math.min(30, maxSight) &&
        (!best || dist < best.dist) &&
        this.isTargetInBotPerception(bot, other.pos, dist) &&
        this.hasLineOfSight(bot.pos, other.pos)
      ) {
        best = { id: other.id, pos: other.pos, isPlayer: false, crouching: other.crouching, dist };
      }
    }

    // Active enemy Yoru Fakeout decoys are indistinguishable from real players and draw enemy bot fire
    for (const sk of this.seekers) {
      if (
        !sk.isYoruDecoy ||
        sk.dormant ||
        (sk.decoyFlashWindup ?? 0) > 0 ||
        sk.ownerTeam === bot.team ||
        !sk.deployableId
      ) {
        continue;
      }
      const dist = bot.pos.distanceTo(sk.pos);
      if (
        dist < Math.min(30, maxSight) &&
        (!best || dist < best.dist) &&
        this.isTargetInBotPerception(bot, sk.pos, dist) &&
        this.hasLineOfSight(bot.pos, sk.pos)
      ) {
        best = {
          id: sk.deployableId,
          pos: sk.pos,
          isPlayer: false,
          crouching: false,
          isDecoy: true,
          deployableId: sk.deployableId,
          dist,
        };
      }
    }
    return best;
  }

  private hasLineOfSightRay(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    smokeScale = 0.9,
    endMargin = 0.14
  ): boolean {
    _vecA.set(fromX, fromY, fromZ);
    _vecB.set(toX, toY, toZ);
    _dir.subVectors(_vecB, _vecA);
    const dist = _dir.length();
    if (dist < Math.max(0.25, endMargin + 0.08)) return true;
    _dir.divideScalar(dist);

    if (smokeScale > 0) {
      for (const smoke of this.smokes) {
        _vecC.subVectors(smoke.pos, _vecA);
        const proj = THREE.MathUtils.clamp(_vecC.dot(_dir), 0, dist);
        const cx = _vecA.x + _dir.x * proj;
        const cy = _vecA.y + _dir.y * proj;
        const cz = _vecA.z + _dir.z * proj;
        if (Math.hypot(cx - smoke.pos.x, cy - smoke.pos.y, cz - smoke.pos.z) < smoke.radius * smokeScale) {
          return false;
        }
      }
    }

    const rayFar = Math.max(0.05, dist - endMargin);
    if (this.driveArena) {
      const hit = this.driveArena.physics.raycast(_vecA, _dir, rayFar);
      if (hit) return false;
    } else {
      _raycaster.set(_vecA, _dir);
      _raycaster.far = rayFar;
      if (_raycaster.intersectObjects(this.map.raycastMeshes, false).length > 0) {
        return false;
      }
    }
    if (this.curtainWalls.length > 0) {
      _raycaster.set(_vecA, _dir);
      _raycaster.far = rayFar;
      const cwMeshes = this.curtainWalls.map((w) => w.mesh);
      if (_raycaster.intersectObjects(cwMeshes, false).length > 0) return false;
    }
    return true;
  }

  /**
   * Exact 3D point-to-point Line-of-Sight check (no automatic +1.55m Y offset on endpoints).
   * Used for airborne flashes, Reyna Leer, Skye Hawk, Gekko Dizzy, etc. so elevated orbs
   * never raycast into ceilings/doorframes and never self-occlude on nearby surfaces.
   */
  private hasPointLineOfSight(
    eyePos: THREE.Vector3,
    targetPoint: THREE.Vector3,
    forFlash = false
  ): boolean {
    const smokeScale = forFlash ? 0.55 : 0.9;
    const endMargin = forFlash ? 0.36 : 0.14;
    if (
      this.hasLineOfSightRay(
        eyePos.x,
        eyePos.y,
        eyePos.z,
        targetPoint.x,
        targetPoint.y,
        targetPoint.z,
        smokeScale,
        endMargin
      )
    ) {
      return true;
    }
    if (!forFlash) return false;
    // Small clearance fallback for flashes popping right beside a floor, curb, or corner lip
    if (
      this.hasLineOfSightRay(
        eyePos.x,
        eyePos.y,
        eyePos.z,
        targetPoint.x,
        targetPoint.y + 0.22,
        targetPoint.z,
        smokeScale,
        endMargin
      )
    ) {
      return true;
    }
    const dx = eyePos.x - targetPoint.x;
    const dy = eyePos.y - targetPoint.y;
    const dz = eyePos.z - targetPoint.z;
    const len = Math.hypot(dx, dy, dz);
    if (len > 0.6) {
      const pull = 0.35 / len;
      return this.hasLineOfSightRay(
        eyePos.x,
        eyePos.y,
        eyePos.z,
        targetPoint.x + dx * pull,
        targetPoint.y + dy * pull,
        targetPoint.z + dz * pull,
        smokeScale,
        0.16
      );
    }
    return false;
  }

  /**
   * Strict 3D mesh Line-of-Sight occlusion test: checks both chest (+1.35m) and head (+1.55m) rays
   * against the real 3D map geometry, smokes, and curtain walls.
   */
  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    if (this.hasLineOfSightRay(from.x, from.y + 1.55, from.z, to.x, to.y + 1.55, to.z)) {
      return true;
    }
    return this.hasLineOfSightRay(from.x, from.y + 1.35, from.z, to.x, to.y + 1.35, to.z);
  }

  private canPlayerSeeActor(actor: ActorEntity): boolean {
    if (!this.playerAlive || actor.team === this.playerTeam) return false;
    const dist = actor.pos.distanceTo(this.playerPos);
    if (dist > 45) return false;
    return this.hasLineOfSight(this.playerPos, actor.pos);
  }

  private updateBotFiring(
    bot: ActorEntity,
    target: { id: string; pos: THREE.Vector3; isPlayer: boolean; isDecoy?: boolean; deployableId?: string },
    dt: number,
    isBotMoving = false,
    movementSpread = 0
  ) {
    if (bot.burstPause > 0) {
      bot.burstPause -= dt;
      return;
    }
    bot.fireCooldown -= dt;
    if (bot.fireCooldown > 0) return;

    const cfg = WEAPONS[bot.weaponId];
    const diff = this.customMatchConfig?.botDifficulty ?? this.settings.botDifficulty ?? 'normal';
    // Relaxed burst cadence so players have generous time to aim and win duels
    const concussPenalty = (bot.stunTimer ?? 0) > 0 ? STATUS_CONSTANTS.CONCUSS_FIRE_INTERVAL_MULT : 1.0;
    const cadenceMult =
      (diff === 'radiant' ? 1.15 : diff === 'hard' ? 1.38 : diff === 'easy' ? 2.25 : 1.85) *
      concussPenalty;
    bot.fireCooldown = (60 / cfg.rpm) * cadenceMult;

    // Short 2-3 shot bursts with generous pauses between bursts
    const defaultBurst = diff === 'radiant' ? 4 : diff === 'hard' ? 3 : 2;
    bot.burstShotsLeft = bot.burstShotsLeft > 0 ? bot.burstShotsLeft - 1 : defaultBurst - 1;
    if (bot.burstShotsLeft <= 0) {
      const pauseBase =
        diff === 'radiant' ? 0.48 : diff === 'hard' ? 0.72 : diff === 'easy' ? 1.35 : 1.05;
      const pauseJitter =
        diff === 'radiant' ? 0.22 : diff === 'hard' ? 0.36 : diff === 'easy' ? 0.6 : 0.5;
      bot.burstPause = pauseBase + Math.random() * pauseJitter;
    }

    const origin = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.42, bot.pos.z);
    const targetChest = new THREE.Vector3(target.pos.x, target.pos.y + 1.38, target.pos.z);
    const dist = origin.distanceTo(targetChest);

    const botMods = this.customAbilities?.getEntityModifiers(bot.pos, bot.team, false, bot);
    if (botMods?.disarmedToMelee) return;

    const camDist = origin.distanceTo(this.camera.position);
    audioEngine.playGunshot(bot.weaponId, camDist, this.computeStereoPan(origin), false, origin);
    this.botSoundSystem.emit(
      'gunshot',
      bot.id,
      bot.team,
      { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
      performance.now() * 0.001,
      cfg.silenced ? 24.0 : 38.0
    );
    bot.actionAnimTimer = 0.24;
    bot.actionAnimKind = 'shoot';
    bot.model.triggerMuzzleFlash?.(bot.weaponId);
    const botMuzzleWorld = bot.model.getMuzzleWorldPosition
      ? bot.model.getMuzzleWorldPosition(new THREE.Vector3())
      : origin.clone();
    const botTracerOrigin =
      botMuzzleWorld.distanceTo(origin) < 1.85 ? botMuzzleWorld : origin;
    this.triggerWorldMuzzleLight(botTracerOrigin, bot.weaponId);

    const aimDir = targetChest.clone().sub(origin).normalize();
    const diffSpreadMult =
      diff === 'radiant' ? 0.85 : diff === 'easy' ? 2.15 : diff === 'hard' ? 1.1 : 1.6;
    // Include real movement spread penalty if ever fired while moving above stop threshold
    const inaccuracy =
      ((0.088 + Math.min(0.085, dist * 0.0026)) * diffSpreadMult + movementSpread * 2.6) *
      (botMods?.spreadMult ?? 1.0);
    aimDir.x += (Math.random() - 0.5) * inaccuracy;
    aimDir.y += (Math.random() - 0.5) * inaccuracy;
    aimDir.z += (Math.random() - 0.5) * inaccuracy;
    aimDir.normalize();

    const botSilenced =
      bot.weaponId === 'phantom' || bot.weaponId === 'spectre' || bot.weaponId === 'ghost';
    const botSniper =
      bot.weaponId === 'operator' || bot.weaponId === 'outlaw' || bot.weaponId === 'marshal';
    const tracerColor = bot.team !== this.playerTeam ? 0xff9466 : 0xffd180;

    // Check Oishi Firewall / Ube Wide Block blocking bot bullets
    const barrierBlock = this.customAbilities?.checkBulletAgainstBarriers(
      origin,
      aimDir,
      dist,
      bot.team,
      cfg.damageBody
    );
    if (barrierBlock?.blocked && barrierBlock.hitPoint) {
      this.spawnTracer(botTracerOrigin, barrierBlock.hitPoint, 0xff9466, {
        silenced: botSilenced,
        sniper: botSniper,
        enemy: bot.team !== this.playerTeam,
      });
      this.spawnImpact(barrierBlock.hitPoint, 0x38bdf8);
      return;
    }

    // Iso Contingency (Q) indestructible bulletproof energy wall blocks bot bullets too
    const isoWallHit = this.checkBulletAgainstIsoWalls(origin, aimDir, dist);
    if (isoWallHit) {
      this.spawnTracer(botTracerOrigin, isoWallHit.point, tracerColor, {
        silenced: botSilenced,
        sniper: botSniper,
        enemy: bot.team !== this.playerTeam,
      });
      this.spawnImpact(isoWallHit.point, 0xa855f7);
      return;
    }

    // Strict 3D map wall/building bullet occlusion: bots NEVER shoot through solid walls or crates!
    let wallHitPoint: THREE.Vector3 | null = null;
    const maxOcclusionDist = Math.max(0.25, dist - 0.16);
    if (this.driveArena) {
      const hit = this.driveArena.physics.raycast(origin, aimDir, maxOcclusionDist);
      if (hit) {
        wallHitPoint = hit.point;
      }
    } else {
      _raycaster.set(origin, aimDir);
      _raycaster.far = maxOcclusionDist;
      const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
      if (hits.length > 0) {
        wallHitPoint = hits[0].point;
      }
    }
    if (wallHitPoint) {
      this.spawnTracer(botTracerOrigin, wallHitPoint, tracerColor, {
        silenced: botSilenced,
        sniper: botSniper,
        enemy: bot.team !== this.playerTeam,
      });
      if ((this.settings.bulletImpactStyle ?? 'default') !== 'off') {
        this.spawnImpact(
          wallHitPoint,
          (this.settings.bulletImpactStyle ?? 'default') === 'vibrant' ? 0x00f5d4 : 0xfcd34d,
          this.settings.bulletImpactScale ?? 1.0
        );
      }
      return;
    }

    const endPt = origin.clone().addScaledVector(aimDir, Math.min(dist + 2, 50));
    this.spawnTracer(botTracerOrigin, endPt, tracerColor, {
      silenced: botSilenced,
      sniper: botSniper,
      enemy: bot.team !== this.playerTeam,
    });

    bot.duelShotsFired += 1;

    // Approachable accuracy so regular players can comfortably win gunfights against bots
    const baseHit = target.isPlayer
      ? diff === 'hard'
        ? 0.21
        : diff === 'easy'
        ? 0.08
        : 0.13
      : diff === 'hard'
      ? 0.34
      : 0.24;
    const distDrop = diff === 'hard' ? 0.0055 : 0.0045;
    let hitChance = THREE.MathUtils.clamp(
      baseHit - dist * distDrop,
      diff === 'easy' ? 0.025 : 0.04,
      target.isPlayer ? (diff === 'hard' ? 0.24 : diff === 'easy' ? 0.09 : 0.15) : 0.4
    );
    // First 2 shots in a duel are wider warning shots so players can always react & counter-aim
    if (target.isPlayer && diff !== 'hard') {
      if (bot.duelShotsFired === 1) hitChance *= 0.45;
      else if (bot.duelShotsFired === 2) hitChance *= 0.65;
    }
    if (isBotMoving || movementSpread > 0.01) {
      hitChance *= Math.max(0.15, 0.58 - movementSpread * 3.2);
    }
    if ((botMods?.spreadMult ?? 1.0) > 1.05) {
      hitChance *= 0.68;
    }
    if (target.isDecoy) {
      hitChance = Math.max(hitChance, 0.62);
    }

    if (Math.random() < hitChance) {
      const hsRate = target.isPlayer
        ? diff === 'hard'
          ? 0.07
          : diff === 'easy'
          ? 0.01
          : 0.03
        : 0.1;
      const isHead = Math.random() < hsRate;
      const dmgScale = target.isPlayer
        ? diff === 'hard'
          ? 0.68
          : diff === 'easy'
          ? 0.4
          : 0.52
        : 0.82;
      const headCap = target.isPlayer
        ? diff === 'hard'
          ? 62
          : diff === 'easy'
          ? 32
          : 44
        : 84;
      const rawDmg = isHead ? Math.min(headCap, cfg.damageHead * dmgScale) : cfg.damageBody * dmgScale;
      const dmg = Math.max(6, Math.round(rawDmg));
      if (target.isPlayer) {
        this.applyDamageToPlayer(dmg, isHead, bot.name, bot.team, bot.weaponId);
      } else if (target.isDecoy && target.deployableId) {
        this.damageDeployable(target.deployableId, dmg, bot.pos, bot.team);
      } else {
        const other = this.actors.find((b) => b.id === target.id);
        if (other) this.applyDamageToActor(other, dmg, isHead, bot.name, bot.team, bot.weaponId);
      }
    }
  }

  /**
   * Dual-height obstacle avoidance ray probe (+0.60m waist/crates AND +1.35m chest/walls).
   * Returns the nearest obstacle distance across both heights so bots never snag on low boxes or overhangs.
   */
  private probeNavRayDistance(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirZ: number,
    maxDist: number
  ): number {
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-4) return maxDist;
    const ndx = dirX / len;
    const ndz = dirZ / len;
    _dir.set(ndx, 0, ndz);

    let bestDist = maxDist;
    const probeHeights = [originY + 0.6, originY + 1.35];

    for (let h = 0; h < probeHeights.length; h++) {
      _vecA.set(originX, probeHeights[h], originZ);
      if (this.driveArena) {
        const hit = this.driveArena.physics.raycast(_vecA, _dir, bestDist);
        if (hit && hit.dist < bestDist) {
          bestDist = hit.dist;
        }
      } else {
        _raycaster.set(_vecA, _dir);
        _raycaster.far = bestDist;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length > 0 && hits[0].distance < bestDist) {
          bestDist = hits[0].distance;
        }
      }
    }

    // Also account for dynamic Sage barrier walls
    for (const c of this.map.staticColliders) {
      if (!c.isDynamicWall) continue;
      if (originY + 1.4 <= c.minY || originY >= c.maxY - 0.35) continue;
      // Quick ray-AABB slab check on XZ
      let tmin = 0;
      let tmax = bestDist;
      if (Math.abs(ndx) < 1e-6) {
        if (originX < c.minX || originX > c.maxX) continue;
      } else {
        let t1 = (c.minX - originX) / ndx;
        let t2 = (c.maxX - originX) / ndx;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
      }
      if (Math.abs(ndz) < 1e-6) {
        if (originZ < c.minZ || originZ > c.maxZ) continue;
      } else {
        let t1 = (c.minZ - originZ) / ndz;
        let t2 = (c.maxZ - originZ) / ndz;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
      }
      if (tmax >= tmin && tmin >= 0 && tmin < bestDist) {
        bestDist = tmin;
      }
    }
    return bestDist;
  }

  private hasNavClearance(from: THREE.Vector3, toX: number, toZ: number): boolean {
    const dx = toX - from.x;
    const dz = toZ - from.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.8) return true;
    const checkDist = Math.min(dist - 0.35, 22);
    const clear = this.probeNavRayDistance(from.x, from.y, from.z, dx, dz, checkDist);
    return clear >= checkDist - 0.25;
  }

  private pickNextWaypointForBot(bot: ActorEntity, currentWp: WaypointNode | null): WaypointNode {
    const now = performance.now();
    // Clean up expired blocked entries
    for (const [wpId, until] of bot.blockedWaypoints.entries()) {
      if (until <= now) bot.blockedWaypoints.delete(wpId);
    }

    const allWps = this.map.waypoints;
    if (allWps.length === 0) {
      return { id: 'fallback', x: bot.pos.x, z: bot.pos.z, neighbors: [] };
    }

    let pool: WaypointNode[] = [];
    if (currentWp) {
      pool = currentWp.neighbors
        .map((id) => allWps.find((n) => n.id === id)!)
        .filter((n): n is WaypointNode => Boolean(n) && !bot.blockedWaypoints.has(n.id));
    }

    // Keep only neighbors with actual wall clearance whenever possible
    const clearNeighbors = pool.filter(
      (c) => c.id !== bot.lastWaypointId && this.hasNavClearance(bot.pos, c.x, c.z)
    );
    if (clearNeighbors.length > 0) {
      pool = clearNeighbors;
    } else {
      // Fall back to any clear non-blocked waypoint within reasonable distance
      const nearbyClear = allWps.filter((wp) => {
        if (currentWp && wp.id === currentWp.id) return false;
        if (wp.id === bot.lastWaypointId || bot.blockedWaypoints.has(wp.id)) return false;
        const d = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);
        return d >= 2.2 && d <= 28 && this.hasNavClearance(bot.pos, wp.x, wp.z);
      });
      if (nearbyClear.length > 0) {
        pool = nearbyClear;
      } else {
        const notBlocked = allWps.filter(
          (wp) => (!currentWp || wp.id !== currentWp.id) && !bot.blockedWaypoints.has(wp.id)
        );
        pool = notBlocked.length > 0 ? notBlocked : allWps;
      }
    }

    // Compute map center & lateral spread so roles genuinely split across Left / Mid / Right lanes
    let sumX = 0;
    let sumZ = 0;
    for (const w of allWps) {
      sumX += w.x;
      sumZ += w.z;
    }
    const midX = sumX / allWps.length;
    const midZ = sumZ / allWps.length;

    const siteList = this.map.sites;
    const assignedSite =
      siteList.length > 0 ? siteList[bot.assignedSiteIdx % siteList.length] : null;
    const isPlanted = this.mode === 'tactical' && this.phase === 'planted';
    const isCarrier = this.spikeCarrierId === bot.id && this.spikeState === 'carried';

    // Score every candidate waypoint uniquely for THIS bot (crowding + role/lane + objective + organic randomness)
    const scored = pool.map((wp) => {
      let cost = Math.random() * 5.2;

      // 1) Teammate anti-clumping penalty: strongly discourage picking a waypoint already claimed by an ally
      let crowding = 0;
      for (const other of this.actors) {
        if (other.id === bot.id || !other.alive) continue;
        if (this.mode === 'tactical' && other.team !== bot.team) continue;
        if (other.waypointTarget?.id === wp.id) crowding += 1;
        else if (Math.hypot(other.pos.x - wp.x, other.pos.z - wp.z) < 4.5) crowding += 0.65;
      }
      cost += crowding * (isPlanted ? 5.5 : 15.5);

      // 2) Role & Objective shaping
      if (isPlanted) {
        const dSpike = Math.hypot(wp.x - this.spikePos.x, wp.z - this.spikePos.z);
        if (bot.team === 'defenders') {
          // Defenders retake from varied flanks rather than marching single-file
          const flankOffset = Math.abs(wp.x - (this.spikePos.x + bot.laneBias * 7.5)) * 0.28;
          cost += dSpike * 0.92 + flankOffset;
        } else {
          // Attackers hold a post-plant perimeter ring (5m-13m around spike) instead of stacking on spike
          const idealDist = bot.botRole === 'lurker' ? 12 : bot.botRole === 'anchor' ? 7 : 9;
          cost += Math.abs(dSpike - idealDist) * 1.15;
        }
      } else if (this.mode === 'tactical') {
        const distSelf = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);
        if (isCarrier && assignedSite) {
          cost += Math.hypot(wp.x - assignedSite.x, wp.z - assignedSite.z) * 1.15;
        } else if (bot.botRole === 'midControl') {
          // Patrol central mid sightlines & mid connectors
          const dMid = Math.hypot(wp.x - midX, wp.z - midZ);
          cost += dMid * 0.72 + distSelf * 0.25;
        } else if (bot.botRole === 'anchor') {
          // Defenders anchor their assigned site; attackers hold map control near their site entrance
          if (assignedSite) {
            const dSite = Math.hypot(wp.x - assignedSite.x, wp.z - assignedSite.z);
            cost +=
              bot.team === 'defenders'
                ? dSite * 1.05
                : Math.abs(dSite - 9) * 0.75 + dSite * 0.35;
          }
        } else if (bot.botRole === 'lurker') {
          // Lurkers deliberately favor outer flank lanes away from map center
          const flankTargetX = midX + (bot.laneBias >= 0 ? 1 : -1) * 16;
          cost += Math.abs(wp.x - flankTargetX) * 0.52;
          if (assignedSite) {
            cost += Math.hypot(wp.x - assignedSite.x, wp.z - assignedSite.z) * 0.42;
          }
        } else if (bot.botRole === 'entry') {
          // Entry fraggers push aggressively toward their assigned site with slight lane bias
          if (assignedSite) {
            cost += Math.hypot(wp.x - assignedSite.x, wp.z - assignedSite.z) * 0.88;
          }
          cost += Math.abs(wp.x - (midX + bot.laneBias * 12)) * 0.2;
        } else {
          // Support follows secondary routes near assigned site
          if (assignedSite) {
            cost += Math.hypot(wp.x - assignedSite.x, wp.z - assignedSite.z) * 0.65;
          }
          cost += distSelf * 0.3;
        }
      } else {
        // Deathmatch: spread across the arena using individual lane bias & medium-range roaming
        const dSelf = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);
        const preferredX = midX + bot.laneBias * 14;
        cost += Math.abs(dSelf - 13) * 0.45 + Math.abs(wp.x - preferredX) * 0.35;
      }

      return { wp, cost };
    });

    scored.sort((a, b) => a.cost - b.cost);
    const pickSpan = Math.min(scored.length, bot.botRole === 'entry' || isCarrier ? 2 : 3);
    const chosen = scored[Math.floor(Math.random() * pickSpan)].wp;

    // Personal lateral jitter around waypoint so teammates never walk on the exact same centerline rail
    const jitterX = (Math.random() - 0.5) * 2.5;
    const jitterZ = (Math.random() - 0.5) * 2.5;
    if (this.hasNavClearance(bot.pos, chosen.x + jitterX, chosen.z + jitterZ)) {
      bot.wpOffsetX = jitterX;
      bot.wpOffsetZ = jitterZ;
    } else {
      bot.wpOffsetX = 0;
      bot.wpOffsetZ = 0;
    }
    return chosen;
  }

  private updateBotNavigation(
    bot: ActorEntity,
    dt: number,
    decision: BotTacticalDecision,
    nowSec: number
  ) {
    // 1) Authentic 4.0s Spike Planting (with audible plant cue)
    if (
      decision.wantPlant &&
      this.mode === 'tactical' &&
      bot.team === 'attackers' &&
      this.spikeCarrierId === bot.id &&
      this.spikeState === 'carried' &&
      this.phase === 'combat'
    ) {
      bot.crouching = true;
      bot.plantingProgress += dt / 4.0;
      if (nowSec - bot.lastDefuseSoundSec >= 0.9) {
        bot.lastDefuseSoundSec = nowSec;
        this.botSoundSystem.emit('plant', bot.id, bot.team, { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z }, nowSec);
      }
      if (bot.plantingProgress >= 1) {
        bot.plantingProgress = 0;
        bot.crouching = false;
        bot.spikePlants = (bot.spikePlants ?? 0) + 1;
        this.completeSoloSpikePlant(bot.pos.clone(), bot.name);
      }
      return;
    } else if (!decision.wantPlant && bot.plantingProgress > 0) {
      bot.plantingProgress = 0;
    }

    // 2) Authentic 7.0s Spike Defusing + 3.5s Half-Defuse Checkpoint + Half-Fake + Defuse Sound
    if (
      decision.wantDefuse &&
      this.mode === 'tactical' &&
      bot.team === 'defenders' &&
      this.phase === 'planted' &&
      this.spikeState === 'planted'
    ) {
      const dSpike = Math.hypot(bot.pos.x - this.spikePos.x, bot.pos.z - this.spikePos.z);
      if (dSpike <= 3.2) {
        bot.crouching = true;
        const sdx = this.spikePos.x - bot.pos.x;
        const sdz = this.spikePos.z - bot.pos.z;
        if (dSpike > 0.1) {
          bot.yaw = this.lerpAngle(bot.yaw, Math.atan2(-sdx, -sdz), dt * 10);
          bot.pitch = THREE.MathUtils.damp(bot.pitch, -0.35, 8, dt);
        }
        if (dSpike > 0.85) {
          const prevDefX = bot.pos.x;
          const prevDefY = bot.pos.y;
          const prevDefZ = bot.pos.z;
          this.moveAndSlide(
            bot.pos,
            (sdx / dSpike) * BOT_SHIFT_WALK_SPEED * dt,
            (sdz / dSpike) * BOT_SHIFT_WALK_SPEED * dt,
            PLAYER_RADIUS
          );
          this.groundBotToWorld(bot, prevDefX, prevDefY, prevDefZ);
        }
        if (this.spikeHalfDefused && bot.defusingProgress < 0.5) {
          bot.defusingProgress = 0.5;
        }
        bot.defusingProgress += dt / 7.0;
        // Emit audible defuse sound so post-plant Attacking Bots hear it and immediately peek!
        if (nowSec - bot.lastDefuseSoundSec >= 0.75) {
          bot.lastDefuseSoundSec = nowSec;
          this.botSoundSystem.emit(
            'defuse',
            bot.id,
            bot.team,
            { x: this.spikePos.x, y: this.spikePos.y, z: this.spikePos.z },
            nowSec
          );
          const camDist = bot.pos.distanceTo(this.camera.position);
          if (camDist < 28) {
            audioEngine.playUiClick(true);
          }
        }
        if (!this.spikeHalfDefused && bot.defusingProgress >= 0.5) {
          this.spikeHalfDefused = true;
        }
        if (bot.defusingProgress >= 1) {
          bot.defusingProgress = 0;
          bot.crouching = false;
          bot.spikeDefuses = (bot.spikeDefuses ?? 0) + 1;
          this.spikeState = 'defused';
          this.currentRoundSpikeDefused = true;
          this.currentRoundEvents.push({
            kind: 'defuse',
            description: `${bot.name} が スパイクを解除成功`,
          });
          this.endSoloRound('defenders', 'ボットがスパイクを解除した');
        }
        return;
      }
    } else if (decision.wantFakeDefuseRelease) {
      // Released spike to hold expected attacker peek angle after 3.5s half-defuse fake
      bot.defusingProgress = this.spikeHalfDefused ? 0.5 : 0;
      bot.crouching = false;
    } else if (!decision.wantDefuse && bot.defusingProgress > 0) {
      bot.defusingProgress = this.spikeHalfDefused ? 0.5 : 0;
    }

    // Helper: orient bot crosshair strictly at enemy headshot height & open choke corner
    const applyHeadlinePreAim = (fallbackYaw: number, lookTarget: Vec3Like | null) => {
      const preYaw = BotAimHeadliner.computePreAimYaw(
        { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
        fallbackYaw,
        lookTarget,
        (rx, rz, maxD) => this.probeNavRayDistance(bot.pos.x, bot.pos.y, bot.pos.z, rx, rz, maxD)
      );
      bot.yaw = this.lerpAngle(bot.yaw, preYaw, dt * 6.2);
      const refPos = lookTarget ?? {
        x: bot.pos.x - Math.sin(preYaw) * 10,
        y: bot.pos.y,
        z: bot.pos.z - Math.cos(preYaw) * 10,
      };
      const headPitch = BotAimHeadliner.computeHeadlinePitch(
        { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
        bot.crouching,
        refPos,
        false
      );
      bot.pitch = THREE.MathUtils.damp(bot.pitch, headPitch, 7.5, dt);
    };

    // 3) Tactical Hold Position (Post-Plant Hide / Defender Anchor Off-Angle / Retake Staging / Defuse Cover)
    if (decision.holdPosition) {
      bot.crouching =
        decision.state === BotTacticalState.ATK_POSTPLANT_HOLD ||
        decision.state === BotTacticalState.DEF_ANCHOR_HOLD;
      const baseLookYaw = decision.lookAtPos
        ? Math.atan2(-(decision.lookAtPos.x - bot.pos.x), -(decision.lookAtPos.z - bot.pos.z))
        : bot.scanBaseYaw;
      const subtleSweep = Math.sin(nowSec * 1.15 + bot.scanPhase) * 0.22;
      applyHeadlinePreAim(baseLookYaw + subtleSweep, null);
      return;
    }

    // Staggered round-start departure so teammates leave spawn naturally instead of as a single clump
    if (bot.startDelayTimer > 0 && this.phase !== 'planted' && bot.alertTimer <= 0) {
      bot.startDelayTimer = Math.max(0, bot.startDelayTimer - dt);
      const scan = Math.sin(nowSec * 1.8 + bot.scanPhase) * 0.35;
      applyHeadlinePreAim(bot.scanBaseYaw + scan, decision.lookAtPos);
      return;
    }

    bot.crouching = false;

    // 4) Tactical Waypoint Selection: steer along shortest-path waypoint graph toward decision.goalPos
    const tacGoal = decision.goalPos;
    let goalX: number;
    let goalZ: number;
    let usingDirectGoal = false;

    const routeRes =
      tacGoal && this.map.waypoints.length > 0
        ? findNextWaypointOnPath(
            { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
            tacGoal,
            this.map.waypoints,
            (ax, ay, az, bx, _by, bz) =>
              this.hasNavClearance(new THREE.Vector3(ax, ay, az), bx, bz),
            (wpId) => bot.blockedWaypoints.has(wpId)
          )
        : { waypoint: null, reachedFinalWaypoint: false };

    if (routeRes.waypoint) {
      const matched = this.map.waypoints.find((w) => w.id === routeRes.waypoint!.id);
      if (matched && (!bot.waypointTarget || bot.waypointTarget.id !== matched.id)) {
        bot.lastWaypointId = bot.waypointTarget?.id ?? bot.lastWaypointId;
        bot.waypointTarget = matched;
        bot.wpOffsetX = 0;
        bot.wpOffsetZ = 0;
      }
    } else if (!bot.waypointTarget) {
      bot.waypointTarget = this.pickBestWaypointToward(bot, tacGoal, bot.waypointTarget);
    }

    const directGoalDist = tacGoal
      ? Math.hypot(tacGoal.x - bot.pos.x, tacGoal.z - bot.pos.z)
      : Infinity;

    if (
      tacGoal &&
      (routeRes.reachedFinalWaypoint ||
        (directGoalDist <= 9.5 && this.hasNavClearance(bot.pos, tacGoal.x, tacGoal.z)))
    ) {
      goalX = tacGoal.x;
      goalZ = tacGoal.z;
      usingDirectGoal = true;
    } else {
      const wp =
        bot.waypointTarget ||
        this.pickBestWaypointToward(bot, tacGoal, null);
      bot.waypointTarget = wp;
      goalX = wp.x + bot.wpOffsetX;
      goalZ = wp.z + bot.wpOffsetZ;
    }

    let dx = goalX - bot.pos.x;
    let dz = goalZ - bot.pos.z;
    let dist = Math.hypot(dx, dz);

    if (usingDirectGoal) {
      if (dist < 0.72) {
        bot.navStuckCount = 0;
        bot.navCheckTimer = 0;
        bot.navLastCheckPos.copy(bot.pos);
        applyHeadlinePreAim(bot.yaw, decision.lookAtPos);
        return;
      }
    } else if (dist < 1.65) {
      // Smooth waypoint handoff: advance to the next waypoint and keep moving in the same frame without stutter
      if (bot.waypointTarget) {
        bot.lastWaypointId = bot.waypointTarget.id;
        bot.waypointTarget = this.pickBestWaypointToward(bot, tacGoal, bot.waypointTarget);
      }
      bot.navStuckCount = 0;
      bot.navCheckTimer = 0;
      bot.navLastCheckPos.copy(bot.pos);
      if (bot.waypointTarget) {
        goalX = bot.waypointTarget.x + bot.wpOffsetX;
        goalZ = bot.waypointTarget.z + bot.wpOffsetZ;
        dx = goalX - bot.pos.x;
        dz = goalZ - bot.pos.z;
        dist = Math.hypot(dx, dz);
      }
      if (dist < 0.45) {
        applyHeadlinePreAim(bot.yaw, decision.lookAtPos);
        return;
      }
    }

    const wp = bot.waypointTarget || { id: 'tac_direct', x: goalX, z: goalZ, neighbors: [] };

    // Active stuck detection: never keep pushing into a wall
    bot.navCheckTimer += dt;
    if (bot.navCheckTimer >= 0.45) {
      const moved = Math.hypot(
        bot.pos.x - bot.navLastCheckPos.x,
        bot.pos.z - bot.navLastCheckPos.z
      );
      bot.navLastCheckPos.copy(bot.pos);
      bot.navCheckTimer = 0;

      if (moved < 0.34) {
        bot.navStuckCount += 1;
        // Blacklist current unreachable waypoint for 7 seconds
        bot.blockedWaypoints.set(wp.id, performance.now() + 7000);

        // Scan 8 radial directions to find the widest open escape corridor
        let bestDirAngle = Math.atan2(dx, dz) + Math.PI * 0.6;
        let bestClear = -1;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const rx = Math.sin(ang);
          const rz = Math.cos(ang);
          const clear = this.probeNavRayDistance(bot.pos.x, bot.pos.y, bot.pos.z, rx, rz, 6.5);
          if (clear > bestClear) {
            bestClear = clear;
            bestDirAngle = ang;
          }
        }
        bot.steerAvoidYaw = bestDirAngle;
        bot.steerAvoidTimer = 0.75 + Math.min(0.6, bot.navStuckCount * 0.15);
        bot.lastWaypointId = wp.id;
        bot.waypointTarget = this.pickNextWaypointForBot(bot, null);
      } else {
        bot.navStuckCount = 0;
      }
    }

    // Determine desired horizontal travel direction with 5-ray fan whisker wall avoidance (0°, ±30°, ±60°)
    let moveDirX: number;
    let moveDirZ: number;

    if (bot.steerAvoidTimer > 0) {
      bot.steerAvoidTimer -= dt;
      moveDirX = Math.sin(bot.steerAvoidYaw);
      moveDirZ = Math.cos(bot.steerAvoidYaw);
    } else {
      const desiredAngle = Math.atan2(dx, dz);
      const fwdX = dx / dist;
      const fwdZ = dz / dist;
      const fwdClear = this.probeNavRayDistance(bot.pos.x, bot.pos.y, bot.pos.z, fwdX, fwdZ, 3.6);
      const left30Ang = desiredAngle + 0.5236;
      const right30Ang = desiredAngle - 0.5236;
      const left30Clear = this.probeNavRayDistance(
        bot.pos.x,
        bot.pos.y,
        bot.pos.z,
        Math.sin(left30Ang),
        Math.cos(left30Ang),
        3.2
      );
      const right30Clear = this.probeNavRayDistance(
        bot.pos.x,
        bot.pos.y,
        bot.pos.z,
        Math.sin(right30Ang),
        Math.cos(right30Ang),
        3.2
      );

      if (fwdClear < 2.05 || left30Clear < 1.1 || right30Clear < 1.1) {
        // Proactive multi-ray obstacle avoidance: evaluate ±30°, ±60°, ±90°, ±120° and pick widest corridor
        const left60Ang = desiredAngle + 1.0472;
        const right60Ang = desiredAngle - 1.0472;
        const left60Clear = this.probeNavRayDistance(
          bot.pos.x,
          bot.pos.y,
          bot.pos.z,
          Math.sin(left60Ang),
          Math.cos(left60Ang),
          3.6
        );
        const right60Clear = this.probeNavRayDistance(
          bot.pos.x,
          bot.pos.y,
          bot.pos.z,
          Math.sin(right60Ang),
          Math.cos(right60Ang),
          3.6
        );

        const candidates: Array<{ ang: number; clear: number; penalty: number }> = [
          { ang: left30Ang, clear: left30Clear, penalty: 0.14 },
          { ang: right30Ang, clear: right30Clear, penalty: 0.14 },
          { ang: left60Ang, clear: left60Clear, penalty: 0.28 },
          { ang: right60Ang, clear: right60Clear, penalty: 0.28 },
        ];
        if (fwdClear >= 1.35) {
          candidates.push({ ang: desiredAngle, clear: fwdClear, penalty: 0 });
        }

        let bestAngle = left60Clear >= right60Clear ? left60Ang : right60Ang;
        let bestScore = -1;
        for (const cand of candidates) {
          const score = cand.clear - cand.penalty;
          if (score > bestScore) {
            bestScore = score;
            bestAngle = cand.ang;
          }
        }

        // If front & ±30°/±60° are all tight, probe wider ±95° / ±130° escape passages
        if (bestScore < 1.35) {
          const wideOffsets = [1.65, -1.65, 2.25, -2.25];
          for (const off of wideOffsets) {
            const candAng = desiredAngle + off;
            const clear = this.probeNavRayDistance(
              bot.pos.x,
              bot.pos.y,
              bot.pos.z,
              Math.sin(candAng),
              Math.cos(candAng),
              4.0
            );
            const score = clear - Math.abs(off) * 0.22;
            if (score > bestScore) {
              bestScore = score;
              bestAngle = candAng;
            }
          }
          if (bestScore < 1.2) {
            bot.blockedWaypoints.set(wp.id, performance.now() + 5000);
            bot.steerAvoidYaw = bestAngle;
            bot.steerAvoidTimer = 0.55;
            bot.waypointTarget = this.pickNextWaypointForBot(bot, null);
          }
        }

        moveDirX = Math.sin(bestAngle);
        moveDirZ = Math.cos(bestAngle);
      } else {
        moveDirX = fwdX;
        moveDirZ = fwdZ;
      }
    }

    // Personal-space separation steering so bots spread out naturally instead of overlapping
    let sepX = 0;
    let sepZ = 0;
    for (const other of this.actors) {
      if (other.id === bot.id || !other.alive) continue;
      const ox = bot.pos.x - other.pos.x;
      const oz = bot.pos.z - other.pos.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.01 && od < 1.75) {
        const weight = ((1.75 - od) / 1.75) * 0.72;
        sepX += (ox / od) * weight;
        sepZ += (oz / od) * weight;
      }
    }
    if (this.playerAlive && bot.team === this.playerTeam) {
      const px = bot.pos.x - this.playerPos.x;
      const pz = bot.pos.z - this.playerPos.z;
      const pd = Math.hypot(px, pz);
      if (pd > 0.01 && pd < 1.55) {
        const weight = ((1.55 - pd) / 1.55) * 0.65;
        sepX += (px / pd) * weight;
        sepZ += (pz / pd) * weight;
      }
    }
    if (sepX !== 0 || sepZ !== 0) {
      moveDirX += sepX;
      moveDirZ += sepZ;
      const mLen = Math.hypot(moveDirX, moveDirZ);
      if (mLen > 0.001) {
        moveDirX /= mLen;
        moveDirZ /= mLen;
      }
    }

    const slowMult = this.slowFields.some(
      (f) => Math.hypot(bot.pos.x - f.pos.x, bot.pos.z - f.pos.z) <= f.radius
    )
      ? 0.45
      : 1.0;
    // Shift-Walk stealth speed (2.55 m/s, zero footsteps) vs Run speed (4.95 m/s, emits footsteps)
    const baseMoveSpeed = decision.shouldWalk ? BOT_SHIFT_WALK_SPEED : BOT_RUN_SPEED;
    const speed = baseMoveSpeed * bot.speedMult * slowMult;
    const vx = moveDirX * speed * dt;
    const vz = moveDirZ * speed * dt;
    const prevNavX = bot.pos.x;
    const prevY = bot.pos.y;
    const prevNavZ = bot.pos.z;
    this.moveAndSlide(bot.pos, vx, vz, PLAYER_RADIUS);
    const grounded = this.groundBotToWorld(bot, prevNavX, prevY, prevNavZ);
    if (!grounded) {
      bot.steerAvoidYaw = Math.atan2(-moveDirX, -moveDirZ) + (Math.random() < 0.5 ? 0.9 : -0.9);
      bot.steerAvoidTimer = 0.55;
    }

    // Pre-Aiming Corners & Headshot Line: NEVER stare at walls or track targets through walls while moving!
    const moveYaw = Math.atan2(-moveDirX, -moveDirZ);
    const hasLosToLookTarget =
      Boolean(decision.lookAtPos) &&
      Math.hypot(decision.lookAtPos!.x - bot.pos.x, decision.lookAtPos!.z - bot.pos.z) < 14 &&
      this.hasLineOfSight(
        new THREE.Vector3(bot.pos.x, bot.pos.y + 1.4, bot.pos.z),
        new THREE.Vector3(decision.lookAtPos!.x, decision.lookAtPos!.y + 1.2, decision.lookAtPos!.z)
      );
    const validLookPos = hasLosToLookTarget ? decision.lookAtPos : null;
    const preAimYaw = BotAimHeadliner.computePreAimYaw(
      { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
      moveYaw,
      validLookPos,
      (rx, rz, maxD) => this.probeNavRayDistance(bot.pos.x, bot.pos.y, bot.pos.z, rx, rz, maxD)
    );
    bot.yaw = this.lerpAngle(bot.yaw, preAimYaw, dt * (5.8 + bot.speedMult * 1.6));
    const headLookRef = validLookPos ?? {
      x: bot.pos.x - Math.sin(preAimYaw) * 10,
      y: bot.pos.y,
      z: bot.pos.z - Math.cos(preAimYaw) * 10,
    };
    const headPitch = BotAimHeadliner.computeHeadlinePitch(
      { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
      bot.crouching,
      headLookRef,
      false
    );
    bot.pitch = THREE.MathUtils.damp(bot.pitch, headPitch, 7.2, dt);
  }

  private pickBestWaypointToward(
    bot: ActorEntity,
    goal: Vec3Like | null,
    currentWp: WaypointNode | null
  ): WaypointNode {
    if (!goal || this.map.waypoints.length === 0) {
      return this.pickNextWaypointForBot(bot, currentWp);
    }
    const now = performance.now();
    for (const [wpId, until] of bot.blockedWaypoints.entries()) {
      if (until <= now) bot.blockedWaypoints.delete(wpId);
    }

    const allWps = this.map.waypoints;
    const unblockedWps = allWps.filter((wp) => !bot.blockedWaypoints.has(wp.id));
    const searchWps = unblockedWps.length > 0 ? unblockedWps : allWps;

    const routeRes = findNextWaypointOnPath(
      { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z },
      goal,
      searchWps,
      (ax, ay, az, bx, _by, bz) => this.hasNavClearance(new THREE.Vector3(ax, ay, az), bx, bz),
      (wpId) => bot.blockedWaypoints.has(wpId)
    );
    if (routeRes.waypoint) {
      const matched = allWps.find((w) => w.id === routeRes.waypoint!.id);
      if (matched) {
        bot.wpOffsetX = 0;
        bot.wpOffsetZ = 0;
        return matched;
      }
    }

    let pool: WaypointNode[] = [];
    if (currentWp) {
      pool = currentWp.neighbors
        .map((id) => allWps.find((n) => n.id === id)!)
        .filter((n): n is WaypointNode => Boolean(n) && !bot.blockedWaypoints.has(n.id));
    }
    const clearPool = pool.filter(
      (c) => c.id !== bot.lastWaypointId && this.hasNavClearance(bot.pos, c.x, c.z)
    );
    if (clearPool.length > 0) {
      pool = clearPool;
    } else {
      const nearby = allWps.filter((wp) => {
        if (currentWp && wp.id === currentWp.id) return false;
        if (wp.id === bot.lastWaypointId || bot.blockedWaypoints.has(wp.id)) return false;
        const d = Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z);
        return d >= 2.0 && d <= 28 && this.hasNavClearance(bot.pos, wp.x, wp.z);
      });
      pool = nearby.length > 0 ? nearby : allWps.filter((wp) => !bot.blockedWaypoints.has(wp.id));
      if (pool.length === 0) pool = allWps;
    }

    let bestWp = pool[0];
    let bestCost = Infinity;
    for (const wp of pool) {
      let cost = Math.hypot(wp.x - goal.x, wp.z - goal.z) + Math.random() * 1.4;
      for (const other of this.actors) {
        if (other.id === bot.id || !other.alive || other.team !== bot.team) continue;
        if (other.waypointTarget?.id === wp.id) cost += 3.2;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestWp = wp;
      }
    }
    bot.wpOffsetX = 0;
    bot.wpOffsetZ = 0;
    return bestWp;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  private getMapFootstepSurface(): FootstepSurface {
    switch (this.currentMapId) {
      case 'bind':
      case 'breeze':
      case 'sunset':
        return 'sand';
      case 'icebox':
      case 'fracture':
        return 'metal';
      case 'haven':
      case 'lotus':
        return 'wood';
      case 'pearl':
      case 'abyss':
      default:
        return 'concrete';
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.releaseTracerMesh(t.mesh);
        this.tracers.splice(i, 1);
      } else if (t.isVaporContrail) {
        const ratio = t.life / t.maxLife;
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * ratio * t.baseOpacity;
        const spread = t.widthScale * (1 + (1 - ratio) * 1.4);
        t.mesh.scale.x = spread;
        t.mesh.scale.y = spread;
      } else {
        t.traveled += t.speed * dt;
        const head = Math.min(t.totalDist, t.traveled);
        const tail = Math.max(0, t.traveled - t.streakLen);
        const segLen = head - tail;
        if (segLen <= 0.08) {
          this.releaseTracerMesh(t.mesh);
          this.tracers.splice(i, 1);
          continue;
        }
        const mid = (head + tail) * 0.5;
        t.mesh.position.copy(t.start).addScaledVector(t.dir, mid);
        t.mesh.scale.set(t.widthScale, t.widthScale, segLen);
        const lifeRatio = t.life / t.maxLife;
        (t.mesh.material as THREE.MeshBasicMaterial).opacity =
          Math.min(1, lifeRatio * 1.35) * t.baseOpacity;
      }
    }

    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const imp = this.impacts[i];
      imp.life -= dt;
      if (imp.life <= 0) {
        this.releaseImpactMesh(imp.mesh);
        this.impacts.splice(i, 1);
      } else {
        const ratio = imp.life / imp.maxLife;
        imp.mesh.lookAt(this.camera.position);
        const s = imp.baseScale * (0.45 + ratio * 0.75);
        imp.mesh.scale.setScalar(s);
        (imp.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.95;
      }
    }

    // Decay pooled 3P dynamic muzzle point lights cleanly
    for (const slot of this.tpMuzzleLights) {
      if (slot.life > 0) {
        slot.life = Math.max(0, slot.life - dt);
        const ratio = slot.maxLife > 0 ? slot.life / slot.maxLife : 0;
        slot.light.intensity = slot.life > 0 ? ratio * ratio * slot.peakIntensity : 0;
      } else if (slot.light.intensity > 0) {
        slot.light.intensity = 0;
      }
    }

    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.life -= dt;
      s.age += dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        if (s.innerMesh) {
          this.scene.remove(s.innerMesh);
          s.innerMesh.geometry.dispose();
          (s.innerMesh.material as THREE.Material).dispose();
        }
        this.smokes.splice(i, 1);
      } else {
        // VALORANT hollow smoke bloom-in animation (0 -> 1 over 0.26s) + slow swirling exterior
        const bloom = Math.min(1, s.age / 0.26);
        const easedScale = 0.14 + (1 - Math.pow(1 - bloom, 3)) * 0.86;
        s.radius = s.baseRadius * easedScale;
        s.mesh.scale.setScalar(easedScale);
        s.mesh.rotation.y += dt * 0.18;
        if (s.innerMesh) {
          s.innerMesh.scale.setScalar(easedScale * 0.96);
          s.innerMesh.rotation.y -= dt * 0.12;
        }
        if (s.life < 1.1) {
          const fade = Math.max(0, s.life / 1.1);
          (s.mesh.material as THREE.MeshStandardMaterial).opacity = fade * 0.96;
          if (s.innerMesh) {
            (s.innerMesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.48;
          }
        }
      }
    }

    const animNowSec = performance.now() * 0.001;
    for (let i = this.slowFields.length - 1; i >= 0; i--) {
      const f = this.slowFields[i];
      f.life -= dt;
      animateAbilityObject(f.mesh, dt, animNowSec);
      if (f.life <= 0) {
        this.disposeObj(f.mesh);
        this.slowFields.splice(i, 1);
      }
    }

    if (this.reconWaveMesh) {
      this.reconWaveTimer -= dt;
      const scale = 1 + (0.85 - Math.max(0, this.reconWaveTimer)) * 48;
      this.reconWaveMesh.scale.set(scale, scale, scale);
      animateAbilityObject(this.reconWaveMesh, dt, animNowSec);
      if (this.reconWaveTimer <= 0) {
        this.disposeObj(this.reconWaveMesh);
        this.reconWaveMesh = null;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      // Sticky Raze Blast Pack sits motionless on wall/floor until Q recast or 5s auto-detonate
      if (p.stickySatchel && p.stuckToSurface) {
        if (p.life <= 0) {
          this.detonateRazeBlastPack(p.pos, p.ownerTeam, p.ownerName, p.spec, Boolean(p.ownerIsLocal));
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Crosshair-guided steering:
      // - holdKeyToGuide (Jett C holds 'ability1', Phoenix C holds 'fire'): steer ONLY while key/button held
      // - recastGuided (Hush Q/E after recast): steer continuously toward crosshair
      // - guided (Hush X Suspension / Skye E): steer continuously toward crosshair
      const holdSteerActive =
        p.holdKeyToGuide === 'fire'
          ? this.mouseDownLeft
          : p.holdKeyToGuide === 'ability1'
          ? this.isActionHeld('ability1')
          : false;
      if ((p.guided || p.recastGuided || holdSteerActive) && p.ownerIsLocal && this.playerAlive) {
        const steerDir = this.getPlayerLookDir();
        const spd = Math.max(8, p.vel.length());
        p.vel.lerp(steerDir.multiplyScalar(spd), Math.min(1, dt * 5.2));
      }

      // Phoenix Curveball (E) crisp left (LMB) / right (RMB) horizontal curve
      if (p.curveLateral) {
        p.curveAge = (p.curveAge ?? 0) + dt;
        const cv = computePhoenixCurveballVelocity({
          curveSign: p.curveLateral < 0 ? -1 : 1,
          elapsedSec: p.curveAge,
          baseForwardX: p.curveBaseForwardX ?? p.vel.x,
          baseForwardZ: p.curveBaseForwardZ ?? p.vel.z,
          baseVelY: p.curveBaseVelY ?? 0,
        });
        p.vel.set(cv.vx, cv.vy, cv.vz);
      }

      // Phoenix Hot Hands (Q) & Waylay Saturate (C): plunge straight down after air-time limit
      if (p.maxAirTimeBeforeDrop && !p.droppedStraight) {
        p.airTime = (p.airTime ?? 0) + dt;
        if (p.airTime >= p.maxAirTimeBeforeDrop) {
          p.droppedStraight = true;
          p.vel.set(0, -24.0, 0);
        }
      }

      p.vel.y -= p.gravity * dt;
      const stepVec = p.vel.clone().multiplyScalar(dt);
      const stepLen = stepVec.length();
      p.traveledDist = (p.traveledDist ?? 0) + stepLen;

      // Map surface raycast for realistic bounces & impacts (skipped for wall-piercing projectiles)
      let hitMapSurface = false;
      let hitNormal: THREE.Vector3 | null = null;
      let hitPoint: THREE.Vector3 | null = null;
      let stepDir: THREE.Vector3 | null = null;
      if (!p.piercesWalls && stepLen > 0.001) {
        stepDir = stepVec.clone().divideScalar(stepLen);
        if (this.driveArena) {
          const hit = this.driveArena.physics.raycast(p.pos, stepDir, stepLen + 0.14);
          if (hit) {
            hitMapSurface = true;
            hitNormal = hit.normal.clone();
            hitPoint = hit.point.clone();
          }
        } else {
          _raycaster.set(p.pos, stepDir);
          _raycaster.far = stepLen + 0.14;
          const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
          if (hits.length > 0) {
            hitMapSurface = true;
            hitPoint = hits[0].point.clone();
            if (hits[0].face) {
              hitNormal = hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld).normalize();
            }
          }
        }
      }

      if (hitMapSurface && hitPoint && !p.piercesWalls) {
        // Grazing a corner edge early during Phoenix Curveball slides cleanly off the doorframe instead of aborting the curve
        if (
          p.abilityId === 'phoenix_e' &&
          hitNormal &&
          stepDir &&
          Math.abs(stepDir.dot(hitNormal)) < 0.45 &&
          (p.curveAge ?? 0) < 0.34
        ) {
          p.pos.copy(hitPoint).addScaledVector(hitNormal, 0.28);
          hitMapSurface = false;
        } else if (hitNormal) {
          // Keep impact position cleanly OUTSIDE the wall so flashes/bounces never embed inside geometry!
          const pullDist = p.kind === 'flash' ? 0.36 : 0.16;
          p.pos.copy(hitPoint).addScaledVector(hitNormal, pullDist);
        } else if (stepDir) {
          const pullDist = p.kind === 'flash' ? 0.36 : 0.16;
          p.pos.copy(hitPoint).addScaledVector(stepDir, -pullDist);
        } else {
          p.pos.copy(hitPoint);
        }
      } else {
        p.pos.add(stepVec);
      }
      p.mesh.position.copy(p.pos);
      orientAbilityProjectileAlongVelocity(p.mesh, p.pos, p.vel);
      animateAbilityObject(p.mesh, dt, animNowSec);

      // Phoenix Blaze (C): wall-piercing flame builder spawns continuous flame wall segments
      if (p.isBlazeWallBuilder) {
        p.blazeSegAccum = (p.blazeSegAccum ?? 0) + dt;
        if (p.blazeSegAccum >= 0.09) {
          p.blazeSegAccum = 0;
          const segYaw = Math.atan2(-p.vel.x, -p.vel.z);
          this.spawnBlazeWallSegment(p.pos, segYaw, p.ownerTeam, p.ownerName, Boolean(p.ownerIsLocal));
          p.blazeSegmentsLeft = (p.blazeSegmentsLeft ?? 1) - 1;
        }
        if ((p.blazeSegmentsLeft ?? 0) <= 0 || p.life <= 0) {
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Reyna Leer (C): wall-piercing orb deploys floating destructible Eye at target range
      if (p.isReynaLeer) {
        if ((p.traveledDist ?? 0) >= (p.maxRange ?? 14.0) || p.life <= 0) {
          this.spawnReynaLeerEye(p.pos.clone(), p.ownerTeam);
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Harbor Q High Tide: wall-piercing steerable water wall builder (hold LMB to curve, RMB early stop)
      if (p.isHighTideWallBuilder) {
        p.highTideSegAccum = (p.highTideSegAccum ?? 0) + dt;
        if (p.highTideSegAccum >= 0.09) {
          p.highTideSegAccum = 0;
          const segYaw = Math.atan2(-p.vel.x, -p.vel.z);
          this.spawnHighTideWallSegment(p.pos, segYaw, p.ownerTeam, p.ownerName, Boolean(p.ownerIsLocal));
          p.highTideSegmentsLeft = (p.highTideSegmentsLeft ?? 1) - 1;
        }
        if ((p.highTideSegmentsLeft ?? 0) <= 0 || p.life <= 0) {
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Omen Q Paranoia: wall- and floor-piercing shadow orb (25m range, applies 2.0s nearsight 7m & deafen to ALL touched players!)
      if (p.isOmenParanoia) {
        this.actors.forEach((b) => {
          if (b.alive && b.pos.distanceTo(p.pos) <= CONTROLLER_CONSTANTS.omen.paranoiaRadius) {
            b.nearsightTimer = Math.max(b.nearsightTimer ?? 0, CONTROLLER_CONSTANTS.omen.paranoiaNearsightSec);
            b.deafenTimer = Math.max(b.deafenTimer ?? 0, CONTROLLER_CONSTANTS.omen.paranoiaDeafenSec);
          }
        });
        if ((p.traveledDist ?? 0) >= (p.maxRange ?? CONTROLLER_CONSTANTS.omen.paranoiaRange) || p.life <= 0) {
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      const activeBounds = this.getActiveMapBounds();
      const groundY = this.getSupportHeight(p.pos.x, p.pos.z, p.pos.y + 0.6, 0.12);
      const hitFloor = !p.piercesWalls && p.pos.y <= groundY + 0.14;
      const hitWallX = p.pos.x <= activeBounds.minX + 0.5 || p.pos.x >= activeBounds.maxX - 0.5;
      const hitWallZ = p.pos.z <= activeBounds.minZ + 0.5 || p.pos.z >= activeBounds.maxZ - 0.5;
      const hitWall = (!p.piercesWalls && (hitWallX || hitWallZ || hitMapSurface)) || (p.piercesWalls && (hitWallX || hitWallZ));

      // Sticky Raze Blast Pack sticks to first surface hit
      if (p.stickySatchel && (hitFloor || hitWall)) {
        p.stuckToSurface = true;
        if (hitFloor) p.pos.y = groundY + 0.14;
        p.vel.set(0, 0, 0);
        p.gravity = 0;
        p.mesh.position.copy(p.pos);
        audioEngine.playUiClick(true);
        continue;
      }

      // Bouncing projectiles (Phoenix Q, Raze E, Yoru Q, Neon Q, Hush Q/E, Sova, KAY/O, Brimstone Q/Viper C bounce on walls only!)
      const allowBounce =
        (p.isBrimstoneMolly || p.isViperSnakeBite || p.isViperOrbEmitter) ? hitWall && !hitFloor : hitFloor || hitWall;
      if (allowBounce && (p.bouncesLeft ?? 0) > 0 && p.life > 0.08) {
        p.bouncesLeft = (p.bouncesLeft ?? 1) - 1;
        p.bouncedCount = (p.bouncedCount ?? 0) + 1;
        if (hitFloor) {
          p.pos.y = groundY + 0.18;
          p.vel.y = Math.abs(p.vel.y) * 0.62;
        } else if (hitNormal) {
          const dot = p.vel.dot(hitNormal);
          if (dot < 0) p.vel.addScaledVector(hitNormal, -2 * dot * 0.78);
        } else {
          if (hitWallX) p.vel.x *= -0.82;
          if (hitWallZ) p.vel.z *= -0.82;
        }
        if (p.isNeonRelay) {
          // Neon Q Relay Bolt: 1st stun zone at bounce point (1.1s delay, 0 dmg, 2.5s wall-piercing stun)
          this.scheduleDelayedExplosion(
            DUELIST_CONSTANTS.neon.relayBoltFuseSec,
            p.pos.clone(),
            'neon_stun',
            p.ownerTeam,
            p.ownerName,
            p.spec,
            'neon'
          );
        } else if (p.spec.bounceDetonate) {
          this.detonateShock(p.pos.clone(), p.ownerTeam, p.ownerName, p.spec.damage || 20, p.spec.radius || 4.6, p.spec.color, p.spec);
        }
        if (p.requireBounceToFlash) {
          // Yoru Blindside (Q): activates 0.6s after bouncing
          p.life = Math.min(p.life, p.postBounceFuseSec ?? DUELIST_CONSTANTS.yoru.blindsidePostBounceFuseSec);
        } else if (p.isKayoFlash) {
          // KAY/O FLASH/drive (Q): clamps remaining fuse to 0.8s after bounce
          p.life = Math.min(p.life, p.postBounceFuseSec ?? INITIATOR_CONSTANTS.kayo.flashBounceFuseSec);
        } else if (p.kind === 'flash' && p.abilityId !== 'hush_q') {
          p.life = Math.min(p.life, 0.35);
        }
        continue;
      }

      // Skye E Guiding Light Hawk: stops on wall/floor and waits for E recast (or expires)
      if (p.isSkyeHawk) {
        if (hitWall || hitFloor) {
          p.skyeHawkStopped = true;
          p.vel.set(0, 0, 0);
        }
        if (p.life <= 0) {
          this.detonateSkyeHawk(i);
        }
        continue;
      }

      // Gekko E Dizzy: charges for 0.5s mid-air, fires plasma blind at LoS enemies (2s), drops 15s orb on landing/expiry
      if (p.isGekkoDizzy) {
        if (!p.dizzyFired) {
          p.dizzyChargeTimer = (p.dizzyChargeTimer ?? 0.5) - dt;
          if (p.dizzyChargeTimer <= 0) {
            p.dizzyFired = true;
            let hitAny = false;
            this.actors.forEach((b) => {
              if (!b.alive || b.team === p.ownerTeam) return;
              const botEye = new THREE.Vector3(b.pos.x, b.pos.y + (b.crouching ? 1.05 : 1.55), b.pos.z);
              if (
                botEye.distanceTo(p.pos) <= INITIATOR_CONSTANTS.gekko.dizzySightRange &&
                this.hasPointLineOfSight(p.pos, botEye, true)
              ) {
                b.blindTimer = Math.max(b.blindTimer, INITIATOR_CONSTANTS.gekko.dizzyBlindSec);
                this.spawnTracer(p.pos.clone(), b.pos.clone().setY(b.pos.y + 1.4), 0x38bdf8, { isAbilityBeam: true });
                hitAny = true;
              }
            });
            if (hitAny) audioEngine.playAbility('flash');
          }
        }
        if (hitFloor || hitWall || p.life <= 0) {
          if (p.ownerIsLocal) {
            this.spawnGekkoRecoveryOrb(p.pos.clone(), 'E');
          }
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Hush Suspension (X) direct enemy hit check or max 50m range check
      let hushUltDirectHit = false;
      if (p.kind === 'levitate_orb') {
        if ((p.traveledDist ?? 0) >= (p.maxRange ?? DUELIST_CONSTANTS.hush.suspensionMaxRange)) {
          hushUltDirectHit = true;
        } else {
          for (const b of this.actors) {
            if (b.alive && b.pos.distanceTo(p.pos) < 1.35) {
              hushUltDirectHit = true;
              break;
            }
          }
        }
      }

      // Flash detonation (Phoenix E stops on wall too; Yoru Q only flashes if bounced; Hush Q flashes on timeout/final impact)
      if (
        p.kind === 'flash' &&
        (p.life <= 0 || (p.abilityId === 'phoenix_e' && (hitWall || hitFloor)) || (p.abilityId === 'hush_q' && (hitWall || hitFloor)))
      ) {
        const shouldFlash = !p.requireBounceToFlash || (p.bouncedCount ?? 0) > 0;
        if (shouldFlash) {
          const flashPos = p.pos.clone();
          if (hitFloor) {
            flashPos.y = Math.max(flashPos.y, groundY + 0.36);
          }
          this.detonateFlash(flashPos, p.spec.color, p.spec.applyBlind || 1.75, p.spec.applyRecon, p.casterAgentId);
        }
        if (p.spec.recoverableOrb && p.ownerIsLocal && p.sourceAbilityKey) {
          this.spawnGekkoRecoveryOrb(p.pos, p.sourceAbilityKey);
        }
        this.disposeObj(p.mesh);
        this.projectiles.splice(i, 1);
      } else if (p.kind === 'wave_blind') {
        if (p.isFadeNightfall) {
          // Fade X Nightfall: giant 16m wide wall/floor piercing nightmare wave (12s decay 75, deafen, recon + trail)
          const halfW = INITIATOR_CONSTANTS.fade.nightfallWidth * 0.5;
          this.actors.forEach((b) => {
            if (b.alive && b.team !== p.ownerTeam && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) <= halfW) {
              b.deafenTimer = Math.max(b.deafenTimer ?? 0, INITIATOR_CONSTANTS.fade.nightfallDurationSec);
              b.reconTimer = Math.max(b.reconTimer, INITIATOR_CONSTANTS.fade.nightfallDurationSec);
              this.fadeTrailTimers.set(b.id, INITIATOR_CONSTANTS.fade.nightfallDurationSec);
              if (b.hp > 25) {
                b.hp = Math.max(25, b.hp - Math.round(INITIATOR_CONSTANTS.fade.nightfallDecayAmount * dt * 2.5));
              }
            }
          });
          if (p.life <= 0) {
            this.disposeObj(p.mesh);
            this.projectiles.splice(i, 1);
          }
          continue;
        }
        this.actors.forEach((b) => {
          if (b.alive && b.team !== p.ownerTeam && b.pos.distanceTo(p.pos) < (p.spec.radius || 4.5)) {
            if (p.spec.applyBlind) b.blindTimer = Math.max(b.blindTimer, p.spec.applyBlind);
            if (p.spec.applyNearsight) b.nearsightTimer = Math.max(b.nearsightTimer ?? 0, p.spec.applyNearsight);
            if (p.spec.applyDeafen) b.deafenTimer = Math.max(b.deafenTimer ?? 0, p.spec.applyDeafen);
            if (p.spec.applyRecon) b.reconTimer = Math.max(b.reconTimer, p.spec.applyRecon);
            if (p.spec.applyStun) b.stunTimer = Math.max(b.stunTimer ?? 0, p.spec.applyStun);
            if (p.spec.applyVulnerable) b.vulnerableTimer = Math.max(b.vulnerableTimer ?? 0, p.spec.applyVulnerable);
            if (p.spec.applyDecay && b.hp > 1) b.hp = Math.max(1, b.hp - Math.round(p.spec.applyDecay * dt * 2));
            if (p.spec.applyKnockback) {
              const pushDir = p.vel.clone().setY(0).normalize();
              this.moveAndSlide(b.pos, pushDir.x * p.spec.applyKnockback * dt, pushDir.z * p.spec.applyKnockback * dt, PLAYER_RADIUS);
            }
          }
        });
        if (
          this.playerAlive &&
          this.playerTeam !== p.ownerTeam &&
          this.playerAbilityImmuneTimer <= 0 &&
          this.playerPos.distanceTo(p.pos) < (p.spec.radius || 4.5)
        ) {
          if (p.spec.applyBlind) {
            this.applyPlayerBlindFlash(p.spec.applyBlind, 1.0, p.casterAgentId ?? null);
          }
          if (p.spec.applyNearsight) this.playerNearsightTimer = Math.max(this.playerNearsightTimer, p.spec.applyNearsight);
          if (p.spec.applyDeafen) this.playerDeafenTimer = Math.max(this.playerDeafenTimer, p.spec.applyDeafen);
          if (p.spec.applyStun) this.playerStunTimer = Math.max(this.playerStunTimer, p.spec.applyStun);
          if (p.spec.applyVulnerable) this.playerVulnerableTimer = Math.max(this.playerVulnerableTimer, p.spec.applyVulnerable);
        }
        if (p.life <= 0 || hitWall) {
          this.disposeObj(p.mesh);
          this.projectiles.splice(i, 1);
        }
      } else if (hitFloor || hitWall || p.life <= 0 || hushUltDirectHit) {
        const land = p.pos.clone();
        land.y = Math.max(groundY + 0.1, land.y);
        if (p.isSovaRecon) {
          this.spawnInitiatorBeacon({
            kind: 'sova_recon',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.sova.reconWarmupSec,
            pulseTimer: 0,
            pulsesLeft: INITIATOR_CONSTANTS.sova.reconPulseCount,
            activeTimer: 5.5,
            radius: INITIATOR_CONSTANTS.sova.reconRadius,
            damage: 0,
            hp: INITIATOR_CONSTANTS.sova.reconHp,
            maxHp: INITIATOR_CONSTANTS.sova.reconHp,
            color: 0x38bdf8,
            casterAgentId: 'sova',
          });
        } else if (p.isKayoFrag) {
          this.spawnInitiatorBeacon({
            kind: 'kayo_frag',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: 0.1,
            pulseTimer: 0,
            pulsesLeft: INITIATOR_CONSTANTS.kayo.fragmentBursts,
            activeTimer: INITIATOR_CONSTANTS.kayo.fragmentDurationSec,
            radius: INITIATOR_CONSTANTS.kayo.fragmentRadius,
            damage: INITIATOR_CONSTANTS.kayo.fragmentMaxDamage,
            color: 0x38bdf8,
            casterAgentId: 'kayo',
          });
        } else if (p.isKayoKnife) {
          this.spawnInitiatorBeacon({
            kind: 'kayo_knife',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.kayo.zeroPointWarmupSec,
            pulseTimer: 0,
            pulsesLeft: 1,
            activeTimer: 2.0,
            radius: INITIATOR_CONSTANTS.kayo.zeroPointRadius,
            damage: 0,
            hp: INITIATOR_CONSTANTS.kayo.zeroPointHp,
            maxHp: INITIATOR_CONSTANTS.kayo.zeroPointHp,
            color: 0x0ea5e9,
            casterAgentId: 'kayo',
          });
        } else if (p.isFadeSeize) {
          this.spawnInitiatorBeacon({
            kind: 'fade_seize',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.fade.seizeLandWarmupSec,
            pulseTimer: 0,
            pulsesLeft: 1,
            activeTimer: INITIATOR_CONSTANTS.fade.seizeDurationSec,
            radius: INITIATOR_CONSTANTS.fade.seizeRadius,
            damage: 0,
            color: 0x4f46e5,
            casterAgentId: 'fade',
          });
        } else if (p.isFadeHaunt) {
          this.spawnInitiatorBeacon({
            kind: 'fade_haunt',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.fade.hauntLandWarmupSec,
            pulseTimer: 0,
            pulsesLeft: INITIATOR_CONSTANTS.fade.hauntPulseCount,
            activeTimer: INITIATOR_CONSTANTS.fade.hauntDurationSec,
            radius: INITIATOR_CONSTANTS.fade.hauntRadius,
            damage: 0,
            hp: INITIATOR_CONSTANTS.fade.hauntHp,
            maxHp: INITIATOR_CONSTANTS.fade.hauntHp,
            color: 0x6366f1,
            casterAgentId: 'fade',
          });
        } else if (p.isGekkoMosh) {
          this.spawnInitiatorBeacon({
            kind: 'gekko_mosh',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.gekko.moshPitDelaySec,
            pulseTimer: 0,
            pulsesLeft: 1,
            activeTimer: 3.5,
            radius: INITIATOR_CONSTANTS.gekko.moshPitRadius,
            damage: INITIATOR_CONSTANTS.gekko.moshPitMaxDamage,
            color: 0xa3e635,
            casterAgentId: 'gekko',
          });
        } else if (p.isTejoDelivery) {
          this.spawnInitiatorBeacon({
            kind: 'tejo_delivery',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: INITIATOR_CONSTANTS.tejo.deliveryFuseSec,
            pulseTimer: 0,
            pulsesLeft: 1,
            activeTimer: 1.5,
            radius: INITIATOR_CONSTANTS.tejo.deliveryRadius,
            damage: INITIATOR_CONSTANTS.tejo.deliveryMaxDmg,
            color: 0xf59e0b,
            casterAgentId: 'tejo',
          });
        } else if (p.isBrimstoneMolly) {
          // Brimstone Q Incendiary: 8s high-damage fire pool (60 DPS)
          this.spawnDotPool(
            land,
            CONTROLLER_CONSTANTS.brimstone.mollyRadius,
            CONTROLLER_CONSTANTS.brimstone.mollyDurationSec,
            CONTROLLER_CONSTANTS.brimstone.mollyDps,
            p.ownerTeam,
            p.ownerName,
            0xf97316,
            false,
            p.spec,
            p.ownerIsLocal
          );
          audioEngine.playAbility('shock');
        } else if (p.isViperSnakeBite) {
          // Viper C Snake Bite: 6.5s acid pool (25 DPS + 2x Vulnerable)
          this.spawnDotPool(
            land,
            CONTROLLER_CONSTANTS.viper.snakeBiteRadius,
            CONTROLLER_CONSTANTS.viper.snakeBiteDurationSec,
            CONTROLLER_CONSTANTS.viper.snakeBiteDps,
            p.ownerTeam,
            p.ownerName,
            0x22c55e,
            false,
            { ...p.spec, applyVulnerable: CONTROLLER_CONSTANTS.viper.snakeBiteVulnerableSec },
            p.ownerIsLocal
          );
          audioEngine.playAbility('shock');
        } else if (p.isViperOrbEmitter) {
          // Viper Q Poison Cloud emitter lands on floor: press Q to toggle ON/OFF, press F nearby to pick up!
          if (this.viperOrbState) {
            this.disposeObj(this.viperOrbState.mesh);
          }
          const emitterMesh = buildDeployableModel('viper_orb', 0x16a34a, 0x22c55e);
          emitterMesh.position.copy(land);
          this.scene.add(emitterMesh);
          this.viperOrbState = {
            pos: land.clone(),
            active: false,
            smokeId: null,
            mesh: emitterMesh,
          };
          audioEngine.playUiClick(true);
        } else if (p.isHarborStormSurge) {
          // Harbor C Storm Surge: 0.6s after landing -> whirlpool burst (no LoS needed, nearsight + 2s slow)
          this.spawnControllerBeacon({
            kind: 'harbor_storm',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: CONTROLLER_CONSTANTS.harbor.stormSurgeDelaySec,
            pulseTimer: 0,
            pulsesLeft: 1,
            activeTimer: 0.5,
            radius: CONTROLLER_CONSTANTS.harbor.stormSurgeRadius,
            damage: 0,
            color: 0x06b6d4,
          });
        } else if (p.isCloveMeddle) {
          // Clove Q Meddle: air-burst applies 90 Decay for 5.0s to all players within 4.0m
          this.spawnImpact(p.pos.clone(), 0xe879f9, 1.45);
          this.actors.forEach((a) => {
            if (a.alive && a.pos.distanceTo(p.pos) <= CONTROLLER_CONSTANTS.clove.meddleRadius) {
              if (a.hp > 10) {
                a.hp = Math.max(10, a.hp - CONTROLLER_CONSTANTS.clove.meddleDecayAmount);
              }
            }
          });
          if (
            this.playerAlive &&
            this.playerAbilityImmuneTimer <= 0 &&
            this.playerPos.distanceTo(p.pos) <= CONTROLLER_CONSTANTS.clove.meddleRadius
          ) {
            const dec = Math.min(this.hp - 1, CONTROLLER_CONSTANTS.clove.meddleDecayAmount);
            if (dec > 0) {
              this.hp -= dec;
              this.playerDecayAmount += dec;
              this.playerDecayTimer = CONTROLLER_CONSTANTS.clove.meddleDecaySec;
            }
          }
          audioEngine.playAbility('shock');
        } else if (p.isMiksPulseProj) {
          // Miks C M-Pulse: floor-fixed destructible 60HP device emits up to 3 Stun (orange) or Heal (green) pulses
          const isHeal = p.miksPulseMode === 'heal';
          this.spawnControllerBeacon({
            kind: 'miks_pulse',
            pos: land,
            ownerTeam: p.ownerTeam,
            ownerName: p.ownerName,
            ownerIsLocal: Boolean(p.ownerIsLocal),
            warmupTimer: 0.15,
            pulseTimer: 0,
            pulsesLeft: CONTROLLER_CONSTANTS.miks.pulseMaxPulses,
            activeTimer: 6.0,
            radius: CONTROLLER_CONSTANTS.miks.pulseRadius,
            damage: 0,
            hp: CONTROLLER_CONSTANTS.miks.pulseHp,
            maxHp: CONTROLLER_CONSTANTS.miks.pulseHp,
            pulseMode: p.miksPulseMode ?? 'stun',
            color: isHeal ? 0x22c55e : 0xf97316,
          });
        } else if (p.kind === 'smoke') {
          const spawnedId = this.spawnSmokeSphere(
            land,
            p.spec.radius || 3.4,
            p.spec.duration || 8.5,
            p.spec.color,
            p.spec.secondaryColor || 0x0c4a6e
          );
          if (p.ownerIsLocal && p.casterAgentId === 'harbor' && p.sourceAbilityKey === 'E') {
            this.harborCoveSmokeId = spawnedId;
            this.harborCoveShieldActive = false;
          }
          if (p.spec.applyDecay) {
            this.spawnDotPool(land, p.spec.radius || 3.8, p.spec.duration || 10.0, 14, p.ownerTeam, p.ownerName, p.spec.color, false, p.spec, p.ownerIsLocal);
          }
        } else if (p.isWaylaySaturate) {
          // Waylay Saturate (C): 0.45s ground delay -> 3.0s Hinder (0 damage)
          this.scheduleDelayedExplosion(
            DUELIST_CONSTANTS.waylay.saturateLandFuseSec,
            land,
            'waylay_saturate',
            p.ownerTeam,
            p.ownerName,
            p.spec,
            'waylay'
          );
        } else if (p.isNeonRelay) {
          // Neon Relay Bolt (Q): 2nd stun zone at landing point (1.1s delay, 0 dmg, 2.5s wall-piercing stun)
          this.scheduleDelayedExplosion(
            DUELIST_CONSTANTS.neon.relayBoltFuseSec,
            land,
            'neon_stun',
            p.ownerTeam,
            p.ownerName,
            p.spec,
            'neon'
          );
        } else if (p.isHushDisplacement) {
          this.detonateHushDisplacement(land, p.spec);
        } else if (p.kind === 'slow_orb') {
          this.spawnSlowField(land, p.spec.radius || 4.8, p.spec.duration || 7.0, p.spec.slowFactor || 0.42, p.spec.color, p.ownerTeam, p.spec);
          if (p.spec.applyDecay || p.spec.applyStun || p.spec.applyVulnerable || p.spec.applyNearsight) {
            this.applyStatusEffectsInRadius(land, p.spec.radius || 5.0, p.ownerTeam, p.spec, p.casterAgentId);
          }
        } else if (p.kind === 'vortex_pull') {
          this.spawnImpact(land, p.spec.color);
          this.applyStatusEffectsInRadius(land, p.spec.radius || 5.4, p.ownerTeam, p.spec, p.casterAgentId);
          if (p.spec.damage && p.spec.damage > 0) {
            this.detonateShock(land, p.ownerTeam, p.ownerName, p.spec.damage, p.spec.radius || 5.4, p.spec.color, p.spec);
          }
        } else if (p.kind === 'levitate_orb') {
          this.detonateHushSuspension(land, Boolean(p.ownerIsLocal), p.ownerName, p.spec);
        } else if (p.kind === 'molotov') {
          this.spawnDotPool(land, p.spec.radius || 4.2, p.spec.duration || 5.0, p.spec.damage || 32, p.ownerTeam, p.ownerName, p.spec.color, false, p.spec, p.ownerIsLocal);
        } else if (p.kind === 'rocket') {
          this.detonateShock(land, p.ownerTeam, p.ownerName, p.spec.damage || 150, p.spec.radius || 5.8, p.spec.color, p.spec);
        } else if (p.kind === 'cluster') {
          this.detonateShock(land, p.ownerTeam, p.ownerName, p.spec.damage || 55, p.spec.radius || 4.5, p.spec.color, p.spec);
          const subCount = p.spec.subBursts || 4;
          if (p.delayedSubCluster) {
            // Raze Paint Shells (E): 4 sub-munitions scatter and explode 0.8s later
            for (let sub = 0; sub < subCount; sub++) {
              const ang = (sub / subCount) * Math.PI * 2 + 0.35;
              const subPos = land.clone().add(new THREE.Vector3(Math.cos(ang) * 2.6, 0.2, Math.sin(ang) * 2.6));
              this.scheduleDelayedExplosion(
                DUELIST_CONSTANTS.raze.paintShellsSubFuseSec,
                subPos,
                'raze_sub',
                p.ownerTeam,
                p.ownerName,
                p.spec,
                'raze'
              );
            }
          } else {
            for (let sub = 0; sub < subCount; sub++) {
              const ang = (sub / subCount) * Math.PI * 2;
              const subPos = land.clone().add(new THREE.Vector3(Math.cos(ang) * 2.6, 0.2, Math.sin(ang) * 2.6));
              this.detonateShock(subPos, p.ownerTeam, p.ownerName, 36, 3.2, p.spec.color);
            }
          }
        } else if (p.kind === 'recon_dart' || p.kind === 'suppress') {
          this.spawnReconWave(land, p.ownerTeam, p.spec.color, p.spec.applyRecon || 5.0);
          if (p.kind === 'suppress') {
            this.applyStatusEffectsInRadius(land, p.spec.radius || 15.0, p.ownerTeam, p.spec);
            this.spawnSlowField(land, Math.min(8.5, p.spec.radius || 8.0), 4.0, 0.72, p.spec.color, p.ownerTeam, p.spec);
          }
        } else {
          this.detonateShock(land, p.ownerTeam, p.ownerName, p.spec.damage || 65, p.spec.radius || 5.0, p.spec.color, p.spec);
        }
        this.disposeObj(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update DoT Pools (Brimstone/Phoenix/Viper/KJ/Orbital/Hush) + Phoenix Heating Up Self-Heal
    for (let i = this.dotPools.length - 1; i >= 0; i--) {
      const dp = this.dotPools[i];
      dp.life -= dt;
      dp.tickAccum += dt;
      if (dp.tickAccum >= 0.4) {
        dp.tickAccum = 0;
        this.actors.forEach((b) => {
          if (b.alive && b.team !== dp.ownerTeam && Math.hypot(b.pos.x - dp.pos.x, b.pos.z - dp.pos.z) <= dp.radius) {
            if (dp.applyVulnerable) b.vulnerableTimer = Math.max(b.vulnerableTimer ?? 0, dp.applyVulnerable);
            this.applyDamageToActor(b, Math.round(dp.dps * 0.4), false, dp.ownerName, dp.ownerTeam, 'ability');
          }
        });
        if (this.playerAlive && Math.hypot(this.playerPos.x - dp.pos.x, this.playerPos.z - dp.pos.z) <= dp.radius) {
          if (dp.healsOwner && dp.ownerIsLocal) {
            // Phoenix Passive (Heating Up): standing in own fire heals HP!
            this.hp = Math.min(100, this.hp + Math.round(DUELIST_CONSTANTS.phoenix.hotHandsHealPerSec * 0.4));
            this.healFlash = Math.max(this.healFlash, 0.3);
          } else if (this.playerTeam !== dp.ownerTeam) {
            if (dp.applyVulnerable && this.playerAbilityImmuneTimer <= 0) {
              this.playerVulnerableTimer = Math.max(this.playerVulnerableTimer, dp.applyVulnerable);
            }
            this.applyDamageToPlayer(Math.round(dp.dps * 0.35), false, dp.ownerName, dp.ownerTeam, 'ability');
          }
        }
      }
      if (dp.life <= 0) {
        this.disposeObj(dp.mesh);
        this.dotPools.splice(i, 1);
      }
    }

    // Update Curtain Walls (Phoenix Blaze, Viper Screen, Neon Twin Wall, Iso Moving Shield, Harbor Cascade/High Tide)
    for (let i = this.curtainWalls.length - 1; i >= 0; i--) {
      const cw = this.curtainWalls[i];
      cw.life -= dt;
      if (cw.velX !== 0 || cw.velZ !== 0) {
        cw.pos.x += cw.velX * dt;
        cw.pos.z += cw.velZ * dt;
        cw.mesh.position.x = cw.pos.x;
        cw.mesh.position.z = cw.pos.z;
      }
      // Neon Fast Lane (C): fade opacity smoothly over final 2.0s
      if (cw.fadeDuration && cw.life < cw.fadeDuration) {
        const fadeRatio = Math.max(0, cw.life / cw.fadeDuration);
        setAbilityObjectOpacity(cw.mesh, fadeRatio);
      }
      if (cw.dps > 0 || cw.healsOwner) {
        cw.tickAccum += dt;
        if (cw.tickAccum >= 0.4) {
          cw.tickAccum = 0;
          if (cw.healsOwner && cw.ownerIsLocal && this.playerAlive && this.playerPos.distanceTo(cw.pos) < 3.2) {
            if (cw.residualHealOwner) {
              // Phoenix Blaze (C): touching wall refreshes residual heal timer even after stepping away!
              this.phoenixResidualHealTimer = DUELIST_CONSTANTS.phoenix.blazeResidualHealSec;
            } else {
              this.hp = Math.min(100, this.hp + 6);
              this.healFlash = Math.max(this.healFlash, 0.25);
            }
          }
          if (cw.dps > 0 && (!cw.fadeDuration || cw.life >= cw.fadeDuration)) {
            this.actors.forEach((b) => {
              if (b.alive && b.team !== cw.ownerTeam && b.pos.distanceTo(cw.pos) < 2.8) {
                this.applyDamageToActor(b, Math.round(cw.dps * 0.4), false, cw.ownerName, cw.ownerTeam, 'ability');
              }
            });
          }
        }
      }
      if (cw.life <= 0) {
        this.disposeObj(cw.mesh);
        this.curtainWalls.splice(i, 1);
      }
    }

    // Update Autonomous Turrets (Killjoy), Veto Interceptors (E), and Miks M-Pulse Devices (C)
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      t.fireTimer -= dt;
      if (t.isInterceptor) {
        // Veto E Interceptor: automatically shoots down incoming enemy projectiles/utilities in range!
        t.mesh.rotation.y += dt * 3.2;
        if (t.fireTimer <= 0) {
          for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
            const proj = this.projectiles[pi];
            if (proj.ownerTeam !== t.ownerTeam && proj.pos.distanceTo(t.pos) <= t.range) {
              this.spawnTracer(t.pos.clone().setY(1.05), proj.pos.clone(), 0x38bdf8);
              this.spawnImpact(proj.pos.clone(), 0x38bdf8);
              this.disposeObj(proj.mesh);
              this.projectiles.splice(pi, 1);
              t.fireTimer = 0.25;
              audioEngine.playUiClick(true);
              break;
            }
          }
        }
      } else if (t.isPulseDevice) {
        // Miks C M-Pulse: emits repeating Stun pulses (enemies) OR Heal pulses (allies/self)
        t.mesh.rotation.y += dt * 2.5;
        if (t.fireTimer <= 0) {
          t.fireTimer = 1.6;
          this.spawnImpact(t.pos.clone().setY(0.6), t.pulseHealMode ? 0x34d399 : 0xfbbf24);
          if (t.pulseHealMode) {
            if (this.playerAlive && this.playerTeam === t.ownerTeam && this.playerPos.distanceTo(t.pos) <= t.range) {
              this.hp = Math.min(100, this.hp + 20);
              this.healFlash = 0.4;
            }
            this.actors.forEach((a) => {
              if (a.alive && a.team === t.ownerTeam && a.pos.distanceTo(t.pos) <= t.range) {
                a.hp = Math.min(a.maxHp, a.hp + 20);
              }
            });
          } else {
            this.actors.forEach((b) => {
              if (b.alive && b.team !== t.ownerTeam && b.pos.distanceTo(t.pos) <= t.range) {
                b.stunTimer = Math.max(b.stunTimer ?? 0, t.applyStun || 2.6);
              }
            });
          }
        }
      } else if (t.fireTimer <= 0) {
        let bestTarget: ActorEntity | null = null;
        let bestD = t.range;
        for (const b of this.actors) {
          if (!b.alive || b.team === t.ownerTeam) continue;
          const d = b.pos.distanceTo(t.pos);
          if (d < bestD && this.hasLineOfSight(t.pos, b.pos)) {
            bestD = d;
            bestTarget = b;
          }
        }
        if (bestTarget) {
          t.fireTimer = 0.75;
          const start = t.pos.clone().setY(1.05);
          const end = bestTarget.pos.clone().setY(1.1);
          this.spawnTracer(start, end, 0xfacc15);
          audioEngine.playGunshot(
            'classic',
            start.distanceTo(this.camera.position),
            this.computeStereoPan(start),
            false,
            start
          );
          this.applyDamageToActor(bestTarget, t.damage, false, t.ownerName, t.ownerTeam, 'ability');
        } else {
          t.fireTimer = 0.35;
        }
      }
      if (t.life <= 0) {
        this.disposeObj(t.mesh);
        this.turrets.splice(i, 1);
      }
    }

    // Update Autonomous Seekers / Raze BoomBot / Yoru Fakeout Decoy / Wingman / Prowler / Thrash
    for (let i = this.seekers.length - 1; i >= 0; i--) {
      const sk = this.seekers[i];
      sk.life -= dt;

      // Yoru Fakeout (C): dormant waits for F key; active walks straight ahead with full Yoru 3D model + locomotion;
      // when shot by an enemy, stops, faces the shooter for 0.5s, and detonates the configured flash!
      if (sk.isYoruDecoy) {
        const safeDt = Math.max(0.001, Math.min(dt, 0.05));
        const idleTime = performance.now() * 0.001 + (sk.decoyIdleOffset ?? 0);

        if ((sk.decoyFlashWindup ?? 0) > 0) {
          sk.decoyFlashWindup = Math.max(0, (sk.decoyFlashWindup ?? 0) - dt);
          if (sk.decoyFlinchTimer && sk.decoyFlinchTimer > 0) {
            sk.decoyFlinchTimer = Math.max(0, sk.decoyFlinchTimer - safeDt);
          }
          const chargeOrb = sk.mesh.getObjectByName('yoru_decoy_flash_charge');
          if (chargeOrb) {
            const prog = 1 - (sk.decoyFlashWindup ?? 0) / Math.max(0.05, DUELIST_CONSTANTS.yoru.fakeoutFlashDelaySec);
            const s = 0.75 + prog * 1.45;
            chargeOrb.scale.set(s, s, s);
          }
          if (sk.decoyModel) {
            sk.decoyModel.updateHitFlash?.(safeDt);
            sk.decoyModel.updateLocomotion?.({
              walkPhase: sk.decoyWalkPhase ?? 0,
              speedRatio: 0,
              localMoveX: 0,
              localMoveZ: -1,
              idleTime,
              dt: safeDt,
              isAirborne: false,
              velY: 0,
              isRunning: false,
              isCrouching: false,
              isAiming: false,
              isCounterStrafe: false,
              isDead: false,
              aimPitch: 0,
              weaponCategory: getWeaponAnimCategory(sk.decoyWeaponId ?? 'vandal'),
              actionPulse: 0,
              actionKind: 'ability',
              damagePulse: sk.decoyFlinchTimer
                ? Math.sin(THREE.MathUtils.clamp(sk.decoyFlinchTimer / 0.28, 0, 1) * Math.PI)
                : 0,
              damageDir: 1,
            });
          }
          if ((sk.decoyFlashWindup ?? 0) <= 0) {
            const flashOrigin = new THREE.Vector3(sk.pos.x, sk.pos.y + 1.48, sk.pos.z);
            this.detonateFlash(
              flashOrigin,
              0x3b82f6,
              sk.blind || DUELIST_CONSTANTS.yoru.fakeoutBlindSec,
              undefined,
              'yoru'
            );
            audioEngine.playAbility('flash');
            this.disposeObj(sk.mesh);
            this.seekers.splice(i, 1);
          }
          continue;
        }

        if (!sk.dormant) {
          const prevX = sk.pos.x;
          const prevZ = sk.pos.z;
          const stepLen = sk.vel.length() * dt;
          if (stepLen > 0.001) {
            const dir = sk.vel.clone().normalize();
            let hitW = false;
            if (this.driveArena) {
              const hit = this.driveArena.physics.raycast(
                new THREE.Vector3(sk.pos.x, sk.pos.y + 0.9, sk.pos.z),
                dir,
                stepLen + 0.45
              );
              if (hit) hitW = true;
            } else {
              _raycaster.set(new THREE.Vector3(sk.pos.x, sk.pos.y + 0.9, sk.pos.z), dir);
              _raycaster.far = stepLen + 0.45;
              if (_raycaster.intersectObjects(this.map.raycastMeshes, false).length > 0) hitW = true;
            }
            if (!hitW) {
              sk.pos.addScaledVector(sk.vel, dt);
              sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.2, 0.35);
            }
          }
          const dx = sk.pos.x - prevX;
          const dz = sk.pos.z - prevZ;
          const moveDist = Math.hypot(dx, dz);
          const moveSpeed = moveDist / safeDt;
          const isMoving = moveDist > 0.003;

          if (isMoving) {
            const prevStride = Math.floor((sk.decoyWalkPhase ?? 0) / Math.PI);
            sk.decoyWalkPhase = (sk.decoyWalkPhase ?? 0) + Math.min(0.65, moveDist * 2.25);
            const nextStride = Math.floor(sk.decoyWalkPhase / Math.PI);
            if (nextStride !== prevStride) {
              const dist = this.camera.position.distanceTo(sk.pos);
              if (dist < 28) {
                audioEngine.playFootstep(
                  this.getMapFootstepSurface(),
                  dist,
                  this.computeStereoPan(sk.pos),
                  sk.ownerTeam !== this.playerTeam,
                  { x: sk.pos.x, y: sk.pos.y + 0.12, z: sk.pos.z }
                );
              }
              this.botSoundSystem.emit(
                'footstep',
                sk.deployableId ?? 'yoru_decoy',
                sk.ownerTeam,
                { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z },
                performance.now() * 0.001,
                16.0
              );
            }
          }

          sk.mesh.position.copy(sk.pos);
          sk.mesh.rotation.y = sk.decoyYaw ?? Math.atan2(-sk.vel.x, -sk.vel.z);
          sk.mesh.scale.set(1, 1, 1);

          if (sk.decoyModel) {
            const speedRatio = isMoving ? THREE.MathUtils.clamp(moveSpeed / 4.2, 0.15, 1.2) : 0;
            sk.decoyModel.updateHitFlash?.(safeDt);
            sk.decoyModel.updateMuzzleFlash?.(safeDt);
            if (sk.decoyModel.updateLocomotion) {
              sk.decoyModel.updateLocomotion({
                walkPhase: sk.decoyWalkPhase ?? 0,
                speedRatio,
                localMoveX: 0,
                localMoveZ: -1,
                idleTime,
                dt: safeDt,
                isAirborne: false,
                velY: 0,
                isRunning: isMoving && moveSpeed > 3.55,
                isCrouching: false,
                isAiming: false,
                isCounterStrafe: false,
                isDead: false,
                aimPitch: 0,
                weaponCategory: getWeaponAnimCategory(sk.decoyWeaponId ?? 'vandal'),
                actionPulse: 0,
                actionKind: 'shoot',
                damagePulse: 0,
                damageDir: 1,
              });
            } else {
              sk.decoyModel.leftLeg.rotation.x = isMoving ? Math.sin(sk.decoyWalkPhase ?? 0) * 0.45 : 0;
              sk.decoyModel.rightLeg.rotation.x = isMoving ? -Math.sin(sk.decoyWalkPhase ?? 0) * 0.45 : 0;
            }
          }
        }
        if (sk.life <= 0) {
          // Expires cleanly with NO flash (Fakeout flashes only when shot by an enemy!)
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
        }
        continue;
      }

      // Raze Boom Bot (C): bounces off walls, locks onto enemies in front cone with LoS, warns briefly, explodes for 80 dmg
      if (sk.isBoomBot) {
        let locked: ActorEntity | null = sk.lockedTargetId
          ? this.actors.find((a) => a.id === sk.lockedTargetId && a.alive) ?? null
          : null;
        if (!locked) {
          const fwd = sk.vel.clone().setY(0).normalize();
          let bestD: number = DUELIST_CONSTANTS.raze.boomBotDetectRange;
          for (const b of this.actors) {
            if (!b.alive || b.team === sk.ownerTeam) continue;
            const d = b.pos.distanceTo(sk.pos);
            if (d < bestD && this.hasLineOfSight(sk.pos, b.pos)) {
              const toB = b.pos.clone().sub(sk.pos).setY(0).normalize();
              if (fwd.dot(toB) > 0.42) {
                bestD = d;
                locked = b;
              }
            }
          }
          if (locked) {
            sk.lockedTargetId = locked.id;
            audioEngine.playUiClick(true);
          }
        }
        if (locked) {
          const chase = locked.pos.clone().sub(sk.pos).setY(0).normalize();
          sk.vel.copy(chase).multiplyScalar(DUELIST_CONSTANTS.raze.boomBotLockSpeed);
          if (locked.pos.distanceTo(sk.pos) < 2.3) {
            sk.warnTimer = (sk.warnTimer ?? DUELIST_CONSTANTS.raze.boomBotWarnSec) - dt;
            if (sk.warnTimer <= 0) {
              this.detonateShock(sk.pos, sk.ownerTeam, sk.ownerName, sk.damage, sk.radius, 0xf97316);
              audioEngine.playAbility('shock');
              this.disposeObj(sk.mesh);
              this.seekers.splice(i, 1);
              continue;
            }
          }
        }
        const stepLen = sk.vel.length() * dt;
        if (stepLen > 0.001) {
          const dir = sk.vel.clone().normalize();
          let reflected = false;
          if (this.driveArena) {
            const hit = this.driveArena.physics.raycast(
              new THREE.Vector3(sk.pos.x, sk.pos.y + 0.45, sk.pos.z),
              dir,
              stepLen + 0.4
            );
            if (hit) {
              const n = hit.normal.clone().setY(0).normalize();
              const dot = sk.vel.dot(n);
              if (dot < 0) sk.vel.addScaledVector(n, -2 * dot);
              reflected = true;
            }
          } else {
            _raycaster.set(new THREE.Vector3(sk.pos.x, sk.pos.y + 0.45, sk.pos.z), dir);
            _raycaster.far = stepLen + 0.4;
            const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
            if (hits.length > 0 && hits[0].face) {
              const n = hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld).setY(0).normalize();
              const dot = sk.vel.dot(n);
              if (dot < 0) sk.vel.addScaledVector(n, -2 * dot);
              reflected = true;
            }
          }
          if (!reflected) {
            sk.pos.addScaledVector(sk.vel, dt);
          }
        }
        const activeBounds = this.getActiveMapBounds();
        if (sk.pos.x <= activeBounds.minX + 1 || sk.pos.x >= activeBounds.maxX - 1) sk.vel.x *= -1;
        if (sk.pos.z <= activeBounds.minZ + 1 || sk.pos.z >= activeBounds.maxZ - 1) sk.vel.z *= -1;
        sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.0, 0.35);
        sk.mesh.position.copy(sk.pos);
        sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
        animateAbilityObject(sk.mesh, dt, animNowSec);
        if (sk.life <= 0) {
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
        }
        continue;
      }

      // Initiator Seekers: Skye X Seekers, Fade C Prowler, Gekko Q Wingman
      if (sk.isSkyeSeeker) {
        const tgt =
          (sk.assignedTargetId ? this.actors.find((a) => a.id === sk.assignedTargetId && a.alive) : null) ??
          this.actors
            .filter((a) => a.alive && a.team !== sk.ownerTeam)
            .sort((a, b) => a.pos.distanceTo(sk.pos) - b.pos.distanceTo(sk.pos))[0] ??
          null;
        if (tgt) {
          const chase = tgt.pos.clone().sub(sk.pos).setY(0).normalize();
          sk.vel.copy(chase).multiplyScalar(10.8);
          if (tgt.pos.distanceTo(sk.pos) < 2.0) {
            tgt.nearsightTimer = Math.max(tgt.nearsightTimer ?? 0, INITIATOR_CONSTANTS.skye.seekersNearsightSec);
            this.spawnImpact(sk.pos.clone().setY(1.0), 0x22c55e);
            audioEngine.playAbility('flash');
            this.disposeObj(sk.mesh);
            this.seekers.splice(i, 1);
            continue;
          }
        }
        sk.pos.addScaledVector(sk.vel, dt);
        sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.0, 0.35);
        sk.mesh.position.copy(sk.pos);
        sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
        animateAbilityObject(sk.mesh, dt, animNowSec);
        if (sk.life <= 0) {
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
        }
        continue;
      }

      if (sk.isFadeProwler) {
        let locked: ActorEntity | null = sk.lockedTargetId
          ? this.actors.find((a) => a.id === sk.lockedTargetId && a.alive) ?? null
          : null;
        if (!locked) {
          for (const b of this.actors) {
            if (!b.alive || b.team === sk.ownerTeam) continue;
            const d = b.pos.distanceTo(sk.pos);
            const hasTrail = (this.fadeTrailTimers.get(b.id) ?? 0) > 0;
            if ((hasTrail && d < 28) || (d < 16 && this.hasLineOfSight(sk.pos, b.pos))) {
              locked = b;
              sk.lockedTargetId = b.id;
              audioEngine.playUiClick(true);
              break;
            }
          }
        }
        if (locked) {
          const chase = locked.pos.clone().sub(sk.pos).setY(0).normalize();
          sk.vel.copy(chase).multiplyScalar(INITIATOR_CONSTANTS.fade.prowlerLockSpeed);
          if (locked.pos.distanceTo(sk.pos) < 2.0) {
            locked.nearsightTimer = Math.max(locked.nearsightTimer ?? 0, INITIATOR_CONSTANTS.fade.prowlerNearsightSec);
            this.spawnImpact(sk.pos.clone().setY(0.9), 0x4f46e5);
            audioEngine.playAbility('flash');
            this.disposeObj(sk.mesh);
            this.seekers.splice(i, 1);
            continue;
          }
        } else if (sk.holdFireToSteer && this.mouseDownLeft && sk.ownerIsLocal && this.playerAlive) {
          const steer = this.getPlayerLookDir().setY(0).normalize();
          sk.vel.lerp(steer.multiplyScalar(INITIATOR_CONSTANTS.fade.prowlerSpeed), Math.min(1, dt * 6.0));
        }
        sk.pos.addScaledVector(sk.vel, dt);
        sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.0, 0.35);
        sk.mesh.position.copy(sk.pos);
        sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
        animateAbilityObject(sk.mesh, dt, animNowSec);
        if (sk.life <= 0) {
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
        }
        continue;
      }

      if (sk.isGekkoWingman) {
        if ((sk.wingmanTask === 'plant' || sk.wingmanTask === 'defuse') && sk.wingmanTaskPos) {
          const toDest = sk.wingmanTaskPos.clone().sub(sk.pos).setY(0);
          const dist = toDest.length();
          if (dist > 1.3) {
            sk.vel.copy(toDest.normalize()).multiplyScalar(9.5);
            sk.pos.addScaledVector(sk.vel, dt);
          } else {
            sk.wingmanTaskTimer = (sk.wingmanTaskTimer ?? 3.5) - dt;
            if (sk.wingmanTaskTimer <= 0) {
              if (sk.wingmanTask === 'plant' && this.spikeState === 'carried') {
                this.completeSoloSpikePlant(sk.wingmanTaskPos.clone(), 'ウィングマン');
              } else if (sk.wingmanTask === 'defuse' && this.spikeState === 'planted') {
                this.spikeState = 'defused';
                this.matchSpikeDefuses += 1;
                this.currentRoundSpikeDefused = true;
                this.endSoloRound('defenders', 'ウィングマンがスパイクを解除成功');
              }
              if (sk.ownerIsLocal) this.spawnGekkoRecoveryOrb(sk.pos.clone(), 'Q');
              this.disposeObj(sk.mesh);
              this.seekers.splice(i, 1);
              continue;
            }
          }
          sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.0, 0.35);
          sk.mesh.position.copy(sk.pos);
          sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
          animateAbilityObject(sk.mesh, dt, animNowSec);
          if (sk.life <= 0) {
            if (sk.ownerIsLocal) this.spawnGekkoRecoveryOrb(sk.pos.clone(), 'Q');
            this.disposeObj(sk.mesh);
            this.seekers.splice(i, 1);
          }
          continue;
        }
        // Standard LMB Wingman seek & stun
        let target: ActorEntity | null = null;
        let bestD = 18;
        for (const b of this.actors) {
          if (!b.alive || b.team === sk.ownerTeam) continue;
          const d = b.pos.distanceTo(sk.pos);
          if (d < bestD && this.hasLineOfSight(sk.pos, b.pos)) {
            bestD = d;
            target = b;
          }
        }
        if (target && bestD < 3.6) {
          this.actors.forEach((b) => {
            if (b.alive && b.team !== sk.ownerTeam && b.pos.distanceTo(sk.pos) <= sk.radius) {
              b.stunTimer = Math.max(b.stunTimer ?? 0, INITIATOR_CONSTANTS.gekko.wingmanStunSec);
            }
          });
          this.spawnImpact(sk.pos.clone().setY(0.9), 0xa3e635);
          audioEngine.playAbility('shock');
          if (sk.ownerIsLocal) this.spawnGekkoRecoveryOrb(sk.pos.clone(), 'Q');
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
          continue;
        }
        if (target) {
          sk.vel.copy(target.pos.clone().sub(sk.pos).setY(0).normalize()).multiplyScalar(11.0);
        }
        const activeBounds = this.getActiveMapBounds();
        sk.pos.addScaledVector(sk.vel, dt);
        if (sk.pos.x <= activeBounds.minX + 1 || sk.pos.x >= activeBounds.maxX - 1) sk.vel.x *= -1;
        if (sk.pos.z <= activeBounds.minZ + 1 || sk.pos.z >= activeBounds.maxZ - 1) sk.vel.z *= -1;
        sk.pos.y = this.getSupportHeight(sk.pos.x, sk.pos.z, sk.pos.y + 1.0, 0.35);
        sk.mesh.position.copy(sk.pos);
        sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
        animateAbilityObject(sk.mesh, dt, animNowSec);
        if (sk.life <= 0) {
          if (sk.ownerIsLocal) this.spawnGekkoRecoveryOrb(sk.pos.clone(), 'Q');
          this.disposeObj(sk.mesh);
          this.seekers.splice(i, 1);
        }
        continue;
      }

      let target: ActorEntity | null = null;
      let bestD = 26;
      for (const b of this.actors) {
        if (!b.alive || b.team === sk.ownerTeam) continue;
        const d = b.pos.distanceTo(sk.pos);
        if (d < bestD) {
          bestD = d;
          target = b;
        }
      }
      if (target) {
        const chase = target.pos.clone().sub(sk.pos).setY(0).normalize();
        sk.vel.copy(chase).multiplyScalar(10.5);
      }
      if (target && bestD < 2.1) {
        if (sk.damage > 0) {
          this.detonateShock(sk.pos, sk.ownerTeam, sk.ownerName, sk.damage, sk.radius, 0xf97316);
        } else {
          this.spawnImpact(sk.pos.clone().setY(0.8), 0x38bdf8);
        }
        if (sk.blind) target.blindTimer = Math.max(target.blindTimer, sk.blind);
        if (sk.recon) target.reconTimer = Math.max(target.reconTimer, sk.recon);
        if (sk.stun) target.stunTimer = Math.max(target.stunTimer ?? 0, sk.stun);
        if (sk.suppress) target.suppressTimer = Math.max(target.suppressTimer ?? 0, sk.suppress);
        if (sk.recoverableKey && sk.ownerIsLocal) {
          this.spawnGekkoRecoveryOrb(sk.pos, sk.recoverableKey);
        }
        this.disposeObj(sk.mesh);
        this.seekers.splice(i, 1);
        continue;
      }
      const activeBounds = this.getActiveMapBounds();
      sk.pos.addScaledVector(sk.vel, dt);
      if (sk.pos.x <= activeBounds.minX + 1 || sk.pos.x >= activeBounds.maxX - 1) sk.vel.x *= -1;
      if (sk.pos.z <= activeBounds.minZ + 1 || sk.pos.z >= activeBounds.maxZ - 1) sk.vel.z *= -1;
      sk.pos.x = THREE.MathUtils.clamp(sk.pos.x, activeBounds.minX + 1, activeBounds.maxX - 1);
      sk.pos.z = THREE.MathUtils.clamp(sk.pos.z, activeBounds.minZ + 1, activeBounds.maxZ - 1);
      sk.mesh.position.copy(sk.pos);
      sk.mesh.rotation.y = Math.atan2(-sk.vel.x, -sk.vel.z);
      animateAbilityObject(sk.mesh, dt, animNowSec);
      if (sk.life <= 0) {
        if (sk.damage > 0) this.detonateShock(sk.pos, sk.ownerTeam, sk.ownerName, sk.damage, sk.radius, 0xf97316);
        if (sk.recoverableKey && sk.ownerIsLocal) {
          this.spawnGekkoRecoveryOrb(sk.pos, sk.recoverableKey);
        }
        this.disposeObj(sk.mesh);
        this.seekers.splice(i, 1);
      }
    }

    // Drop any levitated enemies gently back to floor when timer ends
    this.levitateTimers.forEach((rem, id) => {
      const next = rem - dt;
      const b = this.actors.find((a) => a.id === id);
      if (next <= 0) {
        if (b) b.pos.y = 0;
        this.levitateTimers.delete(id);
      } else {
        if (b) b.pos.y = 2.4 + Math.sin(next * 5) * 0.25;
        this.levitateTimers.set(id, next);
      }
    });
    if (this.playerLevitateTimer > 0) {
      this.playerLevitateTimer = Math.max(0, this.playerLevitateTimer - dt);
      if (this.playerAlive) {
        const baseY = this.getSupportHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y + 1, PLAYER_RADIUS);
        this.playerPos.y = baseY + 2.0 + Math.sin(this.playerLevitateTimer * 5) * 0.2;
        this.playerVel.y = 0;
        this.playerGrounded = false;
      }
    }
    if (this.harborCoveSmokeId && !this.smokes.some((s) => s.id === this.harborCoveSmokeId)) {
      this.harborCoveSmokeId = null;
      this.harborCoveShieldActive = false;
    }

    // Update pooled shell casings & impact particles
    this.ballisticFx?.update(dt, () => audioEngine.playShellClink());

    // Update ground dog-tag + light pillar elimination markers
    this.deathMarkers?.update(dt);

    // Update tactical ping beacons & prune expired pings
    this.updatePings(dt);
  }

  private static readonly PING_COLORS: Record<PingType, number> = {
    enemy: 0xff4655,
    move: 0x38bdf8,
    defend: 0x34d399,
    attack: 0xf97316,
    caution: 0xfacc15,
    regroup: 0xc084fc,
  };

  public placeTacticalPing(
    type: PingType,
    worldPos?: { x: number; y?: number; z: number }
  ): TacticalPing | null {
    if (!this.scene || !this.camera) return null;

    let px = 0;
    let py = 0;
    let pz = 0;

    if (worldPos) {
      px = worldPos.x;
      py = worldPos.y ?? 0;
      pz = worldPos.z;
    } else {
      // Raycast from player crosshair to find exact 3D surface point
      _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
      _dir.set(0, 0, -1).applyEuler(_euler).normalize();
      _vecA.set(this.playerPos.x, this.playerPos.y + this.eyeHeight, this.playerPos.z);

      let dist = 28;
      if (this.driveArena) {
        const hit = this.driveArena.physics.raycast(_vecA, _dir, 95);
        if (hit) dist = hit.dist;
      } else {
        _raycaster.set(_vecA, _dir);
        _raycaster.far = 95;
        const hits = _raycaster.intersectObjects(this.map.raycastMeshes, false);
        if (hits.length > 0) dist = hits[0].distance;
      }
      _vecB.copy(_vecA).addScaledVector(_dir, dist);
      px = _vecB.x;
      py = Math.max(0, _vecB.y);
      pz = _vecB.z;
    }

    const now = Date.now();
    const ping: TacticalPing = {
      id: this.isMultiplayer
        ? `local_opt_${now}_${this.pingSeq++}`
        : `ping_${now}_${this.pingSeq++}`,
      type,
      x: px,
      y: py,
      z: pz,
      senderId: this.myClientId || 'player',
      senderName: this.playerProfileIdentity.playerName || 'YOU',
      team: this.playerTeam,
      createdAt: now,
      expiresAt: now + 7500,
    };

    // Enforce max 6 concurrent pings (FIFO)
    while (this.pings.length >= 6) {
      const oldest = this.pings.shift();
      if (oldest) this.removePingMesh(oldest.id);
    }

    this.pings.push(ping);
    this.spawnPingMesh(ping);
    audioEngine.playPingSound(type === 'enemy' || type === 'caution');

    if (this.isMultiplayer && this.netClient?.connected) {
      this.netClient.send({
        type: 'ping:create',
        pingType: type,
        x: px,
        y: py,
        z: pz,
      });
    }

    this.emitHud();
    return ping;
  }

  public clearMyPings(): void {
    const myId = this.myClientId || 'player';
    for (let i = this.pings.length - 1; i >= 0; i--) {
      if (this.pings[i].senderId === myId) {
        this.removePingMesh(this.pings[i].id);
        this.pings.splice(i, 1);
      }
    }
    if (this.isMultiplayer && this.netClient?.connected) {
      this.netClient.send({ type: 'ping:clear' });
    }
    audioEngine.playUiClick(false);
    this.emitHud();
  }

  private applyServerPings(serverPings: TacticalPing[]): void {
    // Strictly enforce team isolation client-side as defense in depth (spectators see all)
    const filtered =
      this.myRole === 'spectator'
        ? serverPings
        : serverPings.filter((p) => p.team === this.playerTeam);

    const prevIds = new Set(this.pings.map((p) => p.id));
    const nextIds = new Set(filtered.map((p) => p.id));

    // Remove meshes no longer present (including optimistic local_opt_* placeholders)
    for (const oldPing of this.pings) {
      if (!nextIds.has(oldPing.id)) {
        this.removePingMesh(oldPing.id);
      }
    }

    // Spawn meshes for newly arrived server pings & play chime for teammate pings
    let playedTeammateSound = false;
    for (const p of filtered) {
      if (!this.pingMeshes.has(p.id)) {
        this.spawnPingMesh(p);
      }
      if (!prevIds.has(p.id) && p.senderId !== this.myClientId && !playedTeammateSound) {
        audioEngine.playPingSound(p.type === 'enemy' || p.type === 'caution');
        playedTeammateSound = true;
      }
    }

    this.pings = filtered.map((p) => ({ ...p }));
    this.emitHud();
  }

  private spawnPingMesh(ping: TacticalPing): void {
    if (!this.scene || !this.pingBeaconGeo || !this.pingRingGeo) return;
    const color = TacticalGameEngine.PING_COLORS[ping.type] ?? 0xfacc15;
    const g = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(this.pingBeaconGeo, beamMat);
    beam.position.y = 2.2;

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.pingRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;

    g.add(beam, ring);
    g.position.set(ping.x, Math.max(0, ping.y), ping.z);
    this.scene.add(g);
    this.pingMeshes.set(ping.id, g);
  }

  private removePingMesh(id: string): void {
    const g = this.pingMeshes.get(id);
    if (!g) return;
    this.scene?.remove(g);
    g.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material.dispose();
      }
    });
    this.pingMeshes.delete(id);
  }

  private clearAllPingMeshes(): void {
    for (const id of Array.from(this.pingMeshes.keys())) {
      this.removePingMesh(id);
    }
    this.pings = [];
  }

  private updatePings(dt: number): void {
    if (this.pings.length === 0) return;
    const now = Date.now();
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      if (now >= p.expiresAt) {
        this.removePingMesh(p.id);
        this.pings.splice(i, 1);
      } else {
        const g = this.pingMeshes.get(p.id);
        if (g) {
          g.rotation.y += dt * 2.2;
        }
      }
    }
  }

  private spawnSmokeSphere(
    pos: THREE.Vector3,
    radius = 3.4,
    duration = 8.5,
    colorHex = 0x38bdf8,
    emissiveHex = 0x0c4a6e
  ) {
    const outerGeo = new THREE.SphereGeometry(radius, 28, 22);
    const outerMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: this.textures?.smokePatternTexture ?? null,
      emissive: emissiveHex,
      emissiveIntensity: 0.42,
      roughness: 0.88,
      metalness: 0.05,
      transparent: true,
      opacity: 0.96,
      side: THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(outerGeo, outerMat);
    const groundPos = new THREE.Vector3(pos.x, Math.max(1.5, pos.y), pos.z);
    mesh.position.copy(groundPos);
    mesh.scale.setScalar(0.14);
    this.scene.add(mesh);

    // Hollow VALORANT interior shell (BackSide) so entering the smoke creates a dark smoky dome interior
    const innerGeo = new THREE.SphereGeometry(radius, 22, 16);
    const innerMat = new THREE.MeshBasicMaterial({
      color: emissiveHex,
      map: this.textures?.smokePatternTexture ?? null,
      transparent: true,
      opacity: 0.48,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.copy(groundPos);
    innerMesh.scale.setScalar(0.13);
    this.scene.add(innerMesh);

    const smokeId = `smoke_${this.smokeIdSeq++}`;
    this.smokes.push({
      id: smokeId,
      mesh,
      innerMesh,
      pos: groundPos,
      radius: radius * 0.14,
      baseRadius: radius,
      life: duration,
      maxLife: duration,
      age: 0,
      colorHex,
    });
    return smokeId;
  }

  private detonateShock(
    pos: THREE.Vector3,
    ownerTeam: Team,
    ownerName: string,
    maxDamage = 75,
    radius = 5.5,
    colorHex = 0x38bdf8,
    spec?: AbilitySpec
  ) {
    this.spawnImpact(pos, colorHex);
    if (spec) {
      this.applyStatusEffectsInRadius(pos, radius, ownerTeam, spec);
    }
    if (maxDamage <= 0) return;
    this.actors.forEach((b) => {
      if (b.alive && b.team !== ownerTeam) {
        const d = b.pos.distanceTo(pos);
        if (d < radius) {
          const dmg = Math.round(maxDamage * (1 - d / (radius + 1.0)));
          this.applyDamageToActor(b, Math.max(12, dmg), false, ownerName, ownerTeam, 'ability');
        }
      }
    });
  }

  private applyPlayerBlindFlash(
    durationSec: number,
    peakIntensity: number,
    casterAgentId: AgentId | null = null,
    fadeDurationSec: number = STATUS_CONSTANTS.BLIND_FADEOUT_DURATION_SEC
  ) {
    if (durationSec <= 0 || this.playerAbilityImmuneTimer > 0) return;
    triggerBlindFlashState(this.blindFlashState, durationSec, peakIntensity, fadeDurationSec);
    this.blindFlash = this.blindFlashState.intensity;
    if (casterAgentId !== null) {
      this.blindFlashAgentId = casterAgentId;
    }
  }

  private clearPlayerBlindFlash() {
    clearBlindFlashState(this.blindFlashState);
    this.blindFlash = 0;
    this.blindFlashAgentId = null;
  }

  private detonateFlash(
    pos: THREE.Vector3,
    colorHex = 0xfef08a,
    blindTime: number = STATUS_CONSTANTS.BLIND_FACING_DURATION_SEC,
    reconTime?: number,
    casterAgentId?: AgentId
  ) {
    this.spawnImpact(pos, colorHex);
    const maxFlashRange = 55;
    this.actors.forEach((b) => {
      if (!b.alive) return;
      const botEye = new THREE.Vector3(b.pos.x, b.pos.y + (b.crouching ? 1.05 : 1.55), b.pos.z);
      const dist = botEye.distanceTo(pos);
      if (dist < maxFlashRange && (dist < 0.85 || this.hasPointLineOfSight(botEye, pos, true))) {
        const lookDir = { x: -Math.sin(b.yaw), y: 0, z: -Math.cos(b.yaw) };
        const flashRes = computeFlashBlindDuration(
          { x: botEye.x, y: botEye.y, z: botEye.z },
          lookDir,
          { x: pos.x, y: pos.y, z: pos.z },
          blindTime,
          STATUS_CONSTANTS.BLIND_LOOK_AWAY_DURATION_SEC
        );
        b.blindTimer = Math.max(b.blindTimer, flashRes.durationSec);
        if (reconTime) b.reconTimer = Math.max(b.reconTimer, reconTime);
      }
    });
    if (this.playerAlive && this.playerAbilityImmuneTimer <= 0) {
      const dist = this.camera.position.distanceTo(pos);
      if (dist < maxFlashRange && (dist < 0.85 || this.hasPointLineOfSight(this.camera.position, pos, true))) {
        const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const flashRes = computeFlashBlindDuration(
          { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
          { x: camDir.x, y: camDir.y, z: camDir.z },
          { x: pos.x, y: pos.y, z: pos.z },
          blindTime,
          STATUS_CONSTANTS.BLIND_LOOK_AWAY_DURATION_SEC
        );
        if (flashRes.isFacing) {
          this.applyPlayerBlindFlash(
            flashRes.durationSec,
            1.0,
            casterAgentId ?? null,
            STATUS_CONSTANTS.BLIND_FADEOUT_DURATION_SEC
          );
          audioEngine.playFlashTinnitus(1.0);
        } else if (flashRes.durationSec > 0) {
          // Looking away (>90 deg): brief 0.5s flash graze held before fading
          this.applyPlayerBlindFlash(
            flashRes.durationSec,
            0.45,
            casterAgentId ?? null,
            0.35
          );
          audioEngine.playFlashTinnitus(0.35);
        }
      }
    }
  }

  private emitHud() {
    const wId = this.getCurrentWeaponId();
    const cfg = WEAPONS[wId];
    const isWalking = this.isActionHeld('walk');
    const isCrouching = this.isActionHeld('crouch');
    const {
      moveSpread,
      isAccurate: isStoppingAccurate,
      horizontalSpeed,
      maxRunSpeed,
      counterStrafeState,
    } = this.computeMovementInaccuracy(wId);
    const movementErrorPx = Math.round(moveSpread * 320);
    const firingErrorPx = Math.round(this.recoilSpread * 380);
    const movementErrorDeg = Math.round(THREE.MathUtils.radToDeg(moveSpread) * 100) / 100;
    const firingErrorDeg = Math.round(THREE.MathUtils.radToDeg(this.recoilSpread) * 100) / 100;
    const speedRatio = Math.round((horizontalSpeed / Math.max(0.01, maxRunSpeed)) * 100) / 100;
    const dynamicSpreadPx = Math.round(cfg.baseSpread * 240) + movementErrorPx + firingErrorPx;

    const spectating = this.isSpectating();
    const specTarget = spectating
      ? this.actors.find((a) => a.id === this.spectateTargetId) || null
      : null;

    const roundsPlayed = Math.max(1, this.roundNumber);
    const calcAcs = (kills: number, assists: number, dmgBonus = 0) =>
      Math.round((kills * 185 + assists * 55 + dmgBonus) / roundsPlayed);
    const netPing =
      (this.isMultiplayer && this.netClient ? this.netClient.getNetworkStats()?.pingMs : null) ??
      (this.isMultiplayer ? 24 : 8);

    const myEntry: ScoreboardEntry[] =
      this.myRole === 'player'
        ? [
            {
              id: this.myClientId || 'player',
              name: this.isMultiplayer
                ? this.remotePlayersMeta.find((p) => p.id === this.myClientId)?.name || 'YOU'
                : 'YOU',
              team: this.playerTeam,
              agentId: this.playerAgent,
              agentLocked: this.playerAgentLocked,
              isPlayer: true,
              alive: this.playerAlive,
              hp: Math.ceil(this.hp),
              shield: Math.ceil(this.shield),
              kills: this.playerKills,
              deaths: this.playerDeaths,
              assists: this.playerAssists,
              damageDealt: this.matchDamageDealt,
              acs: calcAcs(this.playerKills, this.playerAssists, this.matchDamageDealt ?? 0),
              firstKills: this.matchFirstKills,
              firstDeaths: this.matchFirstDeaths,
              spikePlants: this.matchSpikePlants,
              spikeDefuses: this.matchSpikeDefuses,
              pingMs: this.isMultiplayer ? Math.round(netPing) : 0,
              credits: this.credits,
              weaponId: wId,
              ultPoints: this.ultPoints,
              ultMaxPoints: this.ultMaxPoints,
            },
          ]
        : [];

    const scoreboard: ScoreboardEntry[] = [
      ...myEntry,
      ...this.actors.map((b) => {
        const realDmg = b.damageDealt ?? 0;
        return {
          id: b.id,
          name: b.name,
          team: b.team,
          agentId: b.agentId,
          agentLocked: b.agentLocked,
          isPlayer: false,
          isBot: b.isBot,
          alive: b.alive,
          hp: Math.ceil(b.hp),
          shield: Math.ceil(b.shield),
          kills: b.kills,
          deaths: b.deaths,
          assists: b.assists,
          damageDealt: realDmg,
          acs: calcAcs(b.kills, b.assists, realDmg),
          firstKills: b.firstKills ?? 0,
          firstDeaths: b.firstDeaths ?? 0,
          spikePlants: b.spikePlants ?? 0,
          spikeDefuses: b.spikeDefuses ?? 0,
          pingMs: b.isBot ? null : Math.round(netPing),
          credits: b.credits,
          weaponId: b.weaponId,
          ultPoints: Math.min(7, b.ultPoints ?? 0),
          ultMaxPoints: 7,
        };
      }),
    ];

    const attackersAlive = scoreboard.filter((s) => s.team === 'attackers' && s.alive).length;
    const defendersAlive = scoreboard.filter((s) => s.team === 'defenders' && s.alive).length;

    const minimapEntities: MinimapEntity[] = [
      ...(this.myRole === 'player'
        ? [
            {
              id: this.myClientId || 'player',
              x: this.playerPos.x,
              z: this.playerPos.z,
              yaw: this.playerYaw,
              team: this.playerTeam,
              agentId: this.playerAgent,
              name: 'YOU',
              isPlayer: true,
              visible: this.playerAlive,
            },
          ]
        : []),
      ...this.actors
        .filter((b) => b.alive)
        .map((b) => ({
          id: b.id,
          x: this.replayActive ? b.model.root.position.x : b.pos.x,
          z: this.replayActive ? b.model.root.position.z : b.pos.z,
          yaw: this.replayActive ? b.model.root.rotation.y : b.yaw,
          team: b.team,
          agentId: b.agentId,
          name: b.name,
          isPlayer: false,
          visible:
            this.myRole === 'spectator' ||
            b.team === this.playerTeam ||
            (!spectating && (b.spottedByPlayer || b.reconTimer > 0)),
        })),
    ];

    const minimapAbilityZones: MinimapAbilityZone[] = [
      ...this.dotPools.map((dp, i): MinimapAbilityZone => ({
        id: `dot-${i}`,
        x: dp.pos.x,
        z: dp.pos.z,
        radius: Math.max(1.2, dp.radius),
        kind: 'molly',
        colorHex: 0xf97316,
      })),
      ...this.slowFields.map((sf, i): MinimapAbilityZone => ({
        id: `slow-${i}`,
        x: sf.pos.x,
        z: sf.pos.z,
        radius: Math.max(1.4, sf.radius),
        kind: 'slow',
        colorHex: 0x38bdf8,
      })),
    ];

    const specTargetAbilities: SpectatorTargetAbilitySummary[] | undefined = specTarget
      ? AGENTS[specTarget.agentId].abilities.map((ab) => {
          const isUlt = ab.key === 'X';
          const charges = isUlt
            ? (specTarget.ultPoints ?? 0) >= 7
              ? 1
              : 0
            : specTarget.utility
            ? ab.key === 'E'
              ? specTarget.utility.smoke
              : ab.key === 'Q'
              ? specTarget.utility.flash
              : Math.max(specTarget.utility.delay, specTarget.utility.recon)
            : 1;
          return {
            key: ab.key,
            name: ab.nameJa,
            charges,
            maxCharges: Math.max(1, ab.maxCharges),
            ready: charges > 0,
          };
        })
      : undefined;

    const specWeaponCfg = specTarget ? WEAPONS[specTarget.weaponId] : null;
    const latestReplayRound =
      this.myRole === 'spectator' ? this.replayRecorder.getLatestPlayableRound() : null;
    const activeReplay = this.replayActive ? this.replayTargetRound : latestReplayRound;
    const replayState: ReplayHudState | null =
      this.myRole === 'spectator'
        ? {
            available: Boolean(latestReplayRound && latestReplayRound.frames.length >= 6),
            active: this.replayActive,
            playing: this.replayPlaying,
            speed: this.replaySpeed,
            roundNumber: activeReplay?.roundNumber ?? this.roundNumber,
            availableRounds: this.replayRecorder.getRecordedRoundNumbers(),
            currentSec: this.replayTimeSec,
            durationSec: activeReplay?.durationSec ?? 0,
            events: activeReplay?.events ?? [],
          }
        : null;

    const nearbyDroppedWeapon =
      this.myRole === 'player' && this.playerAlive ? this.findNearbyDroppedWeapon() : null;

    this.onHudUpdate({
      isMultiplayer: this.isMultiplayer,
      roomId: this.roomId,
      myClientId: this.myClientId,
      myRole: this.myRole,
      isHost: Boolean(this.isMultiplayer && this.hostId && this.hostId === this.myClientId),
      spectating,
      spectateTargetId: specTarget?.id || null,
      spectateTargetName: specTarget?.name || null,
      spectateTargetTeam: specTarget?.team || null,
      spectateTargetAgent: specTarget?.agentId || null,
      spectateTargetHp: Math.ceil(specTarget?.hp ?? 0),
      spectateTargetShield: Math.ceil(specTarget?.shield ?? 0),
      spectateTargetWeapon: specTarget?.weaponId || null,
      spectateTargetAmmo: specWeaponCfg ? specWeaponCfg.magSize : 0,
      spectateTargetMaxMag: specWeaponCfg ? specWeaponCfg.magSize : 0,
      spectateTargetReserve: specWeaponCfg ? specWeaponCfg.reserveAmmo : 0,
      spectateTargetIsBot: specTarget?.isBot,
      spectateTargetAbilities: specTargetAbilities,
      spectateTargetKills: specTarget?.kills ?? 0,
      spectateTargetDeaths: specTarget?.deaths ?? 0,
      spectateCameraMode: this.spectateCameraMode,
      spectateXray: this.spectateXray,

      mapId: this.currentMapId,
      mode: this.mode,
      queueType: this.queueType,
      isCompetitive: this.queueType === 'competitive',
      phase: this.phase,
      roundNumber: this.roundNumber,
      maxRoundsToWin: this.maxRoundsToWin,
      attackersScore: this.attackersScore,
      defendersScore: this.defendersScore,
      phaseTimer: Math.max(0, this.phaseTimer),
      spikeState: this.spikeState,
      spikePosition:
        this.spikeState === 'planted' || this.spikeState === 'dropped'
          ? { x: this.spikePos.x, z: this.spikePos.z }
          : null,
      spikeSite: this.spikeSite,
      spikeFuseRemaining: Math.max(0, this.spikeFuseRemaining),
      spikeHalfDefused: this.spikeHalfDefused,
      spikeCarrierId: this.spikeCarrierId,
      actionProgress: this.actionProgress,
      actionLabel: this.actionLabel,
      canPlant: this.canPlayerPlant(),
      canDefuse: this.canPlayerDefuse(),
      playerTeam: this.playerTeam,
      playerAgent: this.playerAgent,
      playerAgentLocked: this.playerAgentLocked,
      playerAlive: this.playerAlive,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      shield: Math.ceil(this.shield),
      maxShield: this.maxShield,
      credits: this.credits,
      activeSlot: this.activeSlot,
      primaryWeapon: this.primaryWeapon,
      secondaryWeapon: this.secondaryWeapon,
      currentWeapon: wId,
      ammoInMag: this.magAmmo[wId],
      ammoReserve: this.reserveAmmo[wId],
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? Math.max(0, 1 - this.reloadTimer / (cfg.reloadTime || 1))
        : 0,
      isScoped: this.isScoped,
      isAds: this.isAds,
      scopeZoomLevel: this.scopeZoomLevel,
      isWalking,
      isCrouching,
      dynamicSpreadPx,
      movementErrorPx,
      firingErrorPx,
      movementErrorDeg,
      firingErrorDeg,
      speedRatio,
      counterStrafeState,
      isStoppingAccurate,
      networkPingMs: Math.round(netPing),
      hitmarker: this.hitmarker,
      damageFlash: this.damageFlash,
      damageIndicators: [...this.damageIndicators],
      lowHpWarning: this.playerAlive && this.hp > 0 && this.hp <= 25,
      emptyMagWarning:
        this.playerAlive &&
        cfg.magSize > 0 &&
        this.magAmmo[wId] === 0 &&
        !this.isReloading,
      nearbyDroppedWeapon,
      interactPrompt: this.computeInteractPrompt(),
      onRope: Boolean(this.activeRope),
      blindFlash: this.blindFlash,
      blindFlashAgentId: this.blindFlashAgentId,
      healFlash: this.healFlash,
      reconActive: this.reconActiveTimer > 0,
      overclockActive: this.overclockTimer > 0,
      abilities: this.abilities.map((a) => ({ ...a })),
      attackersAlive,
      defendersAlive,
      roundBanner: this.roundBanner,
      killStreakBanner: this.killStreakBanner,
      killFeed: [...this.killFeed],
      scoreboard,
      minimapEntities,
      minimapSmokes: this.smokes.map((s): MinimapSmoke => ({
        id: s.id,
        x: s.pos.x,
        z: s.pos.z,
        radius: Math.max(1.2, s.radius),
        colorHex: s.colorHex,
      })),
      minimapAbilityZones,
      pings: [...this.pings],
      playerPos: { x: this.playerPos.x, z: this.playerPos.z, yaw: this.playerYaw },
      replayState,
      callout: this.map.calloutAt(
        specTarget ? specTarget.pos.x : this.playerPos.x,
        specTarget ? specTarget.pos.z : this.playerPos.z
      ),
      deathmatchKills: this.deathmatchKills,
      deathmatchTarget: this.deathmatchTarget,
      pointerLocked: this.pointerLocked,
      webglError: this.webglError,
      webglRecoverable: Boolean(this.webglError),
      combatReport: Array.from(this.combatReport.values()),
      driveMapActive: Boolean(this.driveArena),
      driveMapSourceName: this.driveArena?.meta.sourceBlend ?? null,
      driveMapLoadingStatus: this.driveMapLoadingStatus,
      driveMapLoadingProgress: this.driveMapLoadingProgress,
      roomLoadingHold: this.isMultiplayer ? this.roomLoadingHold : false,
      driveMapError: this.driveMapError,
      realMinimap: this.driveArena?.radarMap ?? null,
      practiceStats: this.mode === 'practice' ? this.practiceController.getStats() : undefined,
      practiceConfig: this.mode === 'practice' ? this.practiceController.getConfig() : undefined,
      customConfig: this.customMatchConfig,
      effectiveGraphicsQuality: this.perfController.getEffectiveQuality(),
      minimapJammed: this.customModsCache.minimapJammed,
      disarmedToMelee: this.customModsCache.disarmedToMelee || this.playerDisarmPrimaryTimer > 0,
      spreadDebuffActive: this.customModsCache.spreadMult > 1.05 || this.playerStunTimer > 0,
      vulnerableActive: this.playerVulnerableTimer > 0 || this.customModsCache.incomingDamageMult > 1.05,
      supportBuffActive: this.customModsCache.debuffImmune || this.playerAbilityImmuneTimer > 0,
      nearsightActive: this.playerNearsightTimer > 0,
      concussActive: this.playerStunTimer > 0,
      slowActive: this.slowFields.some(
        (f) => Math.hypot(this.playerPos.x - f.pos.x, this.playerPos.z - f.pos.z) <= f.radius
      ),
      suppressActive: this.playerSuppressTimer > 0,
      deafenActive: this.playerDeafenTimer > 0,
      detainActive: this.playerDetainTimer > 0,
      hinderActive: this.playerHinderTimer > 0,
      levitateActive: this.playerLevitateTimer > 0,
      abilityImmuneActive: this.playerAbilityImmuneTimer > 0,
      hushTelekinesisCd: Math.ceil(this.hushTelekinesisCd),
      hushTelekinesisTargetLabel: this.hushTelekinesisTargetLabel,
      armedAbility: this.armedAbility
        ? {
            key: this.armedAbility.key,
            abilityId: this.armedAbility.abilityId,
            nameJa: this.armedAbility.nameJa,
            hintJa: this.armedAbility.hintJa,
            remainingSec: this.armedAbility.expireTimer,
          }
        : null,
      duelistHudState: isDuelistAgent(this.playerAgent)
        ? {
            statusHintJa: (() => {
              if (this.jettKnivesEquipped) return getDuelistControlConfig('jett_x')?.hintJa ?? null;
              if (this.razeRocketEquipped) return getDuelistControlConfig('raze_x')?.hintJa ?? null;
              if (this.neonOverdriveTimer > 0) return getDuelistControlConfig('neon_x')?.hintJa ?? null;
              if (this.neonHighGearActive) return getDuelistControlConfig('neon_e')?.activeHintJa ?? null;
              if (this.jettTailwindWindowTimer > 0) return getDuelistControlConfig('jett_e')?.activeHintJa ?? null;
              if (this.yoruDriftTimer > 0) return getDuelistControlConfig('yoru_x')?.activeHintJa ?? null;
              if (this.yoruGatecrashOrb) return getDuelistControlConfig('yoru_e')?.activeHintJa ?? null;
              if (this.projectiles.some((pr) => pr.stickySatchel && pr.ownerIsLocal)) {
                return getDuelistControlConfig('raze_q')?.activeHintJa ?? null;
              }
              if (this.playerAgent === 'waylay' && this.anchorBeacons.has('waylay_e')) {
                return getDuelistControlConfig('waylay_e')?.activeHintJa ?? null;
              }
              if (this.projectiles.some((pr) => pr.kind === 'levitate_orb' && pr.ownerIsLocal)) {
                return getDuelistControlConfig('hush_x')?.activeHintJa ?? null;
              }
              if (this.hushStandbyOrbs.Q || this.projectiles.some((pr) => pr.abilityId === 'hush_q' && pr.ownerIsLocal)) {
                return getDuelistControlConfig('hush_q')?.activeHintJa ?? null;
              }
              if (this.hushStandbyOrbs.E || this.projectiles.some((pr) => pr.abilityId === 'hush_e' && pr.ownerIsLocal)) {
                return getDuelistControlConfig('hush_e')?.activeHintJa ?? null;
              }
              return null;
            })(),
            jettTailwindRemainingSec: this.jettTailwindWindowTimer > 0 ? Number(this.jettTailwindWindowTimer.toFixed(1)) : undefined,
            jettKnivesRemaining: this.jettKnivesRemaining > 0 ? this.jettKnivesRemaining : undefined,
            jettKnivesEquipped: this.jettKnivesEquipped || undefined,
            razeRocketRemainingSec: this.razeRocketTimer > 0 ? Number(this.razeRocketTimer.toFixed(1)) : undefined,
            phoenixUltRemainingSec: this.phoenixReturnAnchor ? Number(this.phoenixReturnAnchor.timer.toFixed(1)) : undefined,
            reynaSoulOrbAvailable: this.playerAgent === 'reyna' ? this.findVisibleReynaSoulOrb(false) >= 0 : undefined,
            reynaEmpressRemainingSec: this.reynaEmpressTimer > 0 ? Number(this.reynaEmpressTimer.toFixed(1)) : undefined,
            yoruDriftRemainingSec: this.yoruDriftTimer > 0 ? Number(this.yoruDriftTimer.toFixed(1)) : undefined,
            neonBatteryPct: this.playerAgent === 'neon' ? Math.round(this.neonBattery) : undefined,
            neonHighGearActive: this.neonHighGearActive || undefined,
            neonSlideCharges: this.playerAgent === 'neon' ? this.neonSlideCharges : undefined,
            neonOverdriveRemainingSec: this.neonOverdriveTimer > 0 ? Number(this.neonOverdriveTimer.toFixed(1)) : undefined,
            isoFocusRemainingSec: this.isoFocusTimer > 0 ? Number(this.isoFocusTimer.toFixed(1)) : undefined,
            isoFlowRemainingSec: this.isoFlowTimer > 0 ? Number(this.isoFlowTimer.toFixed(1)) : undefined,
            isoShieldActive: this.isoDoubleTapShield || undefined,
            waylayRefractRemainingSec:
              this.playerAgent === 'waylay' && this.anchorBeacons.has('waylay_e')
                ? Number((this.anchorBeacons.get('waylay_e')?.timer ?? 0).toFixed(1))
                : undefined,
            hushFlashStandbySec: this.hushStandbyOrbs.Q ? Number(this.hushStandbyOrbs.Q.timer.toFixed(1)) : undefined,
            hushPullStandbySec: this.hushStandbyOrbs.E ? Number(this.hushStandbyOrbs.E.timer.toFixed(1)) : undefined,
          }
        : null,
      initiatorHudState: isInitiatorAgent(this.playerAgent)
        ? {
            statusHintJa: (() => {
              if (this.controlledDrone) return this.controlledDrone.hintJa;
              if (this.sovaFuryTimer > 0) return getInitiatorControlConfig('sova_x')?.activeHintJa ?? null;
              if (this.projectiles.some((pr) => pr.isSkyeHawk && pr.ownerIsLocal)) {
                return getInitiatorControlConfig('skye_e')?.activeHintJa ?? null;
              }
              if (this.projectiles.some((pr) => pr.isFadeSeize && pr.ownerIsLocal && !pr.droppedStraight)) {
                return getInitiatorControlConfig('fade_q')?.activeHintJa ?? null;
              }
              if (this.projectiles.some((pr) => pr.isFadeHaunt && pr.ownerIsLocal && !pr.droppedStraight)) {
                return getInitiatorControlConfig('fade_e')?.activeHintJa ?? null;
              }
              if (this.kayoCommandTimer > 0) return getInitiatorControlConfig('kayo_x')?.activeHintJa ?? null;
              return null;
            })(),
            chargeRatio: this.initiatorChargeState ? Number(this.initiatorChargeState.ratio.toFixed(2)) : undefined,
            chargeLabelJa: this.initiatorChargeState?.labelJa,
            sovaBounces:
              this.playerAgent === 'sova' &&
              (this.armedAbility?.abilityId === 'sova_q' || this.armedAbility?.abilityId === 'sova_e')
                ? this.sovaBoltBounces
                : undefined,
            sovaFuryRemainingSec: this.sovaFuryTimer > 0 ? Number(this.sovaFuryTimer.toFixed(1)) : undefined,
            sovaFuryShotsLeft: this.sovaFuryTimer > 0 ? this.sovaFuryShotsLeft : undefined,
            skyeHealPool: this.playerAgent === 'skye' ? Math.round(this.skyeRegrowthPool) : undefined,
            skyeHealingActive: this.skyeRegrowthActive || undefined,
            intelAlertJa: this.initiatorIntelAlert?.textJa ?? null,
            kayoCmdRemainingSec: this.kayoCommandTimer > 0 ? Number(this.kayoCommandTimer.toFixed(1)) : undefined,
            kayoDownedRemainingSec: this.kayoDownedTimer > 0 ? Number(this.kayoDownedTimer.toFixed(1)) : undefined,
            gekkoOrbPromptJa:
              this.playerAgent === 'gekko' &&
              this.playerAlive &&
              this.gekkoOrbs.some(
                (o) =>
                  Math.hypot(this.playerPos.x - o.pos.x, this.playerPos.z - o.pos.z) <=
                  INITIATOR_CONSTANTS.gekko.orbPickupRadius
              )
                ? '[F] 長押し(1.5秒) で球体を回収'
                : null,
            gekkoOrbPickupProgress:
              this.gekkoOrbPickupProgress > 0 ? Number(this.gekkoOrbPickupProgress.toFixed(2)) : undefined,
            controlledDrone: this.controlledDrone
              ? {
                  kind: this.controlledDrone.kind,
                  nameJa: this.controlledDrone.nameJa,
                  remainingSec: Number(Math.max(0, this.controlledDrone.timer).toFixed(1)),
                  hp: Math.max(0, Math.round(this.controlledDrone.hp)),
                  maxHp: this.controlledDrone.maxHp,
                  actionReady: this.controlledDrone.actionCd <= 0,
                  hintJa: this.controlledDrone.hintJa,
                }
              : null,
            tejoMapOverlay: this.tejoMapState
              ? {
                  mode: this.tejoMapState.mode,
                  rangeMeters: this.tejoMapState.rangeMeters,
                  cursorX: this.tejoMapState.cursorX,
                  cursorZ: this.tejoMapState.cursorZ,
                  targets: this.tejoMapState.targets.map((t) => ({ ...t })),
                  maxTargets: this.tejoMapState.maxTargets,
                  startPoint: this.tejoMapState.startPoint ? { ...this.tejoMapState.startPoint } : null,
                }
              : null,
          }
        : null,
      controllerHudState: isControllerAgent(this.playerAgent)
        ? {
            statusHintJa: (() => {
              if (this.astraAstralForm) return getControllerControlConfig('astra_x')?.activeHintJa ?? null;
              if (this.omenShadowState) return getControllerControlConfig('omen_x')?.activeHintJa ?? null;
              if (this.smoke3dPlacementState) {
                return getControllerControlConfig(
                  this.smoke3dPlacementState.agent === 'omen' ? 'omen_e' : 'harbor_e'
                )?.hintJa ?? null;
              }
              if (this.projectiles.some((pr) => pr.isHighTideWallBuilder && pr.ownerIsLocal)) {
                return getControllerControlConfig('harbor_q')?.activeHintJa ?? null;
              }
              if (
                this.controllerBeacons.some(
                  (cb) => cb.kind === 'harbor_reckoning' && cb.ownerIsLocal && !cb.stopped
                )
              ) {
                return getControllerControlConfig('harbor_x')?.activeHintJa ?? null;
              }
              if (this.playerAgent === 'harbor' && this.harborCoveSmokeId && !this.harborCoveShieldActive) {
                return getControllerControlConfig('harbor_e')?.activeHintJa ?? null;
              }
              if (!this.playerAlive && this.cloveDeadUltGraceTimer > 0) {
                return getControllerControlConfig('clove_x')?.hintJa ?? null;
              }
              if (this.cloveReviveTimer > 0) {
                return getControllerControlConfig('clove_x')?.activeHintJa ?? null;
              }
              if (this.clovePickMeUpWindowTimer > 0) {
                return getControllerControlConfig('clove_c')?.hintJa ?? null;
              }
              if (this.viperPitState) {
                return getControllerControlConfig('viper_x')?.activeHintJa ?? null;
              }
              return null;
            })(),
            intelAlertJa: this.controllerIntelAlert?.textJa ?? null,
            stimRemainingSec:
              this.brimstoneStimTimer > 0
                ? Number(this.brimstoneStimTimer.toFixed(1))
                : this.miksHarmonizeTimer > 0
                ? Number(this.miksHarmonizeTimer.toFixed(1))
                : undefined,
            harmonizeSharedAllyName:
              this.miksHarmonizeTimer > 0 ? this.miksHarmonizeSharedAllyName : null,
            smoke3dPlacement: this.smoke3dPlacementState
              ? {
                  agent: this.smoke3dPlacementState.agent,
                  distanceMeters: Number(this.smoke3dPlacementState.distance.toFixed(1)),
                  minDistance: this.smoke3dPlacementState.minDistance,
                  maxDistance: this.smoke3dPlacementState.maxDistance,
                  phasedView: this.smoke3dPlacementState.phasedView,
                }
              : null,
            omenShadowRemainingSec: this.omenShadowState
              ? Number(this.omenShadowState.timer.toFixed(1))
              : undefined,
            viperOrbDeployed: this.playerAgent === 'viper' ? Boolean(this.viperOrbState) : undefined,
            viperOrbActive: this.playerAgent === 'viper' ? Boolean(this.viperOrbState?.active) : undefined,
            viperOrbPickupPromptJa:
              this.playerAgent === 'viper' &&
              this.playerAlive &&
              this.viperOrbState &&
              Math.hypot(
                this.playerPos.x - this.viperOrbState.pos.x,
                this.playerPos.z - this.viperOrbState.pos.z
              ) <= CONTROLLER_CONSTANTS.viper.orbPickupRadius
                ? '[F] ポイズンクラウド発生器を回収'
                : null,
            viperWallDeployed: this.playerAgent === 'viper' ? Boolean(this.viperWallState) : undefined,
            viperWallActive: this.playerAgent === 'viper' ? Boolean(this.viperWallState?.active) : undefined,
            viperPitActive: this.playerAgent === 'viper' ? Boolean(this.viperPitState) : undefined,
            viperPitOutTimer:
              this.viperPitState && this.viperPitState.outTimer < CONTROLLER_CONSTANTS.viper.pitOutGraceSec
                ? Number(this.viperPitState.outTimer.toFixed(1))
                : undefined,
            astraAstralForm: this.playerAgent === 'astra' ? this.astraAstralForm : undefined,
            astraDivideMode: this.playerAgent === 'astra' ? this.astraDivideMode : undefined,
            astraStarsRemaining: this.playerAgent === 'astra' ? this.astraStarsRemaining : undefined,
            astraPlacedStars:
              this.playerAgent === 'astra' ? this.astraPlacedStars.length : undefined,
            astraTargetedStarPromptJa:
              this.playerAgent === 'astra' && this.findTargetedAstraStar() >= 0
                ? '[C] グラビティウェル · [Q] ノヴァパルス · [E] ネビュラ · [F] 回収(フェイクスモーク)'
                : null,
            clovePickMeUpReadySec:
              this.clovePickMeUpWindowTimer > 0
                ? Number(this.clovePickMeUpWindowTimer.toFixed(1))
                : undefined,
            cloveOverhealRemainingSec:
              this.cloveOverhealTimer > 0 ? Number(this.cloveOverhealTimer.toFixed(1)) : undefined,
            cloveDeadUltGraceSec:
              !this.playerAlive && this.cloveDeadUltGraceTimer > 0
                ? Number(this.cloveDeadUltGraceTimer.toFixed(1))
                : undefined,
            cloveReviveRemainingSec:
              this.cloveReviveTimer > 0 ? Number(this.cloveReviveTimer.toFixed(1)) : undefined,
            cloveDeadSmokeAvailable:
              this.playerAgent === 'clove' && !this.playerAlive && !this.cloveDeadSmokeUsed
                ? true
                : undefined,
            miksPulseMode: this.playerAgent === 'miks' ? this.miksPulseMode : undefined,
            controllerMapOverlay: this.controllerMapState
              ? {
                  mode: this.controllerMapState.mode,
                  titleJa: this.controllerMapState.titleJa,
                  hintJa: this.controllerMapState.hintJa,
                  rangeMeters: this.controllerMapState.rangeMeters,
                  fullMap: this.controllerMapState.fullMap,
                  cursorX: this.controllerMapState.cursorX,
                  cursorZ: this.controllerMapState.cursorZ,
                  targets: this.controllerMapState.targets.map((t) => ({ ...t })),
                  maxTargets: this.controllerMapState.maxTargets,
                }
              : null,
          }
        : null,
      sentinelHudState:
        isSentinelAgent(this.playerAgent) ||
        this.playerCypherDartTagged ||
        this.deadlockGravNetTrapped ||
        this.playerDisarmPrimaryTimer > 0
          ? {
              sageWallOrientation:
                this.playerAgent === 'sage'
                  ? this.sageWallHorizontal
                    ? 'horizontal'
                    : 'vertical'
                  : undefined,
              sageWallYawOffsetDeg:
                this.playerAgent === 'sage'
                  ? Math.round(THREE.MathUtils.radToDeg(this.sageWallYawOffset))
                  : undefined,
              sageWallFortified:
                this.playerAgent === 'sage' && this.sageActiveWalls.length > 0
                  ? this.sageActiveWalls[0].fortified
                  : undefined,
              sageResurrectProgress: this.sageResurrectChannel
                ? Number(
                    (
                      1 -
                      this.sageResurrectChannel.timer /
                        SENTINEL_CONSTANTS.sage.resurrectChannelSec
                    ).toFixed(2)
                  )
                : undefined,
              cypherSpycamActive: Boolean(this.cypherSpycamState?.viewing),
              cypherSpycamPlaced: Boolean(this.cypherSpycamState),
              cypherTaggedByDart: this.playerCypherDartTagged,
              cypherDartRemoveProgress: Number(
                this.playerCypherDartRemoveProgress.toFixed(2)
              ),
              killjoyTurretPlaced: Boolean(this.killjoyTurretState),
              killjoyTurretFlipped: this.killjoyTurretFlip180,
              killjoyAlarmbotPlaced: Boolean(this.killjoyAlarmbotState),
              killjoyLockdownTimerSec: this.killjoyLockdownState
                ? Number(this.killjoyLockdownState.timer.toFixed(1))
                : undefined,
              killjoyLockdownHp: this.killjoyLockdownState?.hp,
              chamberWeaponEquipped: this.chamberWeaponEquipped,
              chamberHeadhunterBullets:
                this.playerAgent === 'chamber'
                  ? this.abilities.find((a) => a.key === 'Q')?.charges ?? 0
                  : undefined,
              chamberTourDeForceBullets:
                this.playerAgent === 'chamber'
                  ? this.chamberTourDeForceBullets
                  : undefined,
              chamberRendezvousInRange:
                this.playerAgent === 'chamber' && this.chamberRendezvousAnchor
                  ? Math.hypot(
                      this.playerPos.x - this.chamberRendezvousAnchor.pos.x,
                      this.playerPos.z - this.chamberRendezvousAnchor.pos.z
                    ) <= SENTINEL_CONSTANTS.chamber.rendezvousRadiusMeters
                  : false,
              deadlockGravNetTrapped: this.deadlockGravNetTrapped,
              deadlockGravNetRemoveProgress: Number(
                this.deadlockGravNetRemoveProgress.toFixed(2)
              ),
              deadlockCocoonPullSec: this.deadlockCocoonState
                ? Number(this.deadlockCocoonState.timer.toFixed(1))
                : undefined,
              vyseArcRosePlaced: Boolean(this.vyseArcRoseState),
              vyseArcRoseThroughWall: this.vyseArcRoseThroughWall,
              vyseSteelGardenTimerSec:
                this.vyseSteelGardenTimer > 0
                  ? Number(this.vyseSteelGardenTimer.toFixed(1))
                  : undefined,
              primaryWeaponJammedSec:
                this.playerDisarmPrimaryTimer > 0
                  ? Number(this.playerDisarmPrimaryTimer.toFixed(1))
                  : undefined,
              vetoCrosscutCount:
                this.playerAgent === 'veto'
                  ? this.vetoCrosscutVortices.length
                  : undefined,
              vetoCrosscutTeleportReady:
                this.playerAgent === 'veto'
                  ? Boolean(this.findLookedAtVetoVortex())
                  : false,
              vetoInterceptorActiveSec:
                this.vetoInterceptorState?.active
                  ? Number(this.vetoInterceptorState.activeTimer.toFixed(1))
                  : undefined,
              vetoEvolutionActive: this.vetoEvolutionActive,
              fKeyPromptJa:
                this.playerAgent === 'veto' && this.findLookedAtVetoVortex()
                  ? '[F / C] クロスカット渦へ即時テレポート'
                  : this.sentinelRemoteDeployables.some((d) => !d.active)
                  ? '[F] 設置済みトラップ／ケージ／ナノスワーム／ヴァインを遠隔起動・回収'
                  : this.cypherSpycamState && !this.cypherSpycamState.viewing
                  ? '[E] スパイカメラ視点 / [F] カメラ回収'
                  : this.chamberRendezvousAnchor
                  ? '[E] 範囲内即時テレポート / [F] アンカー回収'
                  : null,
            }
          : null,
      harborCoveShieldReady: Boolean(
        this.playerAgent === 'harbor' && this.harborCoveSmokeId && !this.harborCoveShieldActive
      ),
      decayAmount: Math.round(this.playerDecayAmount),
      viperFuel: Math.round(this.viperFuel),
      isoDuelActive: this.isoDuelTimer > 0,
      ultPoints: this.ultPoints,
      ultMaxPoints: this.ultMaxPoints,
      fps: this.perfController.getMovingAverageFps() || Math.round(this.currentFps),
      roundHistory: [...this.hudRoundHistory],
      inSmokeIntensity: this.inSmokeIntensity,
      dashSpeedEffect: this.dashSpeedEffect,
      refundableBuy:
        this.phase === 'buy'
          ? {
              primaryWeapon: this.roundPurchases.primary?.weaponId ?? null,
              primaryCost: this.roundPurchases.primary?.paid ?? 0,
              secondaryWeapon: this.roundPurchases.secondary?.weaponId ?? null,
              secondaryCost: this.roundPurchases.secondary?.paid ?? 0,
              shieldTier: this.roundPurchases.shield?.tier ?? null,
              shieldCost: this.roundPurchases.shield?.paid ?? 0,
              abilityCharges: { ...this.roundPurchases.abilities },
            }
          : undefined,
      weaponRequests: this.phase === 'buy' ? [...this.weaponRequests] : [],
      halftimeRoundsPlayed: this.getEffectiveHalftimeRounds(),
      matchSummaryTelemetry: {
        matchId: this.matchId,
        durationSec: Math.max(1, Math.round((Date.now() - (this.matchStartMs || Date.now())) / 1000)),
        shotsFired: this.matchShotsFired,
        shotsHit: this.matchShotsHit,
        headshots: this.matchHeadshots,
        damageDealt: this.matchDamageDealt,
        firstKills: this.matchFirstKills,
        firstDeaths: this.matchFirstDeaths,
        spikePlants: this.matchSpikePlants,
        spikeDefuses: this.matchSpikeDefuses,
        hitZones: { ...this.matchHitZones },
        weaponKills: { ...this.matchWeaponKills },
        abilityUsage: { ...this.matchAbilityUsage },
      },
    });
  }

  public dispose() {
    this.disposed = true;
    this.driveMapLoadToken++;
    this.viewModelLoadController?.abort();
    this.viewModelLoadController = null;
    if (this.deathmatchRespawnTimer !== null) {
      window.clearTimeout(this.deathmatchRespawnTimer);
      this.deathmatchRespawnTimer = null;
    }
    this.disconnectMultiplayer();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('auxclick', this.onAuxClick);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('val-weapon-skin-changed', this.onWeaponSkinChanged);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.unlockPointer();

    this.clearDynamicRoundEffects();
    this.clearDroppedWeapons();
    this.replayRecorder.resetMatch();
    this.clearActors();

    // Dispose upgraded subsystems
    this.ballisticFx?.dispose();
    this.ballisticFx = null;
    this.deathMarkers?.dispose();
    this.deathMarkers = null;
    this.clearPracticePeekCovers();
    this.customAbilities?.dispose();
    this.customAbilities = null;
    this.clearAllPingMeshes();
    this.pingBeaconGeo?.dispose();
    this.pingBeaconGeo = null;
    this.pingRingGeo?.dispose();
    this.pingRingGeo = null;

    // Dispose pooled tracer & impact meshes and shared geometries
    for (const m of this.tracerPool) {
      this.scene?.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.tracerPool = [];
    for (const m of this.impactPool) {
      this.scene?.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.impactPool = [];
    this.tracerUnitGeo?.dispose();
    this.tracerUnitGeo = null;
    this.impactUnitGeo?.dispose();
    this.impactUnitGeo = null;
    this.tracerStreakTex?.dispose();
    this.tracerStreakTex = null;
    this.impactFlareTex?.dispose();
    this.impactFlareTex = null;
    if (this.muzzleLight) {
      this.weaponCameraGroup?.remove(this.muzzleLight);
      this.muzzleLight = null;
    }
    for (const slot of this.tpMuzzleLights) {
      this.scene?.remove(slot.light);
    }
    this.tpMuzzleLights = [];

    // Dispose viewmodels
    (Object.keys(this.viewModels) as WeaponId[]).forEach((k) => {
      const vm = this.viewModels[k];
      if (!vm) return;
      this.weaponCameraGroup?.remove(vm.group);
      disposeObject3D(vm.group);
    });
    this.viewModels = {};
    this.activeViewModel = null;

    if (this.spikeMesh) {
      this.scene?.remove(this.spikeMesh);
      disposeObject3D(this.spikeMesh);
    }

    this.disposeDriveArena();
    if (this.map) {
      this.scene?.remove(this.map.group);
      this.map.dispose();
    }

    this.studioEnv?.dispose();
    this.studioEnv = null;
    clearScopedTextureCache('match');
    clearWeaponSkinScopeTextures('match');
    if (this.textures) this.textures.dispose();

    if (this.renderer) {
      this.detachCanvasContextListeners(this.renderer.domElement);
      releaseWebGLRenderer(this.renderer);
    }
  }
}
