import React, { useState } from 'react';
import { AGENTS, WEAPONS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { ChatMessage, SpectatorCameraMode } from '../game/netTypes';
import { HudSnapshot, ScoreboardEntry } from '../game/types';
import { OfficialAgentImg, OfficialWeaponIcon, shouldFlipAgentIconTowardCenter } from './ValorantArt';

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
  onEnterReplay?: (roundNumber?: number) => void;
  onExitReplay?: () => void;
  onSetReplayPlaying?: (playing: boolean) => void;
  onSetReplaySpeed?: (speed: 0.5 | 1 | 2) => void;
  onSeekReplay?: (timeSec: number) => void;
}

function formatReplayTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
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
  onEnterReplay,
  onExitReplay,
  onSetReplayPlaying,
  onSetReplaySpeed,
  onSeekReplay,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [showEventLog, setShowEventLog] = useState(false);

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const isCustomObserver = hud.myRole === 'spectator';

  const hasSiteC = mapDef.sites.some((s) => s.id === 'C');
  const cameraModes: Array<{ id: SpectatorCameraMode; label: string }> = isCustomObserver
    ? [
        { id: 'pov', label: 'POV 一人称' },
        { id: 'third', label: '3RD 三人称' },
        { id: 'free', label: 'FREE 自由カメラ' },
        { id: 'siteA', label: 'SITE A' },
        { id: 'mid', label: 'MID' },
        { id: 'siteB', label: 'SITE B' },
        ...(hasSiteC ? [{ id: 'siteC' as SpectatorCameraMode, label: 'SITE C' }] : []),
      ]
    : [
        { id: 'pov', label: 'POV 一人称' },
        { id: 'third', label: '3RD 三人称' },
      ];

  const attackersRoster = hud.scoreboard.filter((s) => s.team === 'attackers');
  const defendersRoster = hud.scoreboard.filter((s) => s.team === 'defenders');

  const replay = isCustomObserver ? hud.replayState ?? null : null;

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  const renderRosterCard = (p: ScoreboardEntry, accent: 'teal' | 'crimson') => {
    const selectable = p.alive;
    const focused = hud.spectateTargetId === p.id;
    const ag = AGENTS[p.agentId] || AGENTS.jett;
    const isTeal = accent === 'teal';
    return (
      <button
        key={p.id}
        type="button"
        onClick={() => selectable && onSelectTarget(p.id)}
        disabled={!selectable}
        className={`flex items-center gap-2 border px-2.5 py-1.5 text-left transition-colors ${
          focused
            ? isTeal
              ? 'border-[#18e6b8] bg-[#133339]'
              : 'border-[#ff4655] bg-[#36161e]'
            : selectable
            ? 'cursor-pointer border-white/15 bg-[#0f1923]/92 hover:border-white/40'
            : 'border-white/5 bg-[#0b131c]/70 opacity-45'
        }`}
      >
        <OfficialAgentImg
          agentId={p.agentId}
          variant="display"
          alt={ag.nameJa}
          flipX={shouldFlipAgentIconTowardCenter(p.agentId, isTeal ? 'left' : 'right')}
          className="h-8 w-8 shrink-0 border border-white/15 bg-[#152432] object-contain object-bottom"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1 text-xs">
            <span className="truncate font-bold text-[#ece8e1]">
              {p.name}
              {p.isBot ? ' (BOT)' : ''}
            </span>
            <span
              className={`font-mono-tabular font-bold ${
                isTeal ? 'text-[#18e6b8]' : 'text-[#ff4655]'
              }`}
            >
              {p.alive ? `${p.hp}${p.shield > 0 ? `+${p.shield}` : ''}` : 'DEAD'}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#9fb2c5]">
            <span className="truncate">
              {ag.nameJa} · {WEAPONS[p.weaponId].name}
            </span>
            <span className="font-mono-tabular">
              {p.kills}/{p.deaths}/{p.assists}
            </span>
          </div>
          <div className="mt-1 h-1 w-full bg-white/10">
            <div
              className={`h-full ${isTeal ? 'bg-[#18e6b8]' : 'bg-[#ff4655]'}`}
              style={{ width: `${p.alive ? Math.min(100, p.hp) : 0}%` }}
            />
          </div>
        </div>
      </button>
    );
  };

  // Clean Frameless VALORANT Live-Match Ally Spectate HUD (matches screenshot's bottom-left BxnjiFN / SWITCH PLAYER)
  if (!isCustomObserver) {
    const targetAgent = hud.spectateTargetAgent ? AGENTS[hud.spectateTargetAgent] || AGENTS.jett : null;
    const targetWeapon = hud.spectateTargetWeapon ? WEAPONS[hud.spectateTargetWeapon] : null;
    return (
      <div className="pointer-events-none fixed inset-0 z-20">
        {/* Bottom-Left Clean Frameless Spectated Player Card */}
        {hud.spectateTargetName && (
          <div className="pointer-events-auto fixed bottom-24 left-4 flex items-center gap-2.5 val-text-shadow">
            {hud.spectateTargetAgent && (
              <div className="h-12 w-12 overflow-hidden bg-black/35 border border-white/15">
                <OfficialAgentImg
                  agentId={hud.spectateTargetAgent}
                  variant="display"
                  alt={hud.spectateTargetName}
                  className="h-full w-full object-contain object-bottom val-icon-shadow"
                />
              </div>
            )}
            <div className="flex flex-col">
              <span className="font-sans text-base font-bold leading-tight text-white">
                {hud.spectateTargetName}
              </span>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-white/80">
                <button
                  type="button"
                  onClick={() => onCycleTarget(-1)}
                  className="cursor-pointer px-1 text-white/80 hover:text-white"
                  title="前の味方"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onClick={() => onCycleTarget(1)}
                  className="cursor-pointer uppercase hover:text-white"
                >
                  SWITCH PLAYER
                </button>
                <button
                  type="button"
                  onClick={() => onCycleTarget(1)}
                  className="cursor-pointer px-1 text-white/80 hover:text-white"
                  title="次の味方"
                >
                  ▶
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Center Unified VALORANT Spectate Telemetry Bar (HP | Abilities | Ammo) */}
        {hud.spectateTargetName && (
          <div className="fixed bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center val-text-shadow">
            <div
              className="flex items-end gap-5 px-7 pt-2 pb-1.5"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(16, 22, 28, 0.42) 14%, rgba(14, 20, 26, 0.56) 50%, rgba(16, 22, 28, 0.42) 86%, transparent 100%)',
              }}
            >
              <div className="flex items-end gap-1.5 pb-0.5">
                {hud.spectateTargetShield > 0 && (
                  <span className="font-valorant text-lg font-bold leading-none text-white/80 tabular-nums">
                    +{hud.spectateTargetShield}
                  </span>
                )}
                <span className="font-valorant text-[44px] font-bold leading-[0.78] text-white tabular-nums">
                  {hud.spectateTargetHp}
                </span>
              </div>

              <svg width="24" height="40" viewBox="0 0 24 40" className="opacity-55">
                <polyline points="2,38 20,4 24,4" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.2" />
              </svg>

              {targetAgent && (
                <div className="flex items-end gap-3.5">
                  {targetAgent.abilities.map((ab) => {
                    const st = hud.spectateTargetAbilities?.find((s) => s.key === ab.key);
                    const ready = st ? st.ready : true;
                    return (
                      <div
                        key={ab.key}
                        className={`flex w-[48px] flex-col items-center ${ready ? 'opacity-100' : 'opacity-40'}`}
                      >
                        <img
                          src={ab.iconUrl}
                          alt={ab.nameJa}
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 object-contain brightness-0 invert val-icon-shadow"
                        />
                        <div className="mt-1 h-[2px] w-full bg-white/35" />
                        <span className="mt-1 bg-white/20 px-1.5 py-[1px] font-mono text-[9px] font-bold text-white/90">
                          {ab.key}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <svg width="24" height="40" viewBox="0 0 24 40" className="opacity-55">
                <polyline points="0,4 4,4 22,38" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.2" />
              </svg>

              <div className="flex items-end gap-1.5 pb-0.5">
                {targetWeapon && targetWeapon.magSize > 0 ? (
                  <>
                    <span className="font-valorant text-[44px] font-bold leading-[0.78] text-white tabular-nums">
                      {hud.spectateTargetAmmo ?? hud.spectateTargetMaxMag ?? targetWeapon.magSize}
                    </span>
                    <span className="mb-0.5 font-valorant text-[20px] font-bold leading-none text-white/80 tabular-nums">
                      {hud.spectateTargetReserve ?? 0}
                    </span>
                  </>
                ) : (
                  <span className="font-valorant text-3xl font-bold leading-none text-white/90">∞</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Top-Left Custom Observer Status Bar (Below Minimap) */}
      <div className="fixed left-4 top-[256px] flex flex-wrap items-center gap-2">
        <div
          className="border border-amber-400/70 px-3 py-1.5 text-xs font-bold tracking-wider text-amber-300"
          style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
        >
          {replay?.active
            ? `REPLAY · ROUND ${replay.roundNumber} · ${mapDef.codename}`
            : `OBSERVER · ${mapDef.codename}${hud.roomId ? ` · ${hud.roomId}` : ''}`}
        </div>
        <button
          type="button"
          onClick={onOpenMenu}
          className="pointer-events-auto cursor-pointer border border-white/20 bg-[#0f1923] px-3 py-1.5 text-xs font-bold text-[#ece8e1] hover:border-[#18e6b8] whitespace-nowrap"
        >
          メニュー
        </button>
      </div>

      {/* Left Roster: Custom Observer Attackers */}
      <div className="pointer-events-auto fixed bottom-32 left-4 flex w-60 flex-col gap-1">
        <div className="flex items-center justify-between border-b border-[#18e6b8]/45 bg-[#0f1923]/92 px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#18e6b8]">
          <span>ATTACKERS</span>
          <span className="font-mono-tabular">{hud.attackersAlive} ALIVE</span>
        </div>
        {attackersRoster.map((p) => renderRosterCard(p, 'teal'))}
      </div>

      {/* Right Roster: Custom Observer Defenders */}
      <div className="pointer-events-auto fixed bottom-32 right-4 flex w-60 flex-col gap-1">
        <div className="flex items-center justify-between border-b border-[#ff4655]/45 bg-[#0f1923]/92 px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#ff4655]">
          <span>DEFENDERS</span>
          <span className="font-mono-tabular">{hud.defendersAlive} ALIVE</span>
        </div>
        {defendersRoster.map((p) => renderRosterCard(p, 'crimson'))}
      </div>

      {/* Live Chat Box (Custom Observer Only) */}
      {isCustomObserver && (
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
                        ? 'text-[#18e6b8]'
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

      {/* Bottom-Center Spectator / Observer & Real Replay Console */}
      <div className="pointer-events-auto fixed bottom-4 left-1/2 flex w-[min(780px,96vw)] -translate-x-1/2 flex-col gap-1.5">
        {/* Target Telemetry Bar (HP / Armor / Weapon / Ammo / Abilities / Prev-Next) */}
        {hud.spectateTargetName && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border border-white/15 px-4 py-2"
            style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onCycleTarget(-1)}
                title="前の対象 [左クリック / ←]"
                className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-[#ece8e1] hover:border-[#18e6b8] hover:bg-white/20"
              >
                ◀
              </button>
              {hud.spectateTargetAgent && (
                <OfficialAgentImg
                  agentId={hud.spectateTargetAgent}
                  variant="display"
                  alt={hud.spectateTargetName}
                  className="h-11 w-11 border border-white/20 bg-[#152432] object-cover object-top"
                />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-valorant text-2xl font-bold leading-none ${
                      hud.spectateTargetTeam === 'attackers'
                        ? 'text-[#18e6b8]'
                        : 'text-[#ff4655]'
                    }`}
                  >
                    {hud.spectateTargetName}
                  </span>
                  {hud.spectateTargetIsBot && (
                    <span className="border border-white/20 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#9fb2c5]">
                      BOT
                    </span>
                  )}
                  {hud.spectateTargetAgent && (
                    <span className="text-xs text-[#9fb2c5]">
                      · {(AGENTS[hud.spectateTargetAgent] || AGENTS.jett).nameJa}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-[#9fb2c5]">
                  <span>
                    K {hud.spectateTargetKills} / D {hud.spectateTargetDeaths}
                  </span>
                  {hud.spectateTargetWeapon && (
                    <span className="text-[#ece8e1]">
                      {WEAPONS[hud.spectateTargetWeapon].name}
                      {hud.spectateTargetMaxMag ? (
                        <span className="ml-1.5 text-[#18e6b8]">
                          {hud.spectateTargetAmmo ?? hud.spectateTargetMaxMag}/
                          {hud.spectateTargetReserve ?? 0}
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Target Ability Strip */}
            {hud.spectateTargetAbilities && hud.spectateTargetAbilities.length > 0 && (
              <div className="hidden items-center gap-1.5 md:flex">
                {hud.spectateTargetAbilities.map((ab) => (
                  <div
                    key={ab.key}
                    className={`flex flex-col items-center border px-2 py-1 text-[10px] ${
                      ab.ready
                        ? 'border-[#18e6b8]/45 bg-[#122630] text-[#ece8e1]'
                        : 'border-white/10 bg-[#0b131c]/75 text-[#64748b]'
                    }`}
                  >
                    <span className="font-mono font-bold">{ab.key}</span>
                    <span className="font-mono-tabular text-[9px]">
                      {ab.charges}/{ab.maxCharges}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3">
              {hud.spectateTargetWeapon && (
                <div className="hidden items-center border border-white/10 bg-[#0b131c]/80 px-2.5 py-1 sm:flex">
                  <OfficialWeaponIcon
                    weaponId={hud.spectateTargetWeapon}
                    variant="display"
                    invertToWhite
                    className="h-5 w-auto max-w-[74px] text-[#ece8e1]"
                  />
                </div>
              )}
              <div className="text-right font-valorant leading-none tabular-nums">
                <span className="text-4xl font-bold text-[#ece8e1]">{hud.spectateTargetHp}</span>
                <span className="ml-1.5 text-2xl font-bold text-[#18e6b8]">
                  +{hud.spectateTargetShield}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onCycleTarget(1)}
                title="次の対象 [右クリック / →]"
                className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-[#ece8e1] hover:border-[#18e6b8] hover:bg-white/20"
              >
                ▶
              </button>
            </div>
          </div>
        )}

        {/* Real 3D Round Replay Controller Bar (Custom Observer ONLY when replay is active) */}
        {isCustomObserver && replay && replay.active && (
          <div
            className="border border-[#18e6b8]/55 px-3.5 py-2 text-xs"
            style={{ backgroundColor: 'rgba(9, 17, 26, 0.96)' }}
          >
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="bg-[#ff4655] px-2 py-0.5 font-mono text-[10px] font-black tracking-widest text-white">
                  REPLAY
                </span>
                <span className="font-mono-tabular text-[11px] font-bold text-[#ece8e1]">
                  ROUND {replay.roundNumber} · {formatReplayTime(replay.currentSec)} /{' '}
                  {formatReplayTime(replay.durationSec)}
                </span>
                {replay.availableRounds.length > 1 && (
                  <div className="flex items-center gap-1">
                    {replay.availableRounds.map((rn) => (
                      <button
                        key={rn}
                        type="button"
                        onClick={() => onEnterReplay?.(rn)}
                        className={`cursor-pointer px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          rn === replay.roundNumber
                            ? 'bg-[#18e6b8] text-[#081018]'
                            : 'bg-white/10 text-[#9fb2c5] hover:bg-white/20'
                        }`}
                      >
                        R{rn}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSetReplayPlaying?.(!replay.playing)}
                  className="cursor-pointer bg-[#18e6b8] px-3 py-1 font-mono text-[11px] font-black text-[#081018] hover:bg-[#3bf2ca]"
                >
                  {replay.playing ? '❚❚ 一時停止' : '▶ 再生'}
                </button>
                {([0.5, 1, 2] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onSetReplaySpeed?.(sp)}
                    className={`cursor-pointer px-2 py-1 font-mono text-[10px] font-bold ${
                      replay.speed === sp
                        ? 'bg-[#ff4655] text-white'
                        : 'bg-white/10 text-[#9fb2c5] hover:bg-white/20'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onExitReplay?.()}
                  className="cursor-pointer border border-white/25 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-[#ece8e1] hover:border-[#ff4655] hover:text-[#ff8b94]"
                >
                  LIVEへ戻る
                </button>
              </div>
            </div>

            {/* Interactive Timeline Scrubber + Recorded Event Markers */}
            <div className="relative pt-1">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, replay.durationSec)}
                step={0.1}
                value={Math.min(replay.currentSec, replay.durationSec)}
                onChange={(e) => onSeekReplay?.(parseFloat(e.target.value))}
                className="w-full cursor-pointer accent-[#18e6b8]"
              />
              {replay.events.length > 0 && replay.durationSec > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {replay.events.slice(-8).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSeekReplay?.(Math.max(0, ev.t - 1.2))}
                      className={`cursor-pointer border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                        ev.team === 'attackers'
                          ? 'border-[#18e6b8]/40 bg-[#18e6b8]/10 text-[#65e8cb] hover:bg-[#18e6b8]/20'
                          : 'border-[#ff4655]/40 bg-[#ff4655]/10 text-[#ff8b94] hover:bg-[#ff4655]/20'
                      }`}
                    >
                      {formatReplayTime(ev.t)} {ev.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Optional Round Event / Kill Log Drawer */}
        {showEventLog && (
          <div className="border border-white/15 bg-[#0b141e]/95 px-3.5 py-2.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1">
              <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#18e6b8]">
                ROUND {hud.roundNumber} COMBAT EVENT LOG (直近キル履歴)
              </span>
              <span className="font-mono text-[10px] text-[#9fb2c5]">
                {hud.spikeState === 'planted'
                  ? `SPIKE PLANTED @ SITE ${hud.spikeSite || '?'}`
                  : hud.phase.toUpperCase()}
              </span>
            </div>
            {hud.killFeed.length === 0 ? (
              <div className="py-1 text-[11px] text-[#7f93a8]">
                このラウンドのイベントログはまだありません
              </div>
            ) : (
              <div className="max-h-24 space-y-1 overflow-y-auto font-mono text-[11px]">
                {hud.killFeed.slice(-6).map((kf) => {
                  const wLabel =
                    kf.weaponId === 'ability'
                      ? 'ABILITY'
                      : kf.weaponId === 'spike'
                      ? 'SPIKE'
                      : WEAPONS[kf.weaponId]?.name || kf.weaponId;
                  return (
                    <div key={kf.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[#ece8e1]">
                        <strong
                          className={
                            kf.killerTeam === 'attackers' ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                          }
                        >
                          {kf.killerName}
                        </strong>
                        {kf.assisterName && (
                          <span className="text-[#9fb2c5]"> +{kf.assisterName}</span>
                        )}{' '}
                        [{wLabel}
                        {kf.headshot ? ' · HS' : ''}] →{' '}
                        <strong
                          className={
                            kf.victimTeam === 'attackers' ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                          }
                        >
                          {kf.victimName}
                        </strong>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Camera Mode & Observer Controls */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border border-white/15 px-3 py-1.5"
          style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {cameraModes.map((m) => (
              <button
                key={m.id}
                type="button"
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

            {isCustomObserver && (
              <>
                <button
                  type="button"
                  onClick={onToggleXray}
                  className={`cursor-pointer px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    hud.spectateXray
                      ? 'bg-[#18e6b8] text-[#081018]'
                      : 'bg-white/10 text-[#9fb2c5] hover:bg-white/20 hover:text-white'
                  }`}
                >
                  X-RAY {hud.spectateXray ? 'ON' : 'OFF'}
                </button>
                {hud.spectateCameraMode === 'free' && !hud.pointerLocked && (
                  <button
                    type="button"
                    onClick={onRequestLock}
                    className="cursor-pointer border border-[#18e6b8]/60 bg-[#18e6b8]/15 px-2.5 py-1 text-[11px] font-bold text-[#18e6b8] hover:bg-[#18e6b8]/25 whitespace-nowrap"
                  >
                    視点操作開始 (WASD/Space)
                  </button>
                )}
                {replay && replay.available && !replay.active && (
                  <button
                    type="button"
                    onClick={() => onEnterReplay?.()}
                    className="cursor-pointer border border-amber-400/60 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400/25 whitespace-nowrap"
                  >
                    ▶ リプレイ再生 (R{replay.roundNumber})
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setShowEventLog((v) => !v)}
              className={`cursor-pointer px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                showEventLog
                  ? 'bg-[#18e6b8] text-[#09121a]'
                  : 'bg-white/10 text-[#9fb2c5] hover:bg-white/20 hover:text-white'
              }`}
            >
              イベントログ {showEventLog ? '▲' : '▼'}
            </button>
          </div>
          <div className="text-[11px] text-[#9fb2c5]">
            {isCustomObserver
              ? 'カスタム観戦 · [V]カメラ切替 / [1-9]対象'
              : '味方視点のみ表示（[←/→]味方切替 · [V]POV/3RD）'}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SpectatorOverlay = React.memo(SpectatorOverlayInner);
