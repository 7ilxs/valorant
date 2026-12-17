import React, { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';
import {
  getRankInfoFromRr,
  type MatchProgressionRewardSummary,
  type ProgressionState,
  type RankTierInfo,
} from '../game/progressionStore';
import { RankBadgeIcon } from './ValorantArt';

export interface RankProgressionRevealScreenProps {
  reward: MatchProgressionRewardSummary | null;
  progression: ProgressionState;
  isCompetitiveMatch: boolean;
  result: 'victory' | 'defeat' | 'draw';
  onReturnToLobby: () => void;
  onViewMatchDetails?: () => void;
}

/**
 * Rich, atmospheric full-screen gradient tailored to each VALORANT rank tier's color family.
 */
function buildRankBackdropGradient(tier: RankTierInfo): string {
  const id = tier.id;
  if (id === 'radiant') {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(254, 240, 138, 0.34) 0%, rgba(161, 128, 36, 0.38) 38%, rgba(28, 22, 12, 0.96) 74%, #0d0b08 100%)';
  }
  if (id.startsWith('immortal')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(244, 63, 94, 0.42) 0%, rgba(136, 19, 55, 0.44) 40%, rgba(30, 10, 19, 0.96) 76%, #11070c 100%)';
  }
  if (id.startsWith('ascendant')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(16, 185, 129, 0.42) 0%, rgba(6, 95, 70, 0.46) 40%, rgba(8, 28, 26, 0.96) 76%, #061213 100%)';
  }
  if (id.startsWith('diamond')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(192, 132, 252, 0.38) 0%, rgba(107, 33, 168, 0.44) 40%, rgba(23, 12, 38, 0.96) 76%, #0d0817 100%)';
  }
  if (id.startsWith('platinum')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(34, 211, 238, 0.38) 0%, rgba(14, 116, 144, 0.44) 40%, rgba(9, 27, 38, 0.96) 76%, #07131c 100%)';
  }
  if (id.startsWith('gold')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(250, 204, 21, 0.36) 0%, rgba(161, 98, 7, 0.42) 40%, rgba(33, 23, 9, 0.96) 76%, #120d06 100%)';
  }
  if (id.startsWith('silver')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(226, 232, 240, 0.28) 0%, rgba(71, 85, 105, 0.44) 40%, rgba(17, 24, 35, 0.96) 76%, #0a1018 100%)';
  }
  if (id.startsWith('bronze')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(245, 158, 11, 0.34) 0%, rgba(146, 64, 14, 0.44) 40%, rgba(32, 18, 10, 0.96) 76%, #130b07 100%)';
  }
  if (id.startsWith('iron')) {
    return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(156, 163, 175, 0.28) 0%, rgba(55, 65, 81, 0.45) 40%, rgba(18, 22, 28, 0.96) 76%, #0a0d12 100%)';
  }
  // Unranked
  return 'radial-gradient(ellipse 72% 62% at 50% 38%, rgba(100, 116, 139, 0.32) 0%, rgba(30, 41, 59, 0.5) 42%, rgba(13, 22, 33, 0.96) 76%, #091019 100%)';
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

export const RankProgressionRevealScreen: React.FC<RankProgressionRevealScreenProps> = ({
  reward,
  progression,
  isCompetitiveMatch,
  result,
  onReturnToLobby,
  onViewMatchDetails,
}) => {
  const showCompRr = reward ? Boolean(reward.isCompetitive ?? isCompetitiveMatch) : isCompetitiveMatch;
  const isPlacement = Boolean(reward?.isPlacementMatch);

  const afterTotalRr = reward?.nextTotalRr ?? progression.totalRr;
  const afterPlaced = Boolean(isPlacement || progression.isRankedPlaced);
  const afterRankInfo = useMemo(
    () => getRankInfoFromRr(afterTotalRr, afterPlaced),
    [afterTotalRr, afterPlaced]
  );

  // For placement match: animate 0 -> placed tier's rrInTier so the gauge visibly fills!
  const beforeTotalRr = useMemo(() => {
    if (isPlacement) {
      return afterRankInfo.tier.minRr;
    }
    if (reward && typeof reward.prevTotalRr === 'number') {
      return reward.prevTotalRr;
    }
    return afterTotalRr;
  }, [isPlacement, afterRankInfo.tier.minRr, reward, afterTotalRr]);

  const beforePlaced = isPlacement ? true : Boolean(reward?.prevIsRankedPlaced ?? afterPlaced);
  const beforeRankInfo = useMemo(
    () => getRankInfoFromRr(beforeTotalRr, beforePlaced),
    [beforeTotalRr, beforePlaced]
  );

  const displayDelta = useMemo(() => {
    if (!showCompRr) return 0;
    if (isPlacement) {
      return afterRankInfo.rrInTier;
    }
    return reward?.rrDelta ?? afterTotalRr - beforeTotalRr;
  }, [showCompRr, isPlacement, afterRankInfo.rrInTier, reward?.rrDelta, afterTotalRr, beforeTotalRr]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }, []);

  const [animProgress, setAnimProgress] = useState<number>(() => (prefersReducedMotion ? 1 : 0));
  const [tierFlash, setTierFlash] = useState<'up' | 'down' | null>(null);
  const [showLobbyButton, setShowLobbyButton] = useState<boolean>(prefersReducedMotion);
  const lastTierIdRef = useRef<string>(beforeRankInfo.tier.id);
  const completedRef = useRef<boolean>(prefersReducedMotion);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (prefersReducedMotion) {
      setAnimProgress(1);
      setShowLobbyButton(true);
      return;
    }

    const DELAY_MS = 420;
    const DURATION_MS = Math.abs(displayDelta) > 0 ? 1550 : 650;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed < DELAY_MS) {
        rafRef.current = requestAnimationFrame(step);
        return;
      }
      const rawT = Math.min(1, (elapsed - DELAY_MS) / DURATION_MS);
      const eased = easeOutCubic(rawT);
      setAnimProgress(eased);

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else if (!completedRef.current) {
        completedRef.current = true;
        audioEngine.playUiConfirm();
        setShowLobbyButton(true);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [displayDelta, prefersReducedMotion]);

  const currentTotalRr = beforeTotalRr + (afterTotalRr - beforeTotalRr) * animProgress;
  const currentRankInfo = useMemo(
    () => getRankInfoFromRr(Math.round(currentTotalRr), afterPlaced),
    [currentTotalRr, afterPlaced]
  );

  // Trigger promotion / demotion visual + sound feedback when crossing a rank tier boundary
  useEffect(() => {
    const curId = currentRankInfo.tier.id;
    const prevId = lastTierIdRef.current;
    if (curId !== prevId) {
      const dir: 'up' | 'down' = afterTotalRr >= beforeTotalRr ? 'up' : 'down';
      lastTierIdRef.current = curId;
      setTierFlash(dir);
      if (dir === 'up') {
        audioEngine.playMatchFoundChime();
      } else {
        audioEngine.playUiBack();
      }
      const timer = window.setTimeout(() => setTierFlash(null), 900);
      return () => window.clearTimeout(timer);
    }
  }, [currentRankInfo.tier.id, afterTotalRr, beforeTotalRr]);

  const handleSkipAnimation = () => {
    if (animProgress < 1) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      completedRef.current = true;
      setAnimProgress(1);
      setShowLobbyButton(true);
      audioEngine.playUiClick(true);
    }
  };

  // Compute live gauge percentages inside the currently displayed rank tier
  const gaugeMetrics = useMemo(() => {
    if (currentRankInfo.isUnranked) {
      return {
        currentPct: 0,
        anchorStartPct: 0,
        displayRrNumber: 0,
        isRadiant: false,
      };
    }

    const tier = currentRankInfo.tier;
    const isRadiant = tier.id === 'radiant';
    const liveInTier = isRadiant
      ? Math.max(0, Math.round(currentTotalRr - tier.minRr))
      : Math.max(0, Math.min(100, currentTotalRr - tier.minRr));

    // Determine where the segment starts inside THIS tier
    let anchorStartPct = liveInTier;
    if (displayDelta > 0) {
      // Gain: if still in starting tier, anchor at beforeRankInfo.rrInTier; if promoted into new tier, anchor at 0
      anchorStartPct =
        tier.id === beforeRankInfo.tier.id
          ? Math.max(0, Math.min(100, beforeTotalRr - tier.minRr))
          : 0;
    } else if (displayDelta < 0) {
      // Loss: if still in starting tier, anchor at beforeRankInfo.rrInTier; if demoted into lower tier, anchor at 100
      anchorStartPct =
        tier.id === beforeRankInfo.tier.id
          ? Math.max(0, Math.min(100, beforeTotalRr - tier.minRr))
          : 100;
    }

    const currentPct = isRadiant
      ? Math.min(100, Math.max(8, (liveInTier / Math.max(100, liveInTier + 20)) * 100))
      : Math.max(0, Math.min(100, liveInTier));

    return {
      currentPct,
      anchorStartPct: isRadiant ? Math.min(100, anchorStartPct) : Math.max(0, Math.min(100, anchorStartPct)),
      displayRrNumber: Math.round(liveInTier),
      isRadiant,
    };
  }, [currentRankInfo, currentTotalRr, beforeRankInfo.tier.id, beforeTotalRr, displayDelta]);

  const animatedDeltaInt = Math.round(displayDelta * animProgress);
  const isPositive = displayDelta >= 0;
  const isNegative = displayDelta < 0;

  const deltaText = isNegative
    ? `${animatedDeltaInt}`
    : `+${animatedDeltaInt}`;

  const deltaColorClass = isNegative
    ? 'text-[#ff4655]'
    : 'text-[#22e58b]';

  const deltaGlowStyle = isNegative
    ? '0 0 36px rgba(255, 70, 85, 0.55), 0 4px 18px rgba(0,0,0,0.6)'
    : '0 0 36px rgba(34, 229, 139, 0.52), 0 4px 18px rgba(0,0,0,0.6)';

  const backdropGradient = buildRankBackdropGradient(currentRankInfo.tier);

  const outcomeBannerLabel =
    result === 'victory' ? '勝利' : result === 'defeat' ? '敗北' : '引き分け';

  const rankStatusMessage = useMemo(() => {
    if (isPlacement) return '初回ランク認定';
    if (reward?.rankChange?.direction === 'up' && animProgress >= 0.99) return 'ランク昇格';
    if (reward?.rankChange?.direction === 'down' && animProgress >= 0.99) return 'ランク降格';
    if (!showCompRr) return 'ランクレーティング変動対象外';
    return 'ランクレーティング更新';
  }, [isPlacement, reward?.rankChange?.direction, animProgress, showCompRr]);

  return (
    <div
      onClick={handleSkipAnimation}
      className="fixed inset-0 z-[55] flex flex-col items-center justify-between overflow-hidden px-6 py-8 text-[#ece8e1] transition-all duration-700 rp-screen-enter sm:py-12"
      style={{ background: backdropGradient }}
    >
      {/* Subtle architectural diagonal lines + radial aura tinted with active Rank Color */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 transition-opacity duration-700"
        style={{
          backgroundImage: `linear-gradient(125deg, transparent 48.5%, ${currentRankInfo.tier.accent}24 49.5%, transparent 50.5%), linear-gradient(35deg, transparent 47%, ${currentRankInfo.tier.accent}18 48%, transparent 49%)`,
          backgroundSize: '420px 420px',
        }}
      />

      {/* Promotion / Demotion screen pulse flash */}
      {tierFlash && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse"
          style={{
            background:
              tierFlash === 'up'
                ? `radial-gradient(circle at 50% 42%, ${currentRankInfo.tier.accent}44 0%, transparent 62%)`
                : 'radial-gradient(circle at 50% 42%, rgba(255, 70, 85, 0.35) 0%, transparent 62%)',
          }}
        />
      )}

      {/* Top Subtle Context Line */}
      <header className="relative z-10 flex w-full max-w-[960px] items-center justify-between text-xs tracking-wider text-white/70">
        <div className="flex items-center gap-2.5">
          <span
            className="font-bold"
            style={{ color: result === 'victory' ? '#22e58b' : result === 'defeat' ? '#ff4655' : '#f3d26b' }}
          >
            {outcomeBannerLabel}
          </span>
          <span aria-hidden="true" className="text-white/35">
            ·
          </span>
          <span>{rankStatusMessage}</span>
        </div>

        {onViewMatchDetails && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audioEngine.playUiClick(false);
              onViewMatchDetails();
            }}
            className="cursor-pointer text-xs font-semibold text-white/70 underline-offset-4 transition-colors hover:text-white hover:underline"
          >
            試合詳細を見る
          </button>
        )}
      </header>

      {/* CENTER FOCAL STAGE: RANK EMBLEM + RANK NAME + GIANT +XX/-XX + LIVE RR GAUGE */}
      <main className="relative z-10 flex w-full max-w-[560px] flex-1 flex-col items-center justify-center text-center">
        {/* Decorative Geometric Diamond Frame Behind Rank Emblem */}
        <div className="relative flex flex-col items-center">
          <svg
            viewBox="0 0 260 260"
            className="pointer-events-none absolute top-1/2 left-1/2 h-[250px] w-[250px] -translate-x-1/2 -translate-y-1/2 opacity-45"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M130 10L250 130L130 250L10 130Z"
              stroke={currentRankInfo.tier.accent}
              strokeOpacity="0.38"
              strokeWidth="1.2"
            />
            <path
              d="M130 34L226 130L130 226L34 130Z"
              stroke={currentRankInfo.tier.color}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
          </svg>

          {/* Soft Rank Color Halo */}
          <div
            className="pointer-events-none absolute top-1/2 left-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-700"
            style={{ backgroundColor: `${currentRankInfo.tier.color}55` }}
          />

          <RankBadgeIcon
            imageUrl={currentRankInfo.tier.imageUrl}
            alt={currentRankInfo.isUnranked ? 'ランク無し' : currentRankInfo.tier.nameJa}
            className={`relative z-10 h-36 w-36 drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)] transition-transform duration-500 sm:h-40 sm:w-40 ${
              tierFlash === 'up' ? 'scale-110' : tierFlash === 'down' ? 'scale-95' : 'scale-100'
            }`}
          />
        </div>

        {/* Rank Tier Name */}
        <h1
          className="mt-4 text-3xl font-black tracking-[0.08em] transition-colors duration-500 sm:text-4xl"
          style={{
            color: currentRankInfo.isUnranked ? '#e2e8f0' : currentRankInfo.tier.accent,
            textShadow: `0 2px 20px ${currentRankInfo.tier.color}66`,
          }}
        >
          {currentRankInfo.isUnranked ? 'ランク無し' : currentRankInfo.tier.nameJa}
        </h1>

        {/* GIANT +XX / -XX DELTA NUMBER (GREEN FOR +, RED FOR -) */}
        <div
          className={`mt-5 font-mono text-7xl font-black leading-none tracking-tight tabular-nums sm:text-[86px] ${deltaColorClass}`}
          style={{ textShadow: deltaGlowStyle }}
          aria-live="polite"
        >
          {deltaText}
          <span className="ml-2 text-2xl font-extrabold tracking-widest opacity-85 sm:text-3xl">
            RR
          </span>
        </div>

        {/* ANIMATED RR PROGRESS GAUGE */}
        <div className="mt-7 w-full max-w-[460px]">
          <div className="mb-2 flex items-baseline justify-between text-xs sm:text-sm">
            <span className="font-semibold tracking-wider text-white/80">ランクレーティング</span>
            <span className="font-mono font-bold tabular-nums text-white">
              {currentRankInfo.isUnranked ? (
                <span className="text-white/65">未認定</span>
              ) : gaugeMetrics.isRadiant ? (
                <span style={{ color: currentRankInfo.tier.accent }}>
                  {gaugeMetrics.displayRrNumber} RR
                </span>
              ) : (
                <>
                  <span
                    className="text-base font-black"
                    style={{
                      color: isNegative
                        ? '#ff6b78'
                        : isPositive && displayDelta > 0
                          ? '#22e58b'
                          : currentRankInfo.tier.accent,
                    }}
                  >
                    {gaugeMetrics.displayRrNumber}
                  </span>
                  <span className="text-white/65"> / 100</span>
                </>
              )}
            </span>
          </div>

          {/* Gauge Track */}
          <div className="relative h-4 w-full overflow-hidden border border-white/20 bg-black/50 shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)]">
            {/* Base Retained Fill */}
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${
                  displayDelta > 0
                    ? Math.min(gaugeMetrics.anchorStartPct, gaugeMetrics.currentPct)
                    : gaugeMetrics.currentPct
                }%`,
                background: `linear-gradient(90deg, ${currentRankInfo.tier.color}cc 0%, ${currentRankInfo.tier.accent} 100%)`,
              }}
            />

            {/* Green Animated Gain Fill (+XX) */}
            {displayDelta > 0 && gaugeMetrics.currentPct > gaugeMetrics.anchorStartPct && (
              <div
                className="absolute inset-y-0"
                style={{
                  left: `${gaugeMetrics.anchorStartPct}%`,
                  width: `${Math.max(0, gaugeMetrics.currentPct - gaugeMetrics.anchorStartPct)}%`,
                  background: 'linear-gradient(90deg, #10b981 0%, #22e58b 75%, #86efac 100%)',
                  boxShadow: '0 0 18px rgba(34, 229, 139, 0.85)',
                }}
              />
            )}

            {/* Red Animated Loss Trail (-XX) */}
            {displayDelta < 0 && gaugeMetrics.anchorStartPct > gaugeMetrics.currentPct && (
              <div
                className="absolute inset-y-0"
                style={{
                  left: `${gaugeMetrics.currentPct}%`,
                  width: `${Math.max(0, gaugeMetrics.anchorStartPct - gaugeMetrics.currentPct)}%`,
                  background: 'linear-gradient(90deg, #ff4655 0%, rgba(255, 70, 85, 0.35) 100%)',
                  boxShadow: '0 0 16px rgba(255, 70, 85, 0.65)',
                }}
              />
            )}

            {/* Leading Edge Highlight Cursor */}
            {!currentRankInfo.isUnranked && (
              <div
                className="absolute inset-y-0 w-[3px] bg-white shadow-[0_0_10px_#ffffff]"
                style={{ left: `calc(${gaugeMetrics.currentPct}% - 1.5px)` }}
              />
            )}

            {/* Subtle 25 / 50 / 75 Segment Markers */}
            <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-black/35" />
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-black/45" />
            <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-black/35" />
          </div>

          {/* Before -> After Clean Summary Line */}
          <div className="mt-3 flex items-center justify-center gap-2 font-mono text-xs text-white/75 tabular-nums">
            {showCompRr && !currentRankInfo.isUnranked ? (
              isPlacement ? (
                <span>
                  ランク無し → <strong className="text-white">{afterRankInfo.tier.nameJa}</strong>{' '}
                  ({afterRankInfo.rrInTier} RR)
                </span>
              ) : (
                <span>
                  {beforeRankInfo.tier.nameJa} {beforeRankInfo.rrInTier} RR →{' '}
                  <strong className="text-white">
                    {afterRankInfo.tier.nameJa} {afterRankInfo.rrInTier} RR
                  </strong>
                </span>
              )
            ) : (
              <span className="font-sans text-white/65">
                コンペティティブ / スイフトコンペティティブでRRが変動します
              </span>
            )}
          </div>
        </div>
      </main>

      {/* BOTTOM ACTION BAR: RETURN TO LOBBY BUTTON (REVEALED AFTER GAUGE ANIMATION) */}
      <footer className="relative z-10 flex min-h-[64px] w-full flex-col items-center justify-center">
        <div
          className={`transition-all duration-500 ${
            showLobbyButton
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-3 opacity-0'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audioEngine.playUiClick(true);
              onReturnToLobby();
            }}
            className="min-h-[48px] cursor-pointer bg-[#ece8e1] px-14 py-3 text-sm font-black tracking-[0.2em] text-[#0f1923] shadow-[0_10px_30px_rgba(0,0,0,0.45)] outline outline-1 outline-offset-4 outline-white/40 transition-all hover:bg-white active:scale-[0.99]"
          >
            ロビーに戻る
          </button>
        </div>

        {!showLobbyButton && (
          <span className="text-[11px] tracking-wider text-white/45">
            クリックで演出をスキップ
          </span>
        )}
      </footer>
    </div>
  );
};
