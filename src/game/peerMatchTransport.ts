import Peer, { DataConnection } from 'peerjs';
import { AGENT_IDS, AGENTS, WEAPONS } from './constants';
import { MAP_IDS, MAPS_DATA } from './mapsData';
import type {
  ChatMessage,
  ClientToServerMessage,
  NetPlayerState,
  ParticipantRole,
  RoomSnapshot,
  ServerToClientMessage,
} from './netTypes';
import type {
  AgentId,
  CustomMatchConfig,
  GameMode,
  KillFeedEntry,
  MapId,
  MapPreference,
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
  onError?: (message: string) => void;
  onDisconnect: () => void;
}

export interface PeerJoinOptions {
  roomId: string;
  name: string;
  role: ParticipantRole;
  team: TeamPreference;
  agentId: AgentId;
  mode: GameMode;
  fillBots: boolean;
  mapPref?: MapPreference;
  customConfig?: Partial<CustomMatchConfig>;
  /** Explicit Host PeerJS ID (from Supabase matchmaking/custom room). If omitted, derived deterministically from roomId. */
  hostPeerId?: string;
  /** Force creating as host (e.g. host elected by Supabase matchmaking or Custom Room creator). */
  preferHost?: boolean;
  /** Jump directly into Agent Select instead of waiting in Custom Lobby (used by Auto-Matchmaking). */
  autoStartAgentSelect?: boolean;
  /** Party identifier so party members are automatically placed on the same team. */
  partyId?: string;
}

type PeerPacket =
  | { kind: 'c2s'; msg: ClientToServerMessage }
  | { kind: 's2c'; msg: ServerToClientMessage }
  | { kind: 'ping'; ts: number }
  | { kind: 'pong'; ts: number };

export interface HostArenaAdapter {
  mapId: MapId;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; floorY: number };
  attackerSpawns: Array<{ x: number; y: number; z: number }>;
  defenderSpawns: Array<{ x: number; y: number; z: number }>;
  deathmatchSpawns: Array<{ x: number; y: number; z: number }>;
  sites: Array<{ id: SiteId; x: number; y: number; z: number; radius: number }>;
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
  decisionTimer: number;
  strafeDir: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  avoidYaw: number;
  avoidTimer: number;
}

interface HostRoomState {
  roomId: string;
  hostId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  fillBots: boolean;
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
  roundBanner: {
    title: string;
    subtitle: string;
    tone: 'attackers' | 'defenders' | 'neutral';
  } | null;
  players: Map<string, NetPlayerState>;
  botBrains: Map<string, HostBotBrain>;
  killFeed: KillFeedEntry[];
  pings: TacticalPing[];
  customConfig: CustomMatchConfig;
  roundEndHoldTimer: number;
  halftimeSwapped: boolean;
}

const BOT_NAMES = [
  'KAZE', 'REN', 'SORA', 'YUKI', 'HARU', 'TAKU', 'MINA', 'KAI', 'REI', 'SHIN',
];

export function makeDeterministicRoomPeerId(roomCode: string): string {
  const clean = roomCode.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'alpha01';
  return `valtrainer-p2p-room-${clean}`;
}

function pickMap(pref?: MapPreference): MapId {
  if (pref && pref !== 'random' && MAPS_DATA[pref]) return pref;
  return MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] || 'ascent';
}

function defaultCustomConfig(mode: GameMode, fillBots: boolean, mapPref: MapPreference): CustomMatchConfig {
  return {
    mapPref,
    mode: mode === 'deathmatch' ? 'deathmatch' : 'tactical',
    maxRoundsToWin: 5,
    teamSize: 5,
    botCount: fillBots ? 9 : 0,
    botDifficulty: 'normal',
    startCredits: 800,
    unrestrictedBuy: false,
    friendlyFire: false,
    infiniteAmmo: false,
    infiniteAbilities: false,
    roundTimeSec: 95,
    buyTimeSec: 12,
    deathmatchTarget: 20,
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
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (Math.abs(lz) < 1e-6) {
      if (oz < -hd || oz > hd) continue;
    } else {
      let t1 = (-hd - oz) / lz;
      let t2 = (hd - oz) / lz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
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
  if (dist > 30 && weaponId !== 'vandal' && weaponId !== 'operator' && weaponId !== 'marshal' && weaponId !== 'guardian') {
    dmg = Math.max(8, Math.round(dmg * 0.85));
  }
  return Math.max(1, Math.round(dmg));
}

/**
 * Ultra-low-latency PeerJS WebRTC P2P Match Transport (Host-Star Authoritative Simulation).
 * Drop-in compatible with TacticalNetClient callbacks so TacticalGameEngine runs over free P2P WebRTC
 * with zero backend game-server load.
 */
export class PeerMatchTransport {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private callbacks: PeerTransportCallbacks;
  private joinOpts: PeerJoinOptions | null = null;
  private manualClose = false;
  public connected = false;
  public isHost = false;
  public myClientId = '';
  public hostPeerId = '';

  // Authoritative Host state (only active when this browser is the Host Peer)
  private hostState: HostRoomState | null = null;
  private arenaAdapter: HostArenaAdapter | null = null;
  private hostTickInterval: number | null = null;
  private pingInterval: number | null = null;
  private pendingTimers = new Set<number>();
  private lastTickMs = 0;

  // Network telemetry
  private bytesSentWindow = 0;
  private bytesRecvWindow = 0;
  private bytesSentPerSec = 0;
  private bytesRecvPerSec = 0;
  private lastWindowResetMs = performance.now();
  private lastPingMs: number | null = null;

  constructor(callbacks: PeerTransportCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Registers the host browser's live 3D arena collision & validated spawn adapter.
   * When a 3D GLB/ValTrainer map finishes loading on the host, all active players & bots
   * in Buy/Start phase are immediately re-snapped to exact 3D arena spawns and broadcast.
   */
  public setHostArenaAdapter(adapter: HostArenaAdapter | null): void {
    this.arenaAdapter = adapter;
    const r = this.hostState;
    if (!this.isHost || !r || !adapter || adapter.mapId !== r.mapId) return;

    if (r.phase === 'buy' || r.phase === 'agentSelect' || r.phase === 'lobby') {
      this.repositionAllEntitiesToActiveSpawns();
      this.broadcastSnapshot();
    } else if (r.phase === 'combat') {
      // Re-ground any bots currently stuck outside bounds or inside walls after late GLB mount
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
      const raw = pool[index % Math.max(1, pool.length)] || { x: 0, y: adapter.bounds.floorY + 0.1, z: 0 };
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
  }

  public getNetworkStats(): {
    pingMs: number | null;
    bytesSentPerSec: number | null;
    bytesRecvPerSec: number | null;
  } {
    if (!this.connected) {
      return { pingMs: null, bytesSentPerSec: null, bytesRecvPerSec: null };
    }
    const now = performance.now();
    const elapsed = (now - this.lastWindowResetMs) / 1000;
    if (elapsed >= 1.0) {
      this.bytesSentPerSec = Math.round(this.bytesSentWindow / elapsed);
      this.bytesRecvPerSec = Math.round(this.bytesRecvWindow / elapsed);
      this.bytesSentWindow = 0;
      this.bytesRecvWindow = 0;
      this.lastWindowResetMs = now;
    }
    return {
      pingMs: this.isHost ? 1 : this.lastPingMs,
      bytesSentPerSec: this.bytesSentPerSec,
      bytesRecvPerSec: this.bytesRecvPerSec,
    };
  }

  public connectAndJoin(opts: PeerJoinOptions): void {
    this.disconnect();
    this.manualClose = false;
    this.joinOpts = opts;

    const targetHostPeerId = opts.hostPeerId || makeDeterministicRoomPeerId(opts.roomId);
    this.hostPeerId = targetHostPeerId;

    if (opts.preferHost) {
      this.initAsHost(targetHostPeerId, opts);
    } else if (opts.hostPeerId) {
      // Explicit remote host peer ID supplied by Supabase matchmaking/room invite -> connect directly as guest
      this.initAsGuest(targetHostPeerId, opts);
    } else {
      // Deterministic room code: try claiming the room PeerID as host; if already claimed, join as guest!
      this.initAsHost(targetHostPeerId, opts, true);
    }
  }

  private createPeerInstance(peerId?: string): Peer {
    const config: ConstructorParameters<typeof Peer>[1] = {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ],
      },
    };
    return peerId ? new Peer(peerId, config) : new Peer(config);
  }

  private initAsHost(hostId: string, opts: PeerJoinOptions, fallbackToGuestIfTaken = false): void {
    let settled = false;
    const peer = this.createPeerInstance(hostId);
    this.peer = peer;

    // Timeout safety: if PeerJS signaling server is unreachable, still run local host match seamlessly
    const openTimeout = window.setTimeout(() => {
      this.pendingTimers.delete(openTimeout);
      if (settled || this.manualClose) return;
      settled = true;
      this.startLocalHostState(hostId, opts);
    }, 4500);
    this.pendingTimers.add(openTimeout);

    peer.on('open', (assignedId) => {
      if (this.manualClose) return;
      window.clearTimeout(openTimeout);
      if (!settled) {
        settled = true;
        this.startLocalHostState(assignedId, opts);
      }
    });

    peer.on('connection', (conn) => {
      this.attachGuestConnection(conn);
    });

    peer.on('error', (err) => {
      const errType = (err as { type?: string })?.type || '';
      if (!settled && fallbackToGuestIfTaken && errType === 'unavailable-id') {
        settled = true;
        window.clearTimeout(openTimeout);
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
        this.initAsGuest(hostId, opts);
        return;
      }
      if (!settled) {
        settled = true;
        window.clearTimeout(openTimeout);
        // Offline / signaling unreachable fallback: run full host room locally with AI bots
        this.startLocalHostState(hostId, opts);
      }
    });
  }

  private initAsGuest(targetHostPeerId: string, opts: PeerJoinOptions): void {
    const peer = this.createPeerInstance();
    this.peer = peer;
    let connectedToHost = false;

    const connectTimeout = window.setTimeout(() => {
      this.pendingTimers.delete(connectTimeout);
      if (connectedToHost || this.manualClose) return;
      // Host unavailable -> gracefully promote to local host with AI bots so user is never stuck
      this.callbacks.onError?.('ホストに接続できなかったため、新規ホストとしてルームを起動します');
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
      this.startLocalHostState(`local-host-${Date.now().toString(36)}`, opts);
    }, 6500);
    this.pendingTimers.add(connectTimeout);

    peer.on('open', (myId) => {
      if (this.manualClose) return;
      this.myClientId = myId;
      this.isHost = false;
      const conn = peer.connect(targetHostPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        if (this.manualClose) return;
        connectedToHost = true;
        window.clearTimeout(connectTimeout);
        this.connected = true;
        this.lastWindowResetMs = performance.now();
        this.sendToConn(conn, {
          kind: 'c2s',
          msg: {
            type: 'room:join',
            roomId: opts.roomId,
            name: opts.name,
            role: opts.role,
            team: opts.team,
            agentId: opts.agentId,
            mode: opts.mode,
            fillBots: opts.fillBots,
            mapPref: opts.mapPref,
            customConfig: opts.customConfig,
            partyId: opts.partyId,
          },
        });

        this.pingInterval = window.setInterval(() => {
          if (this.hostConn && this.hostConn.open) {
            this.sendToConn(this.hostConn, { kind: 'ping', ts: performance.now() });
          }
        }, 1500);
      });

      conn.on('data', (raw) => {
        const pkt = raw as PeerPacket;
        this.bytesRecvWindow += 96;
        if (!pkt || typeof pkt !== 'object') return;
        if (pkt.kind === 'pong') {
          const rtt = Math.round(performance.now() - pkt.ts);
          if (rtt >= 0 && rtt < 2500) {
            this.lastPingMs =
              this.lastPingMs === null ? rtt : Math.round(this.lastPingMs * 0.7 + rtt * 0.3);
          }
          return;
        }
        if (pkt.kind === 's2c') {
          this.dispatchServerMsg(pkt.msg);
        }
      });

      conn.on('close', () => {
        this.connected = false;
        this.hostConn = null;
        if (!this.manualClose) {
          this.callbacks.onDisconnect();
        }
      });

      conn.on('error', () => {
        if (!connectedToHost && !this.manualClose) {
          window.clearTimeout(connectTimeout);
          this.callbacks.onError?.('ホストP2P接続に失敗しました。ホストとして開始します');
          this.startLocalHostState(`local-host-${Date.now().toString(36)}`, opts);
        }
      });
    });

    peer.on('error', () => {
      if (!connectedToHost && !this.manualClose) {
        window.clearTimeout(connectTimeout);
        this.startLocalHostState(`local-host-${Date.now().toString(36)}`, opts);
      }
    });
  }

  private attachGuestConnection(conn: DataConnection): void {
    const guestId = conn.peer;
    conn.on('open', () => {
      this.guestConns.set(guestId, conn);
    });
    conn.on('data', (raw) => {
      const pkt = raw as PeerPacket;
      this.bytesRecvWindow += 96;
      if (!pkt || typeof pkt !== 'object') return;
      if (pkt.kind === 'ping') {
        this.sendToConn(conn, { kind: 'pong', ts: pkt.ts });
        return;
      }
      if (pkt.kind === 'c2s') {
        this.guestConns.set(guestId, conn);
        this.handleHostMessage(guestId, pkt.msg);
      }
    });
    conn.on('close', () => {
      this.guestConns.delete(guestId);
      if (this.hostState && this.hostState.players.has(guestId)) {
        this.hostState.players.delete(guestId);
        this.syncBotsIfNeeded();
        this.broadcastSnapshot();
      }
    });
  }

  private startLocalHostState(hostPeerId: string, opts: PeerJoinOptions): void {
    this.isHost = true;
    this.connected = true;
    this.myClientId = hostPeerId;
    this.hostPeerId = hostPeerId;
    this.lastWindowResetMs = performance.now();

    const mapPref: MapPreference = opts.mapPref || 'ascent';
    const mapId = pickMap(mapPref);
    const customConfig: CustomMatchConfig = {
      ...defaultCustomConfig(opts.mode, opts.fillBots, mapPref),
      ...(opts.customConfig || {}),
      mapPref,
      mode: opts.mode === 'deathmatch' ? 'deathmatch' : 'tactical',
    };

    const room: HostRoomState = {
      roomId: opts.roomId,
      hostId: hostPeerId,
      mapId,
      mapPref,
      mode: opts.mode,
      fillBots: opts.fillBots,
      phase: 'lobby',
      roundNumber: 0,
      maxRoundsToWin: customConfig.maxRoundsToWin,
      attackersScore: 0,
      defendersScore: 0,
      phaseTimer: 0,
      spikeState: 'carried',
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
    };
    this.hostState = room;

    // Add host player immediately
    this.handleHostMessage(hostPeerId, {
      type: 'room:join',
      roomId: opts.roomId,
      name: opts.name,
      role: opts.role,
      team: opts.team,
      agentId: opts.agentId,
      mode: opts.mode,
      fillBots: opts.fillBots,
      mapPref,
      customConfig,
      partyId: opts.partyId,
    });

    if (opts.autoStartAgentSelect) {
      this.startMatchInHostRoom();
    }

    // 20Hz authoritative simulation & snapshot broadcast loop
    this.lastTickMs = performance.now();
    this.hostTickInterval = window.setInterval(() => {
      this.stepHostSimulation();
    }, 50);
  }

  public send(msg: ClientToServerMessage): void {
    if (this.isHost) {
      this.handleHostMessage(this.myClientId, msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.sendToConn(this.hostConn, { kind: 'c2s', msg });
    }
  }

  private sendToConn(conn: DataConnection, pkt: PeerPacket): void {
    try {
      if (conn.open) {
        this.bytesSentWindow += 96;
        conn.send(pkt);
      }
    } catch {
      // ignore transient datachannel drop
    }
  }

  private sendToClient(clientId: string, msg: ServerToClientMessage): void {
    if (clientId === this.myClientId) {
      this.dispatchServerMsg(msg);
      return;
    }
    const conn = this.guestConns.get(clientId);
    if (conn && conn.open) {
      this.sendToConn(conn, { kind: 's2c', msg });
    }
  }

  private broadcastAll(msg: ServerToClientMessage, excludeId?: string): void {
    if (excludeId !== this.myClientId) {
      this.dispatchServerMsg(msg);
    }
    this.guestConns.forEach((conn, peerId) => {
      if (peerId !== excludeId && conn.open) {
        this.sendToConn(conn, { kind: 's2c', msg });
      }
    });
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
      fillBots: r.fillBots,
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
      killFeed: r.killFeed.slice(-6),
      customConfig: { ...r.customConfig },
    };
  }

  private broadcastSnapshot(): void {
    if (!this.hostState) return;
    this.broadcastAll({ type: 'room:snapshot', snapshot: this.buildSnapshot() });
  }

  private chooseBalancedTeam(pref: TeamPreference, partyId?: string): Team {
    if (pref === 'attackers' || pref === 'defenders') return pref;
    const r = this.hostState!;
    const teamLimit = Math.max(1, Math.min(5, r.customConfig.teamSize || 5));

    let atk = 0;
    let def = 0;
    let partyTeam: Team | null = null;
    r.players.forEach((p) => {
      if (!p.isBot && p.role === 'player') {
        if (p.team === 'attackers') atk++;
        else def++;
        if (partyId && p.partyId && p.partyId === partyId && !partyTeam) {
          partyTeam = p.team;
        }
      }
    });

    // Always place party members on the same team whenever there is space
    if (partyTeam) {
      if (partyTeam === 'attackers' && atk < teamLimit) return 'attackers';
      if (partyTeam === 'defenders' && def < teamLimit) return 'defenders';
    }

    return atk <= def ? 'attackers' : 'defenders';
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

  private syncBotsIfNeeded(): void {
    const r = this.hostState;
    if (!r) return;
    // Clear existing bots first
    for (const [id, p] of r.players.entries()) {
      if (p.isBot) {
        r.players.delete(id);
        r.botBrains.delete(id);
      }
    }
    if (!r.fillBots || r.phase === 'lobby') return;

    const teamLimit = Math.max(1, Math.min(5, r.customConfig.teamSize || 5));
    const humanAtk = Array.from(r.players.values()).filter(
      (p) => !p.isBot && p.role === 'player' && p.team === 'attackers'
    ).length;
    const humanDef = Array.from(r.players.values()).filter(
      (p) => !p.isBot && p.role === 'player' && p.team === 'defenders'
    ).length;

    const needAtk = Math.max(0, teamLimit - humanAtk);
    const needDef = Math.max(0, teamLimit - humanDef);
    let botIdx = 0;

    const spawnTeamBots = (team: Team, count: number) => {
      for (let i = 0; i < count; i++) {
        const id = `bot_${team}_${i + 1}`;
        const agentId = this.pickUnusedAgent(team, AGENT_IDS[(botIdx * 3 + i) % AGENT_IDS.length]);
        const occupied = Array.from(r.players.values())
          .filter((p) => p.role === 'player')
          .map((p) => ({ x: p.x, y: p.y, z: p.z }));
        const sp = this.pickSpawnForPlayer(team, i + 1, r.mode, occupied);
        r.players.set(id, {
          id,
          name: `${BOT_NAMES[botIdx % BOT_NAMES.length]} [BOT]`,
          role: 'player',
          team,
          agentId,
          agentLocked: true,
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
        });
        r.botBrains.set(id, {
          waypointId: null,
          lastWaypointId: null,
          waypointX: sp.x,
          waypointY: sp.y,
          waypointZ: sp.z,
          fireCooldown: 0.8 + Math.random() * 0.8,
          decisionTimer: 0.4 + Math.random() * 0.6,
          strafeDir: Math.random() > 0.5 ? 1 : -1,
          stuckTimer: 0,
          lastCheckX: sp.x,
          lastCheckZ: sp.z,
          avoidYaw: sp.yaw,
          avoidTimer: 0,
        });
        botIdx++;
      }
    };

    spawnTeamBots('attackers', needAtk);
    spawnTeamBots('defenders', needDef);
  }

  private startMatchInHostRoom(): void {
    const r = this.hostState;
    if (!r) return;
    r.mapId = pickMap(r.mapPref);
    r.roundNumber = 0;
    r.attackersScore = 0;
    r.defendersScore = 0;
    r.halftimeSwapped = false;
    r.killFeed = [];
    r.phase = 'agentSelect';
    r.phaseTimer = 35;
    r.roundBanner = null;

    r.players.forEach((p) => {
      if (!p.isBot) {
        p.agentLocked = false;
        p.kills = 0;
        p.deaths = 0;
        p.assists = 0;
        p.credits = r.customConfig.startCredits || 800;
        p.primaryWeapon = r.mode === 'deathmatch' ? 'vandal' : null;
        p.secondaryWeapon = 'classic';
        p.weaponId = r.mode === 'deathmatch' ? 'vandal' : 'classic';
      }
    });

    this.syncBotsIfNeeded();
    this.broadcastSnapshot();
  }

  private startNextRoundInHostRoom(): void {
    const r = this.hostState;
    if (!r) return;
    r.roundNumber += 1;

    // Halftime swap in tactical mode
    const halfRound = Math.max(2, Math.floor((r.maxRoundsToWin * 2 - 1) / 2));
    if (r.mode === 'tactical' && !r.halftimeSwapped && r.roundNumber === halfRound + 1) {
      r.halftimeSwapped = true;
      const tmp = r.attackersScore;
      r.attackersScore = r.defendersScore;
      r.defendersScore = tmp;
      r.players.forEach((p) => {
        if (p.role === 'player') {
          p.team = p.team === 'attackers' ? 'defenders' : 'attackers';
          p.credits = 800;
          p.primaryWeapon = null;
          p.secondaryWeapon = 'classic';
          p.weaponId = 'classic';
          p.shield = 0;
        }
      });
    }

    r.phase = r.mode === 'deathmatch' ? 'combat' : 'buy';
    r.phaseTimer =
      r.mode === 'deathmatch' ? 300 : Math.max(5, r.customConfig.buyTimeSec || 12);
    r.spikeState = 'carried';
    r.spikeSite = null;
    r.spikeFuseRemaining = 45;
    r.spikeHalfDefused = false;
    r.spikeCarrierId = null;
    r.pings = [];
    r.roundBanner = {
      title: r.mode === 'deathmatch' ? 'DEATHMATCH' : `ROUND ${r.roundNumber}`,
      subtitle: r.mode === 'deathmatch' ? '全プレイヤーで撃ち合い開始' : '購入フェーズ [B]',
      tone: 'neutral',
    };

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
        brain.decisionTimer = 0.25 + Math.random() * 0.45;
      }
      if (r.mode === 'deathmatch') {
        p.primaryWeapon = p.primaryWeapon || 'vandal';
        p.weaponId = p.primaryWeapon;
        p.shield = 50;
      } else if (p.isBot) {
        if (r.roundNumber >= 2 && p.credits >= 2900) {
          p.primaryWeapon = Math.random() > 0.45 ? 'vandal' : 'phantom';
          p.weaponId = p.primaryWeapon;
          p.shield = 50;
        } else if (r.roundNumber >= 2 && p.credits >= 1600) {
          p.primaryWeapon = 'spectre';
          p.weaponId = 'spectre';
          p.shield = 25;
        } else {
          p.primaryWeapon = null;
          p.weaponId = 'classic';
          p.shield = 0;
        }
      } else {
        p.weaponId = p.primaryWeapon || p.secondaryWeapon || 'classic';
      }
      if (r.mode === 'tactical' && p.team === 'attackers' && !r.spikeCarrierId) {
        r.spikeCarrierId = p.id;
        r.spikePos = { x: p.x, y: p.y, z: p.z };
      }
    });

    this.broadcastSnapshot();
  }

  private finishRound(winner: Team, reason: string): void {
    const r = this.hostState;
    if (!r || r.phase === 'roundEnd' || r.phase === 'matchEnd') return;
    if (winner === 'attackers') r.attackersScore += 1;
    else r.defendersScore += 1;

    // Economy payout
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const won = p.team === winner;
      p.credits = Math.min(9000, p.credits + (won ? 3000 : 1900));
    });

    const reachedWin =
      r.attackersScore >= r.maxRoundsToWin || r.defendersScore >= r.maxRoundsToWin;
    if (reachedWin) {
      r.phase = 'matchEnd';
      r.phaseTimer = 0;
      r.roundBanner = {
        title: winner === 'attackers' ? 'ATTACKERS VICTORY' : 'DEFENDERS VICTORY',
        subtitle: `${r.attackersScore} - ${r.defendersScore} · ${reason}`,
        tone: winner,
      };
    } else {
      r.phase = 'roundEnd';
      r.phaseTimer = 4.5;
      r.roundBanner = {
        title: winner === 'attackers' ? 'ATTACKERS WIN' : 'DEFENDERS WIN',
        subtitle: reason,
        tone: winner,
      };
    }
    this.broadcastSnapshot();
  }

  private checkTacticalRoundEnd(): void {
    const r = this.hostState;
    if (!r || r.mode !== 'tactical' || r.phase !== 'combat') return;
    let atkAlive = 0;
    let defAlive = 0;
    r.players.forEach((p) => {
      if (p.role === 'player' && p.alive) {
        if (p.team === 'attackers') atkAlive++;
        else defAlive++;
      }
    });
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
    dist: number
  ): void {
    const r = this.hostState;
    if (!r || !victim.alive) return;
    const isDm = r.mode === 'deathmatch';
    if (!isDm && attacker.team === victim.team && !r.customConfig.friendlyFire) return;

    const dmg = computeWeaponDamage(weaponId, zone, dist);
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
      attacker.credits = Math.min(9000, attacker.credits + 200);
      if (r.spikeCarrierId === victim.id && r.spikeState === 'carried') {
        r.spikeState = 'dropped';
        r.spikeCarrierId = null;
        r.spikePos = { x: victim.x, y: 0.1, z: victim.z };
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
        if (attacker.kills >= (r.customConfig.deathmatchTarget || 20)) {
          r.phase = 'matchEnd';
          r.roundBanner = {
            title: `${attacker.name} WINS`,
            subtitle: `DEATHMATCH ${attacker.kills} KILLS`,
            tone: attacker.team,
          };
        } else {
          // Respawn dead player after 2.2s in Deathmatch
          const respawnTimer = window.setTimeout(() => {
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
      const team = this.chooseBalancedTeam(msg.team, msg.partyId);
      const occupied = Array.from(r.players.values())
        .filter((p) => p.role === 'player')
        .map((p) => ({ x: p.x, y: p.y, z: p.z }));
      const sp = this.pickSpawnForPlayer(team, r.players.size, r.mode, occupied);
      const existing = r.players.get(senderId);
      const player: NetPlayerState = existing || {
        id: senderId,
        name: (msg.name || 'AGENT').trim().slice(0, 16) || 'AGENT',
        role: msg.role || 'player',
        team,
        agentId: this.pickUnusedAgent(team, msg.agentId, senderId),
        agentLocked: false,
        isBot: false,
        partyId: msg.partyId,
        alive: true,
        hp: 100,
        maxHp: 100,
        shield: r.mode === 'deathmatch' ? 50 : 0,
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
      if (existing && msg.partyId) {
        existing.partyId = msg.partyId;
      }
      r.players.set(senderId, player);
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
        if (typeof msg.fillBots === 'boolean') r.fillBots = msg.fillBots;
        if (msg.mapPref) {
          r.mapPref = msg.mapPref;
          r.mapId = pickMap(msg.mapPref);
        }
        if (msg.customConfig) {
          r.customConfig = { ...r.customConfig, ...msg.customConfig };
          r.maxRoundsToWin = r.customConfig.maxRoundsToWin || 5;
        }
        this.broadcastSnapshot();
        break;
      }

      case 'room:switchRole': {
        if (r.phase !== 'lobby') return;
        sender.role = msg.role;
        sender.team = msg.team;
        sender.agentId =
          msg.role === 'player'
            ? this.pickUnusedAgent(msg.team, msg.agentId, sender.id)
            : msg.agentId;
        this.broadcastSnapshot();
        break;
      }

      case 'room:startMatch': {
        if (senderId !== r.hostId) return;
        this.startMatchInHostRoom();
        break;
      }

      case 'room:selectAgent': {
        if (r.phase !== 'agentSelect') return;
        if (sender.agentLocked) return;
        // Strictly prevent same-team duplicate agents (humans AND ally bots)
        let takenByTeammate = false;
        r.players.forEach((other) => {
          if (
            other.id !== sender.id &&
            other.role === 'player' &&
            other.team === sender.team &&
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
        // Check if all human players are locked
        const humans = Array.from(r.players.values()).filter(
          (p) => !p.isBot && p.role === 'player'
        );
        if (humans.length > 0 && humans.every((h) => h.agentLocked)) {
          this.startNextRoundInHostRoom();
        } else {
          this.broadcastSnapshot();
        }
        break;
      }

      case 'room:skipBuy': {
        if (r.phase === 'buy') {
          r.phase = 'combat';
          r.phaseTimer = r.customConfig.roundTimeSec || 95;
          r.roundBanner = null;
          this.broadcastSnapshot();
        }
        break;
      }

      case 'player:move': {
        sender.x = msg.x;
        sender.y = msg.y;
        sender.z = msg.z;
        sender.yaw = msg.yaw;
        sender.pitch = msg.pitch;
        sender.crouching = msg.crouching;
        sender.walkPhase = msg.walkPhase;
        sender.weaponId = msg.weaponId;
        if (r.spikeCarrierId === sender.id && r.spikeState === 'carried') {
          r.spikePos = { x: msg.x, y: msg.y, z: msg.z };
        }
        break;
      }

      case 'player:shoot': {
        if (!sender.alive) return;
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
            this.applyAuthoritativeDamage(
              sender,
              victim,
              msg.weaponId,
              msg.hitZone || 'body',
              msg.distance || 15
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
        if (msg.kind === 'shield') {
          const cost = msg.itemId === 'heavy' ? 1000 : 400;
          const targetShield = msg.itemId === 'heavy' ? 50 : 25;
          if (sender.credits >= cost && sender.shield < targetShield) {
            sender.credits -= cost;
            sender.shield = targetShield;
            this.broadcastSnapshot();
          }
        } else if (msg.kind === 'weapon') {
          const w = WEAPONS[msg.itemId as WeaponId];
          if (!w) return;
          const cost = r.mode === 'deathmatch' ? 0 : w.cost;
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
        if (r.mode !== 'tactical' || r.phase !== 'combat') return;
        if (msg.action === 'plant_complete' && sender.team === 'attackers' && r.spikeState !== 'planted') {
          r.spikeState = 'planted';
          r.spikeCarrierId = null;
          r.spikePos = { ...msg.pos };
          r.spikeSite = msg.site || 'A';
          r.spikeFuseRemaining = 45;
          r.spikeHalfDefused = false;
          r.roundBanner = {
            title: 'SPIKE PLANTED',
            subtitle: `SITE ${r.spikeSite} にスパイク設置完了`,
            tone: 'attackers',
          };
          this.broadcastSnapshot();
        } else if (msg.action === 'defuse_half' && sender.team === 'defenders' && r.spikeState === 'planted') {
          r.spikeHalfDefused = true;
          this.broadcastSnapshot();
        } else if (msg.action === 'defuse_complete' && sender.team === 'defenders' && r.spikeState === 'planted') {
          r.spikeState = 'defused';
          this.finishRound('defenders', 'スパイク解除成功');
        } else if (msg.action === 'pickup' && sender.team === 'attackers' && r.spikeState === 'dropped') {
          r.spikeState = 'carried';
          r.spikeCarrierId = sender.id;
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
        const ping: TacticalPing = {
          id: `ping_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: msg.pingType,
          x: msg.x,
          y: msg.y,
          z: msg.z,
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
    const now = performance.now();
    const dt = Math.min(0.12, Math.max(0.01, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;

    if (r.phase === 'agentSelect') {
      r.phaseTimer -= dt;
      if (r.phaseTimer <= 0) {
        r.players.forEach((p) => {
          p.agentLocked = true;
        });
        this.startNextRoundInHostRoom();
        return;
      }
    } else if (r.phase === 'buy') {
      r.phaseTimer -= dt;
      if (r.phaseTimer <= 0) {
        r.phase = 'combat';
        r.phaseTimer = r.customConfig.roundTimeSec || 95;
        r.roundBanner = null;
      }
    } else if (r.phase === 'combat') {
      if (r.mode === 'tactical') {
        if (r.spikeState === 'planted') {
          r.spikeFuseRemaining -= dt;
          if (r.spikeFuseRemaining <= 0) {
            r.spikeState = 'detonated';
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

      // Simple Host AI Bot movement & combat for bot-filled slots
      this.stepHostBots(dt);
    } else if (r.phase === 'roundEnd') {
      r.phaseTimer -= dt;
      if (r.phaseTimer <= 0) {
        this.startNextRoundInHostRoom();
        return;
      }
    }

    this.broadcastSnapshot();
  }

  private stepHostBots(dt: number): void {
    const r = this.hostState;
    if (!r) return;
    const map = MAPS_DATA[r.mapId] || MAPS_DATA.ascent;
    const adapter = this.getActiveAdapter();
    const waypoints =
      adapter && adapter.waypoints.length > 0
        ? adapter.waypoints
        : map.waypoints.map((w) => ({ id: w.id, x: w.x, y: 0, z: w.z, neighbors: w.neighbors || [] }));
    const allPlayers = Array.from(r.players.values()).filter((p) => p.role === 'player' && p.alive);
    const diffAcc =
      r.customConfig.botDifficulty === 'hard'
        ? 0.34
        : r.customConfig.botDifficulty === 'easy'
        ? 0.14
        : 0.22;

    const hasLos = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean => {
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

    const pickNextWaypoint = (bot: NetPlayerState, brain: HostBotBrain) => {
      if (waypoints.length === 0) return;
      const current = brain.waypointId ? waypoints.find((w) => w.id === brain.waypointId) : null;
      let candidates = current
        ? current.neighbors
            .map((id) => waypoints.find((w) => w.id === id))
            .filter((w): w is { id: string; x: number; y: number; z: number; neighbors: string[] } =>
              Boolean(w && w.id !== brain.lastWaypointId)
            )
        : [];
      // Filter to unobstructed LOS corridors from bot's current position
      const clearCands = candidates.filter((w) =>
        hasLos(bot.x, bot.y + 1.0, bot.z, w.x, w.y + 1.0, w.z)
      );
      if (clearCands.length > 0) {
        candidates = clearCands;
      } else {
        const nearbyClear = waypoints.filter((w) => {
          if (w.id === brain.waypointId || w.id === brain.lastWaypointId) return false;
          const d = Math.hypot(w.x - bot.x, w.z - bot.z);
          return d >= 2.0 && d <= 28 && hasLos(bot.x, bot.y + 1.0, bot.z, w.x, w.y + 1.0, w.z);
        });
        candidates = nearbyClear.length > 0 ? nearbyClear : waypoints.filter((w) => w.id !== brain.waypointId);
      }
      if (candidates.length === 0) candidates = waypoints;

      // Bias toward spike when planted or toward bomb sites in tactical mode
      const sites = adapter && adapter.sites.length > 0 ? adapter.sites : map.sites;
      const targetObj =
        r.phase === 'planted'
          ? { x: r.spikePos.x, z: r.spikePos.z }
          : sites.length > 0
          ? sites[Math.floor(Math.random() * sites.length)]
          : { x: 0, z: 0 };

      const scored = candidates
        .map((w) => ({
          w,
          score: Math.hypot(w.x - targetObj.x, w.z - targetObj.z) * 0.45 + Math.random() * 8.0,
        }))
        .sort((a, b) => a.score - b.score);

      const chosen = scored[Math.floor(Math.random() * Math.min(3, scored.length))].w;
      brain.lastWaypointId = brain.waypointId;
      brain.waypointId = chosen.id;
      brain.waypointX = chosen.x;
      brain.waypointY = chosen.y;
      brain.waypointZ = chosen.z;
    };

    for (const bot of allPlayers) {
      if (!bot.isBot) continue;
      const brain = r.botBrains.get(bot.id);
      if (!brain) continue;

      brain.decisionTimer -= dt;
      brain.fireCooldown -= dt;

      // Pick nearest enemy WITH REAL LINE-OF-SIGHT (never see or shoot through walls!)
      let nearest: NetPlayerState | null = null;
      let bestDist = 30;
      for (const other of allPlayers) {
        if (other.id === bot.id) continue;
        if (r.mode !== 'deathmatch' && other.team === bot.team) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < bestDist && hasLos(bot.x, bot.y + 1.45, bot.z, other.x, other.y + 1.35, other.z)) {
          bestDist = d;
          nearest = other;
        }
      }

      if (nearest && bot.blindTimer <= 0) {
        const ex = nearest.x - bot.x;
        const ez = nearest.z - bot.z;
        bot.yaw = Math.atan2(-ex, -ez);

        // Combat strafe strictly constrained by wall collision
        if (brain.decisionTimer <= 0) {
          brain.decisionTimer = 0.65 + Math.random() * 0.75;
          brain.strafeDir *= -1;
        }
        if (bestDist > 5.0 && brain.fireCooldown > 0.16) {
          const sideSpd = 1.65 * dt;
          const sx = Math.cos(bot.yaw) * brain.strafeDir * sideSpd;
          const sz = -Math.sin(bot.yaw) * brain.strafeDir * sideSpd;
          const res = moveBotSafe(bot, sx, sz);
          if (res.hitWall || res.movedDist < sideSpd * 0.25) {
            brain.strafeDir *= -1;
          } else {
            bot.walkPhase += res.movedDist * 2.4;
          }
        }

        if (brain.fireCooldown <= 0) {
          brain.fireCooldown = 0.55 + Math.random() * 0.65;
          const hit = Math.random() < diffAcc;
          const headshot = hit && Math.random() < 0.22;
          const origin = { x: bot.x, y: bot.y + 1.45, z: bot.z };
          const endPoint = {
            x: nearest.x + (hit ? 0 : (Math.random() - 0.5) * 1.8),
            y: nearest.y + (headshot ? 1.56 : 1.15),
            z: nearest.z + (hit ? 0 : (Math.random() - 0.5) * 1.8),
          };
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
            this.applyAuthoritativeDamage(
              bot,
              nearest,
              bot.weaponId,
              headshot ? 'head' : 'body',
              bestDist
            );
          }
        }
        continue;
      }

      // Navigation along wall-free waypoints with whisker wall-avoidance & stuck recovery
      if (!brain.waypointId) {
        pickNextWaypoint(bot, brain);
      }

      const dx = brain.waypointX - bot.x;
      const dz = brain.waypointZ - bot.z;
      const distWp = Math.hypot(dx, dz);

      if (distWp < 1.9) {
        pickNextWaypoint(bot, brain);
        brain.stuckTimer = 0;
        brain.lastCheckX = bot.x;
        brain.lastCheckZ = bot.z;
        continue;
      }

      brain.stuckTimer += dt;
      if (brain.stuckTimer >= 0.55) {
        const progressed = Math.hypot(bot.x - brain.lastCheckX, bot.z - brain.lastCheckZ);
        brain.lastCheckX = bot.x;
        brain.lastCheckZ = bot.z;
        brain.stuckTimer = 0;
        if (progressed < 0.35) {
          // Pick widest open escape direction using 8-way probe
          let bestAng = Math.atan2(dx, dz) + Math.PI * 0.55;
          let bestClear = -1;
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            const rx = Math.sin(ang);
            const rz = Math.cos(ang);
            const clear = adapter
              ? adapter.probeClearDistance(bot.x, bot.y, bot.z, rx, rz, 6.0)
              : hasFallbackObstacleLos(r.mapId, bot.x, bot.y + 1.0, bot.z, bot.x + rx * 4, bot.y + 1.0, bot.z + rz * 4)
              ? 4.0
              : 0.5;
            if (clear > bestClear) {
              bestClear = clear;
              bestAng = ang;
            }
          }
          brain.avoidYaw = bestAng;
          brain.avoidTimer = 0.75;
          pickNextWaypoint(bot, brain);
        }
      }

      let dirX: number;
      let dirZ: number;
      if (brain.avoidTimer > 0) {
        brain.avoidTimer -= dt;
        dirX = Math.sin(brain.avoidYaw);
        dirZ = Math.cos(brain.avoidYaw);
      } else {
        const baseAng = Math.atan2(dx, dz);
        dirX = dx / distWp;
        dirZ = dz / distWp;
        if (adapter) {
          const fwdClear = adapter.probeClearDistance(bot.x, bot.y, bot.z, dirX, dirZ, 2.2);
          if (fwdClear < 1.35) {
            let bestScore = fwdClear;
            for (const offset of [0.55, -0.55, 1.05, -1.05]) {
              const ang = baseAng + offset;
              const rx = Math.sin(ang);
              const rz = Math.cos(ang);
              const c = adapter.probeClearDistance(bot.x, bot.y, bot.z, rx, rz, 3.2);
              if (c > bestScore + 0.2) {
                bestScore = c;
                dirX = rx;
                dirZ = rz;
              }
            }
          }
        }
      }

      const speed = 4.35;
      const moveRes = moveBotSafe(bot, dirX * speed * dt, dirZ * speed * dt);
      if (moveRes.movedDist > 0.005) {
        bot.walkPhase += moveRes.movedDist * 2.25;
        bot.yaw = Math.atan2(-dirX, -dirZ);
      }
    }
  }

  public disconnect(): void {
    this.manualClose = true;
    this.connected = false;
    this.isHost = false;
    this.lastPingMs = null;

    if (this.hostTickInterval !== null) {
      window.clearInterval(this.hostTickInterval);
      this.hostTickInterval = null;
    }
    if (this.pingInterval !== null) {
      window.clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    this.pendingTimers.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    this.pendingTimers.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    this.guestConns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.guestConns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.hostState = null;
  }
}
