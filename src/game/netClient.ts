import type {
  ChatMessage,
  ClientToServerMessage,
  RoomSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from './netTypes';
import { HostArenaAdapter, PeerJoinOptions, PeerMatchTransport } from './peerMatchTransport';
import type { CustomMatchConfig, GameMode, MapPreference, TacticalPing } from './types';

export interface NetClientCallbacks {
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

export type NetJoinRequest = Extract<ClientToServerMessage, { type: 'room:join' }> & {
  transport?: 'peerjs' | 'websocket';
  hostPeerId?: string;
  preferHost?: boolean;
  autoStartAgentSelect?: boolean;
  expectedHumanCount?: number;
};

/**
 * Hybrid Multiplayer Network Client:
 * - Primary Free Online Mode: PeerJS WebRTC P2P (`transport: 'peerjs'`, zero game-server load)
 * - Optional Fallback: Local WebSocket `/ws` (`transport: 'websocket'`)
 */
export class TacticalNetClient {
  private ws: WebSocket | null = null;
  private peerTransport: PeerMatchTransport | null = null;
  private callbacks: NetClientCallbacks;
  private lastJoinMsg: NetJoinRequest | null = null;
  private manualClose = false;
  public connected = false;
  public transportMode: 'peerjs' | 'websocket' = 'peerjs';

  private bytesSentWindow = 0;
  private bytesRecvWindow = 0;
  private bytesSentPerSec = 0;
  private bytesRecvPerSec = 0;
  private lastWindowResetMs = performance.now();
  private lastPingMs: number | null = null;
  private lastSendAtMs = 0;
  private hostArenaAdapter: HostArenaAdapter | null = null;

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  public setHostArenaAdapter(adapter: HostArenaAdapter | null): void {
    this.hostArenaAdapter = adapter;
    this.peerTransport?.setHostArenaAdapter(adapter);
  }

  public getNetworkStats(): {
    pingMs: number | null;
    packetLossPct?: number | null;
    bytesSentPerSec: number | null;
    bytesRecvPerSec: number | null;
  } {
    if (this.peerTransport) {
      return this.peerTransport.getNetworkStats();
    }
    if (!this.connected) {
      return { pingMs: null, packetLossPct: null, bytesSentPerSec: null, bytesRecvPerSec: null };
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
      pingMs: this.lastPingMs,
      packetLossPct: 0,
      bytesSentPerSec: this.bytesSentPerSec,
      bytesRecvPerSec: this.bytesRecvPerSec,
    };
  }

  public connectAndJoin(joinMsg: NetJoinRequest) {
    this.manualClose = false;
    this.lastJoinMsg = joinMsg;
    const mode = joinMsg.transport || 'peerjs';
    this.transportMode = mode;

    if (mode === 'peerjs') {
      this.connectViaPeerJs(joinMsg);
      return;
    }

    this.connectViaWebSocket(joinMsg);
  }

  private connectViaPeerJs(joinMsg: NetJoinRequest) {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.peerTransport) {
      this.peerTransport.disconnect();
    }
    const peerOpts: PeerJoinOptions = {
      roomId: joinMsg.roomId,
      name: joinMsg.name,
      userId: joinMsg.userId,
      displayTag: joinMsg.displayTag,
      role: joinMsg.role,
      team: joinMsg.team,
      agentId: joinMsg.agentId,
      mode: joinMsg.mode,
      queueType: joinMsg.queueType,
      isCompetitive: joinMsg.isCompetitive,
      fillBots: joinMsg.fillBots,
      mapPref: joinMsg.mapPref,
      initialMapId: joinMsg.initialMapId,
      visibility: joinMsg.visibility,
      customConfig: joinMsg.customConfig,
      hostPeerId: joinMsg.hostPeerId,
      preferHost: joinMsg.preferHost,
      autoStartAgentSelect: joinMsg.autoStartAgentSelect,
      expectedHumanCount: joinMsg.expectedHumanCount,
      partyId: joinMsg.partyId,
    };
    const transport = new PeerMatchTransport({
      onWelcome: (clientId, snap) => {
        this.connected = true;
        this.callbacks.onWelcome(clientId, snap);
      },
      onSnapshot: (snap) => this.callbacks.onSnapshot(snap),
      onTracer: (m) => this.callbacks.onTracer(m),
      onReload: (m) => this.callbacks.onReload?.(m),
      onHitConfirm: (m) => this.callbacks.onHitConfirm(m),
      onDamaged: (m) => this.callbacks.onDamaged(m),
      onAbilityFx: (m) => this.callbacks.onAbilityFx(m),
      onChat: (c) => this.callbacks.onChat(c),
      onPingSync: (p) => this.callbacks.onPingSync?.(p),
      onKicked: (reason) => this.callbacks.onKicked?.(reason),
      onError: (e) => this.callbacks.onError?.(e),
      onDisconnect: () => {
        this.connected = false;
        if (!this.manualClose) this.callbacks.onDisconnect();
      },
    });
    this.peerTransport = transport;
    if (this.hostArenaAdapter) {
      transport.setHostArenaAdapter(this.hostArenaAdapter);
    }
    transport.connectAndJoin(peerOpts);
  }

  private connectViaWebSocket(joinMsg: NetJoinRequest) {
    if (this.peerTransport) {
      this.peerTransport.disconnect();
      this.peerTransport = null;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send(joinMsg);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.lastWindowResetMs = performance.now();
      if (this.lastJoinMsg) {
        this.send(this.lastJoinMsg);
      }
    };

    ws.onmessage = (ev) => {
      const raw = String(ev.data);
      this.bytesRecvWindow += raw.length;
      if (this.lastSendAtMs > 0) {
        const delta = performance.now() - this.lastSendAtMs;
        if (delta > 0 && delta < 2500) {
          this.lastPingMs =
            this.lastPingMs === null
              ? Math.round(delta)
              : Math.round(this.lastPingMs * 0.75 + delta * 0.25);
        }
        this.lastSendAtMs = 0;
      }

      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(raw) as ServerToClientMessage;
      } catch {
        return;
      }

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
          this.callbacks.onPingSync?.(Array.isArray(msg.pings) ? msg.pings : []);
          break;
        case 'room:kicked':
          this.callbacks.onKicked?.(msg.reason);
          this.callbacks.onError?.(msg.reason);
          break;
        case 'room:error':
          this.callbacks.onError?.(msg.message);
          break;
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.lastPingMs = null;
      this.ws = null;
      if (!this.manualClose) {
        this.callbacks.onDisconnect();
      }
    };
  }

  public send(msg: ClientToServerMessage) {
    if (this.peerTransport) {
      this.peerTransport.send(msg);
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify(msg);
      this.bytesSentWindow += payload.length;
      if (this.lastSendAtMs === 0) {
        this.lastSendAtMs = performance.now();
      }
      this.ws.send(payload);
    }
  }

  public disconnect() {
    this.manualClose = true;
    this.connected = false;
    this.lastPingMs = null;
    if (this.peerTransport) {
      this.peerTransport.disconnect();
      this.peerTransport = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public static async fetchRooms(): Promise<RoomSummary[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      return data.rooms || [];
    } catch {
      return [];
    }
  }

  public static async createRoom(params: {
    roomId?: string;
    mode: GameMode;
    fillBots: boolean;
    mapPref?: MapPreference;
    customConfig?: Partial<CustomMatchConfig>;
  }): Promise<RoomSummary | null> {
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { room?: RoomSummary };
      return data.room || null;
    } catch {
      return null;
    }
  }

  public static async quickMatch(params: {
    mode: GameMode;
    fillBots: boolean;
    mapPref?: MapPreference;
  }): Promise<{ room: RoomSummary; matchedExisting: boolean } | null> {
    try {
      const res = await fetch('/api/matchmaking/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        room?: RoomSummary;
        matchedExisting?: boolean;
      };
      if (!data.room) return null;
      return { room: data.room, matchedExisting: Boolean(data.matchedExisting) };
    } catch {
      return null;
    }
  }
}
