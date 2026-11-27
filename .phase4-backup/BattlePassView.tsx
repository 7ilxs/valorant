import React, { useState } from 'react';
import {
  BATTLE_PASS_TIERS,
  claimBattlePassTier,
  claimMissionReward,
  loadProgressionState,
  ProgressionState,
  upgradeBattlePassPremium,
} from '../game/progressionStore';

interface BattlePassViewProps {
  onProgressionChanged?: (st: ProgressionState) => void;
}

export const BattlePassView: React.FC<BattlePassViewProps> = ({ onProgressionChanged }) => {
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [notice, setNotice] = useState<string | null>(null);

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
      sync(res.state, `TIER ${tierNum} 報酬「${labelJa}」を受け取りました！`);
    }
  };

  const handleUpgradePremium = () => {
    const res = upgradeBattlePassPremium();
    if (res.ok) {
      sync(res.state, 'プレミアムバトルパス（ACT I）を解放しました！');
    } else if (res.error) {
      sync(res.state, res.error);
    }
  };

  const handleClaimMission = (missionId: string, title: string, xp: number, vp: number) => {
    const res = claimMissionReward(missionId);
    if (res.ok) {
      sync(res.state, `ミッション「${title}」達成報酬 (+${xp} XP / +${vp} VP) を獲得！`);
    }
  };

  const maxBpXp = BATTLE_PASS_TIERS[BATTLE_PASS_TIERS.length - 1].xpRequired;
  const unlockedTierCount = BATTLE_PASS_TIERS.filter((t) => prog.battlePassXp >= t.xpRequired).length;
  const dailyMissions = prog.missions.filter((m) => m.kind === 'daily');
  const weeklyMissions = prog.missions.filter((m) => m.kind === 'weekly');

  return (
    <div className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 text-[#ece8e1] rp-screen-enter">
      {/* Header: Battle Pass Act Banner + Level & Currency */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-4">
        <div>
          <div className="font-mono text-[10px] font-bold tracking-[0.28em] text-[#18e6b8]">
            ACT I // RADIANT PROTOCOL — PROGRESSION &amp; MISSIONS
          </div>
          <h2 className="mt-1 font-valorant text-4xl font-bold leading-none tracking-[0.1em] text-white">
            BATTLE PASS &amp; MISSIONS
          </h2>
          <p className="mt-1.5 text-xs text-[#9fb2c5]">
            試合で獲得したXPでプレイヤーレベルとバトルパスティアが進行します（実績連動・ローカル永続化）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <div className="border border-white/15 bg-[#0e1722] px-4 py-2">
            <div className="text-[9px] tracking-[0.2em] text-[#9fb2c5]">ACCOUNT LEVEL</div>
            <div className="flex items-baseline gap-2">
              <span className="font-valorant text-2xl font-bold text-white">LV.{prog.level}</span>
              <span className="text-[11px] text-[#18e6b8]">{prog.xp} / 1,000 XP</span>
            </div>
            <div className="mt-1 h-1 w-32 bg-white/10">
              <div
                className="h-full bg-[#18e6b8]"
                style={{ width: `${Math.min(100, (prog.xp / 1000) * 100)}%` }}
              />
            </div>
          </div>

          <div className="border border-white/15 bg-[#0e1722] px-4 py-2">
            <div className="text-[9px] tracking-[0.2em] text-[#9fb2c5]">BATTLE PASS TIER</div>
            <div className="flex items-baseline gap-2">
              <span className="font-valorant text-2xl font-bold text-[#ff4655]">
                {unlockedTierCount} / {BATTLE_PASS_TIERS.length}
              </span>
              <span className="text-[11px] text-white/70">
                {prog.battlePassXp.toLocaleString()} XP
              </span>
            </div>
            <div className="mt-1 h-1 w-32 bg-white/10">
              <div
                className="h-full bg-[#ff4655]"
                style={{ width: `${Math.min(100, (prog.battlePassXp / maxBpXp) * 100)}%` }}
              />
            </div>
          </div>

          {!prog.battlePassPremium ? (
            <button
              type="button"
              onClick={handleUpgradePremium}
              className="rp-cta-primary cursor-pointer bg-[#ff4655] px-5 py-3 font-display text-xs font-bold tracking-[0.16em] text-white uppercase hover:bg-[#ff5f6d]"
            >
              プレミアム解放 (1,000 VP)
            </button>
          ) : (
            <div className="border border-amber-400/50 bg-amber-400/15 px-4 py-2.5 text-xs font-bold tracking-wider text-amber-300">
              PREMIUM PASS ACTIVE
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="border border-[#18e6b8]/60 bg-[#0d2629]/90 px-4 py-2 text-xs font-bold text-[#18e6b8]">
          {notice}
        </div>
      )}

      {/* 10-Tier Horizontal Reward Track */}
      <div className="border border-white/15 bg-[#0d1622]/90 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="font-valorant text-2xl font-bold tracking-[0.12em] text-white">
            REWARD TRACK · TIER 1 – 10
          </div>
          <div className="font-mono text-[11px] text-[#9fb2c5]">
            到達したティアの報酬をクリックで即時受け取り
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {BATTLE_PASS_TIERS.map((t) => {
            const reached = prog.battlePassXp >= t.xpRequired;
            const claimed = prog.claimedBpTiers.includes(t.tier);
            const canClaim = reached && !claimed && (t.freeTier || prog.battlePassPremium);
            const lockedPremium = !t.freeTier && !prog.battlePassPremium;

            return (
              <div
                key={t.tier}
                className={`flex flex-col justify-between border p-3 transition-colors ${
                  claimed
                    ? 'border-[#18e6b8]/50 bg-[#10262b]/70'
                    : canClaim
                    ? 'border-[#ff4655] bg-[#2a131a]/80'
                    : reached
                    ? 'border-amber-400/45 bg-[#1b1812]/80'
                    : 'border-white/10 bg-[#0a121b]/80 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="font-black text-white">TIER {t.tier}</span>
                  <span
                    className={
                      t.freeTier
                        ? 'font-bold text-[#18e6b8]'
                        : 'font-bold text-amber-300'
                    }
                  >
                    {t.freeTier ? 'FREE' : 'PREMIUM'}
                  </span>
                </div>

                <div className="my-3">
                  <div className="font-mono text-[9px] uppercase tracking-widest text-white/45">
                    {t.rewardType}
                  </div>
                  <div className="mt-0.5 font-valorant text-lg font-bold leading-tight text-white">
                    {t.label}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#9fb2c5]">{t.labelJa}</div>
                </div>

                <div className="border-t border-white/10 pt-2">
                  {claimed ? (
                    <div className="text-center font-mono text-[10px] font-bold text-[#18e6b8]">
                      ✓ 獲得済み
                    </div>
                  ) : canClaim ? (
                    <button
                      type="button"
                      onClick={() => handleClaimTier(t.tier, t.labelJa)}
                      className="w-full cursor-pointer bg-[#ff4655] py-1 text-[11px] font-black tracking-wider text-white hover:bg-[#ff5f6d]"
                    >
                      報酬を受け取る
                    </button>
                  ) : lockedPremium && reached ? (
                    <div className="text-center font-mono text-[10px] text-amber-300">
                      プレミアム必要
                    </div>
                  ) : (
                    <div className="text-center font-mono text-[10px] text-white/45 tabular-nums">
                      {t.xpRequired.toLocaleString()} XP
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily & Weekly Missions Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[
          { heading: 'DAILY MISSIONS · デイリーミッション', accent: '#18e6b8', list: dailyMissions },
          { heading: 'WEEKLY MISSIONS · ウィークリーミッション', accent: '#f5d16c', list: weeklyMissions },
        ].map((group) => (
          <div key={group.heading} className="border border-white/15 bg-[#0d1622]/90 p-4">
            <div
              className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-[0.12em]"
              style={{ color: group.accent }}
            >
              {group.heading}
            </div>
            <div className="space-y-2.5">
              {group.list.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                const done = m.progress >= m.target;
                return (
                  <div
                    key={m.id}
                    className="border border-white/10 bg-[#0a121b] p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-white">{m.title}</div>
                        <div className="text-[11px] text-[#9fb2c5]">{m.description}</div>
                      </div>
                      <div className="text-right font-mono text-[11px] tabular-nums">
                        <div className="font-bold text-[#18e6b8]">+{m.xpReward} XP</div>
                        <div className="text-amber-300">+{m.vpReward} VP</div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 bg-white/10">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: done ? '#18e6b8' : group.accent,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-white/80 tabular-nums">
                        {m.progress.toLocaleString()} / {m.target.toLocaleString()}
                      </span>
                      {m.claimed ? (
                        <span className="font-mono text-[10px] font-bold text-[#18e6b8]">
                          完了
                        </span>
                      ) : done ? (
                        <button
                          type="button"
                          onClick={() => handleClaimMission(m.id, m.title, m.xpReward, m.vpReward)}
                          className="cursor-pointer bg-[#18e6b8] px-3 py-1 text-[10px] font-black text-[#091319] hover:bg-[#49f3ce]"
                        >
                          受取
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
