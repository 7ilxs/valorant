import React from 'react';
import { AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { HudSnapshot } from '../game/types';
import { AgentPortraitSvg, PlayerBannerCardArt, ValorantMark } from './ValorantArt';

interface MatchIntroOverlayProps {
  hud: HudSnapshot;
  onDismiss: () => void;
}

const MatchIntroOverlayInner: React.FC<MatchIntroOverlayProps> = ({ hud, onDismiss }) => {
  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const defenders = hud.scoreboard.filter((s) => s.team === 'defenders');
  const attackers = hud.scoreboard.filter((s) => s.team === 'attackers');

  const slotCount = Math.max(3, Math.min(5, Math.max(defenders.length, attackers.length)));

  const padSlots = (list: typeof defenders, team: 'defenders' | 'attackers') => {
    const out = [...list];
    while (out.length < slotCount) {
      out.push({
        id: `empty_${team}_${out.length}`,
        name: 'STANDBY',
        team,
        agentId: 'jett',
        isPlayer: false,
        isBot: true,
        alive: true,
        hp: 100,
        shield: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        credits: 800,
        weaponId: 'classic',
      });
    }
    return out;
  };

  const leftRows = padSlots(defenders, 'defenders');
  const rightRows = padSlots(attackers, 'attackers');

  return (
    <div className="fixed inset-0 z-[45] flex flex-col justify-between overflow-hidden bg-[#0a121b] px-6 py-5 text-[#ece8e1]">
      {/* Authentic Full-Bleed Map Splash Backdrop */}
      <img
        src={mapDef.splashUrl}
        alt={mapDef.codename}
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(16, 28, 40, 0.65) 0%, rgba(10, 17, 25, 0.92) 70%, rgba(8, 13, 20, 0.98) 100%)',
        }}
      />

      {/* Top Map Header (Matches Official VALORANT VS Screen) */}
      <div className="relative z-10 text-center">
        <div className="font-mono-tabular text-[11px] tracking-[0.28em] text-[#ece8e1]/65">
          {mapDef.coordinates}
        </div>
        <h2 className="font-valorant mt-0.5 text-6xl font-bold leading-none tracking-wider text-[#ece8e1] md:text-7xl">
          {mapDef.codename}
        </h2>
        <div className="font-display text-xs font-semibold tracking-[0.32em] text-[#9fb2c5]">
          {mapDef.nameJa} · {hud.mode === 'deathmatch' ? 'DEATHMATCH' : 'SWIFTPLAY · 5 ROUNDS TO WIN'}
        </div>
      </div>

      {/* Main VS Face-off Grid */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 lg:grid-cols-11">
        {/* Left Team: DEFENDING (Teal) */}
        <div className="space-y-2.5 lg:col-span-5">
          <div className="font-display text-center text-xs font-bold tracking-[0.32em] text-[#4fd1c5]">
            DEFENDING
          </div>
          {leftRows.map((p, idx) => {
            const isEmpty = p.id.startsWith('empty_');
            const ag = AGENTS[p.agentId] || AGENTS.jett;
            return (
              <div
                key={p.id}
                className={`flex h-20 items-stretch border border-[#4fd1c5]/45 bg-[#101c28] shadow-xl ${
                  isEmpty ? 'opacity-40' : ''
                }`}
              >
                <div className="flex w-28 shrink-0 flex-col justify-between border-r border-white/10 bg-transparent">
                  <AgentPortraitSvg agentId={p.agentId} className="h-14 w-full" />
                  <div className="truncate bg-[#0b131c] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#ece8e1]">
                    {p.name}
                  </div>
                </div>
                <div className="relative flex flex-1 flex-col justify-end overflow-hidden">
                  <PlayerBannerCardArt
                    agentId={p.agentId}
                    seed={idx}
                    className="absolute inset-0 h-full w-full"
                  />
                  <div className="relative z-10 flex items-center justify-between bg-[#0a1119]/90 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#cbd5e1]">
                    <span>{isEmpty ? 'EMPTY SLOT' : `${ag.nameJa} · ${ag.codename}`}</span>
                    <span className="text-[10px] font-bold text-[#4fd1c5]">
                      {p.isPlayer ? 'YOU' : p.isBot ? 'AI' : 'PLAYER'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Diamond VS Emblem */}
        <div className="flex flex-col items-center justify-center lg:col-span-1">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <div className="absolute inset-2 rotate-45 border border-[#ece8e1]/35 bg-[#0f1923]/80" />
            <div className="absolute inset-5 rotate-45 border border-[#4fd1c5]/45" />
            <span className="font-valorant relative z-10 text-5xl font-bold tracking-wider text-[#ece8e1]">
              VS
            </span>
          </div>
        </div>

        {/* Right Team: ATTACKING (Coral Red) */}
        <div className="space-y-2.5 lg:col-span-5">
          <div className="font-display text-center text-xs font-bold tracking-[0.32em] text-[#ff4655]">
            ATTACKING
          </div>
          {rightRows.map((p, idx) => {
            const isEmpty = p.id.startsWith('empty_');
            const ag = AGENTS[p.agentId] || AGENTS.jett;
            return (
              <div
                key={p.id}
                className={`flex h-20 items-stretch border border-[#ff4655]/45 bg-[#101c28] shadow-xl ${
                  isEmpty ? 'opacity-40' : ''
                }`}
              >
                <div className="relative flex flex-1 flex-col justify-end overflow-hidden">
                  <PlayerBannerCardArt
                    agentId={p.agentId}
                    seed={idx + 2}
                    className="absolute inset-0 h-full w-full"
                  />
                  <div className="relative z-10 flex items-center justify-between bg-[#0a1119]/90 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#cbd5e1]">
                    <span className="text-[10px] font-bold text-[#ff4655]">
                      {p.isPlayer ? 'YOU' : p.isBot ? 'AI' : 'PLAYER'}
                    </span>
                    <span>{isEmpty ? 'EMPTY SLOT' : `${ag.nameJa} · ${ag.codename}`}</span>
                  </div>
                </div>
                <div className="flex w-28 shrink-0 flex-col justify-between border-l border-white/10 bg-transparent">
                  <AgentPortraitSvg agentId={p.agentId} className="h-14 w-full" />
                  <div className="truncate bg-[#0b131c] px-2 py-0.5 text-right text-[10px] font-bold tracking-wider text-[#ece8e1]">
                    {p.name}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Footer Bar & Skip Action */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between border-t border-white/15 pt-3">
        <div className="flex items-center gap-3 text-xs font-semibold tracking-widest text-[#ff4655]">
          <ValorantMark className="h-5 w-5" />
          <span className="font-display text-[#ece8e1]">RADIANT POINT</span>
          <span className="text-slate-500">|</span>
          <span className="text-[#9fb2c5]">
            {mapDef.codename} · ROUND {hud.roundNumber} 開始準備中
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer border border-white/25 bg-[#142230] px-5 py-1.5 font-display text-xs font-bold tracking-widest text-[#ece8e1] transition-colors hover:border-[#65e8cb] hover:text-[#65e8cb] whitespace-nowrap"
        >
          スキップして購入へ →
        </button>
      </div>
    </div>
  );
};

export const MatchIntroOverlay = React.memo(MatchIntroOverlayInner);
