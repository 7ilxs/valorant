import React, { useState } from 'react';
import { AGENTS } from '../game/constants';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import { ChatMessage, ParticipantRole, RoomSnapshot, SocialUserProfile } from '../game/netTypes';
import { AgentId, BotDifficulty, CustomMatchConfig, GameMode, MapPreference, Team } from '../game/types';
import { AgentPortraitSvg } from './ValorantArt';

interface LobbyOverlayProps {
  snapshot: RoomSnapshot;
  myClientId: string;
  chatMessages: ChatMessage[];
  onlineFriends: SocialUserProfile[];
  socialUnreadCount: number;
  onInviteFriend: (targetUserId: string) => void;
  onOpenSocial: () => void;
  onSwitchRole: (role: ParticipantRole, team: Team, agentId: AgentId) => void;
  onUpdateConfig: (
    mode: GameMode,
    fillBots: boolean,
    mapPref?: MapPreference,
    customConfig?: Partial<CustomMatchConfig>
  ) => void;
  onStartMatch: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}

const LobbyOverlayInner: React.FC<LobbyOverlayProps> = ({
  snapshot,
  myClientId,
  chatMessages,
  onlineFriends,
  socialUnreadCount,
  onInviteFriend,
  onOpenSocial,
  onSwitchRole,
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
  const attackers = snapshot.players.filter((p) => p.role === 'player' && p.team === 'attackers');
  const defenders = snapshot.players.filter((p) => p.role === 'player' && p.team === 'defenders');
  const spectators = snapshot.players.filter((p) => p.role === 'spectator');
  const mapDef = MAPS_DATA[snapshot.mapId] || MAPS_DATA.ascent;
  const customCfg: CustomMatchConfig = snapshot.customConfig ?? {
    mapPref: snapshot.mapPref,
    mode: snapshot.mode === 'deathmatch' ? 'deathmatch' : 'tactical',
    maxRoundsToWin: snapshot.maxRoundsToWin || 5,
    teamSize: 5,
    botCount: snapshot.fillBots ? 9 : 0,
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

  const patchCustomRule = (partial: Partial<CustomMatchConfig>) => {
    if (!isHost) return;
    onUpdateConfig(snapshot.mode, snapshot.fillBots, snapshot.mapPref, {
      ...customCfg,
      ...partial,
    });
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

  return (
    <div className="val-lobby-bg fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-6 text-[#ece8e1]">
      <div className="w-full max-w-6xl border border-white/15 bg-[#0f1923]/95 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-valorant text-4xl font-bold leading-none tracking-wider text-[#ece8e1]">
                CUSTOM GAME · ROOM {snapshot.roomId}
              </h2>
              <button
                onClick={handleCopy}
                className="cursor-pointer border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-[#ece8e1] hover:bg-white/20"
              >
                {copied ? 'コピー完了' : 'IDコピー'}
              </button>
            </div>
            <p className="mt-1 text-xs text-[#9fb2c5]">
              MAP: {mapDef.codename} ({mapDef.nameJa}) ·{' '}
              {snapshot.mapPref === 'random' ? 'ランダム選出' : '固定マップ'} ·
              パーティーメンバーもカスタム対戦では攻撃・防衛・観戦を自由に切替可能
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenSocial}
              className="relative cursor-pointer border border-[#65e8cb]/50 bg-[#65e8cb]/15 px-4 py-2 text-xs font-bold text-[#65e8cb] hover:bg-[#65e8cb]/25 whitespace-nowrap"
            >
              フレンド ({onlineFriends.length})
              {socialUnreadCount > 0 && (
                <span className="ml-1.5 inline-block bg-[#ff4655] px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {socialUnreadCount}
                </span>
              )}
            </button>
            <button
              onClick={onLeave}
              className="cursor-pointer border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/20 whitespace-nowrap"
            >
              退出
            </button>
            {isHost ? (
              <button
                onClick={onStartMatch}
                className="cursor-pointer bg-[#65e8cb] px-8 py-2 font-valorant text-2xl font-bold leading-none tracking-widest text-[#0f1923] hover:bg-[#84f3da] whitespace-nowrap"
              >
                START MATCH
              </button>
            ) : (
              <div className="border border-white/15 bg-[#0b131c] px-4 py-2 text-xs text-[#9fb2c5]">
                ホストの開始を待機中...
              </div>
            )}
          </div>
        </div>

        {/* Quick Invite Online Friends Strip */}
        {onlineFriends.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-[#65e8cb]/30 bg-[#0b131c] px-4 py-2.5 text-xs">
            <span className="font-bold tracking-wider text-[#65e8cb]">
              オンラインのフレンドをルーム招待:
            </span>
            <div className="flex flex-wrap gap-2">
              {onlineFriends.slice(0, 6).map((f) => (
                <button
                  key={f.userId}
                  type="button"
                  onClick={() => {
                    onInviteFriend(f.userId);
                    setInvitedIds((prev) => ({ ...prev, [f.userId]: true }));
                  }}
                  className="cursor-pointer border border-white/15 bg-[#13202d] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#65e8cb] hover:text-[#65e8cb]"
                >
                  {f.displayTag} {invitedIds[f.userId] ? '· 招待済' : '· 招待'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Grid */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Team Rosters & Settings */}
          <div className="space-y-4 lg:col-span-8">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Attackers */}
              <div className="border border-white/15 bg-[#0b131c] p-4">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-[#4fd1c5]">
                    ATTACKERS ({attackers.length})
                  </span>
                  <button
                    onClick={() =>
                      onSwitchRole('player', 'attackers', me?.agentId || 'jett')
                    }
                    className="cursor-pointer border border-[#4fd1c5]/50 bg-[#4fd1c5]/15 px-3 py-1 text-xs font-bold text-[#4fd1c5] hover:bg-[#4fd1c5]/25"
                  >
                    攻撃側に参加
                  </button>
                </div>
                <div className="space-y-2">
                  {attackers.length === 0 ? (
                    <div className="text-xs text-[#7f93a8]">プレイヤー待機中</div>
                  ) : (
                    attackers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between border border-white/10 bg-[#13202d] px-2.5 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <AgentPortraitSvg agentId={p.agentId} className="h-7 w-7" />
                          <span className="font-bold text-white">
                            {p.name} {p.id === snapshot.hostId ? '(HOST)' : ''}
                          </span>
                          {me?.partyId && p.partyId === me.partyId && (
                            <span className="border border-[#65e8cb]/40 bg-[#65e8cb]/15 px-1.5 py-0.2 text-[9px] font-bold text-[#65e8cb]">
                              PARTY
                            </span>
                          )}
                        </div>
                        <span className="text-[#4fd1c5]">{AGENTS[p.agentId].nameJa}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Defenders */}
              <div className="border border-white/15 bg-[#0b131c] p-4">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-[#ff4655]">
                    DEFENDERS ({defenders.length})
                  </span>
                  <button
                    onClick={() =>
                      onSwitchRole('player', 'defenders', me?.agentId || 'jett')
                    }
                    className="cursor-pointer border border-[#ff4655]/50 bg-[#ff4655]/15 px-3 py-1 text-xs font-bold text-[#ff4655] hover:bg-[#ff4655]/25"
                  >
                    防衛側に参加
                  </button>
                </div>
                <div className="space-y-2">
                  {defenders.length === 0 ? (
                    <div className="text-xs text-[#7f93a8]">プレイヤー待機中</div>
                  ) : (
                    defenders.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between border border-white/10 bg-[#13202d] px-2.5 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <AgentPortraitSvg agentId={p.agentId} className="h-7 w-7" />
                          <span className="font-bold text-white">
                            {p.name} {p.id === snapshot.hostId ? '(HOST)' : ''}
                          </span>
                          {me?.partyId && p.partyId === me.partyId && (
                            <span className="border border-[#65e8cb]/40 bg-[#65e8cb]/15 px-1.5 py-0.2 text-[9px] font-bold text-[#65e8cb]">
                              PARTY
                            </span>
                          )}
                        </div>
                        <span className="text-[#ff4655]">{AGENTS[p.agentId].nameJa}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Spectators Bench */}
            <div className="border border-white/15 bg-[#0b131c] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-valorant text-xl font-bold tracking-wider text-amber-300">
                  SPECTATORS / 観戦席 ({spectators.length})
                </span>
                <button
                  onClick={() =>
                    onSwitchRole('spectator', me?.team || 'attackers', me?.agentId || 'jett')
                  }
                  className="cursor-pointer border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                >
                  観戦席へ移動
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-[#cbd5e1]">
                {spectators.length === 0 ? (
                  <span className="text-[#7f93a8]">観戦者はいません</span>
                ) : (
                  spectators.map((s) => (
                    <span key={s.id} className="border border-white/15 bg-[#13202d] px-2.5 py-1">
                      {s.name}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Map Preview + Host Room Config */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="relative overflow-hidden border border-white/15 bg-[#0b131c] p-4">
                <img
                  src={mapDef.splashUrl}
                  alt={mapDef.codename}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
                />
                <div className="relative z-10">
                  <div className="text-[10px] font-bold tracking-widest text-[#65e8cb]">
                    SELECTED MAP · {mapDef.coordinates}
                  </div>
                  <div className="font-valorant text-3xl font-bold leading-none text-[#ece8e1]">
                    {mapDef.codename} ({mapDef.nameJa})
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                    {mapDef.tacticalDescription}
                  </p>
                </div>
              </div>

              <div className="border border-white/15 bg-[#0b131c] p-4">
                <div className="mb-2 text-xs font-bold text-[#9fb2c5]">
                  マッチ設定 {isHost ? '(ホスト操作)' : '(閲覧のみ)'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={!isHost}
                    onClick={() => onUpdateConfig('tactical', snapshot.fillBots, snapshot.mapPref)}
                    className={`flex-1 cursor-pointer border py-1.5 text-xs font-bold ${
                      snapshot.mode === 'tactical'
                        ? 'border-[#ff4655] bg-[#ff4655]/20 text-white'
                        : 'border-white/10 bg-[#13202d] text-[#7f93a8]'
                    }`}
                  >
                    スイフトプレイ
                  </button>
                  <button
                    disabled={!isHost}
                    onClick={() => onUpdateConfig('deathmatch', snapshot.fillBots, snapshot.mapPref)}
                    className={`flex-1 cursor-pointer border py-1.5 text-xs font-bold ${
                      snapshot.mode === 'deathmatch'
                        ? 'border-[#65e8cb] bg-[#65e8cb]/20 text-white'
                        : 'border-white/10 bg-[#13202d] text-[#7f93a8]'
                    }`}
                  >
                    デスマッチ
                  </button>
                </div>

                {/* Map Selector Dropdown */}
                <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#9fb2c5] whitespace-nowrap">マップ選択</span>
                  <select
                    disabled={!isHost}
                    value={snapshot.mapPref}
                    onChange={(e) =>
                      onUpdateConfig(
                        snapshot.mode,
                        snapshot.fillBots,
                        e.target.value as MapPreference
                      )
                    }
                    className="w-full max-w-[200px] border border-white/15 bg-[#13202d] px-2.5 py-1 text-xs font-bold text-[#ece8e1] focus:border-[#65e8cb] focus:outline-none"
                  >
                    <option value="random">ランダム（全13マップ）</option>
                    {MAP_IDS.map((mId) => (
                      <option key={mId} value={mId}>
                        {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="mt-2.5 flex cursor-pointer items-center justify-between text-xs text-[#cbd5e1]">
                  <span>空き枠にAIボットを補充</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={snapshot.fillBots}
                    onChange={(e) =>
                      onUpdateConfig(snapshot.mode, e.target.checked, snapshot.mapPref)
                    }
                    className="h-4 w-4 accent-[#65e8cb]"
                  />
                </label>
              </div>
            </div>

            {/* Synced Online Custom Rules Panel */}
            <div className="border border-white/15 bg-[#0b131c] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-valorant text-lg font-bold tracking-wider text-[#65e8cb]">
                    SYNCED CUSTOM RULES
                  </span>
                  <span className="border border-[#65e8cb]/40 bg-[#65e8cb]/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#65e8cb]">
                    {isHost ? 'ホスト変更 → 全員へ即時同期' : 'ホスト設定を同期中'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#9fb2c5]">
                  {customCfg.teamSize}v{customCfg.teamSize} · ¤{customCfg.startCredits} · BOT{' '}
                  {customCfg.botDifficulty.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>{snapshot.mode === 'deathmatch' ? '目標キル' : '勝利先取'}</span>
                    <span className="font-mono font-bold text-white">
                      {snapshot.mode === 'deathmatch'
                        ? `${customCfg.deathmatchTarget}K`
                        : `${customCfg.maxRoundsToWin}R`}
                    </span>
                  </div>
                  {snapshot.mode === 'deathmatch' ? (
                    <input
                      type="range"
                      min={5}
                      max={40}
                      step={5}
                      disabled={!isHost}
                      value={customCfg.deathmatchTarget}
                      onChange={(e) =>
                        patchCustomRule({ deathmatchTarget: Number(e.target.value) })
                      }
                      className="w-full accent-[#65e8cb] disabled:opacity-50"
                    />
                  ) : (
                    <input
                      type="range"
                      min={1}
                      max={13}
                      disabled={!isHost}
                      value={customCfg.maxRoundsToWin}
                      onChange={(e) =>
                        patchCustomRule({ maxRoundsToWin: Number(e.target.value) })
                      }
                      className="w-full accent-[#65e8cb] disabled:opacity-50"
                    />
                  )}
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>初期クレジット</span>
                    <span className="font-mono font-bold text-white">
                      ¤{customCfg.startCredits}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={800}
                    max={9000}
                    step={200}
                    disabled={!isHost}
                    value={customCfg.startCredits}
                    onChange={(e) => patchCustomRule({ startCredits: Number(e.target.value) })}
                    className="w-full accent-[#65e8cb] disabled:opacity-50"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>チーム上限 / BOT</span>
                    <span className="font-mono font-bold text-white">
                      {customCfg.teamSize}v{customCfg.teamSize}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    disabled={!isHost}
                    value={customCfg.teamSize}
                    onChange={(e) => patchCustomRule({ teamSize: Number(e.target.value) })}
                    className="w-full accent-[#65e8cb] disabled:opacity-50"
                  />
                </div>

                <div>
                  <div className="mb-1 text-[11px] text-[#9fb2c5]">BOT難易度</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        disabled={!isHost}
                        onClick={() => patchCustomRule({ botDifficulty: diff })}
                        className={`cursor-pointer border py-0.5 text-[10px] font-bold uppercase disabled:cursor-default ${
                          customCfg.botDifficulty === diff
                            ? 'border-[#65e8cb] bg-[#65e8cb]/20 text-white'
                            : 'border-white/10 bg-[#13202d] text-[#7f93a8]'
                        }`}
                      >
                        {diff.slice(0, 4)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { key: 'unrestrictedBuy', label: '購入制限解除' },
                    { key: 'friendlyFire', label: 'FF (味方誤射)' },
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
                      className={`flex items-center justify-between border px-2.5 py-1.5 text-[11px] font-bold transition disabled:cursor-default ${
                        active
                          ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/10 bg-[#13202d] text-[#7f93a8]'
                      }`}
                    >
                      <span>{mod.label}</span>
                      <span className="font-mono text-[10px]">{active ? 'ON' : 'OFF'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Room Chat */}
          <div className="flex flex-col border border-white/15 bg-[#0b131c] lg:col-span-4">
            <div className="border-b border-white/10 px-4 py-2.5 text-xs font-bold text-[#ece8e1]">
              ロビーチャット
            </div>
            <div
              className="flex-1 space-y-1.5 overflow-y-auto p-4 text-xs"
              style={{ minHeight: 240, maxHeight: 360 }}
            >
              {chatMessages.length === 0 ? (
                <div className="text-[#7f93a8]">ルーム内のプレイヤーとチャットできます</div>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id}>
                    <span
                      className={`font-semibold ${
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
                className="w-full bg-transparent px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                送信
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LobbyOverlay = React.memo(LobbyOverlayInner);
