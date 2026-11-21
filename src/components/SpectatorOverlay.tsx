import React, { useState } from 'react';
import { AGENTS, WEAPONS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { ChatMessage, SpectatorCameraMode } from '../game/netTypes';
import { HudSnapshot } from '../game/types';

interface SpectatorOverlayProps {
  hud: HudSnapshot;
  chatMessages: ChatMessage[];
  onSelectTarget: (id: string) => void;
  onCycleTarget: (delta: number) => void;
  onSetCameraMode: (mode: SpectatorCameraMode) => void;
  onToggleXray: () => void;
  onRequestLock: () => void;
  onSendChat: (text: string) => void;
  onOpenMenu: () => void;
}

const SpectatorOverlayInner: React.FC<SpectatorOverlayProps> = ({
  hud,
  chatMessages,
  onSelectTarget,
  onCycleTarget,
  onSetCameraMode,
  onToggleXray,
  onRequestLock,
  onSendChat,
  onOpenMenu,
}) => {
  const [chatInput, setChatInput] = useState('');

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const hasSiteC = mapDef.sites.some((s) => s.id === 'C');

  const cameraModes: Array<{ id: SpectatorCameraMode; label: string }> = [
    { id: 'pov', label: 'POV 一人称' },
    { id: 'third', label: '3RD 三人称' },
    { id: 'free', label: 'FREE 自由' },
    { id: 'siteA', label: 'A サイト' },
    { id: 'mid', label: 'MID' },
    { id: 'siteB', label: 'B サイト' },
    ...(hasSiteC ? [{ id: 'siteC' as SpectatorCameraMode, label: 'C サイト' }] : []),
  ];

  const attackers = hud.scoreboard.filter((s) => s.team === 'attackers');
  const defenders = hud.scoreboard.filter((s) => s.team === 'defenders');
  const canSpectateEnemy = hud.myRole === 'spectator';

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Top-Left Spectator Indicator (Below Minimap) */}
      <div className="fixed left-4 top-[256px] flex items-center gap-2">
        <div
          className="border border-amber-400/70 px-3 py-1.5 text-xs font-bold tracking-wider text-amber-300"
          style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
        >
          {hud.myRole === 'spectator'
            ? `OBSERVER · ${mapDef.codename}${hud.roomId ? ` · ${hud.roomId}` : ''}`
            : '観戦中（ラウンド終了まで味方を追従）'}
        </div>
        <button
          onClick={onOpenMenu}
          className="pointer-events-auto cursor-pointer border border-white/20 bg-[#0f1923] px-3 py-1.5 text-xs font-bold text-[#ece8e1] hover:border-[#65e8cb] whitespace-nowrap"
        >
          メニュー
        </button>
      </div>

      {/* VCT-Style Left Roster: Attackers */}
      <div className="pointer-events-auto fixed bottom-28 left-4 flex w-60 flex-col gap-1">
        <div className="flex items-center justify-between border-b border-[#4fd1c5]/40 bg-[#0f1923]/92 px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#4fd1c5]">
          <span>ATTACKERS</span>
          <span className="font-mono-tabular">{hud.attackersAlive} ALIVE</span>
        </div>
        {attackers.map((p) => {
          const selectable = p.alive && (canSpectateEnemy || hud.playerTeam === 'attackers');
          const focused = hud.spectateTargetId === p.id;
          const ag = AGENTS[p.agentId] || AGENTS.jett;
          return (
            <button
              key={p.id}
              onClick={() => selectable && onSelectTarget(p.id)}
              disabled={!selectable}
              className={`flex items-center gap-2 border px-2.5 py-1.5 text-left transition-colors ${
                focused
                  ? 'border-[#4fd1c5] bg-[#16363d]'
                  : selectable
                  ? 'cursor-pointer border-white/15 bg-[#0f1923]/92 hover:border-white/40'
                  : 'border-white/5 bg-[#0b131c]/70 opacity-45'
              }`}
            >
              <img
                src={ag.iconUrl}
                alt={ag.nameJa}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 border border-white/15 bg-[#152432] object-cover object-top"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-bold text-[#ece8e1]">
                    {p.name}
                    {p.isBot ? ' (AI)' : ''}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#4fd1c5]">
                    {p.alive ? p.hp : 'DEAD'}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#9fb2c5]">
                  <span className="truncate">
                    {ag.nameJa} · {WEAPONS[p.weaponId].name}
                  </span>
                  <span className="font-mono-tabular">
                    {p.kills}/{p.deaths}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full bg-white/10">
                  <div
                    className="h-full bg-[#4fd1c5]"
                    style={{ width: `${p.alive ? Math.min(100, p.hp) : 0}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* VCT-Style Right Roster: Defenders */}
      <div className="pointer-events-auto fixed bottom-28 right-4 flex w-60 flex-col gap-1">
        <div className="flex items-center justify-between border-b border-[#ff4655]/40 bg-[#0f1923]/92 px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#ff4655]">
          <span className="font-mono-tabular">{hud.defendersAlive} ALIVE</span>
          <span>DEFENDERS</span>
        </div>
        {defenders.map((p) => {
          const selectable = p.alive && (canSpectateEnemy || hud.playerTeam === 'defenders');
          const focused = hud.spectateTargetId === p.id;
          const ag = AGENTS[p.agentId] || AGENTS.jett;
          return (
            <button
              key={p.id}
              onClick={() => selectable && onSelectTarget(p.id)}
              disabled={!selectable}
              className={`flex items-center gap-2 border px-2.5 py-1.5 text-left transition-colors ${
                focused
                  ? 'border-[#ff4655] bg-[#36161e]'
                  : selectable
                  ? 'cursor-pointer border-white/15 bg-[#0f1923]/92 hover:border-white/40'
                  : 'border-white/5 bg-[#0b131c]/70 opacity-45'
              }`}
            >
              <img
                src={ag.iconUrl}
                alt={ag.nameJa}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 border border-white/15 bg-[#152432] object-cover object-top"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-bold text-[#ece8e1]">
                    {p.name}
                    {p.isBot ? ' (AI)' : ''}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#ff4655]">
                    {p.alive ? p.hp : 'DEAD'}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#9fb2c5]">
                  <span className="truncate">
                    {ag.nameJa} · {WEAPONS[p.weaponId].name}
                  </span>
                  <span className="font-mono-tabular">
                    {p.kills}/{p.deaths}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full bg-white/10">
                  <div
                    className="h-full bg-[#ff4655]"
                    style={{ width: `${p.alive ? Math.min(100, p.hp) : 0}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Chat Box (Spectator Only) */}
      {hud.myRole === 'spectator' && (
        <div
          className="pointer-events-auto fixed left-4 top-[298px] flex w-60 flex-col border border-white/15"
          style={{ backgroundColor: 'rgba(13, 21, 31, 0.92)' }}
        >
          <div className="border-b border-white/10 px-3 py-1 text-[11px] font-bold text-[#9fb2c5]">
            観戦チャット
          </div>
          <div className="max-h-24 space-y-1 overflow-y-auto px-2.5 py-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-[#7f93a8]">メッセージはありません</div>
            ) : (
              chatMessages.slice(-6).map((m) => (
                <div key={m.id} className="leading-snug">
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
          <form onSubmit={handleChatSubmit} className="flex border-t border-white/10">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="チャット送信..."
              className="w-full bg-transparent px-2.5 py-1 text-xs text-white placeholder-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20"
            >
              送信
            </button>
          </form>
        </div>
      )}

      {/* Bottom-Center VCT Observer Broadcast Console */}
      <div className="pointer-events-auto fixed bottom-4 left-1/2 flex w-[min(880px,96vw)] -translate-x-1/2 flex-col gap-1.5">
        {(hud.spectateCameraMode === 'pov' || hud.spectateCameraMode === 'third') &&
          hud.spectateTargetName && (
            <div
              className="flex items-center justify-between border border-white/15 px-5 py-2"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
            >
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onCycleTarget(-1)}
                  className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-[#ece8e1] hover:bg-white/20"
                >
                  ◀
                </button>
                {hud.spectateTargetAgent && (
                  <img
                    src={(AGENTS[hud.spectateTargetAgent] || AGENTS.jett).iconUrl}
                    alt={hud.spectateTargetName}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 border border-white/20 bg-[#152432] object-cover object-top"
                  />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-valorant text-2xl font-bold leading-none ${
                        hud.spectateTargetTeam === 'attackers'
                          ? 'text-[#4fd1c5]'
                          : 'text-[#ff4655]'
                      }`}
                    >
                      {hud.spectateTargetName}
                    </span>
                    {hud.spectateTargetAgent && (
                      <span className="text-xs text-[#9fb2c5]">
                        · {(AGENTS[hud.spectateTargetAgent] || AGENTS.jett).nameJa}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#9fb2c5]">
                    K {hud.spectateTargetKills} / D {hud.spectateTargetDeaths}
                    {hud.spectateTargetWeapon && ` · ${WEAPONS[hud.spectateTargetWeapon].name}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right font-valorant leading-none">
                  <span className="text-4xl font-bold text-[#ece8e1]">{hud.spectateTargetHp}</span>
                  <span className="ml-2 text-2xl font-bold text-[#65e8cb]">
                    +{hud.spectateTargetShield}
                  </span>
                </div>
                <button
                  onClick={() => onCycleTarget(1)}
                  className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-[#ece8e1] hover:bg-white/20"
                >
                  ▶
                </button>
              </div>
            </div>
          )}

        {/* Camera Mode & X-Ray Controls */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border border-white/15 px-3 py-1.5"
          style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {cameraModes.map((m) => (
              <button
                key={m.id}
                onClick={() => onSetCameraMode(m.id)}
                className={`cursor-pointer px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  hud.spectateCameraMode === m.id
                    ? 'bg-[#ff4655] text-white'
                    : 'bg-white/10 text-[#9fb2c5] hover:bg-white/20 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {hud.spectateCameraMode === 'free' && !hud.pointerLocked && (
              <button
                onClick={onRequestLock}
                className="cursor-pointer bg-[#65e8cb] px-3 py-1 text-xs font-bold text-[#0f1923] hover:bg-[#84f3da] whitespace-nowrap"
              >
                クリックで自由カメラ操作
              </button>
            )}
            <button
              onClick={onToggleXray}
              className={`cursor-pointer border px-3 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                hud.spectateXray
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-white/20 bg-white/10 text-[#9fb2c5] hover:text-white'
              }`}
            >
              X-RAY [X]: {hud.spectateXray ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SpectatorOverlay = React.memo(SpectatorOverlayInner);
