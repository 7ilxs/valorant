import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { findPlantSiteAt } from './officialMinimap';
import {
  BOT_RUN_SPEED,
  BOT_SHIFT_WALK_SPEED,
  BotAimHeadliner,
  BotEconomyManager,
  BotEntityView,
  BotSoundSystem,
  BotStopAndShootController,
  BotTacticalDecisionEngine,
  BotTacticalState,
  BotUtilityInventory,
  BotWorldContext,
  createInitialTeamBlackboard,
  findNextWaypointOnPath,
  TeamTacticalBlackboard,
  Vec3Like,
} from './botTacticalAI';
import { AGENT_IDS, AGENTS, WEAPONS } from './constants';
import {
  canActorAutoPickupDroppedSpike,
  computeAttackerSpawnSpikeDropPos,
  INITIAL_SPIKE_SPAWN_OFFSET_METERS,
} from './equipmentControls';
import { MAP_IDS, MAPS_DATA, pickRandomMapId } from './mapsData';
import { TacticalMatchRulesEngine } from './systems/matchRules';
import type {
  ChatMessage,
  ClientToServerMessage,
  NetPlayerState,
  ParticipantRole,
  RoomSnapshot,
  ServerToClientMessage,
} from './netTypes';
import {
  computeParticipantLoadoutValue,
  ROUND_OUTCOME_META,
  RoundAccoladeTracker,
  TeamLoadoutEntry,
} from './roundAccolades';
import { getSupabaseClient } from './supabaseConfig';
import {
  isRankedQueueType,
  type AgentId,
  type CustomMatchConfig,
  type CustomModePreset,
  type CustomRoomVisibility,
  GameMode,
  KillFeedEntry,
  MapId,
  MapPreference,
  MatchQueueType,
  RoundPhase,
  SiteId,
  TacticalPing,
  Team,
  TeamPreference,
  WeaponId,
} from './types';

export interface PeerTransportCallbacks {
  onWelcome: (clientId: string, snapshot: RoomSnapshot) => void;
  onSnapshot: (snapshot: RoomSnapshot) => void;
  onTracer: (msg: Extract<ServerToClientMessage, { type: 'combat:tracer' }>) => void;
  onReload?: (msg: Extract<ServerToClientMessage, { type: 'combat:reload' }>) => void;
  onHitConfirm: (msg: Extract<ServerToClientMessage, { type: 'combat:hitConfirm' }>) => void;
  onDamaged: (msg: Extract<ServerToClientMessage, { type: 'combat:damaged' }>) => void;
  onAbilityFx: (msg: Extract<ServerToClientMessage, { type: 'ability:fx' }>) => void;
  onChat: (message: ChatMessage) => void;
  onPingSync?: (pings: TacticalPing[]) => void;
  onKicked?: (reason: string) => void;
  onError?: (message: string) => void;
  onDisconnect: () => void;
}

export interface PeerJoinOptions {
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
  /** Explicit Host Peer ID (kept for compatibility with matchmaking & directory lookups). */
  hostPeerId?: string;
  /** Force creating as host (e.g. Custom Room creator or Matchmaking elected host). */
  preferHost?: boolean;
  /** Jump directly into Agent Select instead of waiting in Custom Lobby (used by Auto-Matchmaking). */
  autoStartAgentSelect?: boolean;
  /** Number of human players matched together so Agent Select waits briefly for all matched guests. */
  expectedHumanCount?: number;
  /** Party identifier so party members are automatically placed on the same team on join. */
  partyId?: string;
  /** Optional offline/test flag to bypass Supabase Realtime channel subscription. */
  localOnly?: boolean;
  /** Optional SupabaseClient override (used for isolated multi-client tests). */
  supabaseClient?: SupabaseClient;
}

export interface HostArenaAdapter {
  mapId: MapId;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; floorY: number };
  attackerSpawns: Array<{ x: number; y: number; z: number }>;
  defenderSpawns: Array<{ x: number; y: number; z: number }>;
  deathmatchSpawns: Array<{ x: number; y: number; z: number }>;
  sites: Array<{
    id: SiteId;
    x: number;
    y: number;
    z: number;
    radius: number;
    plantRects?: Array<[number, number, number, number]>;
  }>;
  waypoints: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }>;
  resolveSafeSpawn: (
    candidate: { x: number; y: number; z: number },
    occupied: Array<{ x: number; y?: number; z: number }>,
    minSpacing?: number
  ) => { x: number; y: number; z: number };
  moveAndSlideBot: (
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    radius?: number
  ) => { x: number; y: number; z: number; hitWall: boolean; grounded: boolean };
  hasLineOfSight: (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) => boolean;
  probeClearDistance: (
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    maxDist: number
  ) => number;
}

interface HostBotBrain {
  waypointId: string | null;
  lastWaypointId: string | null;
  waypointX: number;
  waypointY: number;
  waypointZ: number;
  fireCooldown: number;
  burstPause: number;
  decisionTimer: number;
  strafeDir: number;
  velX: number;
  velZ: number;
  isStoppingForShot: boolean;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  avoidYaw: number;
  avoidTimer: number;
  botRole: 'entry' | 'lurker' | 'anchor' | 'midControl' | 'support';
  assignedSiteIdx: number;
  laneBias: number;
  utility: BotUtilityInventory;
  utilityCooldown: number;
  plantingProgress: number;
  defusingProgress: number;
  survivedLastRound: boolean;
  lastDefuseSoundSec: number;
  tacticalState: BotTacticalState;
  reactionTimer: number;
  duelShotsFired: number;
}

interface HostRoomState {
  roomId: string;
  hostId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  fillBots: boolean;
  visibility: CustomRoomVisibility;
  phase: RoundPhase | 'lobby';
  roundNumber: number;
  maxRoundsToWin: number;
  attackersScore: number;
  defendersScore: number;
  phaseTimer: number;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikePos: { x: number; y: number; z: number };
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  spikeHalfDefused: boolean;
  spikeCarrierId: string | null;
  roundBanner: RoomSnapshot['roundBanner'];
  players: Map<string, NetPlayerState>;
  botBrains: Map<string, HostBotBrain>;
  killFeed: KillFeedEntry[];
  pings: TacticalPing[];
  customConfig: CustomMatchConfig;
  roundEndHoldTimer: number;
  halftimeSwapped: boolean;
  loadingHold: boolean;
  loadingHoldElapsedSec: number;
  expectedHumanCount: number;
  agentSelectStartedAtMs: number;
}

interface SerializedHostRoomState {
  roomId: string;
  hostId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  fillBots: boolean;
  visibility: CustomRoomVisibility;
  phase: RoundPhase | 'lobby';
  roundNumber: number;
  maxRoundsToWin: number;
  attackersScore: number;
  defendersScore: number;
  phaseTimer: number;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikePos: { x: number; y: number; z: number };
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  spikeHalfDefused: boolean;
  spikeCarrierId: string | null;
  roundBanner: HostRoomState['roundBanner'];
  players: NetPlayerState[];
  killFeed: KillFeedEntry[];
  pings: TacticalPing[];
  customConfig: CustomMatchConfig;
  roundEndHoldTimer: number;
  halftimeSwapped: boolean;
  loadingHold?: boolean;
  loadingHoldElapsedSec?: number;
  expectedHumanCount?: number;
  agentSelectStartedAtMs?: number;
}

interface RoomPresencePayload {
  clientId: string;
  userId?: string;
  name: string;
  isHost: boolean;
}

const MAX_SPECTATOR_SLOTS = 2;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function makeDeterministicRoomPeerId(roomCode: string): string {
  const clean = roomCode.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'alpha01';
  return `valtrainer-p2p-room-${clean}`;
}

function makeRoomChannelName(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'ALPHA01';
  return `val-room-${clean}`;
}

function makeClientId(): string {
  return `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function pickMap(pref?: MapPreference, excludeMapId?: MapId | null): MapId {
  if (pref && pref !== 'random' && MAP_IDS.includes(pref)) return pref;
  return pickRandomMapId(excludeMapId);
}

function applyModePresetToConfig(
  cfg: CustomMatchConfig,
  preset: CustomModePreset
): { mode: GameMode; config: CustomMatchConfig } {
  if (preset === 'standard') {
    return {
      mode: 'tactical',
      config: {
        ...cfg,
        mode: 'tactical',
        modePreset: 'standard',
        maxRoundsToWin: 13,
        roundTimeSec: 100,
        buyTimeSec: 15,
      },
    };
  }
  if (preset === 'deathmatch') {
    return {
      mode: 'deathmatch',
      config: {
        ...cfg,
        mode: 'deathmatch',
        modePreset: 'deathmatch',
        maxRoundsToWin: 1,
        deathmatchTarget: cfg.deathmatchTarget || 40,
      },
    };
  }
  return {
    mode: 'tactical',
    config: {
      ...cfg,
      mode: 'tactical',
      modePreset: 'swiftplay',
      maxRoundsToWin: 5,
      roundTimeSec: 95,
      buyTimeSec: 15,
    },
  };
}

function defaultCustomConfig(
  mode: GameMode,
  fillBots: boolean,
  mapPref: MapPreference,
  visibility: CustomRoomVisibility = 'open',
  queueType?: MatchQueueType
): CustomMatchConfig {
  const isDm = mode === 'deathmatch';
  const resolvedQueue: MatchQueueType =
    queueType || (isDm ? 'deathmatch' : 'swiftplay');
  const isComp = isRankedQueueType(resolvedQueue);
  const isStandardComp = resolvedQueue === 'competitive';
  const isUnrated = resolvedQueue === 'unrated';
  const isLong = isStandardComp || isUnrated;
  return {
    mapPref,
    mode: isDm ? 'deathmatch' : 'tactical',
    modePreset: isDm ? 'deathmatch' : isLong ? 'standard' : 'swiftplay',
    queueType: resolvedQueue,
    isCompetitive: isComp,
    maxRoundsToWin: isDm ? 1 : isLong ? 13 : 5,
    teamSize: 5,
    botCount: fillBots ? 9 : 0,
    botDifficulty: 'normal',
    startCredits: 800,
    unrestrictedBuy: false,
    friendlyFire: false,
    infiniteAmmo: false,
    infiniteAbilities: false,
    infiniteCredits: false,
    invulnerable: false,
    allowCheats: false,
    overtimeWinByTwo: isDm ? false : isStandardComp,
    autoBalance: fillBots,
    roomVisibility: visibility,
    roundTimeSec: isLong ? 100 : 95,
    buyTimeSec: 15,
    deathmatchTarget: 40,
  };
}

function getFallbackSpawnPoint(
  mapId: MapId,
  team: Team,
  index: number,
  mode: GameMode = 'tactical'
): { x: number; y: number; z: number; yaw: number } {
  const map = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const list =
    mode === 'deathmatch' && map.deathmatchSpawns.length > 0
      ? map.deathmatchSpawns
      : team === 'attackers'
      ? map.attackerSpawns
      : map.defenderSpawns;
  const pt = list[index % Math.max(1, list.length)] || { x: 0, z: team === 'attackers' ? 28 : -28 };
  const yaw = mode === 'deathmatch' ? (index * 1.37) % (Math.PI * 2) : team === 'attackers' ? 0 : Math.PI;
  return { x: pt.x, y: 0, z: pt.z, yaw };
}

/**
 * Fallback 2D OBB/AABB wall collision against MAPS_DATA blocks when no 3D GLB/ValTrainer adapter is mounted.
 */
function resolveFallbackObstacleSlide(
  mapId: MapId,
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  radius = 0.42
): { x: number; y: number; z: number; hitWall: boolean; grounded: boolean } {
  const map = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  let nx = Math.max(-37.2, Math.min(37.2, x + dx));
  let nz = Math.max(-31.2, Math.min(31.2, z + dz));
  let hitWall = false;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < map.rects.length; i++) {
      const b = map.rects[i];
      if (b.kind === 'elevated') continue;
      const minY = 0;
      const maxY = b.h ?? (b.kind === 'cover' || b.kind === 'wood' ? 1.85 : 4.8);
      if (y + 1.75 <= minY || y >= maxY - 0.45) continue;
      const halfW = b.w * 0.5;
      const halfD = b.d * 0.5;
      const rot = b.rotY ?? 0;
      const cos = rot ? Math.cos(rot) : 1;
      const sin = rot ? Math.sin(rot) : 0;
      const vx = nx - b.x;
      const vz = nz - b.z;
      const lx = vx * cos - vz * sin;
      const lz = vx * sin + vz * cos;
      const cx = Math.max(-halfW, Math.min(halfW, lx));
      const cz = Math.max(-halfD, Math.min(halfD, lz));
      const diffX = lx - cx;
      const diffZ = lz - cz;
      const dSq = diffX * diffX + diffZ * diffZ;
      if (dSq >= radius * radius) continue;

      hitWall = true;
      let newLx = lx;
      let newLz = lz;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const push = radius - d;
        newLx += (diffX / d) * push;
        newLz += (diffZ / d) * push;
      } else {
        const penX = halfW - Math.abs(lx);
        const penZ = halfD - Math.abs(lz);
        if (penX < penZ) newLx = lx >= 0 ? halfW + radius : -halfW - radius;
        else newLz = lz >= 0 ? halfD + radius : -halfD - radius;
      }
      nx = b.x + newLx * cos + newLz * sin;
      nz = b.z - newLx * sin + newLz * cos;
    }
    nx = Math.max(-37.2, Math.min(37.2, nx));
    nz = Math.max(-31.2, Math.min(31.2, nz));
  }

  return { x: nx, y, z: nz, hitWall, grounded: true };
}

/**
 * Fallback 2D ray-vs-OBB line-of-sight check against MAPS_DATA walls/crates.
 */
function hasFallbackObstacleLos(
  mapId: MapId,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): boolean {
  const map = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const invD = 1 / dist;
  const rdx = dx * invD;
  const rdz = dz * invD;
  const checkY = (ay + by) * 0.5;

  for (let i = 0; i < map.rects.length; i++) {
    const b = map.rects[i];
    if (b.kind === 'elevated' || b.kind === 'window') continue;
    const minY = 0;
    const maxY = b.h ?? (b.kind === 'cover' || b.kind === 'wood' ? 1.85 : 4.8);
    if (checkY < minY || checkY > maxY) continue;
    const rot = b.rotY ?? 0;
    const cos = rot ? Math.cos(rot) : 1;
    const sin = rot ? Math.sin(rot) : 0;
    const ox = (ax - b.x) * cos - (az - b.z) * sin;
    const oz = (ax - b.x) * sin + (az - b.z) * cos;
    const lx = rdx * cos - rdz * sin;
    const lz = rdx * sin + rdz * cos;
    const hw = b.w * 0.5;
    const hd = b.d * 0.5;

    let tmin = 0;
    let tmax = dist - 0.15;
    if (Math.abs(lx) < 1e-6) {
      if (ox < -hw || ox > hw) continue;
    } else {
      let t1 = (-hw - ox) / lx;
      let t2 = (hw - ox) / lx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (Math.abs(lz) < 1e-6) {
      if (oz < -hd || oz > hd) continue;
    } else {
      let t1 = (-hd - oz) / lz;
      let t2 = (hd - oz) / lz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (tmax >= tmin && tmin > 0.05 && tmin < dist - 0.15) {
      return false;
    }
  }
  return true;
}

function computeWeaponDamage(weaponId: WeaponId, zone: 'head' | 'body' | 'limb', dist: number): number {
  const w = WEAPONS[weaponId] || WEAPONS.vandal;
  if (weaponId === 'knife') return zone === 'head' ? 75 : 50;
  let dmg = w.damageBody;
  if (zone === 'head') dmg = w.damageHead;
  else if (zone === 'limb') dmg = w.damageLeg;
  if (
    dist > 30 &&
    weaponId !== 'vandal' &&
    weaponId !== 'operator' &&
    weaponId !== 'marshal' &&
    weaponId !== 'guardian'
  ) {
    dmg = Math.max(8, Math.round(dmg * 0.85));
  }
  return Math.max(1, Math.round(dmg));
}

/**
 * Authoritative Host-Star Match Transport powered by Supabase Realtime Broadcast + Presence.
 * Works reliably through NAT/firewalls/iframes via HTTPS/WSS without WebRTC signaling failures
 * or silent split-brain rooms.
 */
export class PeerMatchTransport {
  private channel: RealtimeChannel | null = null;
  private sbClient: SupabaseClient | null = null;
  private connectSeq = 0;
  private channelSubscribed = false;
  private callbacks: PeerTransportCallbacks;
  private joinOpts: PeerJoinOptions | null = null;
  private manualClose = false;
  public connected = false;
  public isHost = false;
  public myClientId = '';
  public hostPeerId = '';

  // Authoritative Host state (only active when this client is the current room Host)
  private hostState: HostRoomState | null = null;
  private arenaAdapter: HostArenaAdapter | null = null;
  private hostTickInterval: ReturnType<typeof setInterval> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private guestJoinRetryInterval: ReturnType<typeof setInterval> | null = null;
  private sendGuestJoinNow: (() => void) | null = null;
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  private lastTickMs = 0;
  private lastPeriodicBroadcastMs = 0;
  private guestWelcomed = false;
  private manualBotSeq = 1;
  private hostSoundSystem = new BotSoundSystem();
  private hostRoundAccoladeTracker = new RoundAccoladeTracker();
  private hostBlackboards: Record<Team, TeamTacticalBlackboard> = {
    attackers: createInitialTeamBlackboard(2, 0),
    defenders: createInitialTeamBlackboard(2, 0),
  };

  // Network telemetry & host security rate limiters
  private bytesSentWindow = 0;
  private bytesRecvWindow = 0;
  private bytesSentPerSec = 0;
  private bytesRecvPerSec = 0;
  private lastWindowResetMs = nowMs();
  private lastPingMs: number | null = null;
  private pingsSentCount = 0;
  private pongsRecvCount = 0;
  private lastPlayerShotAtMs = new Map<string, number>();

  constructor(callbacks: PeerTransportCallbacks) {
    this.callbacks = callbacks;
  }

  public setHostArenaAdapter(adapter: HostArenaAdapter | null): void {
    this.arenaAdapter = adapter;
    const r = this.hostState;
    if (!this.isHost || !r || !adapter || adapter.mapId !== r.mapId) return;

    if (r.phase === 'buy' || r.phase === 'agentSelect' || r.phase === 'lobby') {
      this.repositionAllEntitiesToActiveSpawns();
      this.broadcastSnapshot();
    } else if (r.phase === 'combat') {
      const occupied: Array<{ x: number; y: number; z: number }> = [];
      r.players.forEach((p) => {
        if (p.role === 'player' && p.alive && !p.isBot) {
          occupied.push({ x: p.x, y: p.y, z: p.z });
        }
      });
      let changed = false;
      let dmIdx = 0;
      r.players.forEach((p) => {
        if (p.role !== 'player' || !p.alive || !p.isBot) return;
        const outOfBounds =
          p.x < adapter.bounds.minX + 1 ||
          p.x > adapter.bounds.maxX - 1 ||
          p.z < adapter.bounds.minZ + 1 ||
          p.z > adapter.bounds.maxZ - 1;
        const cand = outOfBounds
          ? this.pickSpawnForPlayer(p.team, dmIdx++, r.mode, occupied)
          : { ...adapter.resolveSafeSpawn({ x: p.x, y: p.y, z: p.z }, occupied, 1.5), yaw: p.yaw };
        if (Math.hypot(cand.x - p.x, cand.z - p.z) > 0.25 || Math.abs(cand.y - p.y) > 0.25) {
          p.x = cand.x;
          p.y = cand.y;
          p.z = cand.z;
          changed = true;
        }
        occupied.push({ x: p.x, y: p.y, z: p.z });
        const brain = r.botBrains.get(p.id);
        if (brain) {
          brain.waypointId = null;
          brain.waypointX = p.x;
          brain.waypointY = p.y;
          brain.waypointZ = p.z;
        }
      });
      if (changed) this.broadcastSnapshot();
    }
  }

  private getActiveAdapter(): HostArenaAdapter | null {
    if (!this.hostState || !this.arenaAdapter) return null;
    return this.arenaAdapter.mapId === this.hostState.mapId ? this.arenaAdapter : null;
  }

  private resolveHostSpikeGroundY(x: number, refY: number, z: number): number {
    const adapter = this.getActiveAdapter();
    if (adapter) {
      let bestSiteY: number | null = null;
      let bestDist = Infinity;
      for (const s of adapter.sites) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bestDist) {
          bestDist = d;
          bestSiteY = s.y;
        }
      }
      if (bestSiteY !== null && bestDist <= 14) {
        // If refY is 0 while the 3D site floor is elevated/depressed (e.g. Site B at -3.01), use site floor Y
        if (Math.abs(refY) < 0.05 && Math.abs(bestSiteY) > 0.35) {
          return bestSiteY;
        }
        if (Math.abs(refY - bestSiteY) <= 1.2) {
          return refY;
        }
        return bestSiteY;
      }
      return Number.isFinite(refY) ? refY : adapter.bounds.floorY;
    }
    return Number.isFinite(refY) ? refY : 0;
  }

  private pickSpawnForPlayer(
    team: Team,
    index: number,
    mode: GameMode,
    occupied: Array<{ x: number; y?: number; z: number }> = []
  ): { x: number; y: number; z: number; yaw: number } {
    const r = this.hostState;
    const mapId = r?.mapId || 'ascent';
    const adapter = this.getActiveAdapter();
    if (adapter) {
      const pool =
        mode === 'deathmatch' && adapter.deathmatchSpawns.length > 0
          ? adapter.deathmatchSpawns
          : team === 'attackers' && adapter.attackerSpawns.length > 0
          ? adapter.attackerSpawns
          : adapter.defenderSpawns.length > 0
          ? adapter.defenderSpawns
          : adapter.attackerSpawns;
      const raw =
        pool[index % Math.max(1, pool.length)] || { x: 0, y: adapter.bounds.floorY + 0.1, z: 0 };
      const safe = adapter.resolveSafeSpawn(raw, occupied, mode === 'deathmatch' ? 2.2 : 1.65);
      let yaw = 0;
      if (mode === 'deathmatch') {
        yaw = (index * 1.37) % (Math.PI * 2);
      } else {
        const oppList = team === 'attackers' ? adapter.defenderSpawns : adapter.attackerSpawns;
        const ref = oppList[0] || { x: 0, z: 0 };
        yaw = Math.atan2(-(ref.x - safe.x), -(ref.z - safe.z));
      }
      return { x: safe.x, y: safe.y, z: safe.z, yaw };
    }
    return getFallbackSpawnPoint(mapId, team, index, mode);
  }

  private repositionAllEntitiesToActiveSpawns(): void {
    const r = this.hostState;
    if (!r) return;
    const occupied: Array<{ x: number; y: number; z: number }> = [];
    let atkIdx = 0;
    let defIdx = 0;
    let dmIdx = 0;
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const idx = r.mode === 'deathmatch' ? dmIdx++ : p.team === 'attackers' ? atkIdx++ : defIdx++;
      const sp = this.pickSpawnForPlayer(p.team, idx, r.mode, occupied);
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = 0;
      occupied.push({ x: sp.x, y: sp.y, z: sp.z });
      const brain = r.botBrains.get(p.id);
      if (brain) {
        brain.waypointId = null;
        brain.lastWaypointId = null;
        brain.waypointX = sp.x;
        brain.waypointY = sp.y;
        brain.waypointZ = sp.z;
        brain.lastCheckX = sp.x;
        brain.lastCheckZ = sp.z;
        brain.stuckTimer = 0;
        brain.avoidTimer = 0;
      }
      if (r.spikeCarrierId === p.id && r.spikeState === 'carried') {
        r.spikePos = { x: p.x, y: p.y, z: p.z };
      }
    });
    if (r.mode === 'tactical' && r.phase === 'buy' && r.spikeState === 'dropped') {
      r.spikePos = this.computeHostInitialAttackerSpikePos();
    }
  }

  private computeHostInitialAttackerSpikePos(): { x: number; y: number; z: number } {
    const r = this.hostState;
    if (!r) return { x: 0, y: 0, z: 0 };
    const players = Array.from(r.players.values());
    const humanAttacker = players.find(
      (p) => p.role === 'player' && p.team === 'attackers' && !p.isBot
    );
    const anyAttacker = players.find((p) => p.role === 'player' && p.team === 'attackers');
    let anchor: { x: number; y: number; z: number; yaw: number };
    if (humanAttacker) {
      anchor = { x: humanAttacker.x, y: humanAttacker.y, z: humanAttacker.z, yaw: humanAttacker.yaw };
    } else if (anyAttacker) {
      anchor = { x: anyAttacker.x, y: anyAttacker.y, z: anyAttacker.z, yaw: anyAttacker.yaw };
    } else {
      anchor = this.pickSpawnForPlayer('attackers', 0, 'tactical', []);
    }

    const adapter = this.getActiveAdapter();
    for (const frac of [1.0, 0.88, 0.76]) {
      const raw = computeAttackerSpawnSpikeDropPos(
        anchor,
        anchor.yaw,
        INITIAL_SPIKE_SPAWN_OFFSET_METERS * frac
      );
      const clear =
        !adapter ||
        adapter.hasLineOfSight(
          anchor.x,
          anchor.y + 0.9,
          anchor.z,
          raw.x,
          anchor.y + 0.9,
          raw.z
        );
      if (clear) {
        const groundY = this.resolveHostSpikeGroundY(raw.x, anchor.y, raw.z);
        return { x: raw.x, y: groundY, z: raw.z };
      }
    }

    const fallback = computeAttackerSpawnSpikeDropPos(anchor, anchor.yaw, 1.85);
    const groundY = this.resolveHostSpikeGroundY(fallback.x, anchor.y, fallback.z);
    return { x: fallback.x, y: groundY, z: fallback.z };
  }

  public getNetworkStats(): {
    pingMs: number | null;
    packetLossPct: number | null;
    bytesSentPerSec: number | null;
    bytesRecvPerSec: number | null;
  } {
    if (!this.connected) {
      return { pingMs: null, packetLossPct: null, bytesSentPerSec: null, bytesRecvPerSec: null };
    }
    const now = nowMs();
    const elapsed = (now - this.lastWindowResetMs) / 1000;
    if (elapsed >= 1.0) {
      this.bytesSentPerSec = Math.round(this.bytesSentWindow / elapsed);
      this.bytesRecvPerSec = Math.round(this.bytesRecvWindow / elapsed);
      this.bytesSentWindow = 0;
      this.bytesRecvWindow = 0;
      this.lastWindowResetMs = now;
    }
    const lossPct =
      this.isHost || this.pingsSentCount <= 1
        ? 0
        : Math.max(
            0,
            Math.min(
              100,
              Math.round(
                ((Math.max(0, this.pingsSentCount - 1 - this.pongsRecvCount)) /
                  Math.max(1, this.pingsSentCount - 1)) *
                  100
              )
            )
          );
    return {
      pingMs: this.isHost ? 1 : this.lastPingMs,
      packetLossPct: lossPct,
      bytesSentPerSec: this.bytesSentPerSec,
      bytesRecvPerSec: this.bytesRecvPerSec,
    };
  }

  public connectAndJoin(opts: PeerJoinOptions): void {
    this.disconnect();
    this.manualClose = false;
    const seq = ++this.connectSeq;
    this.joinOpts = opts;
    this.guestWelcomed = false;
    this.hostPeerId = opts.hostPeerId || makeDeterministicRoomPeerId(opts.roomId);
    this.myClientId = opts.preferHost ? this.hostPeerId : makeClientId();

    const sb = opts.localOnly ? null : (opts.supabaseClient ?? getSupabaseClient());
    this.sbClient = sb;
    if (!sb) {
      if (opts.preferHost || opts.localOnly) {
        this.startLocalHostState(this.myClientId, opts);
      } else {
        this.callbacks.onError?.('Supabase Realtime接続が利用できないためルームに参加できません。');
        this.callbacks.onDisconnect();
      }
      return;
    }

    void this.setupRealtimeChannel(sb, opts, seq);
  }

  private async setupRealtimeChannel(
    sb: SupabaseClient,
    opts: PeerJoinOptions,
    seq: number
  ): Promise<void> {
    const channelName = makeRoomChannelName(opts.roomId);
    // Clean up any stale channel with the exact same topic (e.g. rapid leave + rejoin in the same tab)
    // so Supabase Realtime never throws "cannot add presence callbacks after subscribe()".
    const existing = sb
      .getChannels()
      .filter((c) => c.topic === `realtime:${channelName}` || c.topic === channelName);
    if (existing.length > 0) {
      await Promise.all(
        existing.map(async (stale) => {
          try {
            await stale.untrack();
          } catch {
            // ignore
          }
          try {
            await sb.removeChannel(stale);
          } catch {
            // ignore
          }
        })
      );
    }

    if (this.manualClose || seq !== this.connectSeq) return;

    const ch = sb.channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.myClientId },
      },
    });
    this.channel = ch;

    // 1. Incoming Client -> Host messages
    ch.on('broadcast', { event: 'c2s' }, ({ payload }) => {
      if (this.manualClose || !this.isHost) return;
      const data = payload as { from?: string; msg?: ClientToServerMessage } | null;
      if (!data?.from || !data.msg) return;
      this.bytesRecvWindow += 120;
      this.handleHostMessage(data.from, data.msg);
    });

    // 2. Incoming Host -> Client messages
    ch.on('broadcast', { event: 's2c' }, ({ payload }) => {
      if (this.manualClose || this.isHost) return;
      const data = payload as {
        to?: string;
        exclude?: string;
        msg?: ServerToClientMessage;
      } | null;
      if (!data?.msg) return;
      if (data.to && data.to !== this.myClientId) return;
      if (data.exclude && data.exclude === this.myClientId) return;
      this.bytesRecvWindow += 140;
      if (data.msg.type === 'room:welcome') {
        this.handleGuestWelcomed();
      }
      if (data.msg.type === 'room:kicked') {
        this.callbacks.onKicked?.(data.msg.reason);
        this.callbacks.onError?.(data.msg.reason);
        this.disconnect();
        return;
      }
      this.dispatchServerMsg(data.msg);
    });

    // 3. Ping / Pong latency telemetry
    ch.on('broadcast', { event: 'ping' }, ({ payload }) => {
      if (this.manualClose || !this.isHost) return;
      const data = payload as { from?: string; ts?: number } | null;
      if (!data?.from || typeof data.ts !== 'number') return;
      this.sendBroadcast('pong', { to: data.from, ts: data.ts });
    });

    ch.on('broadcast', { event: 'pong' }, ({ payload }) => {
      if (this.manualClose || this.isHost) return;
      const data = payload as { to?: string; ts?: number } | null;
      if (!data || data.to !== this.myClientId || typeof data.ts !== 'number') return;
      this.pongsRecvCount += 1;
      const rtt = Math.round(nowMs() - data.ts);
      if (rtt >= 0 && rtt < 3000) {
        this.lastPingMs =
          this.lastPingMs === null ? rtt : Math.round(this.lastPingMs * 0.7 + rtt * 0.3);
      }
    });

    // 4. Host authority handoff (`room:transferHost`) & host-ready wake-up for waiting guests
    ch.on('broadcast', { event: 'host:handoff' }, ({ payload }) => {
      if (this.manualClose) return;
      const data = payload as { to?: string; state?: SerializedHostRoomState } | null;
      if (!data || data.to !== this.myClientId || !data.state) return;
      this.acceptHostHandoff(data.state);
    });

    ch.on('broadcast', { event: 'host:ready' }, () => {
      if (this.manualClose || this.isHost || this.guestWelcomed) return;
      this.sendGuestJoinNow?.();
    });

    // 5. Presence leave detection (cleanly removes disconnected guests or notifies on host drop)
    ch.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
      if (this.manualClose) return;
      const entries = (leftPresences || []) as unknown as RoomPresencePayload[];
      const leftClientIds = new Set<string>();
      if (key) leftClientIds.add(key);
      entries.forEach((e) => {
        if (e?.clientId) leftClientIds.add(e.clientId);
      });

      if (this.isHost && this.hostState) {
        let removedAny = false;
        leftClientIds.forEach((cid) => {
          if (cid !== this.myClientId && this.hostState!.players.has(cid)) {
            this.hostState!.players.delete(cid);
            removedAny = true;
          }
        });
        if (removedAny) {
          this.syncBotsIfNeeded();
          this.broadcastSnapshot();
        }
      } else if (!this.isHost && this.guestWelcomed) {
        const hostLeft = entries.some((e) => e?.isHost);
        if (hostLeft) {
          // Wait briefly in case host transferred authority right before leaving
          const dropTimer = setTimeout(() => {
            this.pendingTimers.delete(dropTimer);
            if (!this.manualClose && !this.isHost && this.connected) {
              const state = ch.presenceState<RoomPresencePayload>();
              const stillHasHost = Object.values(state).some((arr) =>
                arr.some((p) => p?.isHost)
              );
              if (!stillHasHost) {
                this.callbacks.onError?.('ホストがルームから退出したため接続が終了しました。');
                this.connected = false;
                this.callbacks.onDisconnect();
              }
            }
          }, 1800);
          this.pendingTimers.add(dropTimer);
        }
      }
    });

    // Timeout guard for Supabase channel subscription itself
    const subTimeout = setTimeout(() => {
      this.pendingTimers.delete(subTimeout);
      if (this.manualClose || this.channelSubscribed) return;
      if (opts.preferHost) {
        this.callbacks.onError?.(
          'Supabase Realtimeへの接続がタイムアウトしました。ローカルホストとして継続します。'
        );
        this.startLocalHostState(this.myClientId, opts);
      } else {
        this.callbacks.onError?.(
          'ルームチャンネルへの接続がタイムアウトしました。ネットワーク状態を確認してください。'
        );
        this.disconnect();
        this.callbacks.onDisconnect();
      }
    }, 6500);
    this.pendingTimers.add(subTimeout);

    ch.subscribe(async (status) => {
      if (this.manualClose || this.channel !== ch) return;
      if (status === 'SUBSCRIBED') {
        clearTimeout(subTimeout);
        this.pendingTimers.delete(subTimeout);
        this.channelSubscribed = true;

        if (opts.preferHost) {
          this.startLocalHostState(this.myClientId, opts);
          try {
            await ch.track({
              clientId: this.myClientId,
              userId: opts.userId,
              name: opts.name,
              isHost: true,
            } satisfies RoomPresencePayload);
          } catch {
            // ignore transient presence track failure
          }
          // Immediately wake any matched guests who subscribed to the room channel slightly before the host
          this.sendBroadcast('host:ready', { hostId: this.myClientId });
          const readyReannounce = setTimeout(() => {
            this.pendingTimers.delete(readyReannounce);
            if (!this.manualClose && this.isHost && this.channel === ch) {
              this.sendBroadcast('host:ready', { hostId: this.myClientId });
            }
          }, 450);
          this.pendingTimers.add(readyReannounce);
        } else {
          // Guest mode: track presence & send room:join until host welcomes us (NO split-brain!)
          try {
            await ch.track({
              clientId: this.myClientId,
              userId: opts.userId,
              name: opts.name,
              isHost: false,
            } satisfies RoomPresencePayload);
          } catch {
            // ignore
          }
          this.beginGuestHandshake(opts);
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(subTimeout);
        this.pendingTimers.delete(subTimeout);
        if (!this.connected) {
          this.callbacks.onError?.(
            'リアルタイムルーム接続に失敗しました。もう一度お試しください。'
          );
          this.disconnect();
          this.callbacks.onDisconnect();
        }
      }
    });
  }

  private beginGuestHandshake(opts: PeerJoinOptions): void {
    this.isHost = false;
    const joinMsg: ClientToServerMessage = {
      type: 'room:join',
      roomId: opts.roomId,
      name: opts.name,
      userId: opts.userId,
      displayTag: opts.displayTag,
      role: opts.role,
      team: opts.team,
      agentId: opts.agentId,
      mode: opts.mode,
      queueType: opts.queueType,
      isCompetitive: opts.isCompetitive,
      fillBots: opts.fillBots,
      mapPref: opts.mapPref,
      visibility: opts.visibility,
      customConfig: opts.customConfig,
      partyId: opts.partyId,
    };

    const sendJoin = () => {
      if (this.manualClose || this.guestWelcomed || this.isHost) return;
      this.sendBroadcast('c2s', { from: this.myClientId, msg: joinMsg });
    };
    this.sendGuestJoinNow = sendJoin;

    // Send immediately and retry every 600ms while waiting for host welcome
    sendJoin();
    this.guestJoinRetryInterval = setInterval(sendJoin, 600);

    const welcomeTimeout = setTimeout(() => {
      this.pendingTimers.delete(welcomeTimeout);
      if (this.manualClose || this.guestWelcomed || this.isHost) return;
      this.sendGuestJoinNow = null;
      if (this.guestJoinRetryInterval !== null) {
        clearInterval(this.guestJoinRetryInterval);
        this.guestJoinRetryInterval = null;
      }
      this.callbacks.onError?.(
        `ルーム「${opts.roomId}」のホストから応答がありません。コードを確認するか、ホストがロビーにいるか確認してください。`
      );
      this.disconnect();
      this.callbacks.onDisconnect();
    }, 15000);
    this.pendingTimers.add(welcomeTimeout);
  }

  private handleGuestWelcomed(): void {
    if (this.guestWelcomed) return;
    this.guestWelcomed = true;
    this.connected = true;
    this.sendGuestJoinNow = null;
    this.lastWindowResetMs = nowMs();
    if (this.guestJoinRetryInterval !== null) {
      clearInterval(this.guestJoinRetryInterval);
      this.guestJoinRetryInterval = null;
    }
    if (this.pingInterval === null) {
      this.pingInterval = setInterval(() => {
        if (!this.manualClose && this.connected && !this.isHost) {
          this.pingsSentCount += 1;
          this.sendBroadcast('ping', { from: this.myClientId, ts: nowMs() });
        }
      }, 2500);
    }
  }

  private sendBroadcast(event: string, payload: Record<string, unknown>): void {
    if (!this.channel || !this.channelSubscribed) return;
    try {
      this.bytesSentWindow += 120;
      void this.channel.send({
        type: 'broadcast',
        event,
        payload,
      });
    } catch {
      // ignore transient channel send error
    }
  }

  private startLocalHostState(hostClientId: string, opts: PeerJoinOptions): void {
    this.isHost = true;
    this.connected = true;
    this.myClientId = hostClientId;
    this.hostPeerId = hostClientId;
    this.lastWindowResetMs = nowMs();

    const mapPref: MapPreference = opts.mapPref || opts.customConfig?.mapPref || 'random';
    const mapId: MapId =
      mapPref !== 'random' && MAP_IDS.includes(mapPref)
        ? mapPref
        : opts.initialMapId && MAP_IDS.includes(opts.initialMapId)
        ? opts.initialMapId
        : pickMap('random');
    const visibility: CustomRoomVisibility =
      opts.visibility || opts.customConfig?.roomVisibility || 'open';

    const initialQueue: MatchQueueType =
      opts.queueType ||
      (opts.isCompetitive
        ? 'competitive'
        : opts.mode === 'deathmatch'
        ? 'deathmatch'
        : opts.customConfig?.queueType ||
          (opts.customConfig ? 'custom' : 'swiftplay'));
    const initialCompetitive = isRankedQueueType(initialQueue);

    let customConfig: CustomMatchConfig = {
      ...defaultCustomConfig(opts.mode, opts.fillBots, mapPref, visibility, initialQueue),
      ...(opts.customConfig || {}),
      queueType: opts.customConfig?.queueType || initialQueue,
      isCompetitive: opts.customConfig?.isCompetitive ?? initialCompetitive,
      mapPref,
      roomVisibility: visibility,
    };

    let resolvedMode: GameMode = opts.mode;
    if (opts.customConfig?.modePreset) {
      const applied = applyModePresetToConfig(customConfig, opts.customConfig.modePreset);
      resolvedMode = applied.mode;
      customConfig = {
        ...applied.config,
        ...(opts.customConfig || {}),
        queueType: opts.customConfig?.queueType || initialQueue,
        isCompetitive: opts.customConfig?.isCompetitive ?? initialCompetitive,
        mapPref,
        roomVisibility: visibility,
      };
    }

    const fillBots =
      typeof customConfig.autoBalance === 'boolean' ? customConfig.autoBalance : opts.fillBots;

    const room: HostRoomState = {
      roomId: opts.roomId,
      hostId: hostClientId,
      mapId,
      mapPref,
      mode: resolvedMode,
      queueType: customConfig.queueType || initialQueue,
      isCompetitive: Boolean(customConfig.isCompetitive ?? initialCompetitive),
      fillBots,
      visibility,
      phase: 'lobby',
      roundNumber: 0,
      maxRoundsToWin: customConfig.maxRoundsToWin || (resolvedMode === 'deathmatch' ? 1 : 5),
      attackersScore: 0,
      defendersScore: 0,
      phaseTimer: 0,
      spikeState: 'dropped',
      spikePos: { x: 0, y: 0, z: 0 },
      spikeSite: null,
      spikeFuseRemaining: 45,
      spikeHalfDefused: false,
      spikeCarrierId: null,
      roundBanner: null,
      players: new Map(),
      botBrains: new Map(),
      killFeed: [],
      pings: [],
      customConfig,
      roundEndHoldTimer: 0,
      halftimeSwapped: false,
      loadingHold: false,
      loadingHoldElapsedSec: 0,
      expectedHumanCount: Math.max(1, opts.expectedHumanCount ?? 1),
      agentSelectStartedAtMs: 0,
    };
    this.hostState = room;

    // Add host player immediately
    this.handleHostMessage(hostClientId, {
      type: 'room:join',
      roomId: opts.roomId,
      name: opts.name,
      userId: opts.userId,
      displayTag: opts.displayTag,
      role: opts.role,
      team: opts.team,
      agentId: opts.agentId,
      mode: resolvedMode,
      queueType: room.queueType,
      isCompetitive: room.isCompetitive,
      fillBots,
      mapPref,
      visibility,
      customConfig,
      partyId: opts.partyId,
    });

    if (opts.autoStartAgentSelect) {
      this.startMatchInHostRoom(true);
    }

    this.startHostTickLoop();
  }

  private startHostTickLoop(): void {
    if (this.hostTickInterval !== null) {
      clearInterval(this.hostTickInterval);
    }
    this.lastTickMs = nowMs();
    this.lastPeriodicBroadcastMs = nowMs();
    this.hostTickInterval = setInterval(() => {
      this.stepHostSimulation();
    }, 50);
  }

  private acceptHostHandoff(state: SerializedHostRoomState): void {
    if (this.pingInterval !== null) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    const players = new Map<string, NetPlayerState>();
    const botBrains = new Map<string, HostBotBrain>();
    for (const p of state.players) {
      players.set(p.id, { ...p });
      if (p.isBot) {
        botBrains.set(p.id, {
          waypointId: null,
          lastWaypointId: null,
          waypointX: p.x,
          waypointY: p.y,
          waypointZ: p.z,
          fireCooldown: 0.7,
          burstPause: 0,
          decisionTimer: 0.5,
          strafeDir: Math.random() > 0.5 ? 1 : -1,
          velX: 0,
          velZ: 0,
          isStoppingForShot: false,
          stuckTimer: 0,
          lastCheckX: p.x,
          lastCheckZ: p.z,
          avoidYaw: p.yaw,
          avoidTimer: 0,
          botRole: 'entry',
          assignedSiteIdx: 0,
          laneBias: 0,
          utility: { smoke: 1, flash: 1, recon: 0, delay: 0 },
          utilityCooldown: 0,
          plantingProgress: 0,
          defusingProgress: 0,
          survivedLastRound: false,
          lastDefuseSoundSec: -999,
          tacticalState: BotTacticalState.BUY_PHASE,
          reactionTimer: 0.95 + Math.random() * 0.35,
          duelShotsFired: 0,
        });
      }
    }
    this.hostState = {
      ...state,
      hostId: this.myClientId,
      players,
      botBrains,
      loadingHold: Boolean(state.loadingHold),
      loadingHoldElapsedSec: state.loadingHoldElapsedSec ?? 0,
      expectedHumanCount: Math.max(1, state.expectedHumanCount ?? 1),
      agentSelectStartedAtMs: state.agentSelectStartedAtMs ?? 0,
    };
    this.isHost = true;
    this.connected = true;
    this.guestWelcomed = true;
    this.hostPeerId = this.myClientId;
    if (this.channel && this.channelSubscribed && this.joinOpts) {
      void this.channel.track({
        clientId: this.myClientId,
        userId: this.joinOpts.userId,
        name: this.joinOpts.name,
        isHost: true,
      } satisfies RoomPresencePayload);
    }
    this.startHostTickLoop();
    this.broadcastSnapshot();
  }

  private serializeHostState(): SerializedHostRoomState {
    const r = this.hostState!;
    return {
      roomId: r.roomId,
      hostId: r.hostId,
      mapId: r.mapId,
      mapPref: r.mapPref,
      mode: r.mode,
      queueType: r.queueType,
      isCompetitive: r.isCompetitive,
      fillBots: r.fillBots,
      visibility: r.visibility,
      phase: r.phase,
      roundNumber: r.roundNumber,
      maxRoundsToWin: r.maxRoundsToWin,
      attackersScore: r.attackersScore,
      defendersScore: r.defendersScore,
      phaseTimer: r.phaseTimer,
      spikeState: r.spikeState,
      spikePos: { ...r.spikePos },
      spikeSite: r.spikeSite,
      spikeFuseRemaining: r.spikeFuseRemaining,
      spikeHalfDefused: r.spikeHalfDefused,
      spikeCarrierId: r.spikeCarrierId,
      roundBanner: r.roundBanner ? { ...r.roundBanner } : null,
      players: Array.from(r.players.values()).map((p) => ({ ...p })),
      killFeed: [...r.killFeed],
      pings: [...r.pings],
      customConfig: { ...r.customConfig },
      roundEndHoldTimer: r.roundEndHoldTimer,
      halftimeSwapped: r.halftimeSwapped,
      loadingHold: r.loadingHold,
      loadingHoldElapsedSec: r.loadingHoldElapsedSec,
      expectedHumanCount: r.expectedHumanCount,
      agentSelectStartedAtMs: r.agentSelectStartedAtMs,
    };
  }

  public send(msg: ClientToServerMessage): void {
    if (this.isHost) {
      this.handleHostMessage(this.myClientId, msg);
    } else if (this.channel && this.channelSubscribed) {
      this.sendBroadcast('c2s', { from: this.myClientId, msg });
    }
  }

  /**
   * Exposed for unit/behavioral testing of host-authoritative messages in local mode.
   */
  public injectClientMessageForTest(senderId: string, msg: ClientToServerMessage): void {
    if (this.isHost) {
      this.handleHostMessage(senderId, msg);
    }
  }

  private sendToClient(clientId: string, msg: ServerToClientMessage): void {
    if (clientId === this.myClientId) {
      this.dispatchServerMsg(msg);
      return;
    }
    this.sendBroadcast('s2c', { to: clientId, msg });
  }

  private broadcastAll(msg: ServerToClientMessage, excludeId?: string): void {
    if (excludeId !== this.myClientId) {
      this.dispatchServerMsg(msg);
    }
    this.sendBroadcast('s2c', { exclude: excludeId, msg });
  }

  private dispatchServerMsg(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'room:welcome':
        this.callbacks.onWelcome(msg.clientId, msg.snapshot);
        break;
      case 'room:snapshot':
        this.callbacks.onSnapshot(msg.snapshot);
        break;
      case 'combat:tracer':
        this.callbacks.onTracer(msg);
        break;
      case 'combat:reload':
        this.callbacks.onReload?.(msg);
        break;
      case 'combat:hitConfirm':
        this.callbacks.onHitConfirm(msg);
        break;
      case 'combat:damaged':
        this.callbacks.onDamaged(msg);
        break;
      case 'ability:fx':
        this.callbacks.onAbilityFx(msg);
        break;
      case 'chat:message':
        this.callbacks.onChat(msg.message);
        break;
      case 'ping:sync':
        this.callbacks.onPingSync?.(msg.pings);
        break;
      case 'room:kicked':
        this.callbacks.onKicked?.(msg.reason);
        break;
      case 'room:error':
        this.callbacks.onError?.(msg.message);
        break;
    }
  }

  private buildSnapshot(): RoomSnapshot {
    const r = this.hostState!;
    return {
      roomId: r.roomId,
      hostId: r.hostId,
      mapId: r.mapId,
      mapPref: r.mapPref,
      mode: r.mode,
      queueType: r.queueType,
      isCompetitive: r.isCompetitive,
      fillBots: r.fillBots,
      visibility: r.visibility,
      loadingHold: r.loadingHold,
      phase: r.phase,
      roundNumber: r.roundNumber,
      maxRoundsToWin: r.maxRoundsToWin,
      attackersScore: r.attackersScore,
      defendersScore: r.defendersScore,
      phaseTimer: Math.max(0, r.phaseTimer),
      spikeState: r.spikeState,
      spikePos: { ...r.spikePos },
      spikeSite: r.spikeSite,
      spikeFuseRemaining: Math.max(0, r.spikeFuseRemaining),
      spikeHalfDefused: r.spikeHalfDefused,
      spikeCarrierId: r.spikeCarrierId,
      roundBanner: r.roundBanner ? { ...r.roundBanner } : null,
      players: Array.from(r.players.values()).map((p) => ({ ...p })),
      killFeed: r.killFeed.filter((k) => nowMs() - k.timestamp < 4500).slice(-6),
      customConfig: { ...r.customConfig },
    };
  }

  private broadcastSnapshot(): void {
    if (!this.hostState) return;
    this.lastPeriodicBroadcastMs = nowMs();
    this.broadcastAll({ type: 'room:snapshot', snapshot: this.buildSnapshot() });
  }

  private getSlotCapacity(role: ParticipantRole): number {
    if (role === 'spectator') return MAX_SPECTATOR_SLOTS;
    return Math.max(1, Math.min(5, this.hostState?.customConfig.teamSize || 5));
  }

  private findFreeSlot(
    role: ParticipantRole,
    team: Team,
    excludeId?: string,
    preferredSlot?: number
  ): number {
    const r = this.hostState!;
    const maxSlots = this.getSlotCapacity(role);
    const taken = new Set<number>();
    r.players.forEach((p) => {
      if (p.id === excludeId) return;
      if (p.role !== role) return;
      if (role === 'player' && p.team !== team) return;
      if (typeof p.slotIndex === 'number' && p.slotIndex >= 0 && p.slotIndex < maxSlots) {
        taken.add(p.slotIndex);
      }
    });
    if (
      typeof preferredSlot === 'number' &&
      preferredSlot >= 0 &&
      preferredSlot < maxSlots &&
      !taken.has(preferredSlot)
    ) {
      return preferredSlot;
    }
    for (let i = 0; i < maxSlots; i++) {
      if (!taken.has(i)) return i;
    }
    return -1;
  }

  private evictBotForHuman(team: Team): number {
    const r = this.hostState!;
    // First prefer evicting auto-fill bots so manual lobby bots stay intact when possible
    let victim: NetPlayerState | null = null;
    for (const p of r.players.values()) {
      if (p.isBot && p.role === 'player' && p.team === team && p.id.startsWith('bot_auto_')) {
        if (!victim || (p.slotIndex ?? 0) > (victim.slotIndex ?? 0)) {
          victim = p;
        }
      }
    }
    // In active matchmade / non-lobby rooms, evict any bot on the team rather than demoting a real human to spectator
    if (!victim && (r.fillBots || r.phase !== 'lobby')) {
      for (const p of r.players.values()) {
        if (p.isBot && p.role === 'player' && p.team === team) {
          if (!victim || (p.slotIndex ?? 0) > (victim.slotIndex ?? 0)) {
            victim = p;
          }
        }
      }
    }
    if (!victim) return -1;
    const freedSlot = typeof victim.slotIndex === 'number' ? victim.slotIndex : -1;
    r.players.delete(victim.id);
    r.botBrains.delete(victim.id);
    return freedSlot >= 0 ? freedSlot : this.findFreeSlot('player', team);
  }

  private chooseBalancedTeam(pref: TeamPreference, partyId?: string): Team {
    if (pref === 'attackers' || pref === 'defenders') return pref;
    const r = this.hostState!;
    const teamLimit = this.getSlotCapacity('player');

    // Count real human players separately from auto-fill bots so bots never distort team balance
    let atkHumans = 0;
    let defHumans = 0;
    let atkFixed = 0;
    let defFixed = 0;
    let partyTeam: Team | null = null;
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const isEvictableAutoBot = p.isBot && (p.id.startsWith('bot_auto_') || r.phase !== 'lobby');
      if (!p.isBot) {
        if (p.team === 'attackers') atkHumans++;
        else defHumans++;
        if (partyId && p.partyId && p.partyId === partyId && !partyTeam) {
          partyTeam = p.team;
        }
      }
      if (!isEvictableAutoBot) {
        if (p.team === 'attackers') atkFixed++;
        else defFixed++;
      }
    });

    if (partyTeam) {
      if (partyTeam === 'attackers' && atkFixed < teamLimit) return 'attackers';
      if (partyTeam === 'defenders' && defFixed < teamLimit) return 'defenders';
    }

    if (atkFixed < teamLimit && defFixed < teamLimit) {
      return atkHumans <= defHumans ? 'attackers' : 'defenders';
    }
    if (atkFixed < teamLimit) return 'attackers';
    if (defFixed < teamLimit) return 'defenders';
    return atkHumans <= defHumans ? 'attackers' : 'defenders';
  }

  private pickUnusedAgent(team: Team, preferred?: AgentId, excludePlayerId?: string): AgentId {
    const r = this.hostState!;
    const used = new Set<AgentId>();
    r.players.forEach((p) => {
      if (p.id !== excludePlayerId && p.role === 'player' && p.team === team) {
        used.add(p.agentId);
      }
    });
    if (preferred && !used.has(preferred) && AGENTS[preferred]) return preferred;
    for (const id of AGENT_IDS) {
      if (!used.has(id)) return id;
    }
    return 'jett';
  }

  private createBotPlayer(
    id: string,
    team: Team,
    slotIndex: number,
    nameIdx: number
  ): NetPlayerState {
    const r = this.hostState!;
    const agentId = this.pickUnusedAgent(
      team,
      AGENT_IDS[(nameIdx * 3 + slotIndex) % AGENT_IDS.length]
    );
    const occupied = Array.from(r.players.values())
      .filter((p) => p.role === 'player')
      .map((p) => ({ x: p.x, y: p.y, z: p.z }));
    const sp = this.pickSpawnForPlayer(team, slotIndex + 1, r.mode, occupied);

    const bot: NetPlayerState = {
      id,
      name: AGENTS[agentId]?.nameJa || 'エージェント',
      role: 'player',
      team,
      slotIndex,
      ready: true,
      invulnerable: false,
      agentId,
      agentLocked: r.phase !== 'agentSelect',
      isBot: true,
      alive: true,
      hp: 100,
      maxHp: 100,
      shield: r.mode === 'deathmatch' ? 50 : 25,
      credits: r.customConfig.startCredits || 800,
      kills: 0,
      deaths: 0,
      assists: 0,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      crouching: false,
      walkPhase: 0,
      weaponId: r.mode === 'deathmatch' ? 'vandal' : 'classic',
      primaryWeapon: r.mode === 'deathmatch' ? 'vandal' : null,
      secondaryWeapon: 'classic',
      blindTimer: 0,
      reconTimer: 0,
    };

    r.botBrains.set(id, {
      waypointId: null,
      lastWaypointId: null,
      waypointX: sp.x,
      waypointY: sp.y,
      waypointZ: sp.z,
      fireCooldown: 0.8 + Math.random() * 0.8,
      burstPause: 0,
      decisionTimer: 0.4 + Math.random() * 0.6,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      velX: 0,
      velZ: 0,
      isStoppingForShot: false,
      stuckTimer: 0,
      lastCheckX: sp.x,
      lastCheckZ: sp.z,
      avoidYaw: sp.yaw,
      avoidTimer: 0,
      botRole: 'entry',
      assignedSiteIdx: 0,
      laneBias: 0,
      utility: { smoke: 1, flash: 1, recon: 0, delay: 0 },
      utilityCooldown: 0,
      plantingProgress: 0,
      defusingProgress: 0,
      survivedLastRound: false,
      lastDefuseSoundSec: -999,
      tacticalState: BotTacticalState.BUY_PHASE,
      reactionTimer: 0.95 + Math.random() * 0.35,
      duelShotsFired: 0,
    });

    return bot;
  }

  /**
   * Synchronizes auto-fill Bots ONLY when outside the Lobby, preserving any manually placed lobby Bots!
   */
  private syncBotsIfNeeded(): void {
    const r = this.hostState;
    if (!r) return;

    // Only strip auto-generated bots; manually added lobby bots (`bot_manual_*`) are always preserved.
    for (const [id, p] of r.players.entries()) {
      if (p.isBot && id.startsWith('bot_auto_')) {
        r.players.delete(id);
        r.botBrains.delete(id);
      }
    }

    const shouldAutoFill = r.fillBots || Boolean(r.customConfig.autoBalance);
    if (!shouldAutoFill || r.phase === 'lobby') return;

    const teamLimit = this.getSlotCapacity('player');
    let botIdx = 0;

    const fillTeam = (team: Team) => {
      const currentCount = Array.from(r.players.values()).filter(
        (p) => p.role === 'player' && p.team === team
      ).length;
      const need = Math.max(0, teamLimit - currentCount);
      for (let i = 0; i < need; i++) {
        const slot = this.findFreeSlot('player', team);
        if (slot < 0) break;
        const id = `bot_auto_${team}_${slot}`;
        const bot = this.createBotPlayer(id, team, slot, botIdx++);
        r.players.set(id, bot);
      }
    };

    fillTeam('attackers');
    fillTeam('defenders');
  }

  private ensureNoDuplicateTeamAgents(): void {
    const r = this.hostState;
    if (!r) return;
    // Humans take priority, then bots get re-assigned if there is any overlap
    const usedByTeam: Record<Team, Set<AgentId>> = {
      attackers: new Set(),
      defenders: new Set(),
    };
    const ordered = Array.from(r.players.values()).sort((a, b) => Number(a.isBot) - Number(b.isBot));
    for (const p of ordered) {
      if (p.role !== 'player') continue;
      if (usedByTeam[p.team].has(p.agentId)) {
        const replacement = AGENT_IDS.find((id) => !usedByTeam[p.team].has(id)) || 'jett';
        p.agentId = replacement;
      }
      if (p.isBot) {
        p.name = AGENTS[p.agentId]?.nameJa || p.name;
      }
      usedByTeam[p.team].add(p.agentId);
    }
  }

  private randomizeAndLockBots(): void {
    const r = this.hostState;
    if (!r) return;
    const usedByTeam: Record<Team, Set<AgentId>> = {
      attackers: new Set(),
      defenders: new Set(),
    };
    r.players.forEach((p) => {
      if (p.role === 'player' && !p.isBot) {
        p.agentLocked = true;
        usedByTeam[p.team].add(p.agentId);
      }
    });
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
    const poolByTeam: Record<Team, AgentId[]> = {
      attackers: shuffle(AGENT_IDS.filter((id) => !usedByTeam.attackers.has(id))),
      defenders: shuffle(AGENT_IDS.filter((id) => !usedByTeam.defenders.has(id))),
    };
    const cursor: Record<Team, number> = { attackers: 0, defenders: 0 };
    r.players.forEach((p) => {
      if (p.role !== 'player' || !p.isBot) return;
      const pool = poolByTeam[p.team];
      while (cursor[p.team] < pool.length && usedByTeam[p.team].has(pool[cursor[p.team]])) {
        cursor[p.team]++;
      }
      const picked =
        pool[cursor[p.team]++] ||
        AGENT_IDS.find((id) => !usedByTeam[p.team].has(id)) ||
        'sova';
      p.agentId = picked;
      p.name = AGENTS[picked]?.nameJa || p.name;
      p.agentLocked = true;
      usedByTeam[p.team].add(picked);
    });
  }

  private startMatchInHostRoom(preserveInitialMap = false): void {
    const r = this.hostState;
    if (!r) return;
    if (r.mapPref !== 'random' && MAP_IDS.includes(r.mapPref)) {
      r.mapId = r.mapPref;
    } else if (!preserveInitialMap || !MAP_IDS.includes(r.mapId)) {
      r.mapId = pickMap('random', r.mapId);
    }
    r.roundNumber = 0;
    r.attackersScore = 0;
    r.defendersScore = 0;
    r.halftimeSwapped = false;
    r.killFeed = [];
    r.phase = 'agentSelect';
    r.agentSelectStartedAtMs = nowMs();
    r.roundBanner = null;

    r.players.forEach((p) => {
      p.kills = 0;
      p.deaths = 0;
      p.assists = 0;
      p.invulnerable = false;
      p.credits = r.customConfig.infiniteCredits ? 9000 : r.customConfig.startCredits || 800;
      p.primaryWeapon = r.mode === 'deathmatch' ? 'vandal' : null;
      p.secondaryWeapon = 'classic';
      p.weaponId = r.mode === 'deathmatch' ? 'vandal' : 'classic';
      // Bots NEVER pre-select before humans lock in!
      p.agentLocked = false;
    });

    this.syncBotsIfNeeded();
    r.players.forEach((p) => {
      if (p.isBot) p.agentLocked = false;
    });

    const humanPlayers = Array.from(r.players.values()).filter(
      (p) => !p.isBot && p.role === 'player'
    );
    // If all human participants are spectators (e.g. spectating bots), advance Agent Select quickly
    r.phaseTimer = humanPlayers.length > 0 ? 35 : 4;

    this.broadcastSnapshot();
  }

  private startNextRoundInHostRoom(): void {
    const r = this.hostState;
    if (!r) return;
    r.roundNumber += 1;

    const otThreshold = Math.max(1, r.maxRoundsToWin - 1);
    const inOvertime =
      r.mode === 'tactical' &&
      Boolean(r.customConfig.overtimeWinByTwo) &&
      r.attackersScore >= otThreshold &&
      r.defendersScore >= otThreshold;

    const swapSides = (resetCredits: number) => {
      const tmp = r.attackersScore;
      r.attackersScore = r.defendersScore;
      r.defendersScore = tmp;
      r.players.forEach((p) => {
        if (p.role === 'player') {
          p.team = p.team === 'attackers' ? 'defenders' : 'attackers';
          p.credits = r.customConfig.infiniteCredits ? 9000 : resetCredits;
          p.primaryWeapon = null;
          p.secondaryWeapon = 'classic';
          p.weaponId = 'classic';
          p.shield = 0;
        }
      });
    };

    // Authentic VALORANT Halftime swap (after 12R in Standard 13R, after 4R in Swiftplay 5R)
    const halfRound = Math.max(2, r.maxRoundsToWin - 1);
    const isHalftimeSwap =
      r.mode === 'tactical' && !r.halftimeSwapped && r.roundNumber === halfRound + 1;
    if (isHalftimeSwap) {
      r.halftimeSwapped = true;
      swapSides(r.customConfig.startCredits || 800);
    } else if (inOvertime) {
      // Authentic VALORANT Overtime: swap sides every round + ¤5000 economy reset
      swapSides(5000);
    }

    r.phase = r.mode === 'deathmatch' ? 'combat' : 'buy';
    r.phaseTimer =
      r.mode === 'deathmatch'
        ? 300
        : r.queueType === 'custom' && r.customConfig.buyTimeSec > 0
          ? r.customConfig.buyTimeSec
          : TacticalMatchRulesEngine.getBuyPhaseDurationSec(
              r.roundNumber,
              isHalftimeSwap || inOvertime
            );
    if (r.roundNumber === 1) {
      r.loadingHold = true;
      r.loadingHoldElapsedSec = 0;
      r.players.forEach((p) => {
        p.matchLoadReady = p.isBot || p.role !== 'player';
      });
    } else {
      r.loadingHold = false;
      r.loadingHoldElapsedSec = 0;
    }
    r.spikeState = r.mode === 'tactical' ? 'dropped' : 'carried';
    r.spikeSite = null;
    r.spikeFuseRemaining = 45;
    r.spikeHalfDefused = false;
    r.spikeCarrierId = null;
    r.pings = [];
    r.roundBanner = {
      title:
        r.mode === 'deathmatch'
          ? 'DEATHMATCH'
          : inOvertime
          ? `OVERTIME · ROUND ${r.roundNumber}`
          : `ROUND ${r.roundNumber}`,
      subtitle:
        r.mode === 'deathmatch'
          ? '全プレイヤーで撃ち合い開始'
          : inOvertime
          ? '2本差決着オーバータイム · ¤5000支給'
          : '購入フェーズ [B]',
      tone: 'neutral',
    };

    const nowSec = nowMs() * 0.001;
    const activeMap = MAPS_DATA[r.mapId] || MAPS_DATA.ascent;
    const siteCount = Math.max(1, (this.getActiveAdapter()?.sites.length || activeMap.sites.length));
    this.hostSoundSystem.clear();
    this.hostBlackboards = {
      attackers: createInitialTeamBlackboard(siteCount, nowSec),
      defenders: createInitialTeamBlackboard(siteCount, nowSec),
    };

    const rolePool: Array<HostBotBrain['botRole']> = ['entry', 'anchor', 'midControl', 'lurker', 'support'];
    const lanePool = [-1, 0, 1, -0.65, 0.65];

    const atkCredits: number[] = [];
    const defCredits: number[] = [];
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      if (p.team === 'attackers') atkCredits.push(p.credits);
      else defCredits.push(p.credits);
    });

    const isPistolRound = r.roundNumber === 1 || r.roundNumber === halfRound + 1;
    const isSuddenDeath =
      !r.customConfig.overtimeWinByTwo &&
      r.attackersScore === r.maxRoundsToWin - 1 &&
      r.defendersScore === r.maxRoundsToWin - 1;

    const atkEco = BotEconomyManager.evaluateTeamBuyPolicy({
      team: 'attackers',
      roundNumber: r.roundNumber,
      isHalftime: r.roundNumber === halfRound + 1,
      isOvertime: inOvertime,
      isSuddenDeath,
      ownScore: r.attackersScore,
      opponentScore: r.defendersScore,
      maxRoundsToWin: r.maxRoundsToWin,
      lossStreak: 1,
      memberCredits: atkCredits,
    });
    const defEco = BotEconomyManager.evaluateTeamBuyPolicy({
      team: 'defenders',
      roundNumber: r.roundNumber,
      isHalftime: r.roundNumber === halfRound + 1,
      isOvertime: inOvertime,
      isSuddenDeath,
      ownScore: r.defendersScore,
      opponentScore: r.attackersScore,
      maxRoundsToWin: r.maxRoundsToWin,
      lossStreak: 1,
      memberCredits: defCredits,
    });

    let atkIdx = 0;
    let defIdx = 0;
    let dmIdx = 0;
    const occupiedSpawns: Array<{ x: number; y: number; z: number }> = [];
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const idx = r.mode === 'deathmatch' ? dmIdx++ : p.team === 'attackers' ? atkIdx++ : defIdx++;
      const sp = this.pickSpawnForPlayer(p.team, idx, r.mode, occupiedSpawns);
      occupiedSpawns.push({ x: sp.x, y: sp.y, z: sp.z });
      p.alive = true;
      p.hp = 100;
      p.maxHp = 100;
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = 0;
      p.crouching = false;
      p.blindTimer = 0;
      p.reconTimer = 0;
      if (r.customConfig.infiniteCredits && !p.isBot) {
        p.credits = 9000;
      }
      const brain = r.botBrains.get(p.id);
      if (brain) {
        brain.waypointId = null;
        brain.lastWaypointId = null;
        brain.waypointX = sp.x;
        brain.waypointY = sp.y;
        brain.waypointZ = sp.z;
        brain.lastCheckX = sp.x;
        brain.lastCheckZ = sp.z;
        brain.velX = 0;
        brain.velZ = 0;
        brain.burstPause = 0;
        brain.isStoppingForShot = false;
        brain.stuckTimer = 0;
        brain.avoidTimer = 0;
        brain.utilityCooldown = 0;
        brain.plantingProgress = 0;
        brain.defusingProgress = 0;
        brain.lastDefuseSoundSec = -999;
        brain.decisionTimer = 0.25 + Math.random() * 0.45;
        brain.botRole = rolePool[idx % rolePool.length];
        brain.assignedSiteIdx = idx % siteCount;
        brain.laneBias = lanePool[idx % lanePool.length];
        brain.tacticalState =
          r.mode === 'deathmatch' ? BotTacticalState.DEATHMATCH_ROAM : BotTacticalState.BUY_PHASE;
      }
      if (r.mode === 'deathmatch') {
        p.primaryWeapon = p.primaryWeapon || 'vandal';
        p.weaponId = p.primaryWeapon;
        p.shield = 50;
      } else if (p.isBot) {
        const teamEco = p.team === 'attackers' ? atkEco : defEco;
        const buy = BotEconomyManager.decideBotPurchase(
          {
            agentId: p.agentId,
            botRole: brain?.botRole || 'entry',
            credits: p.credits,
            currentWeaponId: p.weaponId,
            currentShield: p.shield,
            survivedLastRound: Boolean(brain?.survivedLastRound) && !isPistolRound && !inOvertime,
            isPistolRound,
          },
          teamEco.policy,
          teamEco.minSaveTarget
        );
        p.weaponId = buy.weaponId;
        p.primaryWeapon =
          buy.weaponId !== 'classic' &&
          buy.weaponId !== 'shorty' &&
          buy.weaponId !== 'frenzy' &&
          buy.weaponId !== 'ghost' &&
          buy.weaponId !== 'sheriff'
            ? buy.weaponId
            : null;
        p.shield = buy.shield;
        p.credits = buy.remainingCredits;
        if (brain) brain.utility = buy.utility;
      } else {
        p.weaponId = p.primaryWeapon || p.secondaryWeapon || 'classic';
      }
    });

    if (r.mode === 'tactical') {
      r.spikeState = 'dropped';
      r.spikeCarrierId = null;
      r.spikePos = this.computeHostInitialAttackerSpikePos();
    }

    this.hostRoundAccoladeTracker.reset(
      Array.from(r.players.values())
        .filter((p) => p.role === 'player')
        .map((p) => ({ id: p.id, name: p.name, team: p.team }))
    );

    this.broadcastSnapshot();
  }

  private getHostAliveIdsByTeam(): Record<Team, string[]> {
    const attackers: string[] = [];
    const defenders: string[] = [];
    const r = this.hostState;
    if (!r) return { attackers, defenders };
    r.players.forEach((p) => {
      if (p.role !== 'player' || !p.alive) return;
      if (p.team === 'attackers') attackers.push(p.id);
      else defenders.push(p.id);
    });
    return { attackers, defenders };
  }

  private collectHostLoadoutEntries(): TeamLoadoutEntry[] {
    const r = this.hostState;
    if (!r) return [];
    const entries: TeamLoadoutEntry[] = [];
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const brain = r.botBrains.get(p.id);
      const utilCount = brain?.utility
        ? brain.utility.smoke + brain.utility.flash + brain.utility.recon + brain.utility.delay
        : 0;
      entries.push({
        id: p.id,
        team: p.team,
        loadoutValue: computeParticipantLoadoutValue({
          primaryWeapon: p.primaryWeapon,
          secondaryWeapon: p.secondaryWeapon,
          activeWeapon: p.weaponId,
          shield: p.shield,
          botUtilityCharges: p.isBot ? utilCount : 0,
        }),
      });
    });
    return entries;
  }

  private finishRound(winner: Team, reason: string): void {
    const r = this.hostState;
    if (!r || r.phase === 'roundEnd' || r.phase === 'matchEnd') return;
    if (winner === 'attackers') r.attackersScore += 1;
    else r.defendersScore += 1;

    const roundEvaluation = this.hostRoundAccoladeTracker.evaluate({
      winner,
      aliveIdsByTeam: this.getHostAliveIdsByTeam(),
      fallbackLoadouts: this.collectHostLoadoutEntries(),
    });

    // Economy payout & save bot survival state for next-round weapon carryover
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const br = r.botBrains.get(p.id);
      if (br) br.survivedLastRound = p.alive;
      if (r.customConfig.infiniteCredits && !p.isBot) {
        p.credits = 9000;
        return;
      }
      const won = p.team === winner;
      p.credits = Math.min(9000, p.credits + (won ? 3000 : 1900));
    });

    const reachedTarget =
      r.attackersScore >= r.maxRoundsToWin || r.defendersScore >= r.maxRoundsToWin;
    const scoreDiff = Math.abs(r.attackersScore - r.defendersScore);
    const matchDecided = r.customConfig.overtimeWinByTwo
      ? reachedTarget && scoreDiff >= 2
      : reachedTarget;

    if (matchDecided) {
      r.phase = 'matchEnd';
      r.phaseTimer = 0;
      r.roundBanner = {
        title: winner === 'attackers' ? 'ATTACKERS VICTORY' : 'DEFENDERS VICTORY',
        subtitle: `${r.attackersScore} - ${r.defendersScore} · ${reason}`,
        tone: winner,
        reason,
        roundEvaluation,
      };
    } else {
      r.phase = 'roundEnd';
      r.phaseTimer = 4.5;
      const otThreshold = Math.max(1, r.maxRoundsToWin - 1);
      const isOvertimeNext =
        r.customConfig.overtimeWinByTwo &&
        r.attackersScore >= otThreshold &&
        r.defendersScore >= otThreshold;
      const topAccolade = roundEvaluation.winningTeamAccolades[0];
      const nextRoundNotice = isOvertimeNext ? 'オーバータイム継続' : undefined;
      r.roundBanner = {
        title: topAccolade
          ? ROUND_OUTCOME_META[topAccolade].title
          : winner === 'attackers'
          ? 'ATTACKERS WON'
          : 'DEFENDERS WON',
        subtitle: nextRoundNotice ? `${reason} · ${nextRoundNotice}` : reason,
        tone: winner,
        reason,
        nextRoundNotice,
        roundEvaluation,
      };
    }
    this.broadcastSnapshot();
  }

  private checkTacticalRoundEnd(): void {
    const r = this.hostState;
    if (!r || r.mode !== 'tactical' || (r.phase !== 'combat' && r.phase !== 'planted')) return;
    let atkAlive = 0;
    let defAlive = 0;
    let atkTotal = 0;
    let defTotal = 0;
    r.players.forEach((p) => {
      if (p.role === 'player') {
        if (p.team === 'attackers') {
          atkTotal++;
          if (p.alive) atkAlive++;
        } else {
          defTotal++;
          if (p.alive) defAlive++;
        }
      }
    });
    // Allow solo practice / custom testing when one side intentionally has 0 players
    if (atkTotal === 0 || defTotal === 0) return;

    if (defAlive === 0) {
      this.finishRound('attackers', 'ディフェンダー全滅');
    } else if (atkAlive === 0 && r.spikeState !== 'planted') {
      this.finishRound('defenders', 'アタッカー全滅');
    }
  }

  private applyAuthoritativeDamage(
    attacker: NetPlayerState,
    victim: NetPlayerState,
    weaponId: WeaponId,
    zone: 'head' | 'body' | 'limb',
    dist: number,
    customDamage?: number
  ): void {
    const r = this.hostState;
    if (!r || !victim.alive) return;
    if (victim.invulnerable && r.customConfig.allowCheats) return;
    const isDm = r.mode === 'deathmatch';
    if (!isDm && attacker.team === victim.team && !r.customConfig.friendlyFire) return;

    const dmg =
      typeof customDamage === 'number' && customDamage > 0
        ? Math.max(1, Math.round(customDamage))
        : computeWeaponDamage(weaponId, zone, dist);
    const shieldAbsorb = Math.min(victim.shield, Math.round(dmg * 0.66));
    victim.shield = Math.max(0, victim.shield - shieldAbsorb);
    const hpDmg = Math.max(1, dmg - shieldAbsorb);
    victim.hp = Math.max(0, victim.hp - hpDmg);

    const headshot = zone === 'head';
    const killed = victim.hp <= 0;

    this.sendToClient(attacker.id, {
      type: 'combat:hitConfirm',
      targetId: victim.id,
      headshot,
      killed,
      dmg,
    });
    this.sendToClient(victim.id, {
      type: 'combat:damaged',
      attackerName: attacker.name,
      dmg,
      headshot,
    });

    if (killed) {
      victim.alive = false;
      victim.deaths += 1;
      attacker.kills += 1;
      if (!isDm) {
        this.hostRoundAccoladeTracker.recordKill({
          killerId: attacker.id,
          killerTeam: attacker.team,
          victimId: victim.id,
          victimTeam: victim.team,
          aliveIdsByTeam: this.getHostAliveIdsByTeam(),
        });
      }
      attacker.credits = r.customConfig.infiniteCredits && !attacker.isBot
        ? 9000
        : Math.min(9000, attacker.credits + 200);
      if (r.spikeCarrierId === victim.id && r.spikeState === 'carried') {
        r.spikeState = 'dropped';
        r.spikeCarrierId = null;
        r.spikePos = {
          x: victim.x,
          y: this.resolveHostSpikeGroundY(victim.x, victim.y, victim.z),
          z: victim.z,
        };
      }

      const kf: KillFeedEntry = {
        id: Date.now() * 100 + Math.floor(Math.random() * 100),
        killerName: attacker.name,
        killerTeam: attacker.team,
        victimName: victim.name,
        victimTeam: victim.team,
        weaponId,
        headshot,
        timestamp: Date.now(),
      };
      r.killFeed = [...r.killFeed.slice(-7), kf];

      if (isDm) {
        if (attacker.kills >= (r.customConfig.deathmatchTarget || 40)) {
          r.phase = 'matchEnd';
          r.roundBanner = {
            title: `${attacker.name} WINS`,
            subtitle: `DEATHMATCH ${attacker.kills} KILLS`,
            tone: attacker.team,
          };
        } else {
          const respawnTimer = setTimeout(() => {
            this.pendingTimers.delete(respawnTimer);
            if (!this.hostState || this.hostState.phase !== 'combat' || this.manualClose) return;
            const target = this.hostState.players.get(victim.id);
            if (!target) return;
            const occupied = Array.from(this.hostState.players.values())
              .filter((p) => p.id !== target.id && p.alive && p.role === 'player')
              .map((p) => ({ x: p.x, y: p.y, z: p.z }));
            const sp = this.pickSpawnForPlayer(
              target.team,
              Math.floor(Math.random() * 12),
              'deathmatch',
              occupied
            );
            target.alive = true;
            target.hp = 100;
            target.shield = 50;
            target.x = sp.x;
            target.y = sp.y;
            target.z = sp.z;
            target.yaw = sp.yaw;
            const brain = this.hostState.botBrains.get(target.id);
            if (brain) {
              brain.waypointId = null;
              brain.waypointX = sp.x;
              brain.waypointY = sp.y;
              brain.waypointZ = sp.z;
            }
            this.broadcastSnapshot();
          }, 2200);
          this.pendingTimers.add(respawnTimer);
        }
      } else {
        this.checkTacticalRoundEnd();
      }
      this.broadcastSnapshot();
    }
  }

  private handleHostMessage(senderId: string, msg: ClientToServerMessage): void {
    const r = this.hostState;
    if (!r) return;

    if (msg.type === 'room:join') {
      const existing = r.players.get(senderId);
      if (existing) {
        if (msg.partyId) existing.partyId = msg.partyId;
        if (msg.userId) existing.userId = msg.userId;
        if (msg.displayTag) existing.displayTag = msg.displayTag;
        const snap = this.buildSnapshot();
        this.sendToClient(senderId, { type: 'room:welcome', clientId: senderId, snapshot: snap });
        return;
      }

      // Deduplicate reconnecting human with same userId so ghost entries never consume player slots
      let reclaimedTeam: Team | null = null;
      let reclaimedSlot: number | undefined = undefined;
      if (msg.userId) {
        for (const [oldId, oldPlayer] of r.players.entries()) {
          if (oldId !== senderId && !oldPlayer.isBot && oldPlayer.userId === msg.userId) {
            if (oldPlayer.role === 'player') {
              reclaimedTeam = oldPlayer.team;
              reclaimedSlot = oldPlayer.slotIndex;
            }
            r.players.delete(oldId);
          }
        }
      }

      let role: ParticipantRole = msg.role || 'player';
      let team: Team = reclaimedTeam ?? this.chooseBalancedTeam(msg.team, msg.partyId);
      let slotIndex = this.findFreeSlot(role, team, senderId, reclaimedSlot);

      // For real player joins: ALWAYS evict an auto-fill bot before ever overflowing to opposite team or spectator!
      if (slotIndex < 0 && role === 'player') {
        slotIndex = this.evictBotForHuman(team);
      }
      if (slotIndex < 0 && role === 'player') {
        const otherTeam: Team = team === 'attackers' ? 'defenders' : 'attackers';
        let altSlot = this.findFreeSlot('player', otherTeam, senderId);
        if (altSlot < 0) {
          altSlot = this.evictBotForHuman(otherTeam);
        }
        if (altSlot >= 0) {
          team = otherTeam;
          slotIndex = altSlot;
        } else if (r.phase === 'lobby') {
          // Only overflow to spectator in a genuinely full (10-human) custom lobby
          const specSlot = this.findFreeSlot('spectator', team, senderId);
          if (specSlot >= 0) {
            role = 'spectator';
            slotIndex = specSlot;
          } else {
            this.sendToClient(senderId, {
              type: 'room:error',
              message: 'このカスタムルームはプレイヤー・観戦枠ともに満員です。',
            });
            return;
          }
        } else {
          this.sendToClient(senderId, {
            type: 'room:error',
            message: 'このマッチのプレイヤー枠が満員です。',
          });
          return;
        }
      } else if (slotIndex < 0 && role === 'spectator') {
        this.sendToClient(senderId, {
          type: 'room:error',
          message: '観戦スロット（最大2名）が満員です。',
        });
        return;
      }

      const occupied = Array.from(r.players.values())
        .filter((p) => p.role === 'player')
        .map((p) => ({ x: p.x, y: p.y, z: p.z }));
      const sp = this.pickSpawnForPlayer(team, Math.max(0, slotIndex), r.mode, occupied);

      const isLateMidRoundJoin =
        role === 'player' &&
        r.mode === 'tactical' &&
        (r.phase === 'combat' || r.phase === 'planted');

      const player: NetPlayerState = {
        id: senderId,
        userId: msg.userId,
        name: (msg.name || 'AGENT').trim().slice(0, 16) || 'AGENT',
        displayTag: msg.displayTag,
        role,
        team,
        slotIndex,
        ready: senderId === r.hostId,
        matchLoadReady: role !== 'player',
        invulnerable: false,
        agentId:
          role === 'player'
            ? this.pickUnusedAgent(team, msg.agentId, senderId)
            : msg.agentId,
        agentLocked: r.phase !== 'lobby' && r.phase !== 'agentSelect',
        isBot: false,
        partyId: msg.partyId,
        alive: role === 'player' && !isLateMidRoundJoin,
        hp: 100,
        maxHp: 100,
        shield: r.mode === 'deathmatch' ? 50 : 0,
        credits: r.customConfig.infiniteCredits ? 9000 : r.customConfig.startCredits || 800,
        kills: 0,
        deaths: 0,
        assists: 0,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: sp.yaw,
        pitch: 0,
        crouching: false,
        walkPhase: 0,
        weaponId: r.mode === 'deathmatch' ? 'vandal' : 'classic',
        primaryWeapon: r.mode === 'deathmatch' ? 'vandal' : null,
        secondaryWeapon: 'classic',
        blindTimer: 0,
        reconTimer: 0,
      };
      r.players.set(senderId, player);

      if (r.phase === 'agentSelect' && role === 'player') {
        // Give newly arrived matched players enough time to pick an agent
        r.phaseTimer = Math.max(r.phaseTimer, 20);
      }

      if (r.phase !== 'lobby') {
        this.syncBotsIfNeeded();
      }
      const snap = this.buildSnapshot();
      this.sendToClient(senderId, { type: 'room:welcome', clientId: senderId, snapshot: snap });
      this.broadcastAll({ type: 'room:snapshot', snapshot: snap }, senderId);
      return;
    }

    const sender = r.players.get(senderId);
    if (!sender) return;

    switch (msg.type) {
      case 'room:updateConfig': {
        if (senderId !== r.hostId || r.phase !== 'lobby') return;
        if (msg.mode) r.mode = msg.mode;
        if (msg.queueType) {
          r.queueType = msg.queueType;
          r.customConfig.queueType = msg.queueType;
        }
        if (typeof msg.isCompetitive === 'boolean') {
          r.isCompetitive = msg.isCompetitive;
          r.customConfig.isCompetitive = msg.isCompetitive;
        }
        if (typeof msg.fillBots === 'boolean') {
          r.fillBots = msg.fillBots;
          r.customConfig.autoBalance = msg.fillBots;
        }
        if (msg.visibility) {
          r.visibility = msg.visibility;
          r.customConfig.roomVisibility = msg.visibility;
        }
        const requestedMapPref: MapPreference | undefined =
          msg.mapPref ?? msg.customConfig?.mapPref;
        if (requestedMapPref) {
          r.mapPref = requestedMapPref;
          r.mapId =
            requestedMapPref !== 'random' && MAP_IDS.includes(requestedMapPref)
              ? requestedMapPref
              : pickMap('random', r.mapId);
          r.customConfig.mapPref = requestedMapPref;
        }
        if (msg.customConfig) {
          let nextCfg: CustomMatchConfig = { ...r.customConfig, ...msg.customConfig };
          if (msg.customConfig.modePreset) {
            const applied = applyModePresetToConfig(nextCfg, msg.customConfig.modePreset);
            r.mode = applied.mode;
            nextCfg = {
              ...applied.config,
              ...msg.customConfig,
              maxRoundsToWin:
                msg.customConfig.maxRoundsToWin ?? applied.config.maxRoundsToWin,
            };
          }
          if (typeof msg.customConfig.autoBalance === 'boolean') {
            r.fillBots = msg.customConfig.autoBalance;
          }
          if (msg.customConfig.roomVisibility) {
            r.visibility = msg.customConfig.roomVisibility;
          }
          if (requestedMapPref) {
            nextCfg.mapPref = requestedMapPref;
          }
          r.customConfig = nextCfg;
          r.maxRoundsToWin = nextCfg.maxRoundsToWin || (r.mode === 'deathmatch' ? 1 : 5);
        }
        this.broadcastSnapshot();
        break;
      }

      case 'room:switchRole': {
        if (r.phase !== 'lobby') return;
        const targetSlot = this.findFreeSlot(msg.role, msg.team, sender.id, msg.slotIndex);
        if (targetSlot < 0) {
          this.sendToClient(sender.id, {
            type: 'room:error',
            message:
              msg.role === 'spectator'
                ? '観戦スロット（最大2名）が満員です。'
                : '移動先チームのスロットが満員です。',
          });
          return;
        }
        sender.role = msg.role;
        sender.team = msg.team;
        sender.slotIndex = targetSlot;
        sender.ready = sender.id === r.hostId ? sender.ready : false;
        sender.agentId =
          msg.role === 'player'
            ? this.pickUnusedAgent(msg.team, msg.agentId, sender.id)
            : msg.agentId;
        this.broadcastSnapshot();
        break;
      }

      case 'room:toggleReady': {
        if (r.phase !== 'lobby') return;
        sender.ready = typeof msg.ready === 'boolean' ? msg.ready : !sender.ready;
        this.broadcastSnapshot();
        break;
      }

      case 'room:addBot': {
        if (senderId !== r.hostId || r.phase !== 'lobby') return;
        const slot = this.findFreeSlot('player', msg.team, undefined, msg.slotIndex);
        if (slot < 0) {
          this.sendToClient(sender.id, {
            type: 'room:error',
            message: 'そのチームのスロットはすでに満員です。',
          });
          return;
        }
        const botId = `bot_manual_${msg.team}_${this.manualBotSeq++}`;
        const bot = this.createBotPlayer(botId, msg.team, slot, this.manualBotSeq);
        r.players.set(botId, bot);
        this.broadcastSnapshot();
        break;
      }

      case 'room:removeBot': {
        if (senderId !== r.hostId || r.phase !== 'lobby') return;
        const target = r.players.get(msg.botId);
        if (!target || !target.isBot) return;
        r.players.delete(msg.botId);
        r.botBrains.delete(msg.botId);
        this.broadcastSnapshot();
        break;
      }

      case 'room:kickPlayer': {
        if (senderId !== r.hostId) return;
        if (msg.targetId === r.hostId) return;
        const target = r.players.get(msg.targetId);
        if (!target) return;
        if (!target.isBot) {
          this.sendToClient(target.id, {
            type: 'room:kicked',
            reason: 'ホストによってカスタムルームからキックされました。',
          });
        }
        r.players.delete(msg.targetId);
        r.botBrains.delete(msg.targetId);
        this.broadcastSnapshot();
        break;
      }

      case 'room:transferHost': {
        if (senderId !== r.hostId) return;
        if (msg.targetId === r.hostId) return;
        const target = r.players.get(msg.targetId);
        if (!target || target.isBot) {
          this.sendToClient(sender.id, {
            type: 'room:error',
            message: 'ホスト権限は接続中のプレイヤーにのみ譲渡できます。',
          });
          return;
        }
        r.hostId = target.id;
        target.ready = true;
        const serialized = this.serializeHostState();
        // Hand off authoritative simulation to the new host over Supabase Broadcast
        this.sendBroadcast('host:handoff', { to: target.id, state: serialized });
        if (this.hostTickInterval !== null) {
          clearInterval(this.hostTickInterval);
          this.hostTickInterval = null;
        }
        this.isHost = false;
        this.hostState = null;
        this.guestWelcomed = true;
        if (this.channel && this.channelSubscribed && this.joinOpts) {
          void this.channel.track({
            clientId: this.myClientId,
            userId: this.joinOpts.userId,
            name: this.joinOpts.name,
            isHost: false,
          } satisfies RoomPresencePayload);
        }
        this.dispatchServerMsg({
          type: 'room:snapshot',
          snapshot: {
            roomId: serialized.roomId,
            hostId: serialized.hostId,
            mapId: serialized.mapId,
            mapPref: serialized.mapPref,
            mode: serialized.mode,
            fillBots: serialized.fillBots,
            visibility: serialized.visibility,
            phase: serialized.phase,
            roundNumber: serialized.roundNumber,
            maxRoundsToWin: serialized.maxRoundsToWin,
            attackersScore: serialized.attackersScore,
            defendersScore: serialized.defendersScore,
            phaseTimer: Math.max(0, serialized.phaseTimer),
            spikeState: serialized.spikeState,
            spikePos: serialized.spikePos,
            spikeSite: serialized.spikeSite,
            spikeFuseRemaining: Math.max(0, serialized.spikeFuseRemaining),
            spikeHalfDefused: serialized.spikeHalfDefused,
            spikeCarrierId: serialized.spikeCarrierId,
            roundBanner: serialized.roundBanner,
            players: serialized.players,
            killFeed: serialized.killFeed.slice(-6),
            customConfig: serialized.customConfig,
          },
        });
        break;
      }

      case 'room:startMatch': {
        if (senderId !== r.hostId) return;
        this.startMatchInHostRoom();
        break;
      }

      case 'room:cheat': {
        if (!r.customConfig.allowCheats) {
          this.sendToClient(sender.id, {
            type: 'room:error',
            message: 'このマッチではチートが許可されていません（ロビー設定でチート許可をONにしてください）。',
          });
          return;
        }
        switch (msg.action) {
          case 'endRound': {
            if (r.phase === 'buy' || r.phase === 'combat' || r.phase === 'planted') {
              const winTeam = msg.winnerTeam || sender.team;
              this.finishRound(winTeam, 'チート: ラウンド強制終了');
            }
            break;
          }
          case 'toggleInvulnerable': {
            const nextVal = typeof msg.value === 'boolean' ? msg.value : !sender.invulnerable;
            sender.invulnerable = nextVal;
            if (sender.id === r.hostId) {
              r.customConfig.invulnerable = nextVal;
            }
            this.broadcastSnapshot();
            break;
          }
          case 'toggleInfiniteAmmo': {
            r.customConfig.infiniteAmmo =
              typeof msg.value === 'boolean' ? msg.value : !r.customConfig.infiniteAmmo;
            this.broadcastSnapshot();
            break;
          }
          case 'toggleInfiniteCredits': {
            const nextVal =
              typeof msg.value === 'boolean' ? msg.value : !r.customConfig.infiniteCredits;
            r.customConfig.infiniteCredits = nextVal;
            if (nextVal) {
              r.players.forEach((p) => {
                if (!p.isBot && p.role === 'player') p.credits = 9000;
              });
            }
            this.broadcastSnapshot();
            break;
          }
          case 'toggleInfiniteAbilities': {
            r.customConfig.infiniteAbilities =
              typeof msg.value === 'boolean' ? msg.value : !r.customConfig.infiniteAbilities;
            this.broadcastSnapshot();
            break;
          }
          case 'skipBuy': {
            if (r.phase === 'buy') {
              r.phase = 'combat';
              r.phaseTimer = r.customConfig.roundTimeSec || 95;
              r.roundBanner = null;
              this.broadcastSnapshot();
            }
            break;
          }
          case 'respawn': {
            if (sender.role === 'player' && (r.phase === 'buy' || r.phase === 'combat')) {
              const sp = this.pickSpawnForPlayer(sender.team, sender.slotIndex || 0, r.mode);
              sender.alive = true;
              sender.hp = 100;
              sender.shield = 50;
              sender.x = sp.x;
              sender.y = sp.y;
              sender.z = sp.z;
              sender.yaw = sp.yaw;
              this.broadcastSnapshot();
            }
            break;
          }
        }
        break;
      }

      case 'room:selectAgent': {
        if (r.phase !== 'agentSelect') return;
        if (sender.role !== 'player' || sender.agentLocked) return;
        let takenByTeammate = false;
        r.players.forEach((other) => {
          if (
            other.id !== sender.id &&
            other.role === 'player' &&
            other.team === sender.team &&
            (!other.isBot || other.agentLocked) &&
            other.agentId === msg.agentId
          ) {
            takenByTeammate = true;
          }
        });
        if (takenByTeammate) {
          this.sendToClient(sender.id, {
            type: 'room:error',
            message: 'そのエージェントはすでに味方が選択・ロックしています',
          });
          this.broadcastSnapshot();
          return;
        }
        sender.agentId = msg.agentId;
        sender.agentLocked = msg.lock;
        const humans = Array.from(r.players.values()).filter(
          (p) => !p.isBot && p.role === 'player'
        );
        const waitingForMatchedGuests =
          r.expectedHumanCount > humans.length &&
          nowMs() - r.agentSelectStartedAtMs < 10_000;
        if (!waitingForMatchedGuests && humans.length > 0 && humans.every((h) => h.agentLocked)) {
          this.randomizeAndLockBots();
          this.startNextRoundInHostRoom();
        } else {
          this.broadcastSnapshot();
        }
        break;
      }

      case 'room:skipBuy': {
        if (r.phase === 'buy' && !r.loadingHold) {
          r.phase = 'combat';
          r.phaseTimer = r.customConfig.roundTimeSec || 95;
          r.roundBanner = null;
          this.broadcastSnapshot();
        }
        break;
      }

      case 'room:loadingReady': {
        sender.matchLoadReady = msg.ready !== false;
        if (r.loadingHold) {
          const humans = Array.from(r.players.values()).filter(
            (p) => !p.isBot && p.role === 'player'
          );
          const allHumansReady =
            humans.length === 0 || humans.every((h) => Boolean(h.matchLoadReady));
          if (allHumansReady && r.loadingHoldElapsedSec >= 10) {
            r.loadingHold = false;
            this.broadcastSnapshot();
          }
        }
        break;
      }

      case 'player:move': {
        // Host-authoritative coordinate & state validation (rejects NaN, Infinite, or out-of-bounds packets)
        if (
          !Number.isFinite(msg.x) ||
          !Number.isFinite(msg.y) ||
          !Number.isFinite(msg.z) ||
          !Number.isFinite(msg.yaw) ||
          !Number.isFinite(msg.pitch)
        ) {
          return;
        }
        const clampedX = Math.max(-85, Math.min(85, msg.x));
        const clampedY = Math.max(-25, Math.min(35, msg.y));
        const clampedZ = Math.max(-85, Math.min(85, msg.z));
        sender.x = clampedX;
        sender.y = clampedY;
        sender.z = clampedZ;
        sender.yaw = msg.yaw;
        sender.pitch = Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, msg.pitch));
        sender.crouching = Boolean(msg.crouching);
        sender.walkPhase = Number.isFinite(msg.walkPhase) ? msg.walkPhase : sender.walkPhase;
        if (WEAPONS[msg.weaponId]) {
          sender.weaponId = msg.weaponId;
        }
        if (r.spikeCarrierId === sender.id && r.spikeState === 'carried') {
          r.spikePos = { x: clampedX, y: clampedY, z: clampedZ };
        }
        break;
      }

      case 'player:shoot': {
        if (!sender.alive) return;
        const wCfg = WEAPONS[msg.weaponId];
        if (!wCfg) return;
        if (
          !msg.origin ||
          !msg.endPoint ||
          !Number.isFinite(msg.origin.x) ||
          !Number.isFinite(msg.origin.y) ||
          !Number.isFinite(msg.origin.z) ||
          !Number.isFinite(msg.endPoint.x) ||
          !Number.isFinite(msg.endPoint.y) ||
          !Number.isFinite(msg.endPoint.z)
        ) {
          return;
        }
        // Host fire-rate cooldown validation (rejects impossible rapid-fire packets)
        const nowShotMs = nowMs();
        const rps = Math.max(0.5, (wCfg.rpm || 600) / 60);
        const minIntervalMs = Math.max(35, (1000 / rps) * 0.55);
        const prevShotMs = this.lastPlayerShotAtMs.get(sender.id) ?? 0;
        if (nowShotMs - prevShotMs < minIntervalMs) {
          return;
        }
        this.lastPlayerShotAtMs.set(sender.id, nowShotMs);

        this.broadcastAll(
          {
            type: 'combat:tracer',
            shooterId: sender.id,
            weaponId: msg.weaponId,
            origin: msg.origin,
            endPoint: msg.endPoint,
            hitTargetId: msg.hitTargetId,
            headshot: msg.hitZone === 'head',
          },
          sender.id
        );
        if (msg.hitTargetId) {
          const victim = r.players.get(msg.hitTargetId);
          if (victim && victim.alive) {
            const safeDist =
              typeof msg.distance === 'number' && Number.isFinite(msg.distance) && msg.distance >= 0
                ? msg.distance
                : Math.hypot(victim.x - sender.x, victim.z - sender.z);
            // Ignore client customDamage unless cheats are explicitly enabled in custom room config
            const verifiedCustomDmg = r.customConfig.allowCheats ? msg.customDamage : undefined;
            this.applyAuthoritativeDamage(
              sender,
              victim,
              msg.weaponId,
              msg.hitZone || 'body',
              safeDist,
              verifiedCustomDmg
            );
          }
        }
        break;
      }

      case 'player:reload': {
        if (!sender.alive) return;
        this.broadcastAll(
          {
            type: 'combat:reload',
            playerId: sender.id,
            weaponId: msg.weaponId,
            pos: { x: sender.x, y: sender.y + 1.3, z: sender.z },
          },
          sender.id
        );
        break;
      }

      case 'player:buy': {
        if (r.phase !== 'buy' && !r.customConfig.unrestrictedBuy && r.mode !== 'deathmatch') return;
        const freeCredits = Boolean(r.customConfig.infiniteCredits && r.customConfig.allowCheats);
        if (msg.kind === 'shield') {
          const cost = freeCredits ? 0 : msg.itemId === 'heavy' ? 1000 : 400;
          const targetShield = msg.itemId === 'heavy' ? 50 : 25;
          if (sender.credits >= cost && sender.shield < targetShield) {
            sender.credits -= cost;
            sender.shield = targetShield;
            this.broadcastSnapshot();
          }
        } else if (msg.kind === 'weapon') {
          const w = WEAPONS[msg.itemId as WeaponId];
          if (!w) return;
          const cost = r.mode === 'deathmatch' || freeCredits ? 0 : w.cost;
          if (sender.credits < cost) return;
          sender.credits -= cost;
          if (w.slot === 1) sender.primaryWeapon = w.id;
          else if (w.slot === 2) sender.secondaryWeapon = w.id;
          sender.weaponId = w.id;
          this.broadcastSnapshot();
        }
        break;
      }

      case 'player:ability': {
        this.broadcastAll(
          {
            type: 'ability:fx',
            casterId: sender.id,
            casterTeam: sender.team,
            casterName: sender.name,
            abilityId: msg.abilityId,
            pos: msg.pos,
            dir: msg.dir,
            yaw: msg.yaw,
          },
          sender.id
        );
        break;
      }

      case 'spike:action': {
        if (r.mode !== 'tactical') return;
        const canDropOrPickup = r.phase === 'buy' || r.phase === 'combat';
        const canPlantOrDefuse = r.phase === 'combat' || r.phase === 'planted';
        if (
          msg.action === 'plant_complete' &&
          r.phase === 'combat' &&
          sender.team === 'attackers' &&
          r.spikeState !== 'planted'
        ) {
          r.spikeState = 'planted';
          r.spikeCarrierId = null;
          const plantY = this.resolveHostSpikeGroundY(
            msg.pos.x,
            msg.pos.y || sender.y,
            msg.pos.z
          );
          r.spikePos = { x: msg.pos.x, y: plantY, z: msg.pos.z };
          r.spikeSite = msg.site || 'A';
          r.phase = 'planted';
          r.spikeFuseRemaining = 45;
          r.spikeHalfDefused = false;
          r.players.forEach((p) => {
            if (p.role === 'player' && p.team === 'attackers') {
              p.credits = Math.min(9000, p.credits + 300);
            }
          });
          r.roundBanner = {
            title: 'SPIKE PLANTED',
            subtitle: `SITE ${r.spikeSite} にスパイク設置完了`,
            tone: 'attackers',
          };
          this.broadcastSnapshot();
        } else if (
          msg.action === 'defuse_half' &&
          canPlantOrDefuse &&
          sender.team === 'defenders' &&
          r.spikeState === 'planted'
        ) {
          r.spikeHalfDefused = true;
          this.broadcastSnapshot();
        } else if (
          msg.action === 'defuse_complete' &&
          canPlantOrDefuse &&
          sender.team === 'defenders' &&
          r.spikeState === 'planted'
        ) {
          r.spikeState = 'defused';
          this.finishRound('defenders', 'スパイク解除成功');
        } else if (
          msg.action === 'pickup' &&
          canDropOrPickup &&
          !sender.isBot &&
          sender.team === 'attackers' &&
          r.spikeState === 'dropped'
        ) {
          r.spikeState = 'carried';
          r.spikeCarrierId = sender.id;
          this.broadcastSnapshot();
        } else if (
          msg.action === 'drop' &&
          canDropOrPickup &&
          sender.team === 'attackers' &&
          r.spikeState === 'carried' &&
          r.spikeCarrierId === sender.id
        ) {
          r.spikeState = 'dropped';
          r.spikeCarrierId = null;
          const dropX = Number.isFinite(msg.pos.x) ? msg.pos.x : sender.x;
          const dropZ = Number.isFinite(msg.pos.z) ? msg.pos.z : sender.z;
          const dropY = this.resolveHostSpikeGroundY(dropX, msg.pos.y || sender.y, dropZ);
          r.spikePos = { x: dropX, y: dropY, z: dropZ };
          this.broadcastSnapshot();
        }
        break;
      }

      case 'chat:send': {
        const chatMsg: ChatMessage = {
          id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderName: sender.name,
          senderRole: sender.role,
          senderTeam: sender.team,
          channel: msg.channel || 'all',
          text: msg.text.trim().slice(0, 140),
          timestamp: Date.now(),
        };
        if (chatMsg.channel === 'team') {
          r.players.forEach((p) => {
            if (!p.isBot && p.team === sender.team) {
              this.sendToClient(p.id, { type: 'chat:message', message: chatMsg });
            }
          });
        } else {
          this.broadcastAll({ type: 'chat:message', message: chatMsg });
        }
        break;
      }

      case 'ping:create': {
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y) || !Number.isFinite(msg.z)) return;
        const ping: TacticalPing = {
          id: `ping_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: msg.pingType,
          x: Math.max(-90, Math.min(90, msg.x)),
          y: Math.max(-30, Math.min(40, msg.y)),
          z: Math.max(-90, Math.min(90, msg.z)),
          team: sender.team,
          senderId: sender.id,
          senderName: sender.name,
          createdAt: Date.now(),
          expiresAt: Date.now() + 8000,
        };
        r.pings = [...r.pings.filter((p) => p.expiresAt > Date.now()).slice(-11), ping];
        this.broadcastAll({ type: 'ping:sync', pings: r.pings });
        break;
      }

      case 'ping:clear': {
        r.pings = r.pings.filter((p) => p.senderId !== senderId);
        this.broadcastAll({ type: 'ping:sync', pings: r.pings });
        break;
      }
    }
  }

  private stepHostSimulation(): void {
    const r = this.hostState;
    if (!r) return;
    const now = nowMs();
    const dt = Math.min(0.12, Math.max(0.01, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;

    if (r.phase === 'lobby' || r.phase === 'matchEnd') {
      // Lobby & MatchEnd are strictly event-driven to keep Supabase Realtime bandwidth ultra-clean
      return;
    }

    if (r.phase === 'agentSelect') {
      r.phaseTimer -= dt;
      const humans = Array.from(r.players.values()).filter(
        (p) => !p.isBot && p.role === 'player'
      );
      const graceExpired = now - r.agentSelectStartedAtMs >= 10_000;
      const allExpectedLocked =
        humans.length > 0 &&
        humans.every((h) => h.agentLocked) &&
        (humans.length >= r.expectedHumanCount || graceExpired);
      if (r.phaseTimer <= 0 || allExpectedLocked) {
        this.randomizeAndLockBots();
        this.startNextRoundInHostRoom();
        return;
      }
      if (now - this.lastPeriodicBroadcastMs >= 1000) {
        this.broadcastSnapshot();
      }
      return;
    }

    if (r.loadingHold) {
      r.loadingHoldElapsedSec += dt;
      const humans = Array.from(r.players.values()).filter(
        (p) => !p.isBot && p.role === 'player'
      );
      const allHumansReady =
        humans.length === 0 || humans.every((h) => Boolean(h.matchLoadReady));
      if ((allHumansReady && r.loadingHoldElapsedSec >= 10) || r.loadingHoldElapsedSec >= 90) {
        r.loadingHold = false;
        this.broadcastSnapshot();
      } else if (now - this.lastPeriodicBroadcastMs >= 1000) {
        this.broadcastSnapshot();
      }
      return;
    }

    if (r.killFeed.length > 0) {
      r.killFeed = r.killFeed.filter((k) => now - k.timestamp < 4500);
    }

    if (r.phase === 'buy') {
      r.phaseTimer -= dt;
      if (r.phaseTimer <= 0) {
        r.phase = 'combat';
        this.hostRoundAccoladeTracker.snapshotLoadouts(this.collectHostLoadoutEntries());
        r.phaseTimer = r.customConfig.roundTimeSec || 95;
        r.roundBanner = null;
        this.broadcastSnapshot();
        return;
      }
    } else if (r.phase === 'combat' || r.phase === 'planted') {
      if (r.mode === 'tactical') {
        if (r.spikeState === 'planted') {
          r.spikeFuseRemaining -= dt;
          if (r.spikeFuseRemaining <= 0) {
            r.spikeState = 'detonated';
            const blastRadius = 24;
            r.players.forEach((p) => {
              if (p.role !== 'player' || !p.alive) return;
              const dist = Math.hypot(p.x - r.spikePos.x, p.z - r.spikePos.z);
              if (dist <= blastRadius) {
                p.alive = false;
                p.hp = 0;
                p.shield = 0;
                p.deaths += 1;
                this.hostRoundAccoladeTracker.recordNonPlayerDeath({
                  victimTeam: p.team,
                  aliveIdsByTeam: this.getHostAliveIdsByTeam(),
                });
                const kf: KillFeedEntry = {
                  id: now * 100 + Math.floor(Math.random() * 100),
                  killerName: 'SPIKE',
                  killerTeam: 'attackers',
                  victimName: p.name,
                  victimTeam: p.team,
                  weaponId: 'spike',
                  headshot: false,
                  timestamp: now,
                };
                r.killFeed = [...r.killFeed.slice(-7), kf];
                if (!p.isBot) {
                  this.sendToClient(p.id, {
                    type: 'combat:damaged',
                    attackerName: 'SPIKE',
                    dmg: 999,
                    headshot: false,
                  });
                }
              }
            });
            this.finishRound('attackers', 'スパイク起爆');
            return;
          }
        } else {
          r.phaseTimer -= dt;
          if (r.phaseTimer <= 0) {
            this.finishRound('defenders', 'タイムアップ');
            return;
          }
        }
      } else {
        r.phaseTimer -= dt;
        if (r.phaseTimer <= 0) {
          const top = Array.from(r.players.values()).sort((a, b) => b.kills - a.kills)[0];
          r.phase = 'matchEnd';
          r.roundBanner = {
            title: `${top?.name || 'MATCH'} COMPLETE`,
            subtitle: `TOP: ${top?.kills || 0} KILLS`,
            tone: top?.team || 'neutral',
          };
          this.broadcastSnapshot();
          return;
        }
      }

      this.stepHostBots(dt);
    } else if (r.phase === 'roundEnd') {
      r.phaseTimer -= dt;
      if (r.phaseTimer <= 0) {
        this.startNextRoundInHostRoom();
        return;
      }
      if (now - this.lastPeriodicBroadcastMs >= 1000) {
        this.broadcastSnapshot();
      }
      return;
    }

    // 10Hz periodic snapshot during Buy/Combat (stays well under Supabase Realtime rate limits)
    if (now - this.lastPeriodicBroadcastMs >= 100) {
      this.broadcastSnapshot();
    }
  }

  private stepHostBots(dt: number): void {
    const r = this.hostState;
    if (!r) return;
    const map = MAPS_DATA[r.mapId] || MAPS_DATA.ascent;
    const adapter = this.getActiveAdapter();
    const waypoints =
      adapter && adapter.waypoints.length > 0
        ? adapter.waypoints
        : map.waypoints.map((w) => ({
            id: w.id,
            x: w.x,
            y: 0,
            z: w.z,
            neighbors: w.neighbors || [],
          }));
    const allPlayers = Array.from(r.players.values()).filter((p) => p.role === 'player' && p.alive);
    const botDiff = r.customConfig.botDifficulty || 'normal';
    const diffAccHuman =
      botDiff === 'radiant'
        ? 0.28
        : botDiff === 'hard'
        ? 0.2
        : botDiff === 'easy'
        ? 0.08
        : 0.13;
    const diffAccBot =
      botDiff === 'radiant'
        ? 0.38
        : botDiff === 'hard'
        ? 0.3
        : botDiff === 'easy'
        ? 0.18
        : 0.24;
    const lerpYaw = (cur: number, target: number, alpha: number) => {
      let diff = target - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * Math.min(1, alpha);
    };

    const hasLos = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number
    ): boolean => {
      if (adapter) return adapter.hasLineOfSight(ax, ay, az, bx, by, bz);
      return hasFallbackObstacleLos(r.mapId, ax, ay, az, bx, by, bz);
    };

    const moveBotSafe = (
      bot: NetPlayerState,
      dx: number,
      dz: number
    ): { hitWall: boolean; movedDist: number } => {
      const prevX = bot.x;
      const prevY = bot.y;
      const prevZ = bot.z;
      const res = adapter
        ? adapter.moveAndSlideBot(bot.x, bot.y, bot.z, dx, dz, 0.38)
        : resolveFallbackObstacleSlide(r.mapId, bot.x, bot.y, bot.z, dx, dz, 0.42);
      if (!res.grounded) {
        bot.x = prevX;
        bot.y = prevY;
        bot.z = prevZ;
        return { hitWall: true, movedDist: 0 };
      }
      bot.x = res.x;
      bot.y = res.y;
      bot.z = res.z;
      return { hitWall: res.hitWall, movedDist: Math.hypot(bot.x - prevX, bot.z - prevZ) };
    };

    const nowSec = nowMs() * 0.001;
    this.hostSoundSystem.prune(nowSec);
    const sites = adapter && adapter.sites.length > 0 ? adapter.sites : map.sites;

    let midX = 0;
    let midZ = 0;
    if (waypoints.length > 0) {
      for (const w of waypoints) {
        midX += w.x;
        midZ += w.z;
      }
      midX /= waypoints.length;
      midZ /= waypoints.length;
    }
    const mapMid: Vec3Like = { x: midX, y: 0, z: midZ };

    const hasNavClearance = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number
    ): boolean => {
      const dx = bx - ax;
      const dz = bz - az;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.75) return true;
      if (adapter) {
        const checkDist = Math.min(dist - 0.3, 22);
        const clearCenter = adapter.probeClearDistance(ax, ay, az, dx / dist, dz / dist, checkDist);
        if (clearCenter < checkDist - 0.25) return false;
        const perpX = (-dz / dist) * 0.28;
        const perpZ = (dx / dist) * 0.28;
        const clearLeft = adapter.probeClearDistance(
          ax + perpX,
          ay,
          az + perpZ,
          dx / dist,
          dz / dist,
          checkDist
        );
        const clearRight = adapter.probeClearDistance(
          ax - perpX,
          ay,
          az - perpZ,
          dx / dist,
          dz / dist,
          checkDist
        );
        return clearLeft >= checkDist - 0.35 && clearRight >= checkDist - 0.35;
      }
      return (
        hasFallbackObstacleLos(r.mapId, ax, ay + 0.65, az, bx, by + 0.65, bz) &&
        hasFallbackObstacleLos(r.mapId, ax, ay + 1.35, az, bx, by + 1.35, bz)
      );
    };

    const pickNextWaypoint = (
      bot: NetPlayerState,
      brain: HostBotBrain,
      tacGoal: Vec3Like | null
    ): boolean => {
      if (waypoints.length === 0) return true;
      const siteTarget = sites.length > 0 ? sites[brain.assignedSiteIdx % sites.length] : null;
      const targetObj: Vec3Like =
        tacGoal ??
        (r.phase === 'planted'
          ? { x: r.spikePos.x, y: r.spikePos.y, z: r.spikePos.z }
          : siteTarget
          ? {
              x: siteTarget.x,
              y: 'y' in siteTarget && typeof siteTarget.y === 'number' ? siteTarget.y : bot.y,
              z: siteTarget.z,
            }
          : { x: 0, y: 0, z: 0 });

      const routeRes = findNextWaypointOnPath(
        { x: bot.x, y: bot.y, z: bot.z },
        targetObj,
        waypoints,
        (ax, ay, az, bx, by, bz) => hasNavClearance(ax, ay, az, bx, by, bz)
      );
      if (routeRes.waypoint) {
        if (routeRes.waypoint.id !== brain.waypointId) {
          brain.lastWaypointId = brain.waypointId;
        }
        brain.waypointId = routeRes.waypoint.id;
        brain.waypointX = routeRes.waypoint.x;
        brain.waypointY = routeRes.waypoint.y;
        brain.waypointZ = routeRes.waypoint.z;
        return routeRes.reachedFinalWaypoint;
      }
      return true;
    };

    const allTeamPlayers = Array.from(r.players.values()).filter((p) => p.role === 'player');
    const buildTeamView = (team: Team): BotEntityView[] =>
      allTeamPlayers
        .filter((p) => p.team === team)
        .map((p) => {
          const br = r.botBrains.get(p.id);
          return {
            id: p.id,
            team: p.team,
            agentId: p.agentId,
            alive: p.alive,
            isBot: p.isBot,
            hp: p.hp,
            pos: { x: p.x, y: p.y, z: p.z },
            botRole: br?.botRole || 'entry',
            assignedSiteIdx: br?.assignedSiteIdx || 0,
            laneBias: br?.laneBias || 0,
            utility: br?.utility || { smoke: 0, flash: 0, recon: 0, delay: 0 },
            utilityCooldown: br?.utilityCooldown ?? 99,
            defusingProgress: br?.defusingProgress || 0,
            plantingProgress: br?.plantingProgress || 0,
          };
        });

    const atkViews = buildTeamView('attackers');
    const defViews = buildTeamView('defenders');
    const attackersHaveHuman = atkViews.some((v) => v.isBot === false);

    for (const bot of allPlayers) {
      if (!bot.isBot) continue;
      const brain = r.botBrains.get(bot.id);
      if (!brain) continue;

      brain.decisionTimer -= dt;
      brain.fireCooldown -= dt;
      if (brain.utilityCooldown > 0) brain.utilityCooldown = Math.max(0, brain.utilityCooldown - dt);

      // Collect visible enemies
      const visibleEnemies: Array<{ id: string; pos: Vec3Like; isSpikeCarrier: boolean }> = [];
      let nearest: NetPlayerState | null = null;
      let bestDist = 30;
      for (const other of allPlayers) {
        if (other.id === bot.id) continue;
        if (r.mode !== 'deathmatch' && other.team === bot.team) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < 30 && hasLos(bot.x, bot.y + 1.45, bot.z, other.x, other.y + 1.35, other.z)) {
          visibleEnemies.push({
            id: other.id,
            pos: { x: other.x, y: other.y, z: other.z },
            isSpikeCarrier: r.spikeCarrierId === other.id && r.spikeState === 'carried',
          });
          if (d < bestDist) {
            bestDist = d;
            nearest = other;
          }
        }
      }

      const heardSounds = this.hostSoundSystem.queryAudibleForBot(
        { x: bot.x, y: bot.y, z: bot.z },
        bot.team,
        nowSec
      );
      const alliesView = bot.team === 'attackers' ? atkViews : defViews;
      const selfView = alliesView.find((v) => v.id === bot.id)!;
      // Identify alive human teammate for independent wingman follow & co-op combat
      let allyHumanLeader: BotWorldContext['allyHumanLeader'] = null;
      let allySpottedEnemies: BotWorldContext['allySpottedEnemies'] = undefined;
      if (r.mode === 'tactical') {
        const humanAlly = allPlayers
          .filter((p) => !p.isBot && p.alive && p.team === bot.team)
          .sort(
            (a, b) =>
              Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z)
          )[0];
        if (humanAlly) {
          const spotted: Array<{ id: string; pos: Vec3Like }> = [];
          let combatTargetPos: Vec3Like | null = null;
          let closestToLeader = 26.0;
          for (const enemy of allPlayers) {
            if (!enemy.alive || enemy.team === bot.team) continue;
            const dLeader = Math.hypot(enemy.x - humanAlly.x, enemy.z - humanAlly.z);
            if (
              dLeader < 28 &&
              hasLos(humanAlly.x, humanAlly.y + 1.45, humanAlly.z, enemy.x, enemy.y + 1.35, enemy.z)
            ) {
              const ep = { x: enemy.x, y: enemy.y, z: enemy.z };
              spotted.push({ id: enemy.id, pos: ep });
              if (dLeader < closestToLeader) {
                closestToLeader = dLeader;
                combatTargetPos = ep;
              }
            }
          }
          allyHumanLeader = {
            id: humanAlly.id,
            pos: { x: humanAlly.x, y: humanAlly.y, z: humanAlly.z },
            yaw: humanAlly.yaw,
            alive: true,
            combatTargetPos,
            inCombat: Boolean(combatTargetPos),
          };
          if (spotted.length > 0) {
            allySpottedEnemies = spotted;
          }
        }
      }

      const worldCtx: BotWorldContext = {
        mode: r.mode,
        phase: r.phase === 'lobby' ? 'buy' : r.phase,
        nowSec,
        roundNumber: r.roundNumber,
        mapId: r.mapId,
        sites,
        waypoints,
        mapMid,
        spikeState: r.spikeState,
        spikeCarrierId: r.spikeCarrierId,
        spikePos: { ...r.spikePos },
        spikeSite: r.spikeSite,
        spikeFuseRemaining: r.spikeFuseRemaining,
        spikeHalfDefused: r.spikeHalfDefused,
        allies: alliesView,
        visibleEnemies,
        aliveEnemyCount:
          bot.team === 'attackers'
            ? defViews.filter((v) => v.alive).length
            : atkViews.filter((v) => v.alive).length,
        heardEnemySounds: heardSounds,
        allyHumanLeader,
        allySpottedEnemies,
      };

      const decision = BotTacticalDecisionEngine.decide(
        selfView,
        worldCtx,
        this.hostBlackboards[bot.team],
        this.hostSoundSystem
      );
      brain.tacticalState = decision.state;

      // Broadcast tactical utility FX over Realtime when triggered by the state machine
      if (decision.wantUtility && brain.utility[decision.wantUtility] > 0 && brain.utilityCooldown <= 0 && bot.blindTimer <= 0) {
        brain.utility[decision.wantUtility] = Math.max(0, brain.utility[decision.wantUtility] - 1);
        brain.utilityCooldown = 4.5;
        const targetPt = decision.utilityTargetPos ?? { x: bot.x - Math.sin(bot.yaw) * 7, y: bot.y, z: bot.z - Math.cos(bot.yaw) * 7 };
        const agentCfg = AGENTS[bot.agentId];
        const matchedAb = agentCfg?.abilities.find((a) =>
          decision.wantUtility === 'delay'
            ? a.effect === 'slow' || a.effect === 'damage'
            : a.effect === decision.wantUtility
        );
        const dxU = targetPt.x - bot.x;
        const dzU = targetPt.z - bot.z;
        const lenU = Math.max(0.01, Math.hypot(dxU, dzU));
        this.broadcastAll({
          type: 'ability:fx',
          casterId: bot.id,
          casterTeam: bot.team,
          casterName: bot.name,
          abilityId: matchedAb?.id || `${bot.agentId}_${decision.wantUtility}`,
          pos: { x: bot.x, y: bot.y + 1.4, z: bot.z },
          dir: { x: dxU / lenU, y: 0.08, z: dzU / lenU },
          yaw: Math.atan2(-dxU, -dzU),
        });
        this.hostSoundSystem.emit('ability', bot.id, bot.team, targetPt, nowSec);
      }

      // Bots pick up a dropped Spike only when the attacking team consists solely of bots.
      if (
        canActorAutoPickupDroppedSpike({
          isBot: true,
          team: bot.team,
          mode: r.mode,
          phase: r.phase,
          spikeState: r.spikeState,
          distanceMeters: Math.hypot(bot.x - r.spikePos.x, bot.z - r.spikePos.z),
          teamHasHumanPlayers: bot.team === 'attackers' ? attackersHaveHuman : true,
        })
      ) {
        r.spikeState = 'carried';
        r.spikeCarrierId = bot.id;
        this.broadcastSnapshot();
      }

      if (nearest && bot.blindTimer <= 0) {
        brain.tacticalState = BotTacticalState.COMBAT_STOP_AND_SHOOT;
        brain.plantingProgress = 0;
        brain.defusingProgress = 0;
        const ex = nearest.x - bot.x;
        const ez = nearest.z - bot.z;
        const targetYaw = Math.atan2(-ex, -ez);
        const turnRate = botDiff === 'hard' ? 5.2 : botDiff === 'easy' ? 2.6 : 3.5;
        bot.yaw = lerpYaw(bot.yaw, targetYaw, dt * turnRate);
        bot.pitch = BotAimHeadliner.computeHeadlinePitch(
          { x: bot.x, y: bot.y, z: bot.z },
          bot.crouching,
          { x: nearest.x, y: nearest.y, z: nearest.z },
          nearest.crouching
        );

        brain.reactionTimer = Math.max(0, brain.reactionTimer - dt);
        const reactionReady = brain.reactionTimer <= 0;

        const motion = {
          velX: brain.velX,
          velZ: brain.velZ,
          strafeDir: brain.strafeDir,
          strafeTimer: brain.decisionTimer,
          burstPause: brain.burstPause,
          isStoppingForShot: brain.isStoppingForShot,
        };
        const stopStep = BotStopAndShootController.stepCombatMotion(
          motion,
          bot.yaw,
          bestDist,
          brain.botRole === 'anchor' ? 'crouch' : 'strafe',
          bot.weaponId,
          1.0,
          reactionReady,
          dt
        );
        brain.velX = motion.velX;
        brain.velZ = motion.velZ;
        brain.strafeDir = motion.strafeDir;
        brain.decisionTimer = motion.strafeTimer;
        brain.isStoppingForShot = motion.isStoppingForShot;
        bot.crouching = stopStep.crouching;

        if (Math.hypot(stopStep.stepX, stopStep.stepZ) > 0.001) {
          const res = moveBotSafe(bot, stopStep.stepX, stopStep.stepZ);
          if (res.hitWall || res.movedDist < Math.hypot(stopStep.stepX, stopStep.stepZ) * 0.25) {
            brain.strafeDir *= -1;
            brain.velX = 0;
            brain.velZ = 0;
          } else {
            bot.walkPhase += res.movedDist * 2.4;
          }
        }

        if (reactionReady) {
          if (brain.burstPause > 0) {
            brain.burstPause = Math.max(0, brain.burstPause - dt);
          } else if (brain.fireCooldown <= 0 && stopStep.isStopped) {
            brain.duelShotsFired += 1;
            brain.fireCooldown =
              botDiff === 'hard'
                ? 0.5 + Math.random() * 0.35
                : botDiff === 'easy'
                ? 0.95 + Math.random() * 0.55
                : 0.72 + Math.random() * 0.45;
            brain.burstPause =
              botDiff === 'hard'
                ? 0.65 + Math.random() * 0.35
                : botDiff === 'easy'
                ? 1.2 + Math.random() * 0.55
                : 0.95 + Math.random() * 0.45;
            const targetIsHuman = !nearest.isBot;
            const baseAcc = targetIsHuman ? diffAccHuman : diffAccBot;
            let acc = Math.max(0.03, baseAcc - bestDist * 0.0035 - stopStep.movementSpread * 2.5);
            if (targetIsHuman && botDiff !== 'hard') {
              if (brain.duelShotsFired === 1) acc *= 0.45;
              else if (brain.duelShotsFired === 2) acc *= 0.65;
            }
            const hit = Math.random() < acc;
            const hsRate = targetIsHuman
              ? botDiff === 'hard'
                ? 0.06
                : botDiff === 'easy'
                ? 0.01
                : 0.03
              : 0.1;
            const headshot = hit && Math.random() < hsRate;
            const origin = { x: bot.x, y: bot.y + 1.45, z: bot.z };
            const endPoint = {
              x: nearest.x + (hit ? 0 : (Math.random() - 0.5) * 2.2),
              y: nearest.y + (headshot ? 1.56 : 1.15),
              z: nearest.z + (hit ? 0 : (Math.random() - 0.5) * 2.2),
            };
            this.hostSoundSystem.emit('gunshot', bot.id, bot.team, { x: bot.x, y: bot.y, z: bot.z }, nowSec);
            this.broadcastAll({
              type: 'combat:tracer',
              shooterId: bot.id,
              weaponId: bot.weaponId,
              origin,
              endPoint,
              hitTargetId: hit ? nearest.id : undefined,
              headshot,
            });
            if (hit) {
              const rawWeaponDmg = computeWeaponDamage(
                bot.weaponId,
                headshot ? 'head' : 'body',
                bestDist
              );
              const dmgScale = targetIsHuman
                ? botDiff === 'hard'
                  ? 0.68
                  : botDiff === 'easy'
                  ? 0.4
                  : 0.52
                : 0.82;
              const headCap = targetIsHuman
                ? botDiff === 'hard'
                  ? 62
                  : botDiff === 'easy'
                  ? 32
                  : 44
                : 84;
              const scaledDmg = Math.max(
                6,
                Math.round(headshot ? Math.min(headCap, rawWeaponDmg * dmgScale) : rawWeaponDmg * dmgScale)
              );
              this.applyAuthoritativeDamage(
                bot,
                nearest,
                bot.weaponId,
                headshot ? 'head' : 'body',
                bestDist,
                scaledDmg
              );
            }
          }
        }
        continue;
      } else {
        const baseReact = botDiff === 'hard' ? 0.58 : botDiff === 'easy' ? 1.25 : 0.92;
        brain.reactionTimer = baseReact + Math.random() * 0.35;
        brain.duelShotsFired = 0;
      }

      // Authentic 4.0s Spike Plant in Multiplayer
      if (
        decision.wantPlant &&
        r.mode === 'tactical' &&
        bot.team === 'attackers' &&
        r.spikeCarrierId === bot.id &&
        r.spikeState === 'carried' &&
        r.phase === 'combat'
      ) {
        bot.crouching = true;
        brain.plantingProgress += dt / 4.0;
        selfView.plantingProgress = brain.plantingProgress;
        if (nowSec - brain.lastDefuseSoundSec >= 0.9) {
          brain.lastDefuseSoundSec = nowSec;
          this.hostSoundSystem.emit('plant', bot.id, bot.team, { x: bot.x, y: bot.y, z: bot.z }, nowSec);
        }
        if (brain.plantingProgress >= 1) {
          brain.plantingProgress = 0;
          selfView.plantingProgress = 0;
          bot.crouching = false;
          const nearSite = findPlantSiteAt(bot.x, bot.z, sites);
          r.spikeState = 'planted';
          r.spikeCarrierId = null;
          r.spikePos = {
            x: bot.x,
            y: this.resolveHostSpikeGroundY(bot.x, bot.y, bot.z),
            z: bot.z,
          };
          r.spikeSite = nearSite ? nearSite.id : 'A';
          r.phase = 'planted';
          r.spikeFuseRemaining = 45;
          r.spikeHalfDefused = false;
          r.players.forEach((p) => {
            if (p.role === 'player' && p.team === 'attackers') {
              p.credits = Math.min(9000, p.credits + 300);
            }
          });
          r.roundBanner = {
            title: 'SPIKE PLANTED',
            subtitle: `${r.spikeSite}サイトにスパイクが設置された`,
            tone: 'attackers',
          };
          this.broadcastSnapshot();
        }
        continue;
      } else if (!decision.wantPlant && brain.plantingProgress > 0) {
        brain.plantingProgress = 0;
        selfView.plantingProgress = 0;
      }

      // Authentic 7.0s Defuse + 3.5s Half-Defuse Checkpoint + Half-Fake in Multiplayer
      const distToPlantedSpike =
        r.spikeState === 'planted' ? Math.hypot(bot.x - r.spikePos.x, bot.z - r.spikePos.z) : 999;
      if (
        decision.wantDefuse &&
        r.mode === 'tactical' &&
        bot.team === 'defenders' &&
        (r.phase === 'planted' || r.phase === 'combat') &&
        r.spikeState === 'planted' &&
        distToPlantedSpike <= 3.2
      ) {
        bot.crouching = true;
        const sdx = r.spikePos.x - bot.x;
        const sdz = r.spikePos.z - bot.z;
        if (distToPlantedSpike > 0.1) {
          bot.yaw = Math.atan2(-sdx, -sdz);
          bot.pitch = -0.35;
        }
        if (distToPlantedSpike > 0.85) {
          moveBotSafe(
            bot,
            (sdx / distToPlantedSpike) * BOT_SHIFT_WALK_SPEED * dt,
            (sdz / distToPlantedSpike) * BOT_SHIFT_WALK_SPEED * dt
          );
        }
        brain.velX = 0;
        brain.velZ = 0;
        if (r.spikeHalfDefused && brain.defusingProgress < 0.5) {
          brain.defusingProgress = 0.5;
        }
        brain.defusingProgress += dt / 7.0;
        selfView.defusingProgress = brain.defusingProgress;
        if (nowSec - brain.lastDefuseSoundSec >= 0.75) {
          brain.lastDefuseSoundSec = nowSec;
          this.hostSoundSystem.emit('defuse', bot.id, bot.team, r.spikePos, nowSec);
        }
        if (!r.spikeHalfDefused && brain.defusingProgress >= 0.5) {
          r.spikeHalfDefused = true;
        }
        if (brain.defusingProgress >= 1) {
          brain.defusingProgress = 0;
          selfView.defusingProgress = 0;
          bot.crouching = false;
          r.spikeState = 'defused';
          this.finishRound('defenders', 'スパイク解除成功');
        }
        continue;
      } else if (decision.wantFakeDefuseRelease) {
        brain.defusingProgress = r.spikeHalfDefused ? 0.5 : 0;
        selfView.defusingProgress = brain.defusingProgress;
        bot.crouching = false;
      } else if (!decision.wantDefuse && brain.defusingProgress > 0) {
        brain.defusingProgress = r.spikeHalfDefused ? 0.5 : 0;
        selfView.defusingProgress = brain.defusingProgress;
      }

      // Hold tactical off-angle / post-plant cover / retake staging
      if (decision.holdPosition) {
        bot.crouching =
          decision.state === BotTacticalState.ATK_POSTPLANT_HOLD ||
          decision.state === BotTacticalState.DEF_ANCHOR_HOLD;
        brain.velX = 0;
        brain.velZ = 0;
        if (decision.lookAtPos) {
          bot.yaw = Math.atan2(-(decision.lookAtPos.x - bot.x), -(decision.lookAtPos.z - bot.z));
          bot.pitch = BotAimHeadliner.computeHeadlinePitch(
            { x: bot.x, y: bot.y, z: bot.z },
            bot.crouching,
            decision.lookAtPos
          );
        }
        continue;
      }

      bot.crouching = false;

      const reachedFinalWp = pickNextWaypoint(bot, brain, decision.goalPos);
      const goalDist = decision.goalPos
        ? Math.hypot(decision.goalPos.x - bot.x, decision.goalPos.z - bot.z)
        : Infinity;

      const useDirectGoal =
        Boolean(decision.goalPos) &&
        (reachedFinalWp ||
          (goalDist <= 9.5 &&
            hasNavClearance(
              bot.x,
              bot.y,
              bot.z,
              decision.goalPos!.x,
              decision.goalPos!.y ?? bot.y,
              decision.goalPos!.z
            )));

      let navX = useDirectGoal ? decision.goalPos!.x : brain.waypointX;
      let navZ = useDirectGoal ? decision.goalPos!.z : brain.waypointZ;

      let dx = navX - bot.x;
      let dz = navZ - bot.z;
      let distWp = Math.hypot(dx, dz);

      if (useDirectGoal) {
        if (distWp < 0.72) {
          brain.velX = 0;
          brain.velZ = 0;
          brain.stuckTimer = 0;
          if (decision.lookAtPos) {
            bot.yaw = lerpYaw(
              bot.yaw,
              Math.atan2(-(decision.lookAtPos.x - bot.x), -(decision.lookAtPos.z - bot.z)),
              dt * 6.0
            );
            bot.pitch = BotAimHeadliner.computeHeadlinePitch(
              { x: bot.x, y: bot.y, z: bot.z },
              bot.crouching,
              decision.lookAtPos
            );
          }
          continue;
        }
      } else if (distWp < 1.65) {
        pickNextWaypoint(bot, brain, decision.goalPos);
        brain.stuckTimer = 0;
        brain.lastCheckX = bot.x;
        brain.lastCheckZ = bot.z;
        navX = brain.waypointX;
        navZ = brain.waypointZ;
        dx = navX - bot.x;
        dz = navZ - bot.z;
        distWp = Math.hypot(dx, dz);
        if (distWp < 0.45) continue;
      }

      const probeRay = (rx: number, rz: number, maxD: number): number => {
        if (adapter) {
          return adapter.probeClearDistance(bot.x, bot.y, bot.z, rx, rz, maxD);
        }
        for (let step = 0.7; step <= maxD; step += 0.65) {
          if (
            !hasFallbackObstacleLos(
              r.mapId,
              bot.x,
              bot.y + 0.85,
              bot.z,
              bot.x + rx * step,
              bot.y + 0.85,
              bot.z + rz * step
            )
          ) {
            return Math.max(0.2, step - 0.65);
          }
        }
        return maxD;
      };

      brain.stuckTimer += dt;
      if (brain.stuckTimer >= 0.45) {
        const progressed = Math.hypot(bot.x - brain.lastCheckX, bot.z - brain.lastCheckZ);
        brain.lastCheckX = bot.x;
        brain.lastCheckZ = bot.z;
        brain.stuckTimer = 0;
        if (progressed < 0.34) {
          let bestAng = Math.atan2(dx, dz) + Math.PI * 0.55;
          let bestClear = -1;
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
            const rx = Math.sin(ang);
            const rz = Math.cos(ang);
            const clear = probeRay(rx, rz, 6.2);
            if (clear > bestClear) {
              bestClear = clear;
              bestAng = ang;
            }
          }
          brain.avoidYaw = bestAng;
          brain.avoidTimer = 0.7;
          brain.lastWaypointId = brain.waypointId;
          pickNextWaypoint(bot, brain, decision.goalPos);
        }
      }

      let dirX: number;
      let dirZ: number;
      if (brain.avoidTimer > 0) {
        brain.avoidTimer -= dt;
        dirX = Math.sin(brain.avoidYaw);
        dirZ = Math.cos(brain.avoidYaw);
      } else {
        const desiredAngle = Math.atan2(dx, dz);
        const fwdX = dx / Math.max(0.01, distWp);
        const fwdZ = dz / Math.max(0.01, distWp);
        const fwdClear = probeRay(fwdX, fwdZ, 3.4);
        const left30Ang = desiredAngle + 0.5236;
        const right30Ang = desiredAngle - 0.5236;
        const left30Clear = probeRay(Math.sin(left30Ang), Math.cos(left30Ang), 3.0);
        const right30Clear = probeRay(Math.sin(right30Ang), Math.cos(right30Ang), 3.0);

        if (fwdClear < 1.95 || left30Clear < 1.05 || right30Clear < 1.05) {
          const left60Ang = desiredAngle + 1.0472;
          const right60Ang = desiredAngle - 1.0472;
          const left60Clear = probeRay(Math.sin(left60Ang), Math.cos(left60Ang), 3.4);
          const right60Clear = probeRay(Math.sin(right60Ang), Math.cos(right60Ang), 3.4);

          const cands: Array<{ ang: number; clear: number; penalty: number }> = [
            { ang: left30Ang, clear: left30Clear, penalty: 0.14 },
            { ang: right30Ang, clear: right30Clear, penalty: 0.14 },
            { ang: left60Ang, clear: left60Clear, penalty: 0.28 },
            { ang: right60Ang, clear: right60Clear, penalty: 0.28 },
          ];
          if (fwdClear >= 1.3) {
            cands.push({ ang: desiredAngle, clear: fwdClear, penalty: 0 });
          }

          let bestAngle = left60Clear >= right60Clear ? left60Ang : right60Ang;
          let bestScore = -1;
          for (const c of cands) {
            const score = c.clear - c.penalty;
            if (score > bestScore) {
              bestScore = score;
              bestAngle = c.ang;
            }
          }

          if (bestScore < 1.3) {
            for (const off of [1.65, -1.65, 2.25, -2.25]) {
              const candAng = desiredAngle + off;
              const clear = probeRay(Math.sin(candAng), Math.cos(candAng), 3.8);
              const score = clear - Math.abs(off) * 0.22;
              if (score > bestScore) {
                bestScore = score;
                bestAngle = candAng;
              }
            }
          }

          dirX = Math.sin(bestAngle);
          dirZ = Math.cos(bestAngle);
        } else {
          dirX = fwdX;
          dirZ = fwdZ;
        }
      }

      // Personal-space separation so teammates do not wedge each other into doorways
      let sepX = 0;
      let sepZ = 0;
      for (const other of allPlayers) {
        if (other.id === bot.id || !other.alive) continue;
        const ox = bot.x - other.x;
        const oz = bot.z - other.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 1.55) {
          const w = ((1.55 - od) / 1.55) * 0.65;
          sepX += (ox / od) * w;
          sepZ += (oz / od) * w;
        }
      }
      if (sepX !== 0 || sepZ !== 0) {
        dirX += sepX;
        dirZ += sepZ;
        const len = Math.hypot(dirX, dirZ);
        if (len > 0.001) {
          dirX /= len;
          dirZ /= len;
        }
      }

      const speed = decision.shouldWalk ? BOT_SHIFT_WALK_SPEED : BOT_RUN_SPEED;
      const expectedStep = speed * dt;
      const moveRes = moveBotSafe(bot, dirX * expectedStep, dirZ * expectedStep);
      if (moveRes.hitWall || moveRes.movedDist < expectedStep * 0.35) {
        let bestAng = Math.atan2(dirX, dirZ) + (Math.random() < 0.5 ? 1.15 : -1.15);
        let bestClear = -1;
        const baseMoveAng = Math.atan2(dx, dz);
        for (const off of [0.85, -0.85, 1.5, -1.5, 2.2, -2.2]) {
          const candAng = baseMoveAng + off;
          const clear = probeRay(Math.sin(candAng), Math.cos(candAng), 4.2);
          if (clear > bestClear) {
            bestClear = clear;
            bestAng = candAng;
          }
        }
        brain.avoidYaw = bestAng;
        brain.avoidTimer = 0.45;
      }
      brain.velX = moveRes.movedDist > 0.001 ? dirX * speed : 0;
      brain.velZ = moveRes.movedDist > 0.001 ? dirZ * speed : 0;
      if (moveRes.movedDist > 0.005) {
        const prevStride = Math.floor(bot.walkPhase / Math.PI);
        bot.walkPhase += moveRes.movedDist * 2.25;
        const nextStride = Math.floor(bot.walkPhase / Math.PI);
        // Running emits footstep sound circle; Shift-Walking emits ZERO footsteps
        if (!decision.shouldWalk && nextStride !== prevStride) {
          this.hostSoundSystem.emit('footstep', bot.id, bot.team, { x: bot.x, y: bot.y, z: bot.z }, nowSec);
        }
        const moveYaw = Math.atan2(-dirX, -dirZ);
        const lookPos =
          decision.lookAtPos &&
          Math.hypot(decision.lookAtPos.x - bot.x, decision.lookAtPos.z - bot.z) < 14 &&
          hasLos(
            bot.x,
            bot.y + 1.4,
            bot.z,
            decision.lookAtPos.x,
            decision.lookAtPos.y + 1.2,
            decision.lookAtPos.z
          )
            ? decision.lookAtPos
            : null;
        bot.yaw = BotAimHeadliner.computePreAimYaw(
          { x: bot.x, y: bot.y, z: bot.z },
          moveYaw,
          lookPos,
          (rx, rz, maxD) => probeRay(rx, rz, maxD)
        );
        bot.pitch = BotAimHeadliner.computeHeadlinePitch(
          { x: bot.x, y: bot.y, z: bot.z },
          bot.crouching,
          lookPos ?? { x: bot.x - Math.sin(bot.yaw) * 10, y: bot.y, z: bot.z - Math.cos(bot.yaw) * 10 }
        );
      }
    }
  }

  public disconnect(): void {
    this.manualClose = true;
    this.connectSeq++;
    this.connected = false;
    this.isHost = false;
    this.guestWelcomed = false;
    this.sendGuestJoinNow = null;
    this.channelSubscribed = false;
    this.lastPingMs = null;

    if (this.hostTickInterval !== null) {
      clearInterval(this.hostTickInterval);
      this.hostTickInterval = null;
    }
    if (this.pingInterval !== null) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.guestJoinRetryInterval !== null) {
      clearInterval(this.guestJoinRetryInterval);
      this.guestJoinRetryInterval = null;
    }
    this.pendingTimers.forEach((timerId) => {
      clearTimeout(timerId);
    });
    this.pendingTimers.clear();

    if (this.channel) {
      const ch = this.channel;
      this.channel = null;
      const sb = this.sbClient ?? getSupabaseClient();
      try {
        void ch.untrack();
      } catch {
        // ignore
      }
      if (sb) {
        void sb.removeChannel(ch);
      }
    }
    this.sbClient = null;

    this.hostState = null;
  }
}
