import React, { useEffect, useMemo, useState } from 'react';
import { AssetPriority } from '../game/assetManager';
import { AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { prewarmAgentAssets } from '../game/models';
import { getRankInfoFromRr, loadProgressionState, PLAYER_CARDS } from '../game/progressionStore';
import { AgentId, HudSnapshot } from '../game/types';
import { RpButton, RpProgressBar } from './ui/RpUi';
import { AgentPortraitSvg, PlayerBannerCardArt, ValorantMark } from './ValorantArt';

interface MatchIntroOverlayProps {
  hud: HudSnapshot;
  isLoadingMap?: boolean;
  onDismiss: () => void;
  onCancelToLobby?: () => void;
}

const TACTICAL_TIPS = [
  '射撃の直前に移動を止める（ストッピング）ことで初弾精度が最大になります。',
  '購入フェーズでは [B] で武器・シールド・スキルを購入し、味方へリクエストできます。',
  'ミニマップと戦術マップ [N] で味方のカバー範囲を確認してからサイトへ進入しましょう。',
];

const MatchIntroOverlayInner: React.FC<MatchIntroOverlayProps> = ({
  hud,
  isLoadingMap = false,
  onDismiss,
  onCancelToLobby,
}) => {
  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const defenders = hud.scoreboard.filter((s) => s.team === 'defenders');
  const attackers = hud.scoreboard.filter((s) => s.team === 'attackers');

  const progression = useMemo(() => loadProgressionState(), []);
  const rankInfo = useMemo(() => getRankInfoFromRr(progression.totalRr), [progression.totalRr]);
  const equippedCard = useMemo(
    () => PLAYER_CARDS.find((c) => c.id === progression.equippedCardId) || PLAYER_CARDS[0],
    [progression.equippedCardId]
  );

  const [prewarmPct, setPrewarmPct] = useState(isLoadingMap ? 20 : 65);
  const tipIndex = useMemo(
    () => Math.abs(hud.roundNumber + hud.mapId.length) % TACTICAL_TIPS.length,
    [hud.roundNumber, hud.mapId]
  );

  // Prewarm selected match agents cleanly to cut initial round stutter
  useEffect(() => {
    const uniqueAgents = Array.from(
      new Set(hud.scoreboard.map((p) => p.agentId).filter(Boolean))
    ) as AgentId[];
    if (uniqueAgents.length === 0) {
      setPrewarmPct(100);
      return;
    }
    const ctrl = new AbortController();
    let cancelled = false;
    const run = async () => {
      let done = 0;
      for (const agId of uniqueAgents) {
        if (cancelled || ctrl.signal.aborted) break;
        await prewarmAgentAssets(agId, AssetPriority.HIGH, ctrl.signal).catch(() => {});
        done += 1;
        if (!cancelled) {
          setPrewarmPct(Math.round(35 + (done / uniqueAgents.length) * 65));
        }
      }
      if (!cancelled) setPrewarmPct(100);
    };
    void run();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [hud.mapId, hud.scoreboard.length]);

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

  const modeSummary =
    hud.mode === 'deathmatch'
      ? 'デスマッチ · 40キル先取'
      : hud.customConfig?.maxRoundsToWin === 13
      ? 'アンレート · 13勝先取'
      : `スイフトプレイ · ${hud.customConfig?.maxRoundsToWin ?? 5}勝先取`;

  const displayProgress = isLoadingMap
    ? Math.max(8, Math.min(99, hud.driveMapLoadingProgress ?? 25))
    : prewarmPct;
  const statusText = isLoadingMap
    ? hud.driveMapLoadingStatus || '3Dマップ地形およびアセットを読込中...'
    : prewarmPct < 100
    ? 'エージェントモデル・テクスチャを事前展開中...'
    : `ROUND ${hud.roundNumber} 展開準備完了`;

  return (
    <div className="rp-screen-enter fixed inset-0 z-[48] flex flex-col justify-between overflow-y-auto bg-[#080e16] px-4 py-4 text-[#ece8e1] sm:px-8 sm:py-5">
      {/* Full-Bleed Map Splash Backdrop */}
      <img
        src={mapDef.splashUrl}
        alt={mapDef.codename}
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-36"
      />
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(14, 24, 36, 0.56) 0%, rgba(8, 14, 22, 0.9) 68%, rgba(6, 10, 16, 0.98) 100%)',
        }}
      />

      {/* Top Map & Mode Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[140px]">
          <div className="flex items-center gap-2 text-[#ff4655]">
            <ValorantMark className="h-5 w-5" />
            <span className="font-valorant text-lg font-bold tracking-wider text-[#ece8e1]">
              RADIANT POINT
            </span>
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-[#9fb2c5]">{modeSummary}</div>
        </div>

        <div className="flex-1 text-center">
          <div className="font-mono text-[11px] tracking-[0.26em] text-[#cbd5e1]/75 tabular-nums">
            {mapDef.coordinates}
          </div>
          <h1 className="font-valorant mt-0.5 text-5xl font-bold leading-none tracking-[0.12em] text-white sm:text-6xl">
            {mapDef.codename}
          </h1>
          <div className="mt-1 text-xs font-semibold tracking-[0.24em] text-[#9fb2c5]">
            {mapDef.nameJa}
          </div>
        </div>

        <div className="flex min-w-[140px] justify-end">
          {isLoadingMap && onCancelToLobby ? (
            <RpButton variant="back" size="sm" onClick={onCancelToLobby}>
              ロビーへ戻る
            </RpButton>
          ) : (
            <RpButton variant="secondary" size="sm" onClick={onDismiss}>
              スキップして試合へ →
            </RpButton>
          )}
        </div>
      </div>

      {/* Center 5v5 VS Face-off Roster */}
      <div className="relative z-10 mx-auto my-4 grid w-full max-w-6xl grid-cols-1 items-center gap-4 lg:grid-cols-11 lg:gap-5">
        {/* Left Team: DEFENDING (Mint Teal) */}
        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#18e6b8]/35 pb-1 text-xs font-bold tracking-[0.26em] text-[#18e6b8]">
            <span>DEFENDING · 防衛側</span>
            <span className="font-mono text-[11px] text-[#9fb2c5] tabular-nums">
              {defenders.length} 名
            </span>
          </div>
          {leftRows.map((p, idx) => {
            const isEmpty = p.id.startsWith('empty_');
            const ag = AGENTS[p.agentId] || AGENTS.jett;
            return (
              <div
                key={p.id}
                className={`flex h-[74px] items-stretch border bg-[#0f1a26]/92 shadow-xl ${
                  p.isPlayer
                    ? 'border-[#18e6b8] ring-1 ring-[#18e6b8]/45'
                    : 'border-[#18e6b8]/35'
                } ${isEmpty ? 'opacity-40' : ''}`}
              >
                <div className="flex w-24 shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b131d]">
                  <AgentPortraitSvg agentId={p.agentId} className="h-[52px] w-full" />
                  <div className="truncate bg-[#080f18] px-1.5 py-0.5 text-[10px] font-bold text-[#ece8e1]">
                    {p.name}
                  </div>
                </div>
                <div className="relative flex flex-1 flex-col justify-between overflow-hidden px-3 py-1.5">
                  {p.isPlayer ? (
                    <div
                      className="pointer-events-none absolute inset-0 opacity-75"
                      style={{
                        background: `linear-gradient(135deg, ${equippedCard.accentFrom}, ${equippedCard.accentTo})`,
                      }}
                    />
                  ) : (
                    <PlayerBannerCardArt
                      agentId={p.agentId}
                      seed={idx}
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09111a]/88 via-[#09111a]/55 to-[#09111a]/80" />
                  <div className="relative z-10 flex items-center justify-between text-[10px] font-bold">
                    <span className="text-[#18e6b8]">
                      {p.isPlayer ? `LV.${progression.level} · ${rankInfo.tier.nameJa}` : ag.roleJa}
                    </span>
                    <span className="font-mono text-[#cbd5e1]">
                      {p.isPlayer ? 'YOU' : p.isBot ? 'AI BOT' : 'PLAYER'}
                    </span>
                  </div>
                  <div className="relative z-10 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-bold text-white">
                      {isEmpty ? '空きスロット' : `${ag.nameJa}`}
                    </span>
                    <span className="font-mono text-[10px] text-[#9fb2c5]">
                      {isEmpty ? '' : ag.codename}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Diamond VS Emblem */}
        <div className="flex flex-col items-center justify-center py-1 lg:col-span-1">
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div className="absolute inset-2 rotate-45 border border-[#ece8e1]/30 bg-[#0d1722]/88" />
            <div className="absolute inset-4 rotate-45 border border-[#ff4655]/45" />
            <span className="font-valorant relative z-10 text-4xl font-bold tracking-wider text-white">
              VS
            </span>
          </div>
        </div>

        {/* Right Team: ATTACKING (Crimson) */}
        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#ff4655]/35 pb-1 text-xs font-bold tracking-[0.26em] text-[#ff4655]">
            <span className="font-mono text-[11px] text-[#9fb2c5] tabular-nums">
              {attackers.length} 名
            </span>
            <span>ATTACKING · 攻撃側</span>
          </div>
          {rightRows.map((p, idx) => {
            const isEmpty = p.id.startsWith('empty_');
            const ag = AGENTS[p.agentId] || AGENTS.jett;
            return (
              <div
                key={p.id}
                className={`flex h-[74px] items-stretch border bg-[#0f1a26]/92 shadow-xl ${
                  p.isPlayer
                    ? 'border-[#ff4655] ring-1 ring-[#ff4655]/45'
                    : 'border-[#ff4655]/35'
                } ${isEmpty ? 'opacity-40' : ''}`}
              >
                <div className="relative flex flex-1 flex-col justify-between overflow-hidden px-3 py-1.5">
                  {p.isPlayer ? (
                    <div
                      className="pointer-events-none absolute inset-0 opacity-75"
                      style={{
                        background: `linear-gradient(135deg, ${equippedCard.accentFrom}, ${equippedCard.accentTo})`,
                      }}
                    />
                  ) : (
                    <PlayerBannerCardArt
                      agentId={p.agentId}
                      seed={idx + 3}
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#09111a]/88 via-[#09111a]/55 to-[#09111a]/80" />
                  <div className="relative z-10 flex items-center justify-between text-[10px] font-bold">
                    <span className="font-mono text-[#cbd5e1]">
                      {p.isPlayer ? 'YOU' : p.isBot ? 'AI BOT' : 'PLAYER'}
                    </span>
                    <span className="text-[#ff838e]">
                      {p.isPlayer ? `LV.${progression.level} · ${rankInfo.tier.nameJa}` : ag.roleJa}
                    </span>
                  </div>
                  <div className="relative z-10 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[10px] text-[#9fb2c5]">
                      {isEmpty ? '' : ag.codename}
                    </span>
                    <span className="truncate text-sm font-bold text-white">
                      {isEmpty ? '空きスロット' : `${ag.nameJa}`}
                    </span>
                  </div>
                </div>
                <div className="flex w-24 shrink-0 flex-col justify-between border-l border-white/10 bg-[#0b131d]">
                  <AgentPortraitSvg agentId={p.agentId} className="h-[52px] w-full" />
                  <div className="truncate bg-[#080f18] px-1.5 py-0.5 text-right text-[10px] font-bold text-[#ece8e1]">
                    {p.name}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Real Asset Progress & Tactical Tip */}
      <div className="relative z-10 mx-auto w-full max-w-6xl border-t border-white/12 pt-3">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-2xl text-xs text-[#cbd5e1]">
            <span className="mr-2 font-mono text-[10px] font-bold tracking-widest text-amber-300">
              TIP
            </span>
            <span>{TACTICAL_TIPS[tipIndex]}</span>
          </div>
          <span className="font-mono text-[11px] font-bold text-[#18e6b8] tabular-nums">
            {statusText}
          </span>
        </div>
        <RpProgressBar value={displayProgress} showPercent tone="gradient" heightClass="h-1.5" />
      </div>
    </div>
  );
};

export const MatchIntroOverlay = React.memo(MatchIntroOverlayInner);
