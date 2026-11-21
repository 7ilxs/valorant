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

interface HostBotBrain {
  waypointX: number;
  waypointZ: number;
  fireCooldown: number;
  decisionTimer: number;
  strafeDir: number;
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

function getSpawnPoint(mapId: MapId, team: Team, index: number): { x: number; y: number; z: number; yaw: number } {
  const map = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const list = team === 'attackers' ? map.attackerSpawns : map.defenderSpawns;
  const pt = list[index % Math.max(1, list.length)] || { x: 0, z: team === 'attackers' ? 28 : -28 };
  const yaw = team === 'attackers' ? 0 : Math.PI;
  return { x: pt.x, y: 0, z: pt.z, yaw };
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
        const sp = getSpawnPoint(r.mapId, team, i + 1);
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
          waypointX: sp.x,
          waypointZ: sp.z,
          fireCooldown: 0.8 + Math.random() * 0.8,
          decisionTimer: 0.5 + Math.random(),
          strafeDir: Math.random() > 0.5 ? 1 : -1,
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
    r.players.forEach((p) => {
      if (p.role !== 'player') return;
      const idx = p.team === 'attackers' ? atkIdx++ : defIdx++;
      const sp = getSpawnPoint(r.mapId, p.team, idx);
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
            const sp = getSpawnPoint(this.hostState.mapId, target.team, Math.floor(Math.random() * 5));
            target.alive = true;
            target.hp = 100;
            target.shield = 50;
            target.x = sp.x;
            target.y = sp.y;
            target.z = sp.z;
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
      const sp = getSpawnPoint(r.mapId, team, r.players.size);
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
    const allPlayers = Array.from(r.players.values()).filter((p) => p.role === 'player' && p.alive);
    const diffAcc =
      r.customConfig.botDifficulty === 'hard'
        ? 0.34
        : r.customConfig.botDifficulty === 'easy'
        ? 0.14
        : 0.22;

    for (const bot of allPlayers) {
      if (!bot.isBot) continue;
      const brain = r.botBrains.get(bot.id);
      if (!brain) continue;

      brain.decisionTimer -= dt;
      brain.fireCooldown -= dt;

      // Pick nearest enemy
      let nearest: NetPlayerState | null = null;
      let bestDist = Infinity;
      for (const other of allPlayers) {
        if (other.id === bot.id) continue;
        if (r.mode !== 'deathmatch' && other.team === bot.team) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = other;
        }
      }

      if (brain.decisionTimer <= 0) {
        brain.decisionTimer = 1.6 + Math.random() * 1.4;
        brain.strafeDir = Math.random() > 0.5 ? 1 : -1;
        if (nearest && bestDist < 34) {
          brain.waypointX = nearest.x + (Math.random() - 0.5) * 6;
          brain.waypointZ = nearest.z + (Math.random() - 0.5) * 6;
        } else {
          const site = map.sites[Math.floor(Math.random() * map.sites.length)];
          brain.waypointX = (site?.x ?? 0) + (Math.random() - 0.5) * 10;
          brain.waypointZ = (site?.z ?? 0) + (Math.random() - 0.5) * 10;
        }
      }

      // Move toward waypoint or strafe when fighting
      const dx = brain.waypointX - bot.x;
      const dz = brain.waypointZ - bot.z;
      const distWp = Math.hypot(dx, dz);
      const speed = 4.4;
      if (distWp > 1.2) {
        const nx = dx / distWp;
        const nz = dz / distWp;
        bot.x = Math.max(-42, Math.min(42, bot.x + nx * speed * dt));
        bot.z = Math.max(-42, Math.min(42, bot.z + nz * speed * dt));
        bot.walkPhase += dt * 7.5;
        if (!nearest || bestDist > 26) {
          bot.yaw = Math.atan2(-nx, -nz);
        }
      }

      if (nearest && bestDist < 26) {
        const ex = nearest.x - bot.x;
        const ez = nearest.z - bot.z;
        bot.yaw = Math.atan2(-ex, -ez);
        if (brain.fireCooldown <= 0) {
          brain.fireCooldown = 0.55 + Math.random() * 0.65;
          const hit = Math.random() < diffAcc;
          const headshot = hit && Math.random() < 0.22;
          const origin = { x: bot.x, y: 1.45, z: bot.z };
          const endPoint = {
            x: nearest.x + (hit ? 0 : (Math.random() - 0.5) * 1.8),
            y: headshot ? 1.56 : 1.15,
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
