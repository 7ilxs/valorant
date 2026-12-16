import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { MAP_IDS, MAPS_DATA, pickRandomMapId } from './mapsData';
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
import {
  getSupabaseClient,
  isSupabaseActive,
  isSupabaseDbTablesAvailable,
  markSupabaseDbTablesUnavailable,
} from './supabaseConfig';
import {
  type AccountSettingsRecord,
  normalizeAccountDisplayTag,
  sanitizeAccountUserId,
  sanitizeGameSettings,
} from './settingsSanitizer';
import {
  isRankedQueueType,
  type CustomModePreset,
  type CustomRoomVisibility,
  type GameMode,
  type GameSettings,
  type MapId,
  type MapPreference,
  type MatchQueueType,
} from './types';

export interface SupabaseMatchResult {
  roomCode: string;
  hostPeerId: string;
  isHost: boolean;
  mapId: MapId;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  fillBots: boolean;
  expectedHumanCount?: number;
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
  cardId?: string;
  updatedAt: number;
}

interface LocalFriendCache {
  friends: Array<{ userId: string; name: string; tag: string; displayTag: string; cardId?: string }>;
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

const LOCAL_FRIENDS_CACHE_KEY = 'rp_sb_social_cache_v1';

function loadLocalSocialCache(): LocalFriendCache {
  try {
    const raw = localStorage.getItem(LOCAL_FRIENDS_CACHE_KEY);
    if (!raw) return { friends: [], incoming: [], outgoing: [] };
    const parsed = JSON.parse(raw) as Partial<LocalFriendCache>;
    return {
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      incoming: Array.isArray(parsed.incoming) ? parsed.incoming : [],
      outgoing: Array.isArray(parsed.outgoing) ? parsed.outgoing : [],
    };
  } catch {
    return { friends: [], incoming: [], outgoing: [] };
  }
}

function saveLocalSocialCache(cache: LocalFriendCache): void {
  try {
    localStorage.setItem(LOCAL_FRIENDS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
}

function isDbSchemaOrPermissionError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42501' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('permission denied') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function pickRandomMap(pref: MapPreference): MapId {
  if (pref && pref !== 'random' && MAP_IDS.includes(pref)) {
    return pref;
  }
  return pickRandomMapId();
}

export function generateRoomCode(prefix = 'VAL'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export const DUPLICATE_USER_TAG_PAIR_ERROR =
  'このユーザーIDとタグの組み合わせはすでに登録されています';

export interface ProfileSaveResult {
  ok: boolean;
  error?: string;
}

export interface UserIdTagEntry {
  userId: string;
  name: string;
  tag: string;
}

export function normalizeProfileName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/#/g, '')
    .slice(0, 16);
}

export function normalizeProfileTag(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^#/, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
}

/**
 * アプリ層での完全一致ペア判定（DBスキーマ・制約には一切変更しない）:
 * - ユーザーIDが同じでタグが違う -> OK (false)
 * - タグが同じでユーザーIDが違う -> OK (false)
 * - ユーザーIDとタグの両方が他ユーザーと完全一致 -> NG (true)
 */
export function hasDuplicateUserIdTagInList(
  existingUsers: ReadonlyArray<UserIdTagEntry>,
  currentUserId: string,
  name: string,
  tag: string
): boolean {
  const targetName = normalizeProfileName(name).toLowerCase();
  const targetTag = normalizeProfileTag(tag);
  if (!targetName || !targetTag) return false;

  return existingUsers.some((u) => {
    if (u.userId === currentUserId) return false;
    return (
      normalizeProfileName(u.name).toLowerCase() === targetName &&
      normalizeProfileTag(u.tag) === targetTag
    );
  });
}

/**
 * Supabase既存データ（インメモリ既知ユーザー + profilesテーブル読取）から
 * 「ユーザーID と タグ の両方が完全一致する他ユーザー」が存在するかチェックする。
 */
export async function checkSupabaseDuplicateUserIdTagPair(
  currentUserId: string,
  name: string,
  tag: string,
  knownUsers: ReadonlyArray<UserIdTagEntry> = []
): Promise<boolean> {
  const cleanName = normalizeProfileName(name);
  const cleanTag = normalizeProfileTag(tag);
  if (!cleanName || !cleanTag) return false;

  if (hasDuplicateUserIdTagInList(knownUsers, currentUserId, cleanName, cleanTag)) {
    return true;
  }

  if (!isSupabaseDbTablesAvailable()) return false;
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const { data, error } = await sb
      .from('profiles')
      .select('id, username, tag')
      .neq('id', currentUserId);
    if (error) {
      if (isDbSchemaOrPermissionError(error)) {
        markSupabaseDbTablesUnavailable();
      }
      return false;
    }
    const rows = (data as Array<{ id: string; username?: string | null; tag?: string | null }> | null) || [];
    const targetNameLower = cleanName.toLowerCase();
    return rows.some((row) => {
      const rowName = normalizeProfileName(row.username || '').toLowerCase();
      const rowTag = normalizeProfileTag(row.tag || '');
      return rowName === targetNameLower && rowTag === cleanTag;
    });
  } catch {
    return false;
  }
}

/**
 * Best-effort upsert into Supabase `profiles` table.
 * Checks exact (username + tag) pair duplication in application code right before saving.
 * Never modifies DB schema/constraints and never disables Supabase Realtime on missing DB grants.
 */
export async function upsertSupabaseProfile(profile: {
  userId: string;
  name: string;
  tag: string;
  peerId?: string;
  status?: SocialStatus;
  partyId?: string;
  roomCode?: string;
  skipDuplicateCheck?: boolean;
}): Promise<boolean> {
  if (!isSupabaseDbTablesAvailable()) return false;
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const cleanName = normalizeProfileName(profile.name) || 'AGENT';
    const cleanTag = normalizeProfileTag(profile.tag) || 'JP1';

    if (!profile.skipDuplicateCheck) {
      const isDuplicate = await checkSupabaseDuplicateUserIdTagPair(
        profile.userId,
        cleanName,
        cleanTag
      );
      if (isDuplicate) {
        return false;
      }
    }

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
      if (isDbSchemaOrPermissionError(error)) {
        markSupabaseDbTablesUnavailable();
      }
      return false;
    }
    return true;
  } catch {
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
 * Supabase Realtime-First Social Service (Global Presence + Broadcast Bus + Live Party + Optional DB Table Sync).
 * Works 100% live on Cloudflare Pages / static deployments using Supabase Realtime WebSockets
 * even if PostgreSQL table grants/schemas haven't been applied yet, and seamlessly syncs with
 * `profiles`, `friendships`, and `party_invites` tables whenever available.
 */
export class SupabaseSocialService {
  private sb: SupabaseClient | null = null;
  private presenceChannel: RealtimeChannel | null = null;
  private busChannel: RealtimeChannel | null = null;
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
  private cardId?: string;
  private partyId: string;
  private partyLeaderId: string;
  private partyMembers = new Map<string, PartyMember>();

  private presenceUsers = new Map<string, PresencePayload>();
  private friendships: FriendshipRow[] = [];
  private profileMap = new Map<string, ProfileRow>();
  private localCache: LocalFriendCache;
  private pendingInvites: RoomInvite[] = [];
  private inviteExpiryTimers = new Map<string, number>();
  private callbacks: SupabaseSocialCallbacks;
  private disposed = false;

  constructor(
    identity: { userId: string; name: string; tag: string; cardId?: string },
    callbacks: SupabaseSocialCallbacks
  ) {
    this.userId = identity.userId;
    this.name = identity.name;
    this.tag = identity.tag;
    this.cardId = identity.cardId;
    this.peerId = `valp-${identity.userId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
    this.partyId = `party_${identity.userId}`;
    this.partyLeaderId = identity.userId;
    this.callbacks = callbacks;
    this.localCache = loadLocalSocialCache();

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
      cardId: this.cardId,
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

    // 1. Connect Realtime channels first — guaranteed online even on static hosting without DB grants!
    const presenceSubscribed = await this.subscribeGlobalPresence();
    if (this.disposed) return false;

    this.subscribeSocialBus();
    this.joinPartyChannel(this.partyId, this.partyLeaderId);

    // 2. Best-effort DB profile & table sync in background (never blocks online mode!)
    void this.trySyncDbTables();

    this.emitState();
    return presenceSubscribed || isSupabaseActive();
  }

  private async trySyncDbTables(): Promise<void> {
    if (!isSupabaseDbTablesAvailable() || this.disposed) return;
    const ok = await upsertSupabaseProfile({
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      peerId: this.peerId,
      status: this.status,
      partyId: this.partyId,
      roomCode: this.roomId,
    });
    if (!ok || this.disposed) return;
    await this.refreshSocialTables();
    this.subscribeSocialTables();
  }

  private subscribeGlobalPresence(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.sb) {
        resolve(false);
        return;
      }
      if (this.presenceChannel) {
        void this.sb.removeChannel(this.presenceChannel);
      }

      let settled = false;
      const done = (val: boolean) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const timeout = window.setTimeout(() => done(true), 4500);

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
        this.partyMembers.forEach((m, uid) => {
          if (uid === this.userId) return;
          const pres = this.presenceUsers.get(uid);
          if (pres) {
            m.status = pres.status;
            m.name = pres.name;
            m.tag = pres.tag;
            m.displayTag = pres.displayTag;
            if (pres.cardId) m.cardId = pres.cardId;
          }
        });
        // Keep cached friend display tags and equipped banners fresh when friends are online
        let cacheDirty = false;
        for (const cf of this.localCache.friends) {
          const pres = this.presenceUsers.get(cf.userId);
          if (pres && (pres.displayTag !== cf.displayTag || (pres.cardId && pres.cardId !== cf.cardId))) {
            cf.name = pres.name;
            cf.tag = pres.tag;
            cf.displayTag = pres.displayTag;
            if (pres.cardId) cf.cardId = pres.cardId;
            cacheDirty = true;
          }
        }
        if (cacheDirty) saveLocalSocialCache(this.localCache);
        this.emitState();
      });

      ch.subscribe(async (subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          window.clearTimeout(timeout);
          await this.trackPresence();
          done(true);
        } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
          window.clearTimeout(timeout);
          done(false);
        }
      });

      this.presenceChannel = ch;
    });
  }

  private subscribeSocialBus(): void {
    if (!this.sb) return;
    if (this.busChannel) {
      void this.sb.removeChannel(this.busChannel);
    }

    const ch = this.sb
      .channel('val-social-bus', { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'friend:request' }, ({ payload }) => {
        if (!payload || payload.toUserId !== this.userId) return;
        const req: FriendRequest = {
          id: String(payload.id || `fr_${Date.now()}`),
          fromUserId: String(payload.fromUserId),
          fromDisplayTag: String(payload.fromDisplayTag),
          toUserId: this.userId,
          toDisplayTag: this.displayTag,
          createdAt: Number(payload.createdAt || Date.now()),
        };
        if (
          !this.localCache.friends.some((f) => f.userId === req.fromUserId) &&
          !this.localCache.incoming.some((r) => r.fromUserId === req.fromUserId)
        ) {
          this.localCache.incoming = [req, ...this.localCache.incoming];
          saveLocalSocialCache(this.localCache);
          this.callbacks.onNotice?.(`${req.fromDisplayTag} からフレンド申請が届きました`, 'info');
          this.emitState();
        }
      })
      .on('broadcast', { event: 'friend:accept' }, ({ payload }) => {
        if (!payload || payload.toUserId !== this.userId) return;
        const fromId = String(payload.fromUserId);
        const fromName = String(payload.fromName || 'AGENT');
        const fromTag = String(payload.fromTag || 'JP1');
        const fromDisplayTag = String(payload.fromDisplayTag || `${fromName}#${fromTag}`);
        this.localCache.outgoing = this.localCache.outgoing.filter((r) => r.toUserId !== fromId);
        if (!this.localCache.friends.some((f) => f.userId === fromId)) {
          this.localCache.friends.push({
            userId: fromId,
            name: fromName,
            tag: fromTag,
            displayTag: fromDisplayTag,
          });
        }
        saveLocalSocialCache(this.localCache);
        this.callbacks.onNotice?.(`${fromDisplayTag} がフレンド申請を承認しました`, 'success');
        this.emitState();
      })
      .on('broadcast', { event: 'friend:remove' }, ({ payload }) => {
        if (!payload || payload.toUserId !== this.userId) return;
        const fromId = String(payload.fromUserId);
        this.localCache.friends = this.localCache.friends.filter((f) => f.userId !== fromId);
        saveLocalSocialCache(this.localCache);
        this.emitState();
      })
      .on('broadcast', { event: 'party:invite' }, ({ payload }) => {
        if (!payload || payload.toUserId !== this.userId) return;
        const inv: RoomInvite = {
          id: String(payload.id || `inv_${Date.now()}`),
          fromUserId: String(payload.fromUserId),
          fromDisplayTag: String(payload.fromDisplayTag),
          roomId: String(payload.roomId || payload.partyId || ''),
          partyId: String(payload.partyId || ''),
          hostPeerId: payload.hostPeerId ? String(payload.hostPeerId) : undefined,
          kind: payload.kind === 'room' ? 'room' : 'party',
          mode: (payload.mode as GameMode) || 'tactical',
          mapId: (payload.mapId as MapId) || 'ascent',
          createdAt: Number(payload.createdAt || Date.now()),
        };
        this.registerInviteWithAutoExpiry(inv, 6000, true);
      })
      .subscribe();

    this.busChannel = ch;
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
      cardId: this.cardId,
      updatedAt: Date.now(),
    };
    try {
      await this.presenceChannel.track(payload);
    } catch {
      // ignore
    }
  }

  private subscribeSocialTables(): void {
    if (!this.sb || !isSupabaseDbTablesAvailable()) return;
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
          this.registerInviteWithAutoExpiry(inv, 6000, true);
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
    if (!this.sb || !isSupabaseDbTablesAvailable()) return;
    try {
      const [{ data: fRows, error: fErr }, { data: invRows }] = await Promise.all([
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

      if (fErr && isDbSchemaOrPermissionError(fErr)) {
        markSupabaseDbTablesUnavailable();
        return;
      }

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

      const dbInvites = ((invRows as PartyInviteRow[] | null) || []).map((row) => ({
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

      const nowTs = Date.now();
      for (const inv of dbInvites) {
        if (nowTs - inv.createdAt > 10000) {
          // Automatically expire stale DB invites older than 10 seconds so they don't stick on screen
          void this.dismissInvite(inv.id);
          continue;
        }
        this.registerInviteWithAutoExpiry(inv, 6000, false);
      }

      this.emitState();
    } catch {
      // ignore transient errors
    }
  }

  public async updateProfile(name: string, tag: string): Promise<ProfileSaveResult> {
    const cleanName = normalizeProfileName(name) || 'AGENT';
    const cleanTag = normalizeProfileTag(tag) || 'JP1';

    // 既知のオンラインユーザー + 取得済みプロフィール + Supabase profiles テーブルをアプリ側で事前チェック
    const knownUsers: UserIdTagEntry[] = [];
    for (const p of this.presenceUsers.values()) {
      knownUsers.push({ userId: p.userId, name: p.name, tag: p.tag });
    }
    for (const row of this.profileMap.values()) {
      knownUsers.push({ userId: row.id, name: row.username, tag: row.tag });
    }

    const isDuplicate = await checkSupabaseDuplicateUserIdTagPair(
      this.userId,
      cleanName,
      cleanTag,
      knownUsers
    );
    if (isDuplicate) {
      this.callbacks.onNotice?.(DUPLICATE_USER_TAG_PAIR_ERROR, 'error');
      return { ok: false, error: DUPLICATE_USER_TAG_PAIR_ERROR };
    }

    this.name = cleanName;
    this.tag = cleanTag;
    await upsertSupabaseProfile({
      userId: this.userId,
      name: this.name,
      tag: this.tag,
      peerId: this.peerId,
      status: this.status,
      partyId: this.partyId,
      roomCode: this.roomId,
      skipDuplicateCheck: true,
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
    return { ok: true };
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

  public async updateCardId(cardId: string): Promise<void> {
    const clean = cardId.trim().slice(0, 64);
    if (!clean || clean === this.cardId) return;
    this.cardId = clean;
    this.partyMembers.set(this.userId, this.buildMyPartyMember());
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
    const cleanLower = clean.toLowerCase();
    if (cleanLower === this.displayTag.toLowerCase()) {
      this.callbacks.onNotice?.('自分自身にはフレンド申請できません', 'error');
      return;
    }

    // 1. Search live Realtime Presence users first (works instantly without DB grants!)
    let target: { id: string; displayTag: string; name: string; tag: string } | null = null;
    for (const p of this.presenceUsers.values()) {
      if (p.userId === this.userId) continue;
      const d = p.displayTag.toLowerCase();
      if (d === cleanLower || (!clean.includes('#') && d.startsWith(cleanLower))) {
        target = { id: p.userId, displayTag: p.displayTag, name: p.name, tag: p.tag };
        break;
      }
    }

    // 2. Fallback to Supabase `profiles` DB table when available (finds offline players too!)
    if (!target && isSupabaseDbTablesAvailable()) {
      try {
        const { data: matches, error } = await this.sb
          .from('profiles')
          .select('*')
          .ilike('display_tag', clean.includes('#') ? clean : `${clean}%`)
          .limit(5);
        if (error && isDbSchemaOrPermissionError(error)) {
          markSupabaseDbTablesUnavailable();
        } else {
          const found = ((matches as ProfileRow[] | null) || []).find((p) => p.id !== this.userId);
          if (found) {
            target = {
              id: found.id,
              displayTag: found.display_tag,
              name: found.username,
              tag: found.tag,
            };
          }
        }
      } catch {
        // ignore
      }
    }

    if (!target) {
      this.callbacks.onNotice?.(
        `プレイヤー「${clean}」が見つかりませんでした（例: 7ilxs#JP1 / 相手がオンラインか確認してください）`,
        'error'
      );
      return;
    }

    const alreadyFriend =
      this.localCache.friends.some((f) => f.userId === target!.id) ||
      this.friendships.some(
        (f) =>
          f.status === 'accepted' &&
          ((f.requester_id === this.userId && f.addressee_id === target!.id) ||
            (f.requester_id === target!.id && f.addressee_id === this.userId))
      );
    if (alreadyFriend) {
      this.callbacks.onNotice?.(`${target.displayTag} は既にフレンドです`, 'info');
      return;
    }

    const reqId = `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const req: FriendRequest = {
      id: reqId,
      fromUserId: this.userId,
      fromDisplayTag: this.displayTag,
      toUserId: target.id,
      toDisplayTag: target.displayTag,
      createdAt: Date.now(),
    };

    if (!this.localCache.outgoing.some((r) => r.toUserId === target!.id)) {
      this.localCache.outgoing = [req, ...this.localCache.outgoing];
      saveLocalSocialCache(this.localCache);
    }

    // Deliver immediately via Supabase Realtime Broadcast
    if (this.busChannel) {
      try {
        await this.busChannel.send({
          type: 'broadcast',
          event: 'friend:request',
          payload: req,
        });
      } catch {
        // ignore
      }
    }

    // Also persist to DB `friendships` table when available
    if (isSupabaseDbTablesAvailable()) {
      try {
        await this.sb.from('friendships').insert({
          requester_id: this.userId,
          addressee_id: target.id,
          status: 'pending',
        });
        await this.refreshSocialTables();
      } catch {
        // ignore
      }
    }

    this.callbacks.onNotice?.(`${target.displayTag} にフレンド申請を送りました`, 'success');
    this.emitState();
  }

  public async respondFriendRequest(requestId: string, accept: boolean): Promise<void> {
    if (!this.sb) return;
    const localReq = this.localCache.incoming.find((r) => r.id === requestId);
    const dbReq = this.friendships.find((f) => f.id === requestId);
    const otherUserId = localReq?.fromUserId || dbReq?.requester_id;
    const otherDisplayTag =
      localReq?.fromDisplayTag ||
      (otherUserId ? this.presenceUsers.get(otherUserId)?.displayTag || this.profileMap.get(otherUserId)?.display_tag : '') ||
      'AGENT#JP1';

    this.localCache.incoming = this.localCache.incoming.filter(
      (r) => r.id !== requestId && r.fromUserId !== otherUserId
    );

    if (accept && otherUserId) {
      const [oName, oTag] = otherDisplayTag.split('#');
      if (!this.localCache.friends.some((f) => f.userId === otherUserId)) {
        this.localCache.friends.push({
          userId: otherUserId,
          name: oName || 'AGENT',
          tag: oTag || 'JP1',
          displayTag: otherDisplayTag,
        });
      }
      saveLocalSocialCache(this.localCache);

      if (this.busChannel) {
        try {
          await this.busChannel.send({
            type: 'broadcast',
            event: 'friend:accept',
            payload: {
              toUserId: otherUserId,
              fromUserId: this.userId,
              fromName: this.name,
              fromTag: this.tag,
              fromDisplayTag: this.displayTag,
            },
          });
        } catch {
          // ignore
        }
      }

      if (isSupabaseDbTablesAvailable() && dbReq) {
        try {
          await this.sb
            .from('friendships')
            .update({ status: 'accepted', updated_at: new Date().toISOString() })
            .eq('id', requestId);
          await this.refreshSocialTables();
        } catch {
          // ignore
        }
      }
      this.callbacks.onNotice?.(`${otherDisplayTag} をフレンドに追加しました`, 'success');
    } else {
      saveLocalSocialCache(this.localCache);
      if (isSupabaseDbTablesAvailable() && dbReq) {
        try {
          await this.sb.from('friendships').delete().eq('id', requestId);
          await this.refreshSocialTables();
        } catch {
          // ignore
        }
      }
      this.callbacks.onNotice?.('フレンド申請を拒否しました', 'info');
    }
    this.emitState();
  }

  public async removeFriend(targetUserId: string): Promise<void> {
    if (!this.sb) return;
    this.localCache.friends = this.localCache.friends.filter((f) => f.userId !== targetUserId);
    saveLocalSocialCache(this.localCache);

    if (this.busChannel) {
      try {
        await this.busChannel.send({
          type: 'broadcast',
          event: 'friend:remove',
          payload: { toUserId: targetUserId, fromUserId: this.userId },
        });
      } catch {
        // ignore
      }
    }

    if (isSupabaseDbTablesAvailable()) {
      try {
        await this.sb
          .from('friendships')
          .delete()
          .or(
            `and(requester_id.eq.${this.userId},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${this.userId})`
          );
        await this.refreshSocialTables();
      } catch {
        // ignore
      }
    }
    this.callbacks.onNotice?.('フレンドを解除しました', 'info');
    this.emitState();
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
    const invId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // 1. Instant delivery via Supabase Realtime Broadcast
    if (this.busChannel) {
      try {
        await this.busChannel.send({
          type: 'broadcast',
          event: 'party:invite',
          payload: {
            id: invId,
            fromUserId: this.userId,
            fromDisplayTag: this.displayTag,
            toUserId: params.targetUserId,
            partyId: this.partyId,
            roomId: params.roomId || this.partyId,
            hostPeerId: params.hostPeerId || null,
            mode: params.mode,
            mapId: params.mapId,
            kind: params.kind,
            createdAt: Date.now(),
          },
        });
      } catch {
        // ignore
      }
    }

    // 2. Also record in DB `party_invites` table when available
    if (isSupabaseDbTablesAvailable()) {
      try {
        await this.sb.from('party_invites').insert({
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
      } catch {
        // ignore
      }
    }

    this.callbacks.onNotice?.(
      params.kind === 'party'
        ? 'パーティー招待を送信しました'
        : `ルーム ${params.roomId} への招待を送信しました`,
      'success'
    );
  }

  private registerInviteWithAutoExpiry(
    inv: RoomInvite,
    ttlMs = 6000,
    notifyCallback = true
  ): void {
    if (this.disposed) return;
    if (!this.pendingInvites.some((p) => p.id === inv.id)) {
      this.pendingInvites = [inv, ...this.pendingInvites].slice(0, 6);
      if (notifyCallback) {
        this.callbacks.onInviteReceived?.(inv);
      }
      this.emitState();
    }
    if (typeof window !== 'undefined' && !this.inviteExpiryTimers.has(inv.id)) {
      const timerId = window.setTimeout(() => {
        this.inviteExpiryTimers.delete(inv.id);
        void this.dismissInvite(inv.id);
      }, ttlMs);
      this.inviteExpiryTimers.set(inv.id, timerId);
    }
  }

  private clearInviteExpiryTimer(inviteId: string): void {
    const t = this.inviteExpiryTimers.get(inviteId);
    if (t !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(t);
    }
    this.inviteExpiryTimers.delete(inviteId);
  }

  public async acceptPartyInvite(invite: RoomInvite): Promise<void> {
    this.clearInviteExpiryTimer(invite.id);
    if (this.sb && isSupabaseDbTablesAvailable() && !invite.id.startsWith('inv_')) {
      try {
        await this.sb
          .from('party_invites')
          .update({ status: 'accepted' })
          .eq('id', invite.id);
      } catch {
        // ignore
      }
    }
    this.pendingInvites = this.pendingInvites.filter((i) => i.id !== invite.id);
    if (invite.partyId) {
      this.joinPartyChannel(invite.partyId, invite.fromUserId);
      this.callbacks.onNotice?.(`${invite.fromDisplayTag} のパーティーに参加しました`, 'success');
    }
    this.emitState();
  }

  public async dismissInvite(inviteId: string): Promise<void> {
    this.clearInviteExpiryTimer(inviteId);
    if (this.sb && isSupabaseDbTablesAvailable() && !inviteId.startsWith('inv_')) {
      try {
        await this.sb
          .from('party_invites')
          .update({ status: 'declined' })
          .eq('id', inviteId);
      } catch {
        // ignore
      }
    }
    this.pendingInvites = this.pendingInvites.filter((i) => i.id !== inviteId);
    this.emitState();
  }

  private emitState(): void {
    const toProfile = (
      uid: string,
      fallback?: { name: string; tag: string; displayTag: string; cardId?: string }
    ): SocialUserProfile => {
      const pres = this.presenceUsers.get(uid);
      const row = this.profileMap.get(uid);
      return {
        userId: uid,
        name: pres?.name || row?.username || fallback?.name || 'AGENT',
        tag: pres?.tag || row?.tag || fallback?.tag || 'JP1',
        displayTag: pres?.displayTag || row?.display_tag || fallback?.displayTag || 'AGENT#JP1',
        status: pres ? pres.status : 'offline',
        peerId: pres?.peerId || row?.peer_id || undefined,
        partyId: pres?.partyId || row?.party_id || undefined,
        roomId: pres?.roomId || row?.room_code || undefined,
        mapId: pres?.mapId,
        mode: pres?.mode,
        cardId: pres?.cardId || fallback?.cardId,
        lastSeen: pres?.updatedAt || Date.now(),
      };
    };

    const friendsById = new Map<string, SocialUserProfile>();
    const incomingByUser = new Map<string, FriendRequest>();
    const outgoingByUser = new Map<string, FriendRequest>();

    // Merge local Realtime cache
    for (const cf of this.localCache.friends) {
      friendsById.set(cf.userId, toProfile(cf.userId, cf));
    }
    for (const inc of this.localCache.incoming) {
      if (!friendsById.has(inc.fromUserId)) incomingByUser.set(inc.fromUserId, inc);
    }
    for (const out of this.localCache.outgoing) {
      if (!friendsById.has(out.toUserId)) outgoingByUser.set(out.toUserId, out);
    }

    // Merge DB friendships when present
    for (const f of this.friendships) {
      const otherId = f.requester_id === this.userId ? f.addressee_id : f.requester_id;
      const otherProf = toProfile(otherId);
      if (f.status === 'accepted') {
        friendsById.set(otherId, otherProf);
        incomingByUser.delete(otherId);
        outgoingByUser.delete(otherId);
      } else if (f.addressee_id === this.userId && !friendsById.has(otherId)) {
        incomingByUser.set(otherId, {
          id: f.id,
          fromUserId: f.requester_id,
          fromDisplayTag: otherProf.displayTag,
          toUserId: this.userId,
          toDisplayTag: this.displayTag,
          createdAt: new Date(f.created_at).getTime(),
        });
      } else if (!friendsById.has(otherId)) {
        outgoingByUser.set(otherId, {
          id: f.id,
          fromUserId: this.userId,
          fromDisplayTag: this.displayTag,
          toUserId: f.addressee_id,
          toDisplayTag: otherProf.displayTag,
          createdAt: new Date(f.created_at).getTime(),
        });
      }
    }

    const order: Record<SocialStatus, number> = {
      online: 0,
      in_lobby: 1,
      in_match: 2,
      away: 3,
      offline: 4,
    };
    const friends = Array.from(friendsById.values()).sort(
      (a, b) => order[a.status] - order[b.status]
    );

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
        cardId: this.cardId,
        lastSeen: Date.now(),
      },
      friends,
      incomingRequests: Array.from(incomingByUser.values()),
      outgoingRequests: Array.from(outgoingByUser.values()),
      onlineUsers,
      pendingInvites: [...this.pendingInvites],
      party: this.getPartyState(),
      backendMode: 'supabase',
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (typeof window !== 'undefined') {
      this.inviteExpiryTimers.forEach((t) => window.clearTimeout(t));
    }
    this.inviteExpiryTimers.clear();
    if (this.sb) {
      if (this.presenceChannel) void this.sb.removeChannel(this.presenceChannel);
      if (this.busChannel) void this.sb.removeChannel(this.busChannel);
      if (this.dbChannel) void this.sb.removeChannel(this.dbChannel);
      if (this.partyChannel) void this.sb.removeChannel(this.partyChannel);
    }
    this.presenceChannel = null;
    this.busChannel = null;
    this.dbChannel = null;
    this.partyChannel = null;
  }
}

export interface OnlineCustomRoomListing {
  roomCode: string;
  hostUserId?: string;
  hostDisplayTag: string;
  hostPeerId: string;
  mode: GameMode;
  modePreset?: CustomModePreset;
  mapId: MapId;
  mapPref?: MapPreference;
  fillBots: boolean;
  visibility: CustomRoomVisibility;
  status: 'lobby' | 'closed' | 'in_match' | 'ended';
  playerCount?: number;
  maxPlayers?: number;
  updatedAt: number;
}

type CustomRoomsListener = (rooms: OnlineCustomRoomListing[]) => void;

let customRoomsPresenceChannel: RealtimeChannel | null = null;
let customRoomsChannelReady = false;
let customRoomsChannelReadyPromise: Promise<RealtimeChannel | null> | null = null;
let myTrackedCustomRoom: OnlineCustomRoomListing | null = null;
const liveCustomRoomsMap = new Map<string, OnlineCustomRoomListing>();
const customRoomsListeners = new Set<CustomRoomsListener>();
let customRoomsRefreshTimer: ReturnType<typeof setTimeout> | null = null;

function notifyCustomRoomsListeners(): void {
  if (customRoomsListeners.size === 0) return;
  if (customRoomsRefreshTimer) clearTimeout(customRoomsRefreshTimer);
  customRoomsRefreshTimer = setTimeout(() => {
    customRoomsRefreshTimer = null;
    void fetchOnlineCustomRooms().then((rooms) => {
      customRoomsListeners.forEach((cb) => {
        try {
          cb(rooms);
        } catch {
          // ignore listener errors
        }
      });
    });
  }, 120);
}

function normalizeRoomCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function ensureCustomRoomsDirectoryChannel(): Promise<RealtimeChannel | null> {
  const sb = getSupabaseClient();
  if (!sb) return Promise.resolve(null);
  if (customRoomsPresenceChannel && customRoomsChannelReady) {
    return Promise.resolve(customRoomsPresenceChannel);
  }
  if (customRoomsChannelReadyPromise) {
    return customRoomsChannelReadyPromise;
  }

  customRoomsChannelReadyPromise = new Promise<RealtimeChannel | null>((resolve) => {
    const ch = sb.channel('val-custom-rooms-live');
    let settled = false;
    const finish = (result: RealtimeChannel | null) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timeout = setTimeout(() => {
      finish(customRoomsPresenceChannel);
    }, 3500);

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<OnlineCustomRoomListing>();
      liveCustomRoomsMap.clear();
      Object.values(state).forEach((entries) => {
        const latest = entries[entries.length - 1];
        if (latest && latest.roomCode) {
          liveCustomRoomsMap.set(normalizeRoomCode(latest.roomCode), {
            ...latest,
            roomCode: normalizeRoomCode(latest.roomCode),
            visibility: latest.visibility || (latest.status === 'closed' ? 'closed' : 'open'),
            status: latest.status || 'lobby',
          });
        }
      });
      notifyCustomRoomsListeners();
    });

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'custom_rooms' },
      () => {
        notifyCustomRoomsListeners();
      }
    );

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timeout);
        customRoomsPresenceChannel = ch;
        customRoomsChannelReady = true;
        if (myTrackedCustomRoom) {
          try {
            await ch.track(myTrackedCustomRoom);
          } catch {
            // ignore transient presence track failure
          }
        }
        finish(ch);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        clearTimeout(timeout);
        if (customRoomsPresenceChannel === ch) {
          customRoomsPresenceChannel = null;
          customRoomsChannelReady = false;
        }
        customRoomsChannelReadyPromise = null;
        finish(null);
      }
    });

    customRoomsPresenceChannel = ch;
  });

  return customRoomsChannelReadyPromise;
}

/**
 * Registers a Custom Room via Supabase `custom_rooms` DB table + Realtime Presence directory.
 * Uses existing `status` column (`'lobby'` = Open public room, `'closed'` = Code/Invite only)
 * with zero DB schema modifications.
 */
export async function registerOnlineCustomRoom(params: {
  roomCode: string;
  hostUserId: string;
  hostDisplayTag: string;
  mode: GameMode;
  modePreset?: CustomModePreset;
  mapPref: MapPreference;
  mapId: MapId;
  fillBots: boolean;
  visibility?: CustomRoomVisibility;
  playerCount?: number;
  maxPlayers?: number;
}): Promise<{
  ok: boolean;
  roomCode: string;
  hostPeerId: string;
  warning?: string;
  error?: string;
}> {
  const cleanCode = normalizeRoomCode(params.roomCode);
  if (!cleanCode) {
    return {
      ok: false,
      roomCode: '',
      hostPeerId: '',
      error: '有効なルームコードを指定してください。',
    };
  }
  const visibility: CustomRoomVisibility = params.visibility || 'open';
  const dbStatus: 'lobby' | 'closed' = visibility === 'open' ? 'lobby' : 'closed';
  const hostPeerId = makeDeterministicRoomPeerId(cleanCode);
  const listing: OnlineCustomRoomListing = {
    roomCode: cleanCode,
    hostUserId: params.hostUserId,
    hostDisplayTag: params.hostDisplayTag,
    hostPeerId,
    mode: params.mode,
    modePreset: params.modePreset,
    mapId: params.mapId,
    mapPref: params.mapPref,
    fillBots: params.fillBots,
    visibility,
    status: dbStatus,
    playerCount: params.playerCount ?? 1,
    maxPlayers: params.maxPlayers ?? 10,
    updatedAt: Date.now(),
  };

  myTrackedCustomRoom = listing;
  liveCustomRoomsMap.set(cleanCode, listing);

  const sb = getSupabaseClient();
  if (!sb) {
    return {
      ok: false,
      roomCode: cleanCode,
      hostPeerId,
      error: 'Supabase接続が未設定のためオンラインカスタムルームを作成できません。',
    };
  }

  let dbErrorMsg: string | undefined;
  if (isSupabaseDbTablesAvailable()) {
    try {
      const { error } = await sb.from('custom_rooms').upsert(
        {
          room_code: cleanCode,
          host_user_id: params.hostUserId,
          host_display_tag: params.hostDisplayTag,
          host_peer_id: hostPeerId,
          mode: params.mode,
          map_pref: params.mapPref,
          map_id: params.mapId,
          fill_bots: params.fillBots,
          status: dbStatus,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_code' }
      );
      if (error) {
        dbErrorMsg = `ルーム登録エラー: ${error.message}`;
      }
    } catch (err) {
      dbErrorMsg = `ルーム登録通信エラー: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  const ch = await ensureCustomRoomsDirectoryChannel();
  let presenceTracked = false;
  if (ch) {
    try {
      await ch.track(listing);
      presenceTracked = true;
    } catch {
      // fallback to DB row
    }
  }

  notifyCustomRoomsListeners();

  if (dbErrorMsg && !presenceTracked) {
    return {
      ok: false,
      roomCode: cleanCode,
      hostPeerId,
      error: dbErrorMsg,
    };
  }

  return {
    ok: true,
    roomCode: cleanCode,
    hostPeerId,
    warning: dbErrorMsg,
  };
}

/**
 * Updates an active Custom Room's metadata (map, mode, visibility, match status, player count).
 */
export async function updateOnlineCustomRoom(params: {
  roomCode: string;
  hostUserId?: string;
  hostDisplayTag?: string;
  mode?: GameMode;
  modePreset?: CustomModePreset;
  mapPref?: MapPreference;
  mapId?: MapId;
  fillBots?: boolean;
  visibility?: CustomRoomVisibility;
  status?: 'lobby' | 'closed' | 'in_match';
  playerCount?: number;
  maxPlayers?: number;
}): Promise<void> {
  const cleanCode = normalizeRoomCode(params.roomCode);
  if (!cleanCode) return;

  const prev = liveCustomRoomsMap.get(cleanCode) || myTrackedCustomRoom;
  const visibility: CustomRoomVisibility =
    params.visibility ?? prev?.visibility ?? 'open';
  const status: 'lobby' | 'closed' | 'in_match' =
    params.status ?? (visibility === 'open' ? 'lobby' : 'closed');

  const updated: OnlineCustomRoomListing = {
    roomCode: cleanCode,
    hostUserId: params.hostUserId ?? prev?.hostUserId,
    hostDisplayTag: params.hostDisplayTag ?? prev?.hostDisplayTag ?? 'HOST',
    hostPeerId: prev?.hostPeerId ?? makeDeterministicRoomPeerId(cleanCode),
    mode: params.mode ?? prev?.mode ?? 'tactical',
    modePreset: params.modePreset ?? prev?.modePreset,
    mapId: params.mapId ?? prev?.mapId ?? pickRandomMapId(),
    mapPref: params.mapPref ?? prev?.mapPref ?? 'random',
    fillBots: params.fillBots ?? prev?.fillBots ?? true,
    visibility,
    status,
    playerCount: params.playerCount ?? prev?.playerCount ?? 1,
    maxPlayers: params.maxPlayers ?? prev?.maxPlayers ?? 10,
    updatedAt: Date.now(),
  };

  myTrackedCustomRoom = updated;
  liveCustomRoomsMap.set(cleanCode, updated);

  const ch = await ensureCustomRoomsDirectoryChannel();
  if (ch) {
    try {
      await ch.track(updated);
    } catch {
      // ignore
    }
  }

  const sb = getSupabaseClient();
  if (sb && isSupabaseDbTablesAvailable()) {
    try {
      const patch: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (params.mode !== undefined) patch.mode = params.mode;
      if (params.mapPref !== undefined) patch.map_pref = params.mapPref;
      if (params.mapId !== undefined) patch.map_id = params.mapId;
      if (params.fillBots !== undefined) patch.fill_bots = params.fillBots;
      if (params.hostUserId !== undefined) patch.host_user_id = params.hostUserId;
      if (params.hostDisplayTag !== undefined) patch.host_display_tag = params.hostDisplayTag;
      await sb.from('custom_rooms').update(patch).eq('room_code', cleanCode);
    } catch {
      // ignore
    }
  }
  notifyCustomRoomsListeners();
}

/**
 * Unregisters/closes a Custom Room when the host leaves so stale ghost rooms never linger.
 */
export async function unregisterOnlineCustomRoom(roomCode: string): Promise<void> {
  const cleanCode = normalizeRoomCode(roomCode);
  if (!cleanCode) return;

  if (myTrackedCustomRoom?.roomCode === cleanCode) {
    myTrackedCustomRoom = null;
  }
  liveCustomRoomsMap.delete(cleanCode);

  if (customRoomsPresenceChannel && customRoomsChannelReady) {
    try {
      await customRoomsPresenceChannel.untrack();
    } catch {
      // ignore
    }
  }

  const sb = getSupabaseClient();
  if (sb && isSupabaseDbTablesAvailable()) {
    try {
      const { error } = await sb.from('custom_rooms').delete().eq('room_code', cleanCode);
      if (error) {
        await sb
          .from('custom_rooms')
          .update({ status: 'ended', updated_at: new Date().toISOString() })
          .eq('room_code', cleanCode);
      }
    } catch {
      // ignore
    }
  }
  notifyCustomRoomsListeners();
}

export async function lookupOnlineCustomRoom(roomCode: string): Promise<{
  found: boolean;
  roomCode: string;
  hostPeerId: string;
  hostDisplayTag?: string;
  visibility?: CustomRoomVisibility;
  status?: 'lobby' | 'closed' | 'in_match' | 'ended';
  mode?: GameMode;
  mapPref?: MapPreference;
  mapId?: MapId;
  fillBots?: boolean;
  error?: string;
}> {
  const cleanCode = normalizeRoomCode(roomCode);
  if (!cleanCode) {
    return {
      found: false,
      roomCode: '',
      hostPeerId: '',
      error: 'ルームコードを入力してください（例: VAL-4829）。',
    };
  }
  const fallbackPeerId = makeDeterministicRoomPeerId(cleanCode);

  const live = liveCustomRoomsMap.get(cleanCode);
  if (live && live.status !== 'ended') {
    return {
      found: true,
      roomCode: cleanCode,
      hostPeerId: live.hostPeerId,
      hostDisplayTag: live.hostDisplayTag,
      visibility: live.visibility,
      status: live.status,
      mode: live.mode,
      mapId: live.mapId,
      mapPref: live.mapPref || live.mapId,
      fillBots: live.fillBots,
    };
  }

  const sb = getSupabaseClient();
  if (!sb) {
    return {
      found: false,
      roomCode: cleanCode,
      hostPeerId: fallbackPeerId,
      error: 'Supabase接続が利用できないためルームを検索できません。',
    };
  }

  if (isSupabaseDbTablesAvailable()) {
    try {
      const { data, error } = await sb
        .from('custom_rooms')
        .select('*')
        .eq('room_code', cleanCode)
        .maybeSingle();
      if (error) {
        return {
          found: false,
          roomCode: cleanCode,
          hostPeerId: fallbackPeerId,
          error: `ルーム検索エラー: ${error.message}`,
        };
      }
      if (data && data.status !== 'ended') {
        const updatedMs = data.updated_at ? new Date(String(data.updated_at)).getTime() : Date.now();
        const isFresh = Date.now() - updatedMs < 45 * 60_000;
        if (isFresh) {
          const st = String(data.status || 'lobby') as 'lobby' | 'closed' | 'in_match' | 'ended';
          return {
            found: true,
            roomCode: cleanCode,
            hostPeerId: String(data.host_peer_id || fallbackPeerId),
            hostDisplayTag: String(data.host_display_tag || 'HOST'),
            visibility: st === 'closed' ? 'closed' : 'open',
            status: st,
            mode: (data.mode as GameMode) || 'tactical',
            mapPref: (data.map_pref as MapPreference) || 'random',
            mapId:
              typeof data.map_id === 'string' && MAP_IDS.includes(data.map_id as MapId)
                ? (data.map_id as MapId)
                : pickRandomMapId(),
            fillBots: typeof data.fill_bots === 'boolean' ? data.fill_bots : true,
          };
        }
      }
    } catch (err) {
      return {
        found: false,
        roomCode: cleanCode,
        hostPeerId: fallbackPeerId,
        error: `ルーム検索通信エラー: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    found: false,
    roomCode: cleanCode,
    hostPeerId: fallbackPeerId,
    error: `ルーム「${cleanCode}」は見つかりませんでした。コードを確認するか、ホストがロビーを開いているか確認してください。`,
  };
}

export async function fetchOnlineCustomRooms(): Promise<OnlineCustomRoomListing[]> {
  void ensureCustomRoomsDirectoryChannel();
  const merged = new Map<string, OnlineCustomRoomListing>();
  const now = Date.now();

  liveCustomRoomsMap.forEach((room, code) => {
    if (
      room.visibility === 'open' &&
      room.status === 'lobby' &&
      now - room.updatedAt < 25 * 60_000
    ) {
      merged.set(code, room);
    }
  });

  const sb = getSupabaseClient();
  if (sb && isSupabaseDbTablesAvailable()) {
    try {
      const cutoff = new Date(now - 25 * 60_000).toISOString();
      const { data, error } = await sb
        .from('custom_rooms')
        .select('*')
        .eq('status', 'lobby')
        .gte('updated_at', cutoff)
        .order('updated_at', { ascending: false })
        .limit(30);
      if (!error && data) {
        for (const row of data) {
          const code = normalizeRoomCode(String(row.room_code));
          if (!code) continue;
          const liveRoom = merged.get(code);
          if (!liveRoom) {
            merged.set(code, {
              roomCode: code,
              hostUserId: row.host_user_id ? String(row.host_user_id) : undefined,
              hostDisplayTag: String(row.host_display_tag || 'HOST'),
              hostPeerId: String(row.host_peer_id || makeDeterministicRoomPeerId(code)),
              mode: (row.mode as GameMode) || 'tactical',
              mapId:
                typeof row.map_id === 'string' && MAP_IDS.includes(row.map_id as MapId)
                  ? (row.map_id as MapId)
                  : pickRandomMapId(),
              mapPref: (row.map_pref as MapPreference) || 'random',
              fillBots: Boolean(row.fill_bots),
              visibility: 'open',
              status: 'lobby',
              updatedAt: new Date(String(row.updated_at)).getTime(),
            });
          }
        }
      }
    } catch {
      // ignore -> still return live presence rooms
    }
  }
  return Array.from(merged.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Subscribes to live public (Open) custom rooms via Supabase Realtime Presence + Postgres Changes.
 */
export function subscribeOnlineCustomRooms(
  onRooms: (rooms: OnlineCustomRoomListing[]) => void,
  onError?: (message: string) => void
): () => void {
  customRoomsListeners.add(onRooms);
  void ensureCustomRoomsDirectoryChannel().then(() => {
    void fetchOnlineCustomRooms()
      .then((rooms) => onRooms(rooms))
      .catch((err) => {
        onError?.(err instanceof Error ? err.message : '公開カスタム一覧の取得に失敗しました');
      });
  });

  const pollInterval = setInterval(() => {
    void fetchOnlineCustomRooms().then((rooms) => onRooms(rooms));
  }, 10_000);

  return () => {
    customRoomsListeners.delete(onRooms);
    clearInterval(pollInterval);
  };
}

interface RealtimeQueueEntry {
  userId: string;
  displayTag: string;
  peerId: string;
  partyId?: string;
  mode: GameMode;
  queueType?: MatchQueueType;
  mapPref: MapPreference;
  joinedAt: number;
}

export interface OpenMatchRoomListing {
  roomCode: string;
  hostUserId: string;
  hostPeerId: string;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  mapId: MapId;
  partyId?: string;
  createdAt: number;
}

let activeOpenRoomChannel: RealtimeChannel | null = null;

/**
 * Publishes a newly started matchmade room during Agent Select so any online player
 * queuing shortly afterwards joins this live human room instead of spawning a separate Bot-only room.
 */
export async function publishOpenMatchRoom(listing: OpenMatchRoomListing): Promise<void> {
  unpublishOpenMatchRoom();
  const sb = getSupabaseClient();
  if (!sb || !isSupabaseActive()) return;
  const queueKey = listing.queueType || (listing.isCompetitive ? 'competitive' : listing.mode);
  const ch = sb.channel(`val-mm-open-${queueKey}`, {
    config: { presence: { key: listing.roomCode } },
  });
  activeOpenRoomChannel = ch;
  ch.subscribe(async (status) => {
    if (status === 'SUBSCRIBED' && activeOpenRoomChannel === ch) {
      try {
        await ch.track(listing);
      } catch {
        // ignore
      }
    }
  });
}

export function unpublishOpenMatchRoom(): void {
  const sb = getSupabaseClient();
  if (activeOpenRoomChannel && sb) {
    const ch = activeOpenRoomChannel;
    activeOpenRoomChannel = null;
    void sb.removeChannel(ch);
  }
}

/**
 * Automatic Matchmaking Controller (Supabase Realtime Presence/Broadcast Queue + Optional DB Table).
 * Waits for real human players without ever auto-filling bots on a timer; bots are ONLY added
 * if a player explicitly clicks "BOTで埋める" (`forceStartWithBots()`).
 */
export class SupabaseMatchmaker {
  private queueRowId: string | null = null;
  private channel: RealtimeChannel | null = null;
  private openRoomsChannel: RealtimeChannel | null = null;
  private dbChannel: RealtimeChannel | null = null;
  private tickTimer: number | null = null;
  private pollTimer: number | null = null;
  private delayedRemoveTimers = new Set<ReturnType<typeof setTimeout>>();
  private cancelled = false;
  private matched = false;
  private activeMode: GameMode = 'tactical';
  private activeQueueType: MatchQueueType = 'swiftplay';
  private activeIsCompetitive = false;
  private activeMapPref: MapPreference = 'random';
  private onMatchedCb: ((res: SupabaseMatchResult) => void) | null = null;
  private onStatusCb: ((st: MatchmakingStatus | null) => void) | null = null;

  private activeUserId = '';
  private activeNeededPlayers = 10;

  private collectUniquePresenceEntries(ch: RealtimeChannel | null): RealtimeQueueEntry[] {
    if (!ch) return [];
    const state = ch.presenceState<RealtimeQueueEntry>();
    const byUserId = new Map<string, RealtimeQueueEntry>();
    Object.values(state).forEach((list) => {
      const latest = list[list.length - 1];
      if (!latest || !latest.userId) return;
      const prev = byUserId.get(latest.userId);
      if (!prev || latest.joinedAt < prev.joinedAt) {
        byUserId.set(latest.userId, latest);
      }
    });
    return Array.from(byUserId.values()).sort(
      (a, b) => a.joinedAt - b.joinedAt || a.userId.localeCompare(b.userId)
    );
  }

  private broadcastMatchedAndRetireChannel(
    ch: RealtimeChannel | null,
    payload: Record<string, unknown>
  ): void {
    if (!ch) return;
    const sb = getSupabaseClient();
    const sendOnce = () => {
      try {
        void ch.send({
          type: 'broadcast',
          event: 'mm:matched',
          payload,
        });
      } catch {
        // ignore transient broadcast errors
      }
    };
    sendOnce();
    const resendTimer = setTimeout(() => {
      this.delayedRemoveTimers.delete(resendTimer);
      sendOnce();
    }, 220);
    this.delayedRemoveTimers.add(resendTimer);

    const retireTimer = setTimeout(() => {
      this.delayedRemoveTimers.delete(retireTimer);
      if (sb) {
        void sb.removeChannel(ch);
      }
    }, 900);
    this.delayedRemoveTimers.add(retireTimer);
  }

  public async startQueue(params: {
    userId: string;
    displayTag: string;
    peerId: string;
    partyId?: string;
    mode: GameMode;
    queueType?: MatchQueueType;
    isCompetitive?: boolean;
    mapPref: MapPreference;
    /** Kept for API compatibility; automatic timer backfill is disabled unless explicitly triggered by user. */
    botBackfillTimeoutSec?: number;
    onStatus: (st: MatchmakingStatus | null) => void;
    onMatched: (res: SupabaseMatchResult) => void;
  }): Promise<void> {
    this.cancel();
    this.cancelled = false;
    this.matched = false;
    const resolvedQueueType: MatchQueueType =
      params.queueType ||
      (params.isCompetitive
        ? 'competitive'
        : params.mode === 'deathmatch'
        ? 'deathmatch'
        : 'swiftplay');
    const isComp = isRankedQueueType(resolvedQueueType);
    this.activeMode = params.mode;
    this.activeQueueType = resolvedQueueType;
    this.activeIsCompetitive = isComp;
    this.activeMapPref = params.mapPref;
    this.activeUserId = params.userId;
    this.onMatchedCb = params.onMatched;
    this.onStatusCb = params.onStatus;

    const sb = getSupabaseClient();
    const useSupabase = Boolean(sb && isSupabaseActive());
    const neededPlayers = params.mode === 'deathmatch' ? 8 : 10;
    this.activeNeededPlayers = neededPlayers;
    let elapsedSec = 0;
    let foundPlayers = 1;
    let presenceSynced = false;
    const joinedAt = Date.now();

    const buildWaitingText = (count: number) =>
      count >= neededPlayers
        ? `全員揃いました（${count} / ${neededPlayers}名）！対人戦を開始します...`
        : `対人戦プレイヤーを検索中（${count} / ${neededPlayers}名 · 全員揃うまで待機中 / 「BOTで埋める」で即開始）`;

    const pushStatus = (statusText: string) => {
      this.onStatusCb?.({
        active: true,
        mode: params.mode,
        queueType: resolvedQueueType,
        isCompetitive: isComp,
        mapPref: 'random',
        elapsedSec,
        botBackfillInSec: 0,
        foundPlayers,
        neededPlayers,
        statusText,
        backend: useSupabase ? 'supabase' : 'guest_offline',
      });
    };

    pushStatus(buildWaitingText(foundPlayers));

    if (useSupabase && sb) {
      // 1. Primary Realtime Presence + Broadcast Matchmaking Queue (strictly isolated per queueType)
      const mmCh = sb.channel(`val-mm-live-${resolvedQueueType}`, {
        config: { presence: { key: params.userId }, broadcast: { self: false } },
      });

      const evaluateRealtimeQueue = () => {
        if (this.cancelled || this.matched) return;
        const entries = this.collectUniquePresenceEntries(mmCh);
        if (entries.length > 0) {
          presenceSynced = true;
          foundPlayers = entries.length;
        } else {
          foundPlayers = 1;
        }

        pushStatus(buildWaitingText(foundPlayers));

        if (entries.length >= neededPlayers && entries[0]?.userId === params.userId) {
          const roomCode = generateRoomCode('MM');
          const hostPeerId = makeDeterministicRoomPeerId(roomCode);
          const mapId = pickRandomMap(params.mapPref);
          const matchedUserIds = entries.slice(0, neededPlayers).map((e) => e.userId);
          const payload = {
            roomCode,
            hostPeerId,
            hostUserId: params.userId,
            mapId,
            mode: params.mode,
            queueType: resolvedQueueType,
            isCompetitive: isComp,
            fillBots: false,
            expectedHumanCount: matchedUserIds.length,
            matchedUserIds,
          };
          // Detach channel ownership before completeMatch so cleanup does not cancel the in-flight broadcast
          const broadcastCh = this.channel;
          this.channel = null;
          this.broadcastMatchedAndRetireChannel(broadcastCh, payload);
          this.completeMatch({
            roomCode,
            hostPeerId,
            isHost: true,
            mapId,
            mode: params.mode,
            queueType: resolvedQueueType,
            isCompetitive: isComp,
            fillBots: false,
            expectedHumanCount: matchedUserIds.length,
            autoStartAgentSelect: true,
            fallbackToLocalSolo: false,
          });
        }
      };

      mmCh
        .on('presence', { event: 'sync' }, evaluateRealtimeQueue)
        .on('broadcast', { event: 'mm:probe' }, () => {
          evaluateRealtimeQueue();
        })
        .on('broadcast', { event: 'mm:matched' }, ({ payload }) => {
          if (this.cancelled || this.matched || !payload) return;
          const targets = Array.isArray(payload.matchedUserIds) ? payload.matchedUserIds : [];
          if (!targets.includes(params.userId)) return;
          const matchedQueue = (payload.queueType as MatchQueueType) || resolvedQueueType;
          const matchedMapId: MapId =
            typeof payload.mapId === 'string' && MAP_IDS.includes(payload.mapId as MapId)
              ? (payload.mapId as MapId)
              : pickRandomMap('random');
          const expectedHumanCount =
            typeof payload.expectedHumanCount === 'number' && payload.expectedHumanCount > 0
              ? payload.expectedHumanCount
              : Math.max(1, targets.length);
          this.completeMatch({
            roomCode: String(payload.roomCode),
            hostPeerId: String(payload.hostPeerId),
            isHost: payload.hostUserId === params.userId,
            mapId: matchedMapId,
            mode: params.mode,
            queueType: matchedQueue,
            isCompetitive: Boolean(payload.isCompetitive ?? isRankedQueueType(matchedQueue)),
            fillBots: Boolean(payload.fillBots),
            expectedHumanCount,
            autoStartAgentSelect: true,
            fallbackToLocalSolo: false,
          });
        })
        .subscribe(async (subStatus) => {
          if (subStatus === 'SUBSCRIBED') {
            await mmCh.track({
              userId: params.userId,
              displayTag: params.displayTag,
              peerId: params.peerId,
              partyId: params.partyId,
              mode: params.mode,
              queueType: resolvedQueueType,
              mapPref: 'random',
              joinedAt,
            });
            void mmCh.send({
              type: 'broadcast',
              event: 'mm:probe',
              payload: { userId: params.userId },
            });
            evaluateRealtimeQueue();
          }
        });

      this.channel = mmCh;

      // 2. Secondary DB `matchmaking_queue` mirror (strictly scoped to resolvedQueueType; only matches when full)
      if (isSupabaseDbTablesAvailable()) {
        try {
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
              mode: resolvedQueueType,
              map_pref: 'random',
              party_id: params.partyId || null,
              status: 'waiting',
            })
            .select('*')
            .single();

          if (!error && inserted) {
            this.queueRowId = inserted.id as string;
            const checkDbQueue = async () => {
              if (this.cancelled || this.matched || !this.queueRowId) return;
              const { data: myRow } = await sb
                .from('matchmaking_queue')
                .select('*')
                .eq('id', this.queueRowId)
                .maybeSingle();

              if (myRow && myRow.status === 'matched' && myRow.room_code && myRow.host_peer_id) {
                const rowMapId: MapId =
                  typeof myRow.matched_map_id === 'string' &&
                  MAP_IDS.includes(myRow.matched_map_id as MapId)
                    ? (myRow.matched_map_id as MapId)
                    : pickRandomMap('random');
                this.completeMatch({
                  roomCode: String(myRow.room_code),
                  hostPeerId: String(myRow.host_peer_id),
                  isHost: false,
                  mapId: rowMapId,
                  mode: params.mode,
                  queueType: resolvedQueueType,
                  isCompetitive: isComp,
                  fillBots: false,
                  autoStartAgentSelect: true,
                  fallbackToLocalSolo: false,
                });
                return;
              }

              // Keep DB window tight so closed tabs don't linger as ghost players
              const cutoff = new Date(Date.now() - 45_000).toISOString();
              const { data: waitingRows } = await sb
                .from('matchmaking_queue')
                .select('*')
                .eq('mode', resolvedQueueType)
                .eq('status', 'waiting')
                .gte('created_at', cutoff)
                .order('created_at', { ascending: true })
                .limit(neededPlayers * 2);

              const uniqueRows: Array<Record<string, unknown>> = [];
              const seenUsers = new Set<string>();
              for (const row of waitingRows || []) {
                const uid = String(row.user_id || '');
                if (!uid || seenUsers.has(uid)) continue;
                seenUsers.add(uid);
                uniqueRows.push(row);
                if (uniqueRows.length >= neededPlayers) break;
              }

              if (!presenceSynced && uniqueRows.length > 0) {
                foundPlayers = Math.max(1, uniqueRows.length);
              }

              if (uniqueRows.length >= neededPlayers && uniqueRows[0]?.id === this.queueRowId) {
                const roomCode = generateRoomCode('MM');
                const hostPeerId = makeDeterministicRoomPeerId(roomCode);
                const mapId = pickRandomMap(params.mapPref);
                const rowIds = uniqueRows.map((row) => String(row.id));
                const matchedUserIds = uniqueRows.map((row) => String(row.user_id));
                await sb
                  .from('matchmaking_queue')
                  .update({
                    status: 'matched',
                    room_code: roomCode,
                    host_peer_id: hostPeerId,
                    matched_map_id: mapId,
                  })
                  .in('id', rowIds);
                const broadcastCh = this.channel;
                this.channel = null;
                this.broadcastMatchedAndRetireChannel(broadcastCh, {
                  roomCode,
                  hostPeerId,
                  hostUserId: params.userId,
                  mapId,
                  mode: params.mode,
                  queueType: resolvedQueueType,
                  isCompetitive: isComp,
                  fillBots: false,
                  expectedHumanCount: matchedUserIds.length,
                  matchedUserIds,
                });
                this.completeMatch({
                  roomCode,
                  hostPeerId,
                  isHost: true,
                  mapId,
                  mode: params.mode,
                  queueType: resolvedQueueType,
                  isCompetitive: isComp,
                  fillBots: false,
                  expectedHumanCount: matchedUserIds.length,
                  autoStartAgentSelect: true,
                  fallbackToLocalSolo: false,
                });
              }
            };
            this.dbChannel = sb
              .channel(`val-mm-db-${this.queueRowId}`)
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'matchmaking_queue' },
                () => {
                  void checkDbQueue();
                }
              )
              .subscribe();

            this.pollTimer = globalThis.setInterval(() => {
              void checkDbQueue();
              evaluateRealtimeQueue();
            }, 2200) as unknown as number;
          }
        } catch {
          // Realtime queue already handles matchmaking cleanly
        }
      }

      if (this.pollTimer === null) {
        this.pollTimer = globalThis.setInterval(() => {
          evaluateRealtimeQueue();
        }, 2000) as unknown as number;
      }
    }

    // Never auto-backfill bots on a timer — wait cleanly for human players until full or explicit user action
    this.tickTimer = globalThis.setInterval(() => {
      if (this.cancelled || this.matched) return;
      elapsedSec += 1;
      pushStatus(buildWaitingText(foundPlayers));
    }, 1000) as unknown as number;
  }

  public forceStartWithBots(): void {
    if (this.cancelled || this.matched) return;
    const useOnlineHost = isSupabaseActive();
    const roomCode = generateRoomCode('MM');
    const hostPeerId = makeDeterministicRoomPeerId(roomCode);
    const mapId = pickRandomMap(this.activeMapPref);

    // Gather all currently queued human players so everyone waiting enters the room together,
    // and only the remaining empty slots are filled with bots.
    const matchedUserIds: string[] = [];
    const broadcastCh = this.channel;
    if (broadcastCh) {
      const entries = this.collectUniquePresenceEntries(broadcastCh);
      for (const e of entries.slice(0, this.activeNeededPlayers)) {
        if (!matchedUserIds.includes(e.userId)) matchedUserIds.push(e.userId);
      }
      if (this.activeUserId && !matchedUserIds.includes(this.activeUserId)) {
        matchedUserIds.push(this.activeUserId);
      }
      if (matchedUserIds.length > 1) {
        // Keep the queue channel alive briefly so mm:matched flushes cleanly to all guests
        this.channel = null;
        this.broadcastMatchedAndRetireChannel(broadcastCh, {
          roomCode,
          hostPeerId,
          hostUserId: this.activeUserId,
          mapId,
          mode: this.activeMode,
          queueType: this.activeQueueType,
          isCompetitive: this.activeIsCompetitive,
          fillBots: true,
          expectedHumanCount: matchedUserIds.length,
          matchedUserIds,
        });
      }
    } else if (this.activeUserId) {
      matchedUserIds.push(this.activeUserId);
    }

    const sb = getSupabaseClient();
    if (useOnlineHost && sb && isSupabaseDbTablesAvailable() && matchedUserIds.length > 1) {
      void sb
        .from('matchmaking_queue')
        .update({
          status: 'matched',
          room_code: roomCode,
          host_peer_id: hostPeerId,
          matched_map_id: mapId,
        })
        .eq('mode', this.activeQueueType)
        .eq('status', 'waiting')
        .in('user_id', matchedUserIds);
    }

    const hasOtherHumans = matchedUserIds.length > 1;
    this.completeMatch({
      roomCode,
      hostPeerId,
      isHost: true,
      mapId,
      mode: this.activeMode,
      queueType: this.activeQueueType,
      isCompetitive: this.activeIsCompetitive,
      fillBots: true,
      expectedHumanCount: Math.max(1, matchedUserIds.length),
      autoStartAgentSelect: true,
      fallbackToLocalSolo: !useOnlineHost && !hasOtherHumans,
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
      globalThis.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.pollTimer !== null) {
      globalThis.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (markCancelledInDb) {
      this.delayedRemoveTimers.forEach((t) => clearTimeout(t));
      this.delayedRemoveTimers.clear();
    }
    const sb = getSupabaseClient();
    if (this.channel && sb) {
      void sb.removeChannel(this.channel);
    }
    if (this.openRoomsChannel && sb) {
      void sb.removeChannel(this.openRoomsChannel);
    }
    if (this.dbChannel && sb) {
      void sb.removeChannel(this.dbChannel);
    }
    this.channel = null;
    this.openRoomsChannel = null;
    this.dbChannel = null;
    if (markCancelledInDb && this.queueRowId && sb && isSupabaseDbTablesAvailable()) {
      const id = this.queueRowId;
      void sb.from('matchmaking_queue').update({ status: 'cancelled' }).eq('id', id);
    }
    this.queueRowId = null;
  }
}

let supabaseSettingsTableUnavailable = false;

interface AccountSettingsRow {
  user_id: string;
  display_tag?: string | null;
  settings?: unknown;
  updated_at?: string | null;
}

export async function fetchSupabaseAccountSettings(params: {
  userId: string;
  displayTag?: string;
}): Promise<AccountSettingsRecord | null> {
  if (supabaseSettingsTableUnavailable || !isSupabaseActive()) return null;
  const cleanUserId = sanitizeAccountUserId(params.userId);
  if (!cleanUserId) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    const { data, error } = await sb
      .from('account_settings')
      .select('user_id, display_tag, settings, updated_at')
      .eq('user_id', cleanUserId)
      .maybeSingle();

    if (error) {
      if (isDbSchemaOrPermissionError(error)) {
        supabaseSettingsTableUnavailable = true;
      }
      return null;
    }

    let row = data as AccountSettingsRow | null;
    const cleanTag = normalizeAccountDisplayTag(params.displayTag);
    if (!row && cleanTag) {
      const { data: byTagData, error: byTagErr } = await sb
        .from('account_settings')
        .select('user_id, display_tag, settings, updated_at')
        .ilike('display_tag', cleanTag)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (!byTagErr && Array.isArray(byTagData) && byTagData.length > 0) {
        row = byTagData[0] as AccountSettingsRow;
      }
    }

    if (!row || !row.settings || typeof row.settings !== 'object') return null;
    const updatedAt = row.updated_at ? Date.parse(row.updated_at) || 0 : 0;
    return {
      userId: sanitizeAccountUserId(row.user_id) || cleanUserId,
      displayTag: normalizeAccountDisplayTag(row.display_tag) || cleanTag,
      settings: sanitizeGameSettings(row.settings),
      updatedAt,
    };
  } catch {
    return null;
  }
}

export async function upsertSupabaseAccountSettings(params: {
  userId: string;
  displayTag?: string;
  settings: GameSettings;
}): Promise<boolean> {
  if (supabaseSettingsTableUnavailable || !isSupabaseActive()) return false;
  const cleanUserId = sanitizeAccountUserId(params.userId);
  if (!cleanUserId) return false;
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const cleanSettings = sanitizeGameSettings(params.settings);
    const cleanTag = normalizeAccountDisplayTag(params.displayTag);
    const { error } = await sb.from('account_settings').upsert(
      {
        user_id: cleanUserId,
        display_tag: cleanTag,
        settings: cleanSettings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) {
      if (isDbSchemaOrPermissionError(error)) {
        supabaseSettingsTableUnavailable = true;
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
