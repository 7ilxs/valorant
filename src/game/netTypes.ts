import { AbilityEffect, AgentId, CustomMatchConfig, GameMode, KillFeedEntry, MapId, MapPreference, MatchQueueType, PingType, RoundPhase, SiteId, TacticalPing, Team, TeamPreference, WeaponId } from './types';

export type ParticipantRole = 'player' | 'spectator';

export type SpectatorCameraMode = 'pov' | 'third' | 'free' | 'siteA' | 'mid' | 'siteB' | 'siteC';

export interface RoomSummary {
  roomId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  phase: RoundPhase | 'lobby';
  playerCount: number;
  spectatorCount: number;
  fillBots: boolean;
  attackersScore: number;
  defendersScore: number;
  customConfig?: CustomMatchConfig;
}

export interface NetPlayerState {
  id: string;
  userId?: string;
  name: string;
  displayTag?: string;
  role: ParticipantRole;
  team: Team;
  slotIndex?: number;
  ready?: boolean;
  matchLoadReady?: boolean;
  invulnerable?: boolean;
  agentId: AgentId;
  agentLocked: boolean;
  isBot: boolean;
  partyId?: string;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  credits: number;
  kills: number;
  deaths: number;
  assists: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  walkPhase: number;
  weaponId: WeaponId;
  primaryWeapon: WeaponId | null;
  secondaryWeapon: WeaponId;
  blindTimer: number;
  reconTimer: number;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderRole: ParticipantRole;
  senderTeam?: Team;
  channel: 'all' | 'team';
  text: string;
  timestamp: number;
}

export interface RoomSnapshot {
  roomId: string;
  hostId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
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
    reason?: string;
    nextRoundNotice?: string;
    roundEvaluation?: {
      winner: Team;
      loser: Team;
      isAce: boolean;
      acePlayerId: string | null;
      acePlayerName: string | null;
      aceTeam: Team | null;
      isTeamAce: boolean;
      isPerfect: boolean;
      isClutch: boolean;
      clutchPlayerId: string | null;
      clutchPlayerName: string | null;
      clutchEnemyCount: number;
      isThrifty: boolean;
      winningTeamAvgLoadout: number;
      losingTeamAvgLoadout: number;
      loadoutDiffCredits: number;
      winningTeamAccolades: Array<'ACE' | 'TEAM_ACE' | 'PERFECT' | 'CLUTCH' | 'THRIFTY'>;
    };
  } | null;
  visibility?: 'open' | 'closed';
  loadingHold?: boolean;
  players: NetPlayerState[];
  killFeed: KillFeedEntry[];
  customConfig?: CustomMatchConfig;
}

export type ClientToServerMessage =
  | {
      type: 'room:join';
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
      customConfig?: Partial<CustomMatchConfig>;
      partyId?: string;
      visibility?: 'open' | 'closed';
    }
  | {
      type: 'room:updateConfig';
      mode?: GameMode;
      queueType?: MatchQueueType;
      isCompetitive?: boolean;
      fillBots?: boolean;
      mapPref?: MapPreference;
      visibility?: 'open' | 'closed';
      customConfig?: Partial<CustomMatchConfig>;
    }
  | {
      type: 'room:switchRole';
      role: ParticipantRole;
      team: Team;
      agentId: AgentId;
      slotIndex?: number;
    }
  | {
      type: 'room:toggleReady';
      ready?: boolean;
    }
  | {
      type: 'room:addBot';
      team: Team;
      slotIndex?: number;
    }
  | {
      type: 'room:removeBot';
      botId: string;
    }
  | {
      type: 'room:kickPlayer';
      targetId: string;
    }
  | {
      type: 'room:transferHost';
      targetId: string;
    }
  | {
      type: 'room:cheat';
      action:
        | 'endRound'
        | 'toggleInvulnerable'
        | 'toggleInfiniteAmmo'
        | 'toggleInfiniteCredits'
        | 'toggleInfiniteAbilities'
        | 'skipBuy'
        | 'respawn';
      winnerTeam?: Team;
      value?: boolean;
    }
  | {
      type: 'room:selectAgent';
      agentId: AgentId;
      lock: boolean;
    }
  | { type: 'room:startMatch' }
  | { type: 'room:skipBuy' }
  | { type: 'room:loadingReady'; ready?: boolean }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      walkPhase: number;
      weaponId: WeaponId;
    }
  | {
      type: 'player:shoot';
      weaponId: WeaponId;
      origin: { x: number; y: number; z: number };
      endPoint: { x: number; y: number; z: number };
      hitTargetId?: string;
      hitZone?: 'head' | 'body' | 'limb';
      distance?: number;
      customDamage?: number;
    }
  | {
      type: 'player:reload';
      weaponId: WeaponId;
    }
  | {
      type: 'player:buy';
      kind: 'weapon' | 'shield';
      itemId: string;
    }
  | {
      type: 'player:ability';
      abilityId: string;
      effect?: AbilityEffect;
      pos: { x: number; y: number; z: number };
      dir: { x: number; y: number; z: number };
      yaw: number;
    }
  | {
      type: 'spike:action';
      action: 'plant_complete' | 'defuse_half' | 'defuse_complete' | 'pickup' | 'drop';
      pos: { x: number; y: number; z: number };
      site?: SiteId;
    }
  | {
      type: 'chat:send';
      channel?: 'all' | 'team';
      text: string;
    }
  | {
      type: 'ping:create';
      pingType: PingType;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'ping:clear';
    };

export type ServerToClientMessage =
  | { type: 'room:welcome'; clientId: string; snapshot: RoomSnapshot }
  | { type: 'room:snapshot'; snapshot: RoomSnapshot }
  | {
      type: 'combat:tracer';
      shooterId: string;
      weaponId: WeaponId;
      origin: { x: number; y: number; z: number };
      endPoint: { x: number; y: number; z: number };
      hitTargetId?: string;
      headshot?: boolean;
    }
  | {
      type: 'combat:reload';
      playerId: string;
      weaponId: WeaponId;
      pos: { x: number; y: number; z: number };
    }
  | {
      type: 'combat:hitConfirm';
      targetId: string;
      headshot: boolean;
      killed: boolean;
      dmg: number;
    }
  | {
      type: 'combat:damaged';
      attackerName: string;
      dmg: number;
      headshot: boolean;
    }
  | {
      type: 'ability:fx';
      casterId: string;
      casterTeam: Team;
      casterName: string;
      abilityId: string;
      pos: { x: number; y: number; z: number };
      dir: { x: number; y: number; z: number };
      yaw: number;
    }
  | { type: 'ping:sync'; pings: TacticalPing[] }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'room:kicked'; reason: string }
  | { type: 'room:error'; message: string };

export type SocialStatus = 'online' | 'in_lobby' | 'in_match' | 'away' | 'offline';

export type OnlineBackendMode = 'supabase' | 'local_ws' | 'guest_offline';

export interface SocialUserProfile {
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
  lastSeen: number;
}

export interface PartyMember {
  userId: string;
  name: string;
  tag: string;
  displayTag: string;
  isLeader: boolean;
  ready: boolean;
  status: SocialStatus;
  peerId?: string;
  cardId?: string;
}

export interface PartyState {
  partyId: string;
  leaderId: string;
  members: PartyMember[];
}

export interface MatchmakingStatus {
  active: boolean;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  mapPref: MapPreference;
  elapsedSec: number;
  botBackfillInSec: number;
  foundPlayers: number;
  neededPlayers: number;
  statusText: string;
  backend: OnlineBackendMode;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromDisplayTag: string;
  toUserId: string;
  toDisplayTag: string;
  createdAt: number;
}

export interface RoomInvite {
  id: string;
  fromUserId: string;
  fromDisplayTag: string;
  roomId: string;
  partyId?: string;
  hostPeerId?: string;
  kind?: 'party' | 'room';
  mode: GameMode;
  mapId: MapId;
  createdAt: number;
}

export interface SocialStateSnapshot {
  me: SocialUserProfile;
  friends: SocialUserProfile[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  onlineUsers: SocialUserProfile[];
  pendingInvites: RoomInvite[];
  party?: PartyState;
  backendMode?: OnlineBackendMode;
}

export type SocialClientMessage =
  | { type: 'social:auth'; userId: string; name: string; tag?: string; cardId?: string }
  | {
      type: 'social:presence';
      status: SocialStatus;
      roomId?: string;
      mapId?: MapId;
      mode?: GameMode;
      cardId?: string;
    }
  | { type: 'social:friendRequest'; targetQuery: string }
  | { type: 'social:friendRespond'; requestId: string; accept: boolean }
  | { type: 'social:friendRemove'; targetUserId: string }
  | {
      type: 'social:invite';
      targetUserId: string;
      roomId: string;
      mode: GameMode;
      mapId: MapId;
    }
  | { type: 'social:dismissInvite'; inviteId: string };

export type SocialServerMessage =
  | { type: 'social:state'; state: SocialStateSnapshot }
  | { type: 'social:notice'; message: string; tone?: 'info' | 'success' | 'error' }
  | { type: 'social:inviteReceived'; invite: RoomInvite }
  | { type: 'social:profileResult'; ok: boolean; message?: string };

