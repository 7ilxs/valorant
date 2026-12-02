import React, { useEffect, useState } from 'react';
import { AGENTS } from '../game/constants';
import {
  AGENT_CONTRACT_TIERS,
  BATTLE_PASS_TIERS,
  claimBattlePassTier,
  claimMissionReward,
  getAgentContractTierInfo,
  loadProgressionState,
  ProgressionState,
  upgradeBattlePassPremium,
} from '../game/progressionStore';
import { audioEngine } from '../game/audio';

function playUiSound(kind: 'click' | 'confirm' | 'tab' | 'cancel'): void {
  if (kind === 'confirm') audioEngine.playUiClick(true);
  else if (kind === 'cancel') audioEngine.playUiBack();
  else audioEngine.playUiClick(false);
}

interface BattlePassViewProps {
  onProgressionChanged?: (st: ProgressionState) => void;
}

function getCountdownToMidnight(): string {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diff = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BattlePassView: React.FC<BattlePassViewProps> = ({ onProgressionChanged }) => {
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [selectedTierNum, setSelectedTierNum] = useState<number>(() => {
    const p = loadProgressionState();
    const unlocked = BATTLE_PASS_TIERS.filter((t) => p.battlePassXp >= t.xpRequired).length;
    return Math.min(BATTLE_PASS_TIERS.length, Math.max(1, unlocked + 1));
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [dailyCountdown, setDailyCountdown] = useState<string>(() => getCountdownToMidnight());

  useEffect(() => {
    const id = window.setInterval(() => setDailyCountdown(getCountdownToMidnight()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const sync = (next: ProgressionState, msg?: string) => {
    setProg(next);
    onProgressionChanged?.(next);
    if (msg) {
      setNotice(msg);
      window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3000);
    }
  };

  const handleClaimTier = (tierNum: number, labelJa: string) => {
    const res = claimBattlePassTier(tierNum);
    if (res.ok) {
      playUiSound('confirm');
      sync(res.state, `TIER ${tierNum} 報酬「${labelJa}」を受け取りました！`);
    }
  };

  const handleUpgradePremium = () => {
    const res = upgradeBattlePassPremium();
    if (res.ok) {
      playUiSound('confirm');
      sync(res.state, 'プレミアムバトルパス（SEASON 2026 // ACT VI）を解放しました！');
    } else if (res.error) {
      playUiSound('cancel');
      sync(res.state, res.error);
    }
  };

  const handleClaimMission = (missionId: string, title: string, xp: number, vp: number) => {
    const res = claimMissionReward(missionId);
    if (res.ok) {
      playUiSound('confirm');
      sync(res.state, `ミッション「${title}」報酬 (+${xp} XP / +${vp} VP) を獲得！`);
    }
  };

  const unlockedTierCount = BATTLE_PASS_TIERS.filter(
    (t) => prog.battlePassXp >= t.xpRequired
  ).length;
  const dailyCheckpoints = prog.dailyCheckpoints ?? 0;
  const checkpointSubProgress = prog.dailyCheckpointProgress ?? 0;
  const weeklyMissions = prog.missions.filter((m) => m.kind === 'weekly');
  const dailyMissions = prog.missions.filter((m) => m.kind === 'daily');
  const combinedMissions = [...weeklyMissions, ...dailyMissions];
  const spotlightTier =
    BATTLE_PASS_TIERS.find((t) => t.tier === selectedTierNum) || BATTLE_PASS_TIERS[0];
  const nextMilestoneTier =
    BATTLE_PASS_TIERS.find((t) => prog.battlePassXp < t.xpRequired) ||
    BATTLE_PASS_TIERS[BATTLE_PASS_TIERS.length - 1];
  const activeAgent = AGENTS[prog.activeContractAgentId] || AGENTS.jett;
  const activeAgentXp = prog.agentContractXp[prog.activeContractAgentId] || 0;
  const contractInfo = getAgentContractTierInfo(activeAgentXp);
  const xpRemainingToSpotlight = Math.max(0, spotlightTier.xpRequired - prog.battlePassXp);

  return (
    <div className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 text-[#ece8e1] rp-screen-enter">
      {notice && (
        <div className="border border-[#18e6b8]/60 bg-[#0d2629]/90 px-4 py-2 text-xs font-bold text-[#18e6b8]">
          {notice}
        </div>
      )}

      {/* TOP TWO-COLUMN SHOWCASE (Exact Match to Screenshot 4) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: ミッション (Daily 4 Diamonds + Weekly) */}
        <div className="flex flex-col lg:col-span-4">
          <h2 className="mb-2 text-xl font-bold tracking-wide text-white">ミッション</h2>
          <div className="flex flex-1 flex-col justify-between border border-white/15 bg-[#0e1722]/78 p-5">
            {/* Daily 4 Diamond Checkpoints */}
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">デイリーミッション</span>
                <span className="font-mono text-[11px] text-[#8ea3b8] tabular-nums">
                  更新まで {dailyCountdown}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] text-[#9fb2c5]">
                チェックポイントごとに <span className="text-[#18e6b8] font-semibold">+1,000 XP | +150 KC</span>
              </div>

              {/* 4 Diamonds 1 2 3 4 */}
              <div className="mt-7 grid grid-cols-4 gap-3 px-2">
                {[1, 2, 3, 4].map((cp) => {
                  const completed = dailyCheckpoints >= cp;
                  const active = dailyCheckpoints + 1 === cp;
                  return (
                    <div key={cp} className="flex flex-col items-center">
                      <div
                        className={`flex h-12 w-12 rotate-45 items-center justify-center border-2 transition-colors ${
                          completed
                            ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-white'
                            : active
                            ? 'border-white/55 bg-white/[0.06] text-white'
                            : 'border-white/25 bg-[#0b121b] text-white/65'
                        }`}
                      >
                        <span className="-rotate-45 font-valorant text-2xl font-bold">{cp}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 4 Segmented Horizontal Bars */}
              <div className="mt-6 grid grid-cols-4 gap-2 px-1">
                {[0, 1, 2, 3].map((segIdx) => {
                  const segFill =
                    dailyCheckpoints > segIdx
                      ? 100
                      : dailyCheckpoints === segIdx
                      ? Math.min(100, Math.round((checkpointSubProgress / 4) * 100))
                      : 0;
                  return (
                    <div key={segIdx} className="h-[3px] w-full bg-white/15">
                      <div
                        className="h-full bg-[#18e6b8] transition-all"
                        style={{ width: `${segFill}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weekly Missions */}
            <div className="mt-8 border-t border-white/10 pt-5">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-bold text-white">ウィークリー / 進行ミッション</span>
                <span className="font-mono text-[11px] text-[#8ea3b8]">週次更新</span>
              </div>
              <div className="space-y-3.5">
                {combinedMissions.slice(0, 4).map((m) => {
                  const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                  const done = m.progress >= m.target;
                  return (
                    <div key={m.id} className="flex items-start gap-2.5">
                      <span
                        className={`mt-1 inline-block h-3 w-3 shrink-0 rotate-45 border ${
                          done ? 'border-[#18e6b8] bg-[#18e6b8]' : 'border-white/35 bg-transparent'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-white">{m.title}</span>
                          {m.claimed ? (
                            <span className="font-mono text-[10px] font-bold text-[#18e6b8]">受取済</span>
                          ) : done ? (
                            <button
                              type="button"
                              onClick={() => handleClaimMission(m.id, m.title, m.xpReward, m.vpReward)}
                              className="cursor-pointer bg-[#18e6b8] px-2 py-0.5 text-[10px] font-black text-[#0f1923]"
                            >
                              受取 +{m.xpReward}XP
                            </button>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
                          <div className="h-[3px] flex-1 bg-white/15">
                            <div
                              className="h-full bg-[#18e6b8]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[#9fb2c5]">
                            {m.progress}/{m.target}
                          </span>
                          <span className="text-[#18e6b8] font-bold">
                            +{m.xpReward.toLocaleString()} XP
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: バトルパス Showcase + 目標 */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <div>
            <h2 className="mb-2 text-xl font-bold tracking-wide text-white">バトルパス</h2>
            <div className="relative overflow-hidden border border-white/15 bg-gradient-to-br from-[#141f2b] via-[#0e1722] to-[#0a111a] p-5">
              {/* Top Act Label & Remaining Days */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="font-mono text-xs font-bold tracking-[0.14em] text-[#cbd5e1]">
                    SEASON 2026 // ACT VI
                  </div>
                  <div className="mt-0.5 text-xs text-[#9fb2c5]">
                    終了まで残り <span className="font-bold text-amber-300">34 日</span>
                  </div>
                </div>

                {/* Vertical Showcase Reward Banner */}
                <div className="val-banner-pointed mx-auto flex h-44 w-28 flex-col items-center justify-between border border-[#18e6b8]/45 bg-gradient-to-b from-[#0b2a4a] via-[#09213a] to-[#061526] p-2.5 text-center shadow-xl">
                  <div className="rounded-full border border-white/40 bg-[#0d1824] px-2 py-0.5 font-mono text-[9px] font-bold text-white">
                    LV.{prog.level}
                  </div>
                  <div className="my-auto">
                    <div className="font-valorant text-lg font-bold leading-none text-[#67ecd0]">
                      {spotlightTier.freeTier ? 'FREE' : 'ACT VI'}
                    </div>
                    <div className="mt-1 text-[9px] font-bold text-white/85">
                      TIER {spotlightTier.tier}
                    </div>
                  </div>
                  <div className="w-full border-t border-[#18e6b8]/60 pt-1 text-[9px] font-bold text-[#f5d16c] truncate">
                    {spotlightTier.label}
                  </div>
                </div>

                <div className="hidden w-40 text-right font-mono text-[11px] text-[#9fb2c5] sm:block tabular-nums">
                  <div>アカウント LV.{prog.level}</div>
                  <div className="text-[#18e6b8]">{prog.xp} / 1,000 XP</div>
                </div>
              </div>

              {/* Bottom Showcase Reward Info + Cream Upgrade CTA */}
              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  {!spotlightTier.freeTier && !prog.battlePassPremium ? (
                    <div className="text-[11px] font-semibold text-amber-300">
                      🔒 プレミアムへのアップグレードが必要
                    </div>
                  ) : (
                    <div className="text-[11px] font-semibold text-[#18e6b8]">
                      ◈ {spotlightTier.freeTier ? 'フリー報酬トラック' : 'プレミアム報酬解放済み'}
                    </div>
                  )}
                  <div className="mt-0.5 text-2xl font-black text-white">{spotlightTier.labelJa}</div>
                  <div className="mt-2 flex items-center gap-4 text-[11px]">
                    <span className="font-mono text-[#cbd5e1] tabular-nums">
                      ティア {unlockedTierCount} / {BATTLE_PASS_TIERS.length}
                    </span>
                    <span className="font-mono text-[#18e6b8] tabular-nums">
                      あと {xpRemainingToSpotlight.toLocaleString()} XP
                    </span>
                  </div>
                  <div className="mt-1.5 h-[3px] w-64 bg-white/15">
                    <div
                      className="h-full bg-[#18e6b8] transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (prog.battlePassXp / Math.max(1, spotlightTier.xpRequired)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {prog.battlePassXp >= spotlightTier.xpRequired &&
                    !prog.claimedBpTiers.includes(spotlightTier.tier) &&
                    (spotlightTier.freeTier || prog.battlePassPremium) && (
                      <button
                        type="button"
                        onClick={() => handleClaimTier(spotlightTier.tier, spotlightTier.labelJa)}
                        className="cursor-pointer bg-[#ff4655] px-5 py-2.5 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
                      >
                        TIER {spotlightTier.tier} 受取
                      </button>
                    )}

                  {!prog.battlePassPremium ? (
                    <button
                      type="button"
                      onClick={handleUpgradePremium}
                      className="flex cursor-pointer flex-col items-center justify-center border border-white/60 bg-[#ece8e1] px-7 py-2 text-[#0f1923] ring-1 ring-white/40 ring-offset-2 ring-offset-[#0e1722] transition-colors hover:bg-white"
                    >
                      <span className="flex items-center gap-1 font-mono text-xs font-black">
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#0f1923] text-[9px]">
                          V
                        </span>
                        1,000
                      </span>
                      <span className="text-[11px] font-bold tracking-wider">
                        アップグレードバトルパス
                      </span>
                    </button>
                  ) : (
                    <div className="border border-amber-400/55 bg-amber-400/15 px-5 py-2.5 text-xs font-bold text-amber-300">
                      ✓ プレミアムバトルパス有効中
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 目標 (Goal / Next Milestone Preview Card matching Screenshot 4) */}
          <div>
            <h3 className="mb-2 text-lg font-bold text-white">目標</h3>
            <div className="flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => setSelectedTierNum(nextMilestoneTier.tier)}
                className="flex w-full max-w-[330px] cursor-pointer items-center justify-between gap-4 border border-white/15 bg-[#0e1722]/85 p-3.5 text-left transition-colors hover:border-[#18e6b8]"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white">バトルパス</div>
                  <div className="mt-0.5 text-[11px] text-[#18e6b8] tabular-nums">
                    ティア {unlockedTierCount} / {nextMilestoneTier.tier} · {nextMilestoneTier.labelJa}
                  </div>
                  <div className="mt-2.5 grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((bar) => (
                      <div
                        key={bar}
                        className={`h-1 ${
                          unlockedTierCount >= bar ? 'bg-[#18e6b8]' : 'bg-white/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center border border-[#ff4655]/50 bg-[#2a121a] p-1 text-center">
                  <span className="font-valorant text-sm font-bold text-[#ff4655]">
                    T{nextMilestoneTier.tier}
                  </span>
                  <span className="text-[9px] text-white/80">
                    {nextMilestoneTier.freeTier ? '無料' : 'PREM'}
                  </span>
                </div>
              </button>

              <div className="flex flex-1 min-w-[260px] items-center justify-between border border-white/15 bg-[#0e1722]/85 p-3.5">
                <div>
                  <div className="text-xs font-bold text-white">
                    契約中のエージェント: {activeAgent.codename} ({activeAgent.nameJa})
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#18e6b8]">
                    TIER {contractInfo.currentTier} / {contractInfo.maxTier} ·{' '}
                    {activeAgentXp.toLocaleString()} XP
                  </div>
                  <div className="mt-2 h-1 w-48 bg-white/15">
                    <div
                      className="h-full bg-[#18e6b8]"
                      style={{ width: `${contractInfo.pctInTier}%` }}
                    />
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[#8ea3b8]">AGENTSタブで切替可</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* INTERACTIVE TIER 1-10 REWARD TRACK & AGENT CONTRACT MILESTONES */}
      <div className="border border-white/15 bg-[#0d1622]/85 p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-valorant text-xl font-bold tracking-[0.12em] text-white">
            REWARD TRACK · TIER 1 – 10
          </span>
          <span className="font-mono text-[11px] text-[#9fb2c5]">
            クリックで詳細プレビュー・受取可能ティアを即時解放
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 lg:grid-cols-10">
          {BATTLE_PASS_TIERS.map((t) => {
            const reached = prog.battlePassXp >= t.xpRequired;
            const claimed = prog.claimedBpTiers.includes(t.tier);
            const canClaim = reached && !claimed && (t.freeTier || prog.battlePassPremium);
            const isSelected = selectedTierNum === t.tier;
            return (
              <div
                key={t.tier}
                onClick={() => {
                  playUiSound('click');
                  setSelectedTierNum(t.tier);
                }}
                className={`flex cursor-pointer flex-col justify-between border p-2.5 transition-colors ${
                  isSelected ? 'ring-1 ring-[#ece8e1]' : ''
                } ${
                  claimed
                    ? 'border-[#18e6b8]/55 bg-[#10262b]/75'
                    : canClaim
                    ? 'border-[#ff4655] bg-[#2a131a]/85'
                    : reached
                    ? 'border-amber-400/45 bg-[#1b1812]/80'
                    : 'border-white/10 bg-[#0a121b]/80 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[9px]">
                  <span className="font-black text-white">T{t.tier}</span>
                  <span className={t.freeTier ? 'text-[#18e6b8]' : 'text-amber-300'}>
                    {t.freeTier ? 'FREE' : 'PREM'}
                  </span>
                </div>
                <div className="my-2">
                  <div className="truncate font-valorant text-sm font-bold text-white">{t.label}</div>
                  <div className="truncate text-[9px] text-[#9fb2c5]">{t.labelJa}</div>
                </div>
                <div>
                  {claimed ? (
                    <div className="text-center font-mono text-[9px] font-bold text-[#18e6b8]">✓ 受取済</div>
                  ) : canClaim ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClaimTier(t.tier, t.labelJa);
                      }}
                      className="w-full cursor-pointer bg-[#ff4655] py-0.5 text-[10px] font-black text-white"
                    >
                      受取
                    </button>
                  ) : (
                    <div className="text-center font-mono text-[9px] text-white/45 tabular-nums">
                      {t.xpRequired.toLocaleString()}XP
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-2 text-[11px] font-bold text-[#cbd5e1]">
            {activeAgent.codename} ({activeAgent.nameJa}) 契約ティア 1–10
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-10">
            {AGENT_CONTRACT_TIERS.map((ct) => {
              const done = activeAgentXp >= ct.xpRequired;
              return (
                <div
                  key={ct.tier}
                  className={`border px-2 py-1.5 text-center text-[9px] ${
                    done
                      ? 'border-[#18e6b8]/55 bg-[#10262b]/80 text-white'
                      : 'border-white/10 bg-[#0a121b] text-[#8ea3b8]'
                  }`}
                >
                  <div className="font-mono font-bold text-[#18e6b8]">T{ct.tier}</div>
                  <div className="truncate font-bold">{ct.rewardLabelJa}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
