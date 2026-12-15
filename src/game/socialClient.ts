import type {
  OnlineBackendMode,
  PartyMember,
  PartyState,
  RoomInvite,
  SocialClientMessage,
  SocialServerMessage,
  SocialStateSnapshot,
  SocialStatus,
} from './netTypes';
import { isSupabaseActive } from './supabaseConfig';
import {
  DUPLICATE_USER_TAG_PAIR_ERROR,
  hasDuplicateUserIdTagInList,
  normalizeProfileName,
  normalizeProfileTag,
  type ProfileSaveResult,
  SupabaseSocialService,
  type UserIdTagEntry,
} from './supabaseOnline';
import type { GameMode, MapId } from './types';

export {
  DUPLICATE_USER_TAG_PAIR_ERROR,
  hasDuplicateUserIdTagInList,
  type ProfileSaveResult,
  type UserIdTagEntry,
};

const STORAGE_ID_KEY = 'rp_social_user_id_v1';
const STORAGE_TAG_KEY = 'rp_social_user_tag_v1';
const STORAGE_NAME_KEY = 'rp_social_player_name_v1';
const STORAGE_PROFILE_SETUP_KEY = 'rp_social_profile_setup_done_v1';

export function sanitizePlayerTag(rawTag: string): string {
  const cleaned = normalizeProfileTag(rawTag);
  return cleaned.length >= 2 ? cleaned : 'JP1';
}

export async function saveProfileToBackendApi(
  userId: string,
  name: string,
  tag: string
): Promise<ProfileSaveResult> {
  try {
    const res = await fetch('/api/social/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, name, tag }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Static-only hosting (no Express backend) -> allow Supabase/local flow to proceed
      return { ok: true };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      code?: string;
      message?: string;
    };
    if (res.status === 409 || data.ok === false) {
      return {
        ok: false,
        error: data.message || DUPLICATE_USER_TAG_PAIR_ERROR,
      };
    }
    return { ok: true };
  } catch {
    // Network/offline fallback when no local Express API is reachable
    return { ok: true };
  }
}

export function getOrCreateLocalSocialIdentity(): {
  userId: string;
  tag: string;
  savedName: string;
  profileConfigured: boolean;
} {
  let userId = '';
  let tag = '';
  let savedName = '';
  let profileConfigured = false;
  try {
    userId = localStorage.getItem(STORAGE_ID_KEY) || '';
    tag = localStorage.getItem(STORAGE_TAG_KEY) || '';
    savedName = localStorage.getItem(STORAGE_NAME_KEY) || '';
    profileConfigured = localStorage.getItem(STORAGE_PROFILE_SETUP_KEY) === '1';
    if (!userId) {
      userId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(STORAGE_ID_KEY, userId);
    }
    if (!tag || !/^[A-Z0-9]{2,5}$/.test(tag)) {
      tag = String(Math.floor(1000 + Math.random() * 9000));
      localStorage.setItem(STORAGE_TAG_KEY, tag);
    }
    if (!savedName) {
      savedName = `AGENT-${Math.floor(10 + Math.random() * 89)}`;
      localStorage.setItem(STORAGE_NAME_KEY, savedName);
    }
  } catch {
    userId = userId || `u_${Math.random().toString(36).slice(2, 10)}`;
    tag = tag || String(Math.floor(1000 + Math.random() * 9000));
    savedName = savedName || `AGENT-${Math.floor(10 + Math.random() * 89)}`;
  }
  return { userId, tag, savedName, profileConfigured };
}

export function saveLocalPlayerName(name: string) {
  try {
    localStorage.setItem(STORAGE_NAME_KEY, name);
  } catch {
    // ignore storage quota errors
  }
}

export function saveLocalPlayerProfile(name: string, tag: string): {
  cleanName: string;
  cleanTag: string;
} {
  const cleanName = name.trim().slice(0, 16) || 'AGENT';
  const cleanTag = sanitizePlayerTag(tag);
  try {
    localStorage.setItem(STORAGE_NAME_KEY, cleanName);
    localStorage.setItem(STORAGE_TAG_KEY, cleanTag);
    localStorage.setItem(STORAGE_PROFILE_SETUP_KEY, '1');
  } catch {
    // ignore storage quota errors
  }
  return { cleanName, cleanTag };
}

export function setActiveLocalSocialIdentity(identity: {
  userId: string;
  name: string;
  tag: string;
  profileConfigured?: boolean;
}): {
  userId: string;
  tag: string;
  savedName: string;
  profileConfigured: boolean;
} {
  const cleanUserId =
    identity.userId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) ||
    `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanName = identity.name.trim().replace(/#/g, '').slice(0, 16) || 'AGENT';
  const cleanTag = sanitizePlayerTag(identity.tag);
  const configured = identity.profileConfigured !== false;
  try {
    localStorage.setItem(STORAGE_ID_KEY, cleanUserId);
    localStorage.setItem(STORAGE_NAME_KEY, cleanName);
    localStorage.setItem(STORAGE_TAG_KEY, cleanTag);
    localStorage.setItem(STORAGE_PROFILE_SETUP_KEY, configured ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
  return {
    userId: cleanUserId,
    tag: cleanTag,
    savedName: cleanName,
    profileConfigured: configured,
  };
}

export function generateFreshAccountUserId(): string {
  return `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface SocialClientCallbacks {
  onState: (state: SocialStateSnapshot) => void;
  onNotice?: (message: string, tone: 'info' | 'success' | 'error') => void;
  onInviteReceived?: (invite: RoomInvite) => void;
  onPartyMatchLaunch?: (payload: {
    roomCode: string;
    hostPeerId: string;
    mapId: MapId;
    mode: GameMode;
    autoStartAgentSelect: boolean;
  }) => void;
}

/**
 * Hybrid Social Client:
 * 1) Uses Supabase (`profiles`, `friendships`, `party_invites`, Realtime Presence & Party channels) when configured.
 * 2) Automatically falls back to local WebSocket `/ws-social` or offline Local Guest Mode when Supabase is unconfigured/offline.
 */
export class TacticalSocialClient {
  private ws: WebSocket | null = null;
  private supabaseSocial: SupabaseSocialService | null = null;
  private backendMode: OnlineBackendMode = 'guest_offline';
  private callbacks: SocialClientCallbacks;
  private userId: string;
  private tag: string;
  private name: string;
  private cardId?: string;
  private peerId: string;
  private lastPresence: {
    status: SocialStatus;
    roomId?: string;
    mapId?: MapId;
    mode?: GameMode;
  } = { status: 'online' };
  private disposed = false;
  private reconnectTimer: number | null = null;
  private visibilityListener: (() => void) | null = null;
  private localPartyMembers: PartyMember[] = [];
  private knownUsers: UserIdTagEntry[] = [];
  private manualAway = false;

  constructor(
    identity: { userId: string; tag: string; name: string; cardId?: string },
    callbacks: SocialClientCallbacks
  ) {
    this.userId = identity.userId;
    this.tag = identity.tag;
    this.name = identity.name;
    this.cardId = identity.cardId;
    this.peerId = `valp-${identity.userId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
    this.callbacks = callbacks;
    this.localPartyMembers = [this.buildSelfPartyMember()];
  }

  private captureKnownUsers(state: SocialStateSnapshot) {
    const map = new Map<string, UserIdTagEntry>();
    for (const u of [...state.onlineUsers, ...state.friends]) {
      if (u.userId) {
        map.set(u.userId, { userId: u.userId, name: u.name, tag: u.tag });
      }
    }
    for (const m of state.party?.members || []) {
      if (m.userId) {
        map.set(m.userId, { userId: m.userId, name: m.name, tag: m.tag });
      }
    }
    this.knownUsers = Array.from(map.values());
  }

  private buildSelfPartyMember(): PartyMember {
    return {
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      displayTag: `${this.name}#${this.tag}`,
      isLeader: true,
      ready: true,
      status: this.lastPresence.status,
      peerId: this.peerId,
      cardId: this.cardId,
    };
  }

  public getPeerId(): string {
    return this.supabaseSocial?.getPeerId() || this.peerId;
  }

  public getBackendMode(): OnlineBackendMode {
    return this.backendMode;
  }

  public getPartyState(): PartyState {
    if (this.supabaseSocial) {
      return this.supabaseSocial.getPartyState();
    }
    this.localPartyMembers[0] = this.buildSelfPartyMember();
    return {
      partyId: `party_${this.userId}`,
      leaderId: this.userId,
      members: [...this.localPartyMembers],
    };
  }

  public connect() {
    if (this.disposed) return;

    if (isSupabaseActive()) {
      this.backendMode = 'supabase';
    }

    // Emit immediate baseline profile so UI renders Player#TAG right away even before network connects
    this.emitGuestFallbackState();

    // Auto-away on browser tab hidden
    if (!this.visibilityListener) {
      this.visibilityListener = () => {
        if (this.manualAway) return;
        if (document.hidden && this.lastPresence.status === 'online') {
          this.pushPresenceInternal('away');
        } else if (!document.hidden && this.lastPresence.status === 'away') {
          this.pushPresenceInternal('online');
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }

    if (isSupabaseActive()) {
      void this.connectSupabaseWithFallback();
    } else {
      this.connectLocalWs();
    }
  }

  private async connectSupabaseWithFallback() {
    const svc = new SupabaseSocialService(
      { userId: this.userId, name: this.name, tag: this.tag, cardId: this.cardId },
      {
        onState: (st) => {
          this.backendMode = 'supabase';
          this.captureKnownUsers(st);
          this.callbacks.onState(st);
        },
        onNotice: (m, t) => this.callbacks.onNotice?.(m, t),
        onInviteReceived: (inv) => this.callbacks.onInviteReceived?.(inv),
        onPartyMatchLaunch: (p) => this.callbacks.onPartyMatchLaunch?.(p),
      }
    );
    const connected = await svc.connect();
    if (this.disposed) {
      svc.dispose();
      return;
    }
    if (connected) {
      this.supabaseSocial = svc;
      this.backendMode = 'supabase';
      return;
    }
    svc.dispose();
    // Supabase tables uninitialized or offline -> seamlessly fall back
    this.connectLocalWs();
  }

  private emitGuestFallbackState() {
    const displayTag = `${this.name}#${this.tag}`;
    this.callbacks.onState({
      me: {
        userId: this.userId,
        name: this.name,
        tag: this.tag,
        displayTag,
        status: this.lastPresence.status,
        peerId: this.peerId,
        partyId: `party_${this.userId}`,
        roomId: this.lastPresence.roomId,
        mapId: this.lastPresence.mapId,
        mode: this.lastPresence.mode,
        cardId: this.cardId,
        lastSeen: Date.now(),
      },
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      onlineUsers: [],
      pendingInvites: [],
      party: this.getPartyState(),
      backendMode: this.backendMode,
    });
  }

  private connectLocalWs() {
    if (this.disposed) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws-social`);
      this.ws = ws;

      ws.onopen = () => {
        this.backendMode = 'local_ws';
        this.sendWs({
          type: 'social:auth',
          userId: this.userId,
          name: this.name,
          tag: this.tag,
          cardId: this.cardId,
        });
        if (this.lastPresence.status !== 'online' || this.lastPresence.roomId) {
          this.sendWs({
            type: 'social:presence',
            ...this.lastPresence,
            cardId: this.cardId,
          });
        }
      };

      ws.onmessage = (ev) => {
        let msg: SocialServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as SocialServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'social:state') {
          this.captureKnownUsers(msg.state);
          this.callbacks.onState({
            ...msg.state,
            party: msg.state.party || this.getPartyState(),
            backendMode: 'local_ws',
          });
        } else if (msg.type === 'social:notice') {
          this.callbacks.onNotice?.(msg.message, msg.tone || 'info');
        } else if (msg.type === 'social:inviteReceived') {
          this.callbacks.onInviteReceived?.(msg.invite);
        } else if (msg.type === 'social:profileResult' && !msg.ok && msg.message) {
          this.callbacks.onNotice?.(msg.message, 'error');
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.backendMode === 'local_ws') {
          this.backendMode = 'guest_offline';
        }
        if (!this.disposed) {
          if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.supabaseSocial) this.connectLocalWs();
          }, 4500);
        }
      };
    } catch {
      this.backendMode = 'guest_offline';
      this.emitGuestFallbackState();
    }
  }

  public async updateName(name: string): Promise<ProfileSaveResult> {
    const clean = normalizeProfileName(name) || 'AGENT';
    if (clean === this.name) return { ok: true };
    return this.updateProfile(clean, this.tag);
  }

  public async updateProfile(name: string, tag: string): Promise<ProfileSaveResult> {
    const cleanName = normalizeProfileName(name) || 'AGENT';
    const cleanTag = sanitizePlayerTag(tag);

    // 1. クライアント側で既に把握している他ユーザーとの完全一致ペアチェック
    if (hasDuplicateUserIdTagInList(this.knownUsers, this.userId, cleanName, cleanTag)) {
      this.callbacks.onNotice?.(DUPLICATE_USER_TAG_PAIR_ERROR, 'error');
      return { ok: false, error: DUPLICATE_USER_TAG_PAIR_ERROR };
    }

    // 2. バックエンド／Supabase側で保存直前の重複チェックを実行（重複時は保存を中断）
    if (this.supabaseSocial) {
      const supRes = await this.supabaseSocial.updateProfile(cleanName, cleanTag);
      if (!supRes.ok) {
        return supRes;
      }
      saveLocalPlayerProfile(cleanName, cleanTag);
      this.name = cleanName;
      this.tag = cleanTag;
      this.callbacks.onNotice?.(`プロフィールを ${cleanName}#${cleanTag} に保存しました`, 'success');
      return { ok: true };
    }

    const apiRes = await saveProfileToBackendApi(this.userId, cleanName, cleanTag);
    if (!apiRes.ok) {
      const errMsg = apiRes.error || DUPLICATE_USER_TAG_PAIR_ERROR;
      this.callbacks.onNotice?.(errMsg, 'error');
      return { ok: false, error: errMsg };
    }

    // 3. 重複がないことが確認できた場合のみローカル設定へ保存・反映
    saveLocalPlayerProfile(cleanName, cleanTag);
    this.name = cleanName;
    this.tag = cleanTag;
    this.sendWs({
      type: 'social:auth',
      userId: this.userId,
      name: cleanName,
      tag: cleanTag,
      cardId: this.cardId,
    });
    this.emitGuestFallbackState();
    this.callbacks.onNotice?.(`プロフィールを ${cleanName}#${cleanTag} に設定しました`, 'success');
    return { ok: true };
  }

  public updateCardId(cardId: string) {
    const clean = cardId.trim().slice(0, 64);
    if (!clean || clean === this.cardId) return;
    this.cardId = clean;
    if (this.supabaseSocial) {
      void this.supabaseSocial.updateCardId(clean);
      return;
    }
    this.sendWs({
      type: 'social:presence',
      ...this.lastPresence,
      cardId: this.cardId,
    });
    if (this.backendMode === 'guest_offline') {
      this.emitGuestFallbackState();
    }
  }

  public setManualAway(away: boolean) {
    this.manualAway = away;
    const nextStatus: SocialStatus = away ? 'away' : 'online';
    this.pushPresenceInternal(nextStatus);
  }

  private pushPresenceInternal(status: SocialStatus) {
    this.lastPresence = { ...this.lastPresence, status };
    if (this.supabaseSocial) {
      void this.supabaseSocial.updatePresence(
        status,
        this.lastPresence.roomId,
        this.lastPresence.mapId,
        this.lastPresence.mode
      );
      return;
    }
    this.sendWs({
      type: 'social:presence',
      ...this.lastPresence,
      cardId: this.cardId,
    });
    if (this.backendMode === 'guest_offline') {
      this.emitGuestFallbackState();
    }
  }

  public updatePresence(
    status: SocialStatus,
    roomId?: string,
    mapId?: MapId,
    mode?: GameMode
  ) {
    const effectiveStatus = this.manualAway && status === 'online' ? 'away' : status;
    this.lastPresence = { status: effectiveStatus, roomId, mapId, mode };
    if (this.supabaseSocial) {
      void this.supabaseSocial.updatePresence(effectiveStatus, roomId, mapId, mode);
      return;
    }
    this.sendWs({
      type: 'social:presence',
      status: effectiveStatus,
      roomId,
      mapId,
      mode,
      cardId: this.cardId,
    });
    if (this.backendMode === 'guest_offline') {
      this.emitGuestFallbackState();
    }
  }

  public sendFriendRequest(targetQuery: string) {
    const q = targetQuery.trim();
    if (!q) return;
    if (this.supabaseSocial) {
      void this.supabaseSocial.sendFriendRequest(q);
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs({ type: 'social:friendRequest', targetQuery: q });
    } else {
      this.callbacks.onNotice?.(
        '現在ローカルゲストモードです。Supabase接続情報を設定するとオンラインフレンド申請が利用できます。',
        'info'
      );
    }
  }

  public respondFriendRequest(requestId: string, accept: boolean) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.respondFriendRequest(requestId, accept);
      return;
    }
    this.sendWs({ type: 'social:friendRespond', requestId, accept });
  }

  public removeFriend(targetUserId: string) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.removeFriend(targetUserId);
      return;
    }
    this.sendWs({ type: 'social:friendRemove', targetUserId });
  }

  public inviteFriendToParty(targetUserId: string, mode: GameMode, mapId: MapId) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.inviteToPartyOrRoom({
        targetUserId,
        kind: 'party',
        mode,
        mapId,
      });
      return;
    }
    // Fallback to room invite when on local WS
    this.sendWs({
      type: 'social:invite',
      targetUserId,
      roomId: `PARTY-${this.tag}`,
      mode,
      mapId,
    });
  }

  public inviteFriend(
    targetUserId: string,
    roomId: string,
    mode: GameMode,
    mapId: MapId,
    hostPeerId?: string
  ) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.inviteToPartyOrRoom({
        targetUserId,
        kind: 'room',
        roomId,
        hostPeerId,
        mode,
        mapId,
      });
      return;
    }
    this.sendWs({ type: 'social:invite', targetUserId, roomId, mode, mapId });
  }

  public acceptPartyInvite(invite: RoomInvite) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.acceptPartyInvite(invite);
      return;
    }
    this.dismissInvite(invite.id);
  }

  public leaveParty() {
    if (this.supabaseSocial) {
      this.supabaseSocial.leaveParty();
    }
  }

  public broadcastPartyLaunch(payload: {
    roomCode: string;
    hostPeerId: string;
    mapId: MapId;
    mode: GameMode;
    autoStartAgentSelect: boolean;
  }) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.broadcastPartyLaunch(payload);
    }
  }

  public dismissInvite(inviteId: string) {
    if (this.supabaseSocial) {
      void this.supabaseSocial.dismissInvite(inviteId);
      return;
    }
    this.sendWs({ type: 'social:dismissInvite', inviteId });
  }

  private sendWs(msg: SocialClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public switchIdentity(identity: { userId: string; name: string; tag: string }) {
    const cleanName = normalizeProfileName(identity.name) || 'AGENT';
    const cleanTag = sanitizePlayerTag(identity.tag);
    this.userId = identity.userId;
    this.name = cleanName;
    this.tag = cleanTag;
    this.peerId = `valp-${identity.userId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
    this.localPartyMembers = [this.buildSelfPartyMember()];
    setActiveLocalSocialIdentity({
      userId: this.userId,
      name: cleanName,
      tag: cleanTag,
      profileConfigured: true,
    });

    if (this.supabaseSocial) {
      this.supabaseSocial.dispose();
      this.supabaseSocial = null;
      this.emitGuestFallbackState();
      void this.connectSupabaseWithFallback();
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'social:auth',
        userId: this.userId,
        name: this.name,
        tag: this.tag,
      });
    }
    this.emitGuestFallbackState();
  }

  public dispose() {
    this.disposed = true;
    if (this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.supabaseSocial) {
      this.supabaseSocial.dispose();
      this.supabaseSocial = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
