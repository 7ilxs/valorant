import React, { useMemo, useState } from 'react';
import { AGENTS } from '../game/constants';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import type {
  ChatMessage,
  NetPlayerState,
  ParticipantRole,
  RoomSnapshot,
  SocialUserProfile,
} from '../game/netTypes';
import type {
  AgentId,
  BotDifficulty,
  CustomMatchConfig,
  CustomModePreset,
  CustomRoomVisibility,
  GameMode,
  MapPreference,
  Team,
} from '../game/types';
import { AgentPortraitSvg } from './ValorantArt';

interface LobbyOverlayProps {
  snapshot: RoomSnapshot;
  myClientId: string;
  chatMessages: ChatMessage[];
  onlineFriends: SocialUserProfile[];
  socialUnreadCount: number;
  roomError?: string | null;
  onClearRoomError?: () => void;
  onInviteFriend: (targetUserId: string) => void;
  onOpenSocial: () => void;
  onSwitchRole: (
    role: ParticipantRole,
    team: Team,
    agentId: AgentId,
    slotIndex?: number
  ) => void;
  onToggleReady?: () => void;
  onAddBot?: (team: Team, slotIndex?: number) => void;
  onRemoveBot?: (botId: string) => void;
  onKickPlayer?: (targetId: string) => void;
  onTransferHost?: (targetId: string) => void;
  onUpdateConfig: (
    mode: GameMode,
    fillBots: boolean,
    mapPref?: MapPreference,
    customConfig?: Partial<CustomMatchConfig>,
    visibility?: CustomRoomVisibility
  ) => void;
  onStartMatch: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}

function buildSlotArray(
  members: NetPlayerState[],
  slotCount: number
): Array<NetPlayerState | null> {
  const slots: Array<NetPlayerState | null> = Array.from({ length: slotCount }, () => null);
  const unassigned: NetPlayerState[] = [];
  for (const m of members) {
    if (
      typeof m.slotIndex === 'number' &&
      m.slotIndex >= 0 &&
      m.slotIndex < slotCount &&
      !slots[m.slotIndex]
    ) {
      slots[m.slotIndex] = m;
    } else {
      unassigned.push(m);
    }
  }
  for (const m of unassigned) {
    const emptyIdx = slots.findIndex((s) => s === null);
    if (emptyIdx >= 0) slots[emptyIdx] = m;
  }
  return slots;
}

const LobbyOverlayInner: React.FC<LobbyOverlayProps> = ({
  snapshot,
  myClientId,
  chatMessages,
  onlineFriends,
  socialUnreadCount,
  roomError,
  onClearRoomError,
  onInviteFriend,
  onOpenSocial,
  onSwitchRole,
  onToggleReady,
  onAddBot,
  onRemoveBot,
  onKickPlayer,
  onTransferHost,
  onUpdateConfig,
  onStartMatch,
  onSendChat,
  onLeave,
}) => {
  const [chatText, setChatText] = useState('');
  const [copied, setCopied] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});

  const me = snapshot.players.find((p) => p.id === myClientId);
  const isHost = snapshot.hostId === myClientId;
  const visibility: CustomRoomVisibility =
    snapshot.visibility || snapshot.customConfig?.roomVisibility || 'open';
  const activeMap = MAPS_DATA[snapshot.mapId] || MAPS_DATA.ascent;

  const customCfg: CustomMatchConfig = useMemo(
    () =>
      snapshot.customConfig ?? {
        mapPref: snapshot.mapPref,
        mode: snapshot.mode === 'deathmatch' ? 'deathmatch' : 'tactical',
        modePreset:
          snapshot.mode === 'deathmatch'
            ? 'deathmatch'
            : (snapshot.maxRoundsToWin || 5) >= 13
            ? 'standard'
            : 'swiftplay',
        maxRoundsToWin: snapshot.maxRoundsToWin || 5,
        teamSize: 5,
        botCount: snapshot.fillBots ? 9 : 0,
        botDifficulty: 'normal',
        startCredits: 800,
        unrestrictedBuy: false,
        friendlyFire: false,
        infiniteAmmo: false,
        infiniteAbilities: false,
        infiniteCredits: false,
        invulnerable: false,
        allowCheats: false,
        overtimeWinByTwo: true,
        autoBalance: snapshot.fillBots,
        roomVisibility: visibility,
        roundTimeSec: 95,
        buyTimeSec: 12,
        deathmatchTarget: 40,
      },
    [snapshot, visibility]
  );

  const teamCapacity = Math.max(1, Math.min(5, customCfg.teamSize || 5));

  const attackerSlots = useMemo(
    () =>
      buildSlotArray(
        snapshot.players.filter((p) => p.role === 'player' && p.team === 'attackers'),
        teamCapacity
      ),
    [snapshot.players, teamCapacity]
  );

  const defenderSlots = useMemo(
    () =>
      buildSlotArray(
        snapshot.players.filter((p) => p.role === 'player' && p.team === 'defenders'),
        teamCapacity
      ),
    [snapshot.players, teamCapacity]
  );

  const spectatorSlots = useMemo(
    () =>
      buildSlotArray(
        snapshot.players.filter((p) => p.role === 'spectator'),
        2
      ),
    [snapshot.players]
  );

  const activePreset: CustomModePreset =
    customCfg.modePreset ||
    (snapshot.mode === 'deathmatch'
      ? 'deathmatch'
      : customCfg.maxRoundsToWin >= 13
      ? 'standard'
      : 'swiftplay');

  const humanMembers = snapshot.players.filter((p) => !p.isBot);
  const readyHumans = humanMembers.filter((p) => p.ready || p.id === snapshot.hostId).length;
  const totalActivePlayers = snapshot.players.filter((p) => p.role === 'player').length;

  const patchCustomRule = (
    partial: Partial<CustomMatchConfig>,
    overrideMode?: GameMode,
    overrideFillBots?: boolean,
    overrideMapPref?: MapPreference,
    overrideVisibility?: CustomRoomVisibility
  ) => {
    if (!isHost) return;
    const nextCfg: CustomMatchConfig = { ...customCfg, ...partial };
    const nextMode = overrideMode ?? snapshot.mode;
    const nextFill =
      overrideFillBots ??
      (typeof partial.autoBalance === 'boolean' ? partial.autoBalance : snapshot.fillBots);
    const nextMap = overrideMapPref ?? snapshot.mapPref;
    const nextVis = overrideVisibility ?? partial.roomVisibility ?? visibility;
    onUpdateConfig(nextMode, nextFill, nextMap, nextCfg, nextVis);
  };

  const handleSelectModePreset = (preset: CustomModePreset) => {
    if (!isHost) return;
    if (preset === 'standard') {
      patchCustomRule(
        {
          mode: 'tactical',
          modePreset: 'standard',
          maxRoundsToWin: 13,
          roundTimeSec: 100,
          buyTimeSec: 15,
        },
        'tactical'
      );
    } else if (preset === 'swiftplay') {
      patchCustomRule(
        {
          mode: 'tactical',
          modePreset: 'swiftplay',
          maxRoundsToWin: 5,
          roundTimeSec: 95,
          buyTimeSec: 12,
        },
        'tactical'
      );
    } else {
      patchCustomRule(
        {
          mode: 'deathmatch',
          modePreset: 'deathmatch',
          maxRoundsToWin: 1,
          deathmatchTarget: 40,
        },
        'deathmatch'
      );
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(snapshot.roomId).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText);
    setChatText('');
  };

  const renderTeamSlot = (
    team: Team,
    slotIdx: number,
    occupant: NetPlayerState | null
  ) => {
    const isAtk = team === 'attackers';
    const accentBorder = isAtk ? 'border-[#4fd1c5]/40' : 'border-[#ff4655]/40';
    const accentText = isAtk ? 'text-[#4fd1c5]' : 'text-[#ff4655]';

    if (!occupant) {
      return (
        <div
          key={`${team}-${slotIdx}`}
          className="flex h-[54px] items-center justify-between gap-2 border border-dashed border-white/12 bg-[#0a121b]/80 px-3"
        >
          <div className="flex items-center gap-2 text-xs text-[#64788c]">
            <span className="font-mono text-[10px]">#{slotIdx + 1}</span>
            <span>空きスロット (攻守ランダム割当)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {isHost && onAddBot && (
              <button
                type="button"
                onClick={() => onAddBot(team, slotIdx)}
                className="cursor-pointer border border-white/18 bg-white/8 px-2 py-1 text-[11px] font-bold text-[#cbd5e1] transition hover:border-[#65e8cb] hover:text-white whitespace-nowrap"
              >
                + BOTで埋める
              </button>
            )}
          </div>
        </div>
      );
    }

    const isSelf = occupant.id === myClientId;
    const isSlotHost = occupant.id === snapshot.hostId;
    const isSameParty = Boolean(
      !occupant.isBot && me?.partyId && occupant.partyId && occupant.partyId === me.partyId
    );

    return (
      <div
        key={`${team}-${slotIdx}-${occupant.id}`}
        className={`flex h-[54px] items-center justify-between gap-2 border px-2.5 ${
          isSelf ? `${accentBorder} bg-[#162535]` : 'border-white/12 bg-[#111d2a]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AgentPortraitSvg agentId={occupant.agentId} className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate text-xs font-bold text-white">
              <span className="truncate">{occupant.displayTag || occupant.name}</span>
              {isSlotHost && (
                <span className="font-mono text-[10px] font-black text-amber-300">HOST</span>
              )}
              {occupant.isBot && (
                <span className="font-mono text-[10px] font-bold text-[#9fb2c5]">AI</span>
              )}
              {isSameParty && (
                <span className="font-mono text-[10px] font-bold text-[#65e8cb]">PARTY</span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              <span className={accentText}>{AGENTS[occupant.agentId]?.nameJa || occupant.agentId}</span>
              {!occupant.isBot && (
                <span
                  className={
                    occupant.ready || isSlotHost ? 'text-emerald-300 font-bold' : 'text-[#7f93a8]'
                  }
                >
                  {isSlotHost ? 'ホスト準備OK' : occupant.ready ? '準備完了' : '待機中'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isHost && occupant.isBot && onRemoveBot && (
            <button
              type="button"
              onClick={() => onRemoveBot(occupant.id)}
              className="cursor-pointer border border-white/18 bg-white/8 px-2 py-1 text-[10px] font-bold text-[#ffb3ba] hover:border-[#ff4655] hover:bg-[#ff4655]/20 whitespace-nowrap"
            >
              BOT削除
            </button>
          )}
          {isHost && !occupant.isBot && !isSelf && (
            <>
              {onTransferHost && (
                <button
                  type="button"
                  onClick={() => onTransferHost(occupant.id)}
                  className="cursor-pointer border border-amber-400/40 bg-amber-500/12 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                >
                  ホスト譲渡
                </button>
              )}
              {onKickPlayer && (
                <button
                  type="button"
                  onClick={() => onKickPlayer(occupant.id)}
                  className="cursor-pointer border border-[#ff4655]/50 bg-[#ff4655]/12 px-2 py-1 text-[10px] font-bold text-[#ff9aa2] hover:bg-[#ff4655]/25 whitespace-nowrap"
                >
                  キック
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="val-lobby-bg fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 text-[#ece8e1]">
      <div className="flex w-full max-w-[1380px] flex-col gap-3.5 border border-white/15 bg-[#0f1923]/96 p-5 shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-valorant text-3xl font-bold leading-none tracking-wider text-white sm:text-4xl">
                CUSTOM GAME · {snapshot.roomId}
              </h2>
              <button
                type="button"
                onClick={handleCopy}
                className="cursor-pointer border border-[#65e8cb]/50 bg-[#65e8cb]/15 px-3 py-1 text-xs font-bold text-[#65e8cb] hover:bg-[#65e8cb]/25 whitespace-nowrap"
              >
                {copied ? 'コピー完了' : 'コードコピー'}
              </button>

              {/* Open / Closed Visibility Switch */}
              {isHost ? (
                <div className="inline-flex border border-white/15 bg-[#091119] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() =>
                      patchCustomRule({ roomVisibility: 'open' }, undefined, undefined, undefined, 'open')
                    }
                    className={`cursor-pointer px-2.5 py-0.5 transition ${
                      visibility === 'open'
                        ? 'bg-[#65e8cb] text-[#0f1923]'
                        : 'text-[#9fb2c5] hover:text-white'
                    }`}
                  >
                    オープン
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchCustomRule(
                        { roomVisibility: 'closed' },
                        undefined,
                        undefined,
                        undefined,
                        'closed'
                      )
                    }
                    className={`cursor-pointer px-2.5 py-0.5 transition ${
                      visibility === 'closed'
                        ? 'bg-amber-400 text-[#0f1923]'
                        : 'text-[#9fb2c5] hover:text-white'
                    }`}
                  >
                    クローズド
                  </button>
                </div>
              ) : (
                <span className="border border-white/15 bg-[#091119] px-2.5 py-1 font-mono text-[11px] font-bold text-[#9fb2c5]">
                  {visibility === 'open' ? 'オープン公開' : 'クローズド限定'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#9fb2c5]">
              MAP: {activeMap.codename} ({activeMap.nameJa} // ランダム選出) ·{' '}
              {activePreset === 'standard'
                ? 'スタンダード (13勝先取)'
                : activePreset === 'deathmatch'
                ? 'デスマッチ'
                : 'スイフトプレイ (5勝先取)'}{' '}
              · 攻守はランダムで自動決定されます（人数不足時は「BOTで埋める」ボタンで補充可能）
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenSocial}
              className="relative cursor-pointer border border-[#65e8cb]/50 bg-[#65e8cb]/12 px-3.5 py-2 text-xs font-bold text-[#65e8cb] hover:bg-[#65e8cb]/22 whitespace-nowrap"
            >
              フレンド招待 ({onlineFriends.length})
              {socialUnreadCount > 0 && (
                <span className="ml-1.5 inline-block bg-[#ff4655] px-1.5 text-[10px] font-bold text-white">
                  {socialUnreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="cursor-pointer border border-white/20 bg-white/8 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/18 whitespace-nowrap"
            >
              ロビー退出
            </button>
          </div>
        </div>

        {/* Inline Room Notice / Error Banner */}
        {roomError && (
          <div className="flex items-center justify-between gap-3 border border-[#ff4655] bg-[#2a1117]/95 px-4 py-2 text-xs text-[#ffd0d4]">
            <span>{roomError}</span>
            {onClearRoomError && (
              <button
                type="button"
                onClick={onClearRoomError}
                className="cursor-pointer border border-white/20 px-2 py-0.5 text-[10px] font-bold text-white"
              >
                閉じる
              </button>
            )}
          </div>
        )}

        {/* Quick Invite Online Friends Strip */}
        {onlineFriends.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#65e8cb]/25 bg-[#0a131c] px-3.5 py-2 text-xs">
            <span className="font-bold tracking-wider text-[#65e8cb]">
              オンラインフレンドを招待:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {onlineFriends.slice(0, 6).map((f) => (
                <button
                  key={f.userId}
                  type="button"
                  onClick={() => {
                    onInviteFriend(f.userId);
                    setInvitedIds((prev) => ({ ...prev, [f.userId]: true }));
                    window.setTimeout(() => {
                      setInvitedIds((prev) => {
                        const next = { ...prev };
                        delete next[f.userId];
                        return next;
                      });
                    }, 3500);
                  }}
                  className="cursor-pointer border border-white/15 bg-[#13202d] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#65e8cb] hover:text-[#65e8cb]"
                >
                  {f.displayTag} {invitedIds[f.userId] ? '· 招待済' : '· 招待'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Authentic 3-Column Custom Game Grid: ATTACKERS | SETTINGS & CHAT | DEFENDERS */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT: ATTACKERS (5 Fixed Slots) */}
          <div className="flex flex-col border border-[#4fd1c5]/30 bg-[#0b131c] p-3.5 lg:col-span-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-baseline gap-2">
                <span className="font-valorant text-2xl font-bold tracking-wider text-[#4fd1c5]">
                  ATTACKERS
                </span>
                <span className="font-mono text-xs text-[#9fb2c5]">
                  {attackerSlots.filter(Boolean).length} / {teamCapacity}
                </span>
              </div>
              <span className="border border-[#4fd1c5]/35 bg-[#4fd1c5]/10 px-2.5 py-1 text-[11px] font-bold text-[#4fd1c5] whitespace-nowrap">
                攻守ランダム割当
              </span>
            </div>
            <div className="space-y-2">
              {attackerSlots.map((occ, idx) => renderTeamSlot('attackers', idx, occ))}
            </div>
          </div>

          {/* CENTER: Map, Mode, Custom Options & Chat */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            {/* Map Card (Host can choose any of the 11 maps or Random in Custom Lobby) */}
            <div className="relative overflow-hidden border border-white/15 bg-[#0b131c] p-3.5">
              {snapshot.mapPref !== 'random' ? (
                <img
                  src={activeMap.splashUrl}
                  alt={activeMap.codename}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                />
              ) : (
                <div
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(24,230,184,0.22) 0%, rgba(11,19,28,0.92) 55%, rgba(255,70,85,0.22) 100%)',
                  }}
                />
              )}
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold tracking-widest text-[#65e8cb]">
                    {snapshot.mapPref === 'random'
                      ? `RANDOM POOL · ${MAP_IDS.length} MAPS`
                      : `MAP · ${activeMap.coordinates}`}
                  </span>
                  <span className="text-[10px] font-bold text-[#65e8cb]">
                    {isHost ? 'ホスト変更可' : 'ホスト設定'}
                  </span>
                </div>
                <div className="mt-0.5 font-valorant text-2xl font-bold leading-none text-white">
                  {snapshot.mapPref === 'random'
                    ? 'RANDOM MAP'
                    : `${activeMap.codename} (${activeMap.nameJa})`}
                </div>
                {isHost ? (
                  <select
                    aria-label="カスタムマップ選択"
                    value={snapshot.mapPref}
                    onChange={(e) => {
                      const next = e.target.value as MapPreference;
                      patchCustomRule({ mapPref: next }, undefined, undefined, next);
                    }}
                    className="mt-2.5 w-full cursor-pointer border border-[#65e8cb]/55 bg-[#0d1824]/95 px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#ff4655] focus:outline-none"
                  >
                    <option value="random" className="bg-[#0b131c] text-white">
                      ランダム選出（全{MAP_IDS.length}マップ）
                    </option>
                    {MAP_IDS.map((id) => {
                      const m = MAPS_DATA[id];
                      return (
                        <option key={id} value={id} className="bg-[#0b131c] text-white">
                          {m.codename} ({m.nameJa}) — {m.sites.length}サイト
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="mt-2.5 w-full border border-[#65e8cb]/40 bg-[#0d1824]/95 px-2.5 py-1.5 text-xs font-bold text-white">
                    {snapshot.mapPref === 'random'
                      ? `ランダム選出（全${MAP_IDS.length}マップ · 開始時に決定）`
                      : `${activeMap.codename} (${activeMap.nameJa})`}
                  </div>
                )}
              </div>
            </div>

            {/* Mode & Custom Options */}
            <div className="border border-white/15 bg-[#0b131c] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#9fb2c5]">
                <span>ゲームモード / カスタム設定</span>
                <span className="font-mono text-[10px] text-[#18e6b8]">
                  オンライン同期対象
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'standard', label: 'アンレート', sub: '13勝先取' },
                    { id: 'swiftplay', label: 'スイフト', sub: '5勝先取' },
                    { id: 'deathmatch', label: 'デスマッチ', sub: '40キル' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleSelectModePreset(m.id)}
                    className={`cursor-pointer border px-2 py-1.5 text-center transition disabled:cursor-default ${
                      activePreset === m.id
                        ? 'border-[#ff4655] bg-[#ff4655]/20 text-white'
                        : 'border-white/12 bg-[#13202d] text-[#8ea1b5] hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-bold">{m.label}</div>
                    <div className="font-mono text-[9px] text-white/60 tabular-nums">{m.sub}</div>
                  </button>
                ))}
              </div>

              {/* Round & Timer Controls (Online Synced via Room Config) */}
              {snapshot.mode === 'tactical' && (
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[10px]">
                  <label className="flex flex-col gap-1 border border-white/10 bg-[#101b27] px-2 py-1.5">
                    <span className="text-[#8ea3b8]">勝利ラウンド</span>
                    <select
                      disabled={!isHost}
                      value={customCfg.maxRoundsToWin}
                      onChange={(e) =>
                        patchCustomRule({ maxRoundsToWin: Number(e.target.value) })
                      }
                      className="cursor-pointer bg-transparent font-mono text-xs font-bold text-[#18e6b8] focus:outline-none disabled:opacity-65"
                    >
                      {[3, 5, 7, 13].map((n) => (
                        <option key={n} value={n} className="bg-[#0b131c] text-white">
                          {n} 勝先取
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 border border-white/10 bg-[#101b27] px-2 py-1.5">
                    <span className="text-[#8ea3b8]">ラウンド時間</span>
                    <select
                      disabled={!isHost}
                      value={customCfg.roundTimeSec}
                      onChange={(e) =>
                        patchCustomRule({ roundTimeSec: Number(e.target.value) })
                      }
                      className="cursor-pointer bg-transparent font-mono text-xs font-bold text-white focus:outline-none disabled:opacity-65"
                    >
                      {[60, 80, 95, 100, 120].map((sec) => (
                        <option key={sec} value={sec} className="bg-[#0b131c] text-white">
                          {sec} 秒
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 border border-white/10 bg-[#101b27] px-2 py-1.5">
                    <span className="text-[#8ea3b8]">購入時間</span>
                    <select
                      disabled={!isHost}
                      value={customCfg.buyTimeSec}
                      onChange={(e) =>
                        patchCustomRule({ buyTimeSec: Number(e.target.value) })
                      }
                      className="cursor-pointer bg-transparent font-mono text-xs font-bold text-white focus:outline-none disabled:opacity-65"
                    >
                      {[10, 12, 20, 30].map((sec) => (
                        <option key={sec} value={sec} className="bg-[#0b131c] text-white">
                          {sec} 秒
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {/* Core Custom Toggles */}
              <div className="mt-2.5 space-y-1.5 text-xs">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    patchCustomRule(
                      { autoBalance: !snapshot.fillBots },
                      undefined,
                      !snapshot.fillBots
                    )
                  }
                  className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 font-bold disabled:cursor-default ${
                    snapshot.fillBots
                      ? 'border-[#18e6b8]/70 bg-[#18e6b8]/15 text-white'
                      : 'border-white/12 bg-[#111d2a] text-[#9fb2c5]'
                  }`}
                >
                  <span>空き枠にBOTを補充 (オンライン同期)</span>
                  <span className="font-mono text-[11px]">
                    {snapshot.fillBots ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    patchCustomRule({ overtimeWinByTwo: !customCfg.overtimeWinByTwo })
                  }
                  className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 font-bold disabled:cursor-default ${
                    customCfg.overtimeWinByTwo
                      ? 'border-[#18e6b8]/70 bg-[#18e6b8]/15 text-white'
                      : 'border-amber-400/50 bg-amber-500/12 text-amber-100'
                  }`}
                >
                  <span>オーバータイム</span>
                  <span className="font-mono text-[11px]">
                    {customCfg.overtimeWinByTwo ? '2本差決着' : 'サドンデス'}
                  </span>
                </button>
              </div>

              {/* Host-Applied Rules & BOT Difficulty */}
              <div className="mt-2.5 border-t border-white/10 pt-2">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-[#8ea3b8]">
                  <span>ホスト適用ルール・練習用チート</span>
                  <span className="font-mono text-amber-300/85">ホスト権限で適用</span>
                </div>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => patchCustomRule({ allowCheats: !customCfg.allowCheats })}
                  className={`mb-1.5 flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-xs font-bold disabled:cursor-default ${
                    customCfg.allowCheats
                      ? 'border-[#18e6b8]/70 bg-[#18e6b8]/15 text-white'
                      : 'border-white/12 bg-[#111d2a] text-[#9fb2c5]'
                  }`}
                >
                  <span>チート許可 (ESCチートメニュー)</span>
                  <span className="font-mono text-[11px]">
                    {customCfg.allowCheats ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { key: 'unrestrictedBuy', label: '購入制限解除' },
                      { key: 'friendlyFire', label: '味方誤射 (FF)' },
                      { key: 'infiniteAmmo', label: '無限弾薬' },
                      { key: 'infiniteAbilities', label: '無限アビリティ' },
                    ] as const
                  ).map((mod) => {
                    const active = Boolean(customCfg[mod.key]);
                    return (
                      <button
                        key={mod.key}
                        type="button"
                        disabled={!isHost}
                        onClick={() => patchCustomRule({ [mod.key]: !active })}
                        className={`flex cursor-pointer items-center justify-between border px-2 py-1 text-[10px] font-bold disabled:cursor-default ${
                          active
                            ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/10 bg-[#111d2a] text-[#7f93a8]'
                        }`}
                      >
                        <span>{mod.label}</span>
                        <span className="font-mono">{active ? 'ON' : 'OFF'}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#9fb2c5]">BOT難易度</span>
                  <div className="flex gap-1">
                    {(['easy', 'normal', 'hard', 'radiant'] as BotDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        disabled={!isHost}
                        onClick={() => patchCustomRule({ botDifficulty: diff })}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold uppercase disabled:cursor-default ${
                          customCfg.botDifficulty === diff
                            ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-white'
                            : 'border-white/10 bg-[#13202d] text-[#7f93a8]'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Lobby Chat */}
            <div className="flex flex-1 flex-col border border-white/15 bg-[#0b131c]">
              <div className="border-b border-white/10 px-3 py-1.5 text-[11px] font-bold text-[#9fb2c5]">
                ロビーチャット
              </div>
              <div
                className="flex-1 space-y-1 overflow-y-auto px-3 py-2 text-xs"
                style={{ minHeight: 84, maxHeight: 130 }}
              >
                {chatMessages.length === 0 ? (
                  <div className="text-[11px] text-[#64788c]">
                    ルーム内の全参加者とリアルタイムでチャットできます
                  </div>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id}>
                      <span
                        className={`font-bold ${
                          m.senderRole === 'spectator'
                            ? 'text-amber-300'
                            : m.senderTeam === 'attackers'
                            ? 'text-[#4fd1c5]'
                            : 'text-[#ff4655]'
                        }`}
                      >
                        {m.senderName}:
                      </span>{' '}
                      <span className="text-[#ece8e1]">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleChat} className="flex border-t border-white/10">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="メッセージを入力..."
                  className="w-full bg-transparent px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  送信
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT: DEFENDERS (5 Fixed Slots) */}
          <div className="flex flex-col border border-[#ff4655]/30 bg-[#0b131c] p-3.5 lg:col-span-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-baseline gap-2">
                <span className="font-valorant text-2xl font-bold tracking-wider text-[#ff4655]">
                  DEFENDERS
                </span>
                <span className="font-mono text-xs text-[#9fb2c5]">
                  {defenderSlots.filter(Boolean).length} / {teamCapacity}
                </span>
              </div>
              <span className="border border-[#ff4655]/35 bg-[#ff4655]/10 px-2.5 py-1 text-[11px] font-bold text-[#ff8b94] whitespace-nowrap">
                攻守ランダム割当
              </span>
            </div>
            <div className="space-y-2">
              {defenderSlots.map((occ, idx) => renderTeamSlot('defenders', idx, occ))}
            </div>
          </div>
        </div>

        {/* BOTTOM BAR: Spectators (2 Fixed Slots) + Ready & START MATCH */}
        <div className="grid grid-cols-1 items-center gap-3 border-t border-white/12 pt-3.5 lg:grid-cols-12">
          {/* Spectators Bench (2 Fixed Slots) */}
          <div className="flex flex-col gap-2 lg:col-span-7">
            <div className="flex items-center justify-between">
              <span className="font-valorant text-lg font-bold tracking-wider text-amber-300">
                SPECTATORS / 観戦席 ({spectatorSlots.filter(Boolean).length} / 2)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {spectatorSlots.map((spec, idx) =>
                spec ? (
                  <div
                    key={`spec-${idx}-${spec.id}`}
                    className="flex h-[44px] items-center justify-between gap-2 border border-amber-400/35 bg-[#151e28] px-3 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-amber-300">OBS {idx + 1}</span>
                      <span className="truncate font-bold text-white">
                        {spec.displayTag || spec.name}
                      </span>
                      {spec.id === snapshot.hostId && (
                        <span className="font-mono text-[10px] font-black text-amber-300">
                          HOST
                        </span>
                      )}
                    </div>
                    {isHost && spec.id !== myClientId && (
                      <div className="flex shrink-0 items-center gap-1">
                        {onTransferHost && (
                          <button
                            type="button"
                            onClick={() => onTransferHost(spec.id)}
                            className="cursor-pointer border border-amber-400/40 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                          >
                            譲渡
                          </button>
                        )}
                        {onKickPlayer && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(spec.id)}
                            className="cursor-pointer border border-[#ff4655]/50 bg-[#ff4655]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#ff9aa2] hover:bg-[#ff4655]/25"
                          >
                            キック
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    key={`spec-empty-${idx}`}
                    className="flex h-[44px] items-center justify-between border border-dashed border-amber-400/25 bg-[#0a121b] px-3 text-xs"
                  >
                    <span className="text-[#7f93a8]">観戦スロット #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onSwitchRole('spectator', me?.team || 'attackers', me?.agentId || 'jett', idx)
                      }
                      className="cursor-pointer border border-amber-400/50 bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                    >
                      観戦に移動
                    </button>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Right: Ready & Start Action */}
          <div className="flex flex-wrap items-center justify-end gap-3 lg:col-span-5">
            <div className="text-right text-xs text-[#9fb2c5]">
              <div>
                準備完了:{' '}
                <span className="font-mono font-bold text-[#65e8cb]">
                  {readyHumans} / {humanMembers.length}
                </span>
              </div>
              <div className="text-[11px] text-white/55">
                参戦枠: {totalActivePlayers}名 {snapshot.fillBots ? '+ 空き枠BOT補充' : ''}
              </div>
            </div>

            {!isHost && onToggleReady && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`cursor-pointer border px-5 py-2.5 font-valorant text-2xl font-bold leading-none tracking-wider transition whitespace-nowrap ${
                  me?.ready
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                    : 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923] hover:bg-[#84f3da]'
                }`}
              >
                {me?.ready ? '準備完了 ✓' : '準備完了にする'}
              </button>
            )}

            {isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="cursor-pointer bg-[#ff4655] px-9 py-3 font-valorant text-3xl font-bold leading-none tracking-[0.14em] text-white shadow-lg transition hover:bg-[#ff5d6b] whitespace-nowrap"
              >
                スタート (START)
              </button>
            ) : (
              <div className="border border-white/15 bg-[#0a121b] px-4 py-2.5 text-xs font-bold text-[#9fb2c5]">
                ホストの開始を待機中...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const LobbyOverlay = React.memo(LobbyOverlayInner);
