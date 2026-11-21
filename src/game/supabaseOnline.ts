import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { MAP_IDS, MAPS_DATA } from './mapsData';
import type {
  FriendRequest,
  MatchmakingStatus,
  PartyMember,
  PartyState,
  RoomInvite,
  SocialStateSnapshot,
  SocialStatus,
  SocialUserProfile,
} from './netTypes';
import { makeDeterministicRoomPeerId } from './peerMatchTransport';
import { getSupabaseClient, isSupabaseActive, markSupabaseUnavailable } from './supabaseConfig';
import type { GameMode, MapId, MapPreference } from './types';

export interface SupabaseMatchResult {
  roomCode: string;
  hostPeerId: string;
  isHost: boolean;
  mapId: MapId;
  mode: GameMode;
  fillBots: boolean;
  autoStartAgentSelect: boolean;
  fallbackToLocalSolo: boolean;
}

interface ProfileRow {
  id: string;
  username: string;
  tag: string;
  display_tag: string;
  peer_id?: string | null;
  status?: string | null;
  party_id?: string | null;
  room_code?: string | null;
  updated_at?: string | null;
}

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
}

interface PartyInviteRow {
  id: string;
  from_user_id: string;
  from_display_tag: string;
  to_user_id: string;
  party_id: string;
  room_id?: string | null;
  host_peer_id?: string | null;
  mode: GameMode;
  map_id: MapId;
  kind: 'party' | 'room';
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

interface PresencePayload {
  userId: string;
  name: string;
  tag: string;
  displayTag: string;
  status: SocialStatus;
  peerId?: string;
  partyId?: string;
  roomId?: string;
  mapId?: MapId;
  mode?: GameMode;
  updatedAt: number;
}

function pickRandomMap(pref: MapPreference): MapId {
  if (pref !== 'random' && MAPS_DATA[pref]) return pref;
  return MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] || 'ascent';
}

export function generateRoomCode(prefix = 'VAL'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

/**
 * Upserts the player's VALORANT Name#TAG profile into Supabase `profiles` table.
 * Gracefully no-ops if Supabase is unconfigured or offline.
 */
export async function upsertSupabaseProfile(profile: {
  userId: string;
  name: string;
  tag: string;
  peerId?: string;
  status?: SocialStatus;
  partyId?: string;
  roomCode?: string;
}): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const cleanName = profile.name.trim().slice(0, 16) || 'AGENT';
    const cleanTag = profile.tag.trim().replace(/^#/, '').toUpperCase().slice(0, 5) || 'JP1';
    const displayTag = `${cleanName}#${cleanTag}`;
    const { error } = await sb.from('profiles').upsert(
      {
        id: profile.userId,
        username: cleanName,
        tag: cleanTag,
        display_tag: displayTag,
        peer_id: profile.peerId ?? null,
        status: profile.status ?? 'online',
        party_id: profile.partyId ?? null,
        room_code: profile.roomCode ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      // Table missing or network failure -> degrade gracefully without spamming UI errors
      if (error.code === 'PGRST205' || error.message?.toLowerCase().includes('fetch')) {
        markSupabaseUnavailable();
      }
      return false;
    }
    return true;
  } catch {
    markSupabaseUnavailable();
    return false;
  }
}

export interface SupabaseSocialCallbacks {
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
 * Supabase Realtime Presence + Friendships + Live Party Manager.
 * Powers VALORANT-grade friends panel, live online/in-match/away status, and 1-click party invites.
 */
export class SupabaseSocialService {
  private sb: SupabaseClient | null = null;
  private presenceChannel: RealtimeChannel | null = null;
  private dbChannel: RealtimeChannel | null = null;
  private partyChannel: RealtimeChannel | null = null;

  private userId: string;
  private name: string;
  private tag: string;
  private peerId: string;
  private status: SocialStatus = 'online';
  private roomId?: string;
  private mapId?: MapId;
  private mode?: GameMode;
  private partyId: string;
  private partyLeaderId: string;
  private partyMembers = new Map<string, PartyMember>();

  private presenceUsers = new Map<string, PresencePayload>();
  private friendships: FriendshipRow[] = [];
  private profileMap = new Map<string, ProfileRow>();
  private pendingInvites: RoomInvite[] = [];
  private callbacks: SupabaseSocialCallbacks;
  private disposed = false;

  constructor(
    identity: { userId: string; name: string; tag: string },
    callbacks: SupabaseSocialCallbacks
  ) {
    this.userId = identity.userId;
    this.name = identity.name;
    this.tag = identity.tag;
    this.peerId = `valp-${identity.userId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
    this.partyId = `party_${identity.userId}`;
    this.partyLeaderId = identity.userId;
    this.callbacks = callbacks;

    this.partyMembers.set(this.userId, this.buildMyPartyMember());
  }

  private get displayTag(): string {
    return `${this.name}#${this.tag}`;
  }

  private buildMyPartyMember(): PartyMember {
    return {
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      displayTag: this.displayTag,
      isLeader: this.partyLeaderId === this.userId,
      ready: true,
      status: this.status,
      peerId: this.peerId,
    };
  }

  public getPeerId(): string {
    return this.peerId;
  }

  public getPartyState(): PartyState {
    this.partyMembers.set(this.userId, this.buildMyPartyMember());
    return {
      partyId: this.partyId,
      leaderId: this.partyLeaderId,
      members: Array.from(this.partyMembers.values()),
    };
  }

  public async connect(): Promise<boolean> {
    if (this.disposed) return false;
    const sb = getSupabaseClient();
    if (!sb) return false;
    this.sb = sb;

    const ok = await upsertSupabaseProfile({
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      peerId: this.peerId,
      status: this.status,
      partyId: this.partyId,
      roomCode: this.roomId,
    });
    if (!ok || this.disposed) return false;

    await this.refreshSocialTables();
    this.subscribeGlobalPresence();
    this.subscribeSocialTables();
    this.joinPartyChannel(this.partyId, this.partyLeaderId);
    this.emitState();
    return true;
  }

  private subscribeGlobalPresence(): void {
    if (!this.sb) return;
    if (this.presenceChannel) {
      void this.sb.removeChannel(this.presenceChannel);
    }
    const ch = this.sb.channel('val-global-presence', {
      config: { presence: { key: this.userId } },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<PresencePayload>();
      this.presenceUsers.clear();
      Object.values(state).forEach((entries) => {
        const latest = entries[entries.length - 1];
        if (latest && latest.userId) {
          this.presenceUsers.set(latest.userId, latest);
        }
      });
      // Update live statuses of party members
      this.partyMembers.forEach((m, uid) => {
        if (uid === this.userId) return;
        const pres = this.presenceUsers.get(uid);
        if (pres) {
          m.status = pres.status;
          m.name = pres.name;
          m.tag = pres.tag;
          m.displayTag = pres.displayTag;
        }
      });
      this.emitState();
    });

    ch.subscribe(async (subStatus) => {
      if (subStatus === 'SUBSCRIBED') {
        await this.trackPresence();
      }
    });

    this.presenceChannel = ch;
  }

  private async trackPresence(): Promise<void> {
    if (!this.presenceChannel) return;
    const payload: PresencePayload = {
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      displayTag: this.displayTag,
      status: this.status,
      peerId: this.peerId,
      partyId: this.partyId,
      roomId: this.roomId,
      mapId: this.mapId,
      mode: this.mode,
      updatedAt: Date.now(),
    };
    try {
      await this.presenceChannel.track(payload);
    } catch {
      // ignore
    }
  }

  private subscribeSocialTables(): void {
    if (!this.sb) return;
    if (this.dbChannel) {
      void this.sb.removeChannel(this.dbChannel);
    }

    const ch = this.sb
      .channel(`val-social-db-${this.userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => {
          void this.refreshSocialTables();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'party_invites',
          filter: `to_user_id=eq.${this.userId}`,
        },
        (payload) => {
          const row = payload.new as PartyInviteRow;
          if (!row || row.status !== 'pending') return;
          const inv: RoomInvite = {
            id: row.id,
            fromUserId: row.from_user_id,
            fromDisplayTag: row.from_display_tag,
            roomId: row.room_id || row.party_id,
            partyId: row.party_id,
            hostPeerId: row.host_peer_id || undefined,
            kind: row.kind,
            mode: row.mode || 'tactical',
            mapId: (row.map_id as MapId) || 'ascent',
            createdAt: new Date(row.created_at).getTime(),
          };
          if (!this.pendingInvites.some((p) => p.id === inv.id)) {
            this.pendingInvites = [inv, ...this.pendingInvites].slice(0, 6);
            this.callbacks.onInviteReceived?.(inv);
            this.emitState();
          }
        }
      )
      .subscribe();

    this.dbChannel = ch;
  }

  private joinPartyChannel(partyId: string, leaderId: string): void {
    if (!this.sb) return;
    if (this.partyChannel) {
      void this.sb.removeChannel(this.partyChannel);
      this.partyChannel = null;
    }

    this.partyId = partyId;
    this.partyLeaderId = leaderId;
    this.partyMembers.clear();
    this.partyMembers.set(this.userId, this.buildMyPartyMember());

    const ch = this.sb.channel(`val-party-${partyId}`, {
      config: { presence: { key: this.userId } },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<PartyMember>();
      this.partyMembers.clear();
      this.partyMembers.set(this.userId, this.buildMyPartyMember());
      Object.values(state).forEach((entries) => {
        const m = entries[entries.length - 1];
        if (m && m.userId) {
          this.partyMembers.set(m.userId, {
            ...m,
            isLeader: m.userId === this.partyLeaderId,
          });
        }
      });
      this.emitState();
    });

    ch.on('broadcast', { event: 'party:launch' }, ({ payload }) => {
      if (!payload || payload.fromUserId === this.userId) return;
      this.callbacks.onPartyMatchLaunch?.({
        roomCode: String(payload.roomCode),
        hostPeerId: String(payload.hostPeerId),
        mapId: (payload.mapId as MapId) || 'ascent',
        mode: (payload.mode as GameMode) || 'tactical',
        autoStartAgentSelect: Boolean(payload.autoStartAgentSelect),
      });
    });

    ch.subscribe(async (subStatus) => {
      if (subStatus === 'SUBSCRIBED') {
        await ch.track(this.buildMyPartyMember());
      }
    });

    this.partyChannel = ch;
    void this.trackPresence();
  }

  public async broadcastPartyLaunch(payload: {
    roomCode: string;
    hostPeerId: string;
    mapId: MapId;
    mode: GameMode;
    autoStartAgentSelect: boolean;
  }): Promise<void> {
    if (!this.partyChannel) return;
    try {
      await this.partyChannel.send({
        type: 'broadcast',
        event: 'party:launch',
        payload: {
          ...payload,
          fromUserId: this.userId,
        },
      });
    } catch {
      // ignore
    }
  }

  public leaveParty(): void {
    const soloPartyId = `party_${this.userId}`;
    this.joinPartyChannel(soloPartyId, this.userId);
    this.callbacks.onNotice?.('パーティーから離脱しました', 'info');
    this.emitState();
  }

  private async refreshSocialTables(): Promise<void> {
    if (!this.sb) return;
    try {
      const [{ data: fRows }, { data: invRows }] = await Promise.all([
        this.sb
          .from('friendships')
          .select('*')
          .or(`requester_id.eq.${this.userId},addressee_id.eq.${this.userId}`),
        this.sb
          .from('party_invites')
          .select('*')
          .eq('to_user_id', this.userId)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      this.friendships = (fRows as FriendshipRow[] | null) || [];
      const relatedIds = new Set<string>([this.userId]);
      this.friendships.forEach((f) => {
        relatedIds.add(f.requester_id);
        relatedIds.add(f.addressee_id);
      });

      if (relatedIds.size > 0) {
        const { data: pRows } = await this.sb
          .from('profiles')
          .select('*')
          .in('id', Array.from(relatedIds));
        ((pRows as ProfileRow[] | null) || []).forEach((p) => {
          this.profileMap.set(p.id, p);
        });
      }

      this.pendingInvites = ((invRows as PartyInviteRow[] | null) || []).map((row) => ({
        id: row.id,
        fromUserId: row.from_user_id,
        fromDisplayTag: row.from_display_tag,
        roomId: row.room_id || row.party_id,
        partyId: row.party_id,
        hostPeerId: row.host_peer_id || undefined,
        kind: row.kind,
        mode: row.mode || 'tactical',
        mapId: (row.map_id as MapId) || 'ascent',
        createdAt: new Date(row.created_at).getTime(),
      }));

      this.emitState();
    } catch {
      // ignore transient network errors
    }
  }

  public async updateProfile(name: string, tag: string): Promise<void> {
    this.name = name.trim().slice(0, 16) || 'AGENT';
    this.tag = tag.trim().replace(/^#/, '').toUpperCase().slice(0, 5) || 'JP1';
    await upsertSupabaseProfile({
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      peerId: this.peerId,
      status: this.status,
      partyId: this.partyId,
      roomCode: this.roomId,
    });
    await this.trackPresence();
    if (this.partyChannel) {
      try {
        await this.partyChannel.track(this.buildMyPartyMember());
      } catch {
        // ignore
      }
    }
    this.emitState();
  }

  public async updatePresence(
    status: SocialStatus,
    roomId?: string,
    mapId?: MapId,
    mode?: GameMode
  ): Promise<void> {
    this.status = status;
    this.roomId = roomId;
    this.mapId = mapId;
    this.mode = mode;
    await this.trackPresence();
    if (this.partyChannel) {
      try {
        await this.partyChannel.track(this.buildMyPartyMember());
      } catch {
        // ignore
      }
    }
    this.emitState();
  }

  public async sendFriendRequest(targetQuery: string): Promise<void> {
    if (!this.sb) return;
    const clean = targetQuery.trim();
    if (!clean) return;
    if (clean.toLowerCase() === this.displayTag.toLowerCase()) {
      this.callbacks.onNotice?.('自分自身にはフレンド申請できません', 'error');
      return;
    }

    const { data: matches } = await this.sb
      .from('profiles')
      .select('*')
      .ilike('display_tag', clean.includes('#') ? clean : `${clean}%`)
      .limit(5);

    const target = ((matches as ProfileRow[] | null) || []).find(
      (p) => p.id !== this.userId
    );
    if (!target) {
      this.callbacks.onNotice?.(
        `プレイヤー「${clean}」が見つかりませんでした（例: 7ilxs#JP1）`,
        'error'
      );
      return;
    }

    const existing = this.friendships.find(
      (f) =>
        (f.requester_id === this.userId && f.addressee_id === target.id) ||
        (f.requester_id === target.id && f.addressee_id === this.userId)
    );
    if (existing) {
      this.callbacks.onNotice?.(
        existing.status === 'accepted'
          ? `${target.display_tag} は既にフレンドです`
          : `${target.display_tag} とは既に申請手続き中です`,
        'info'
      );
      return;
    }

    const { error } = await this.sb.from('friendships').insert({
      requester_id: this.userId,
      addressee_id: target.id,
      status: 'pending',
    });

    if (error) {
      this.callbacks.onNotice?.('フレンド申請の送信に失敗しました', 'error');
      return;
    }
    this.callbacks.onNotice?.(`${target.display_tag} にフレンド申請を送りました`, 'success');
    await this.refreshSocialTables();
  }

  public async respondFriendRequest(requestId: string, accept: boolean): Promise<void> {
    if (!this.sb) return;
    if (accept) {
      await this.sb
        .from('friendships')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('id', requestId);
      this.callbacks.onNotice?.('フレンド申請を承認しました', 'success');
    } else {
      await this.sb.from('friendships').delete().eq('id', requestId);
      this.callbacks.onNotice?.('フレンド申請を拒否しました', 'info');
    }
    await this.refreshSocialTables();
  }

  public async removeFriend(targetUserId: string): Promise<void> {
    if (!this.sb) return;
    await this.sb
      .from('friendships')
      .delete()
      .or(
        `and(requester_id.eq.${this.userId},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${this.userId})`
      );
    this.callbacks.onNotice?.('フレンドを解除しました', 'info');
    await this.refreshSocialTables();
  }

  public async inviteToPartyOrRoom(params: {
    targetUserId: string;
    kind: 'party' | 'room';
    roomId?: string;
    hostPeerId?: string;
    mode: GameMode;
    mapId: MapId;
  }): Promise<void> {
    if (!this.sb) return;
    const { error } = await this.sb.from('party_invites').insert({
      from_user_id: this.userId,
      from_display_tag: this.displayTag,
      to_user_id: params.targetUserId,
      party_id: this.partyId,
      room_id: params.roomId || null,
      host_peer_id: params.hostPeerId || null,
      mode: params.mode,
      map_id: params.mapId,
      kind: params.kind,
      status: 'pending',
    });
    if (error) {
      this.callbacks.onNotice?.('招待の送信に失敗しました', 'error');
      return;
    }
    this.callbacks.onNotice?.(
      params.kind === 'party'
        ? 'パーティー招待を送信しました'
        : `ルーム ${params.roomId} への招待を送信しました`,
      'success'
    );
  }

  public async acceptPartyInvite(invite: RoomInvite): Promise<void> {
    if (this.sb) {
      await this.sb
        .from('party_invites')
        .update({ status: 'accepted' })
        .eq('id', invite.id);
    }
    this.pendingInvites = this.pendingInvites.filter((i) => i.id !== invite.id);
    if (invite.partyId) {
      this.joinPartyChannel(invite.partyId, invite.fromUserId);
      this.callbacks.onNotice?.(`${invite.fromDisplayTag} のパーティーに参加しました`, 'success');
    }
    this.emitState();
  }

  public async dismissInvite(inviteId: string): Promise<void> {
    if (this.sb) {
      await this.sb
        .from('party_invites')
        .update({ status: 'declined' })
        .eq('id', inviteId);
    }
    this.pendingInvites = this.pendingInvites.filter((i) => i.id !== inviteId);
    this.emitState();
  }

  private emitState(): void {
    const toProfile = (uid: string): SocialUserProfile => {
      const pres = this.presenceUsers.get(uid);
      const row = this.profileMap.get(uid);
      return {
        userId: uid,
        name: pres?.name || row?.username || 'AGENT',
        tag: pres?.tag || row?.tag || 'JP1',
        displayTag: pres?.displayTag || row?.display_tag || 'AGENT#JP1',
        status: pres ? pres.status : 'offline',
        peerId: pres?.peerId || row?.peer_id || undefined,
        partyId: pres?.partyId || row?.party_id || undefined,
        roomId: pres?.roomId || row?.room_code || undefined,
        mapId: pres?.mapId,
        mode: pres?.mode,
        lastSeen: pres?.updatedAt || Date.now(),
      };
    };

    const friends: SocialUserProfile[] = [];
    const incomingRequests: FriendRequest[] = [];
    const outgoingRequests: FriendRequest[] = [];

    for (const f of this.friendships) {
      const otherId = f.requester_id === this.userId ? f.addressee_id : f.requester_id;
      const otherProf = toProfile(otherId);
      if (f.status === 'accepted') {
        friends.push(otherProf);
      } else if (f.addressee_id === this.userId) {
        incomingRequests.push({
          id: f.id,
          fromUserId: f.requester_id,
          fromDisplayTag: otherProf.displayTag,
          toUserId: this.userId,
          toDisplayTag: this.displayTag,
          createdAt: new Date(f.created_at).getTime(),
        });
      } else {
        outgoingRequests.push({
          id: f.id,
          fromUserId: this.userId,
          fromDisplayTag: this.displayTag,
          toUserId: f.addressee_id,
          toDisplayTag: otherProf.displayTag,
          createdAt: new Date(f.created_at).getTime(),
        });
      }
    }

    // Sort friends: online/in_lobby/in_match first, away next, offline last
    const order: Record<SocialStatus, number> = {
      online: 0,
      in_lobby: 1,
      in_match: 2,
      away: 3,
      offline: 4,
    };
    friends.sort((a, b) => order[a.status] - order[b.status]);

    const onlineUsers: SocialUserProfile[] = [];
    this.presenceUsers.forEach((p) => {
      if (p.userId !== this.userId) {
        onlineUsers.push(toProfile(p.userId));
      }
    });

    this.callbacks.onState({
      me: {
        userId: this.userId,
        name: this.name,
        tag: this.tag,
        displayTag: this.displayTag,
        status: this.status,
        peerId: this.peerId,
        partyId: this.partyId,
        roomId: this.roomId,
        mapId: this.mapId,
        mode: this.mode,
        lastSeen: Date.now(),
      },
      friends,
      incomingRequests,
      outgoingRequests,
      onlineUsers,
      pendingInvites: [...this.pendingInvites],
      party: this.getPartyState(),
      backendMode: 'supabase',
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.sb) {
      if (this.presenceChannel) void this.sb.removeChannel(this.presenceChannel);
      if (this.dbChannel) void this.sb.removeChannel(this.dbChannel);
      if (this.partyChannel) void this.sb.removeChannel(this.partyChannel);
    }
    this.presenceChannel = null;
    this.dbChannel = null;
    this.partyChannel = null;
  }
}

/**
 * Supabase `custom_rooms` lookup & registration for Custom Games.
 * Works seamlessly even without Supabase via deterministic PeerJS room IDs.
 */
export async function registerOnlineCustomRoom(params: {
  roomCode: string;
  hostUserId: string;
  hostDisplayTag: string;
  mode: GameMode;
  mapPref: MapPreference;
  mapId: MapId;
  fillBots: boolean;
}): Promise<{ roomCode: string; hostPeerId: string }> {
  const hostPeerId = makeDeterministicRoomPeerId(params.roomCode);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from('custom_rooms').upsert(
        {
          room_code: params.roomCode,
          host_user_id: params.hostUserId,
          host_display_tag: params.hostDisplayTag,
          host_peer_id: hostPeerId,
          mode: params.mode,
          map_pref: params.mapPref,
          map_id: params.mapId,
          fill_bots: params.fillBots,
          status: 'lobby',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_code' }
      );
    } catch {
      // ignore -> PeerJS deterministic ID still works
    }
  }
  return { roomCode: params.roomCode, hostPeerId };
}

export async function lookupOnlineCustomRoom(roomCode: string): Promise<{
  roomCode: string;
  hostPeerId: string;
  mode?: GameMode;
  mapPref?: MapPreference;
  mapId?: MapId;
  fillBots?: boolean;
}> {
  const cleanCode = roomCode.trim().toUpperCase();
  const fallbackPeerId = makeDeterministicRoomPeerId(cleanCode);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb
        .from('custom_rooms')
        .select('*')
        .eq('room_code', cleanCode)
        .maybeSingle();
      if (data && data.host_peer_id) {
        return {
          roomCode: cleanCode,
          hostPeerId: String(data.host_peer_id),
          mode: (data.mode as GameMode) || undefined,
          mapPref: (data.map_pref as MapPreference) || undefined,
          mapId: (data.map_id as MapId) || undefined,
          fillBots: typeof data.fill_bots === 'boolean' ? data.fill_bots : undefined,
        };
      }
    } catch {
      // ignore
    }
  }
  return { roomCode: cleanCode, hostPeerId: fallbackPeerId };
}

export interface OnlineCustomRoomListing {
  roomCode: string;
  hostDisplayTag: string;
  hostPeerId: string;
  mode: GameMode;
  mapId: MapId;
  fillBots: boolean;
  updatedAt: number;
}

export async function fetchOnlineCustomRooms(): Promise<OnlineCustomRoomListing[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const cutoff = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data, error } = await sb
      .from('custom_rooms')
      .select('*')
      .gte('updated_at', cutoff)
      .order('updated_at', { ascending: false })
      .limit(20);
    if (error || !data) return [];
    return data.map((row) => ({
      roomCode: String(row.room_code),
      hostDisplayTag: String(row.host_display_tag || 'HOST'),
      hostPeerId: String(row.host_peer_id),
      mode: (row.mode as GameMode) || 'tactical',
      mapId: (row.map_id as MapId) || 'ascent',
      fillBots: Boolean(row.fill_bots),
      updatedAt: new Date(String(row.updated_at)).getTime(),
    }));
  } catch {
    return [];
  }
}

/**
 * Automatic Matchmaking Controller (`matchmaking_queue` + AI Bot Backfill Countdown).
 * - When Supabase is configured: joins `matchmaking_queue`, watches via Realtime, matches real players into
 *   a PeerJS WebRTC room, and automatically backfills unfilled slots with AI bots when the countdown expires.
 * - When Supabase is unconfigured or offline: runs a crisp short search and seamlessly launches an AI bot match.
 */
export class SupabaseMatchmaker {
  private queueRowId: string | null = null;
  private channel: RealtimeChannel | null = null;
  private tickTimer: number | null = null;
  private pollTimer: number | null = null;
  private cancelled = false;
  private matched = false;
  private activeMode: GameMode = 'tactical';
  private activeMapPref: MapPreference = 'random';
  private onMatchedCb: ((res: SupabaseMatchResult) => void) | null = null;
  private onStatusCb: ((st: MatchmakingStatus | null) => void) | null = null;

  public async startQueue(params: {
    userId: string;
    displayTag: string;
    peerId: string;
    partyId?: string;
    mode: GameMode;
    mapPref: MapPreference;
    botBackfillTimeoutSec?: number;
    onStatus: (st: MatchmakingStatus | null) => void;
    onMatched: (res: SupabaseMatchResult) => void;
  }): Promise<void> {
    this.cancel();
    this.cancelled = false;
    this.matched = false;
    this.activeMode = params.mode;
    this.activeMapPref = params.mapPref;
    this.onMatchedCb = params.onMatched;
    this.onStatusCb = params.onStatus;

    const sb = getSupabaseClient();
    const useSupabase = Boolean(sb && isSupabaseActive());
    const timeoutSec = useSupabase ? params.botBackfillTimeoutSec ?? 12 : 3;
    const neededPlayers = params.mode === 'deathmatch' ? 2 : 2;
    let elapsedSec = 0;
    let foundPlayers = 1;

    const pushStatus = (statusText: string) => {
      this.onStatusCb?.({
        active: true,
        mode: params.mode,
        mapPref: params.mapPref,
        elapsedSec,
        botBackfillInSec: Math.max(0, timeoutSec - elapsedSec),
        foundPlayers,
        neededPlayers,
        statusText,
        backend: useSupabase ? 'supabase' : 'guest_offline',
      });
    };

    pushStatus(
      useSupabase
        ? 'オンライン対戦相手を検索中...'
        : 'オフライン/ゲストモード: AIボット対戦を準備中...'
    );

    if (useSupabase && sb) {
      try {
        await upsertSupabaseProfile({
          userId: params.userId,
          name: params.displayTag.split('#')[0] || 'AGENT',
          tag: params.displayTag.split('#')[1] || 'JP1',
          peerId: params.peerId,
        });

        // Clean any stale waiting tickets for this user
        await sb
          .from('matchmaking_queue')
          .update({ status: 'cancelled' })
          .eq('user_id', params.userId)
          .eq('status', 'waiting');

        const { data: inserted, error } = await sb
          .from('matchmaking_queue')
          .insert({
            user_id: params.userId,
            display_tag: params.displayTag,
            peer_id: params.peerId,
            mode: params.mode,
            map_pref: params.mapPref,
            party_id: params.partyId || null,
            status: 'waiting',
          })
          .select('*')
          .single();

        if (!error && inserted) {
          this.queueRowId = inserted.id as string;

          const checkQueue = async () => {
            if (this.cancelled || this.matched || !this.queueRowId) return;
            const { data: myRow } = await sb
              .from('matchmaking_queue')
              .select('*')
              .eq('id', this.queueRowId)
              .maybeSingle();

            if (myRow && myRow.status === 'matched' && myRow.room_code && myRow.host_peer_id) {
              this.completeMatch({
                roomCode: String(myRow.room_code),
                hostPeerId: String(myRow.host_peer_id),
                isHost: false,
                mapId: (myRow.matched_map_id as MapId) || pickRandomMap(params.mapPref),
                mode: params.mode,
                fillBots: true,
                autoStartAgentSelect: true,
                fallbackToLocalSolo: false,
              });
              return;
            }

            // Look for waiting players in same mode within last 45s
            const cutoff = new Date(Date.now() - 45_000).toISOString();
            const { data: waiting } = await sb
              .from('matchmaking_queue')
              .select('*')
              .eq('mode', params.mode)
              .eq('status', 'waiting')
              .gte('created_at', cutoff)
              .order('created_at', { ascending: true })
              .limit(10);

            const list = waiting || [];
            foundPlayers = Math.max(1, list.length);
            pushStatus(
              foundPlayers > 1
                ? `プレイヤー ${foundPlayers}名を発見！マッチ生成中...`
                : 'オンライン対戦相手を検索中...'
            );

            // Earliest queued player elects the room and matches all waiting players
            if (list.length >= neededPlayers && list[0]?.id === this.queueRowId) {
              const roomCode = generateRoomCode('MM');
              const hostPeerId = makeDeterministicRoomPeerId(roomCode);
              const mapId = pickRandomMap(params.mapPref);
              const ids = list.map((r) => r.id as string);
              await sb
                .from('matchmaking_queue')
                .update({
                  status: 'matched',
                  room_code: roomCode,
                  host_peer_id: hostPeerId,
                  matched_map_id: mapId,
                })
                .in('id', ids);

              this.completeMatch({
                roomCode,
                hostPeerId,
                isHost: true,
                mapId,
                mode: params.mode,
                fillBots: true,
                autoStartAgentSelect: true,
                fallbackToLocalSolo: false,
              });
            }
          };

          this.channel = sb
            .channel(`val-mm-${this.queueRowId}`)
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'matchmaking_queue' },
              () => {
                void checkQueue();
              }
            )
            .subscribe();

          this.pollTimer = window.setInterval(() => {
            void checkQueue();
          }, 1500);

          void checkQueue();
        }
      } catch {
        // Fall through to countdown AI backfill
      }
    }

    this.tickTimer = window.setInterval(() => {
      if (this.cancelled || this.matched) return;
      elapsedSec += 1;
      if (elapsedSec >= timeoutSec) {
        this.forceStartWithBots();
      } else {
        pushStatus(
          useSupabase
            ? `対戦相手を検索中...（不足枠はAIボット自動補充）`
            : `ローカルゲストモード: AIボット戦を開始します...`
        );
      }
    }, 1000);
  }

  public forceStartWithBots(): void {
    if (this.cancelled || this.matched) return;
    const useOnlineHost = isSupabaseActive();
    const roomCode = generateRoomCode('MM');
    const hostPeerId = makeDeterministicRoomPeerId(roomCode);
    const mapId = pickRandomMap(this.activeMapPref);
    this.completeMatch({
      roomCode,
      hostPeerId,
      isHost: true,
      mapId,
      mode: this.activeMode,
      fillBots: true,
      autoStartAgentSelect: true,
      fallbackToLocalSolo: !useOnlineHost,
    });
  }

  private completeMatch(res: SupabaseMatchResult): void {
    if (this.matched) return;
    this.matched = true;
    const cb = this.onMatchedCb;
    this.cleanupTimersAndChannels(false);
    this.onStatusCb?.(null);
    cb?.(res);
  }

  public cancel(): void {
    this.cancelled = true;
    this.cleanupTimersAndChannels(true);
    this.onStatusCb?.(null);
  }

  private cleanupTimersAndChannels(markCancelledInDb: boolean): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    const sb = getSupabaseClient();
    if (this.channel && sb) {
      void sb.removeChannel(this.channel);
    }
    this.channel = null;
    if (markCancelledInDb && this.queueRowId && sb) {
      const id = this.queueRowId;
      void sb.from('matchmaking_queue').update({ status: 'cancelled' }).eq('id', id);
    }
    this.queueRowId = null;
  }
}
