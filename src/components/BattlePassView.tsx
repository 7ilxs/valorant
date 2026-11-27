import React, { useState } from 'react';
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

export const BattlePassView: React.FC<BattlePassViewProps> = ({ onProgressionChanged }) => {
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [selectedTierNum, setSelectedTierNum] = useState<number>(10);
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
      playUiSound('confirm');
      sync(res.state, `TIER ${tierNum} 報酬「${labelJa}」を受け取りました！`);
    }
  };

  const handleUpgradePremium = () => {
    const res = upgradeBattlePassPremium();
    if (res.ok) {
      playUiSound('confirm');
      sync(res.state, 'プレミアムバトルパス（ACT I）を解放しました！');
    } else if (res.error) {
      playUiSound('cancel');
      sync(res.state, res.error);
    }
  };

  const handleClaimMission = (missionId: string, title: string, xp: number, vp: number) => {
    const res = claimMissionReward(missionId);
    if (res.ok) {
      playUiSound('confirm');
      sync(res.state, `ミッション「${title}」達成報酬 (+${xp} XP / +${vp} VP) を獲得！`);
    }
  };

  const maxBpXp = BATTLE_PASS_TIERS[BATTLE_PASS_TIERS.length - 1].xpRequired;
  const unlockedTierCount = BATTLE_PASS_TIERS.filter(
    (t) => prog.battlePassXp >= t.xpRequired
  ).length;
  const dailyMissions = prog.missions.filter((m) => m.kind === 'daily');
  const weeklyMissions = prog.missions.filter((m) => m.kind === 'weekly');
  const spotlightTier =
    BATTLE_PASS_TIERS.find((t) => t.tier === selectedTierNum) || BATTLE_PASS_TIERS[0];
  const activeAgent = AGENTS[prog.activeContractAgentId] || AGENTS.jett;
  const activeAgentXp = prog.agentContractXp[prog.activeContractAgentId] || 0;
  const contractInfo = getAgentContractTierInfo(activeAgentXp);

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
            試合で獲得したXPでプレイヤーレベル・バトルパス・エージェント契約が進行します（実績連動・ローカル永続化）。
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

      {/* Selected Tier Spotlight Preview Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-white/15 bg-gradient-to-r from-[#102030] via-[#0d1723] to-[#171222] px-5 py-3.5">
        <div>
          <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
            TIER {spotlightTier.tier} REWARD SPOTLIGHT ·{' '}
            {spotlightTier.freeTier ? 'FREE TRACK' : 'PREMIUM TRACK'}
          </div>
          <div className="mt-0.5 font-valorant text-2xl font-bold tracking-wider text-white">
            {spotlightTier.label} — {spotlightTier.labelJa}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#9fb2c5]">
            必要XP: {spotlightTier.xpRequired.toLocaleString()} XP（現在:{' '}
            {prog.battlePassXp.toLocaleString()} XP）
          </div>
        </div>
        <div className="font-mono text-xs font-bold">
          {prog.claimedBpTiers.includes(spotlightTier.tier) ? (
            <span className="border border-[#18e6b8]/50 bg-[#18e6b8]/15 px-4 py-1.5 text-[#18e6b8]">
              ✓ 受取済み
            </span>
          ) : prog.battlePassXp >= spotlightTier.xpRequired &&
            (spotlightTier.freeTier || prog.battlePassPremium) ? (
            <button
              type="button"
              onClick={() => handleClaimTier(spotlightTier.tier, spotlightTier.labelJa)}
              className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-black text-white hover:bg-[#ff5f6d]"
            >
              今すぐ報酬を受け取る
            </button>
          ) : (
            <span className="text-white/50">
              あと {Math.max(0, spotlightTier.xpRequired - prog.battlePassXp).toLocaleString()} XP
              で到達
            </span>
          )}
        </div>
      </div>

      {/* 10-Tier Horizontal Reward Track */}
      <div className="border border-white/15 bg-[#0d1622]/90 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="font-valorant text-2xl font-bold tracking-[0.12em] text-white">
            REWARD TRACK · TIER 1 – 10
          </div>
          <div className="font-mono text-[11px] text-[#9fb2c5]">
            各ティアをクリックして詳細確認・報酬の即時受け取り（重複受取防止）
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {BATTLE_PASS_TIERS.map((t) => {
            const reached = prog.battlePassXp >= t.xpRequired;
            const claimed = prog.claimedBpTiers.includes(t.tier);
            const canClaim = reached && !claimed && (t.freeTier || prog.battlePassPremium);
            const lockedPremium = !t.freeTier && !prog.battlePassPremium;
            const isSelected = selectedTierNum === t.tier;

            return (
              <div
                key={t.tier}
                onClick={() => {
                  playUiSound('click');
                  setSelectedTierNum(t.tier);
                }}
                className={`flex cursor-pointer flex-col justify-between border p-3 transition-colors ${
                  isSelected ? 'ring-1 ring-[#18e6b8]' : ''
                } ${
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
                      t.freeTier ? 'font-bold text-[#18e6b8]' : 'font-bold text-amber-300'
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
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClaimTier(t.tier, t.labelJa);
                      }}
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

      {/* Active Agent Contract 10-Tier Overview */}
      <div className="border border-white/15 bg-[#0d1622]/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
              ACTIVE AGENT CONTRACT · エージェント契約進行
            </div>
            <div className="font-valorant text-2xl font-bold tracking-wider text-white">
              {activeAgent.codename} ({activeAgent.nameJa}) — TIER {contractInfo.currentTier} /{' '}
              {contractInfo.maxTier}
            </div>
          </div>
          <div className="font-mono text-xs text-[#9fb2c5] tabular-nums">
            契約累計: <strong className="text-white">{activeAgentXp.toLocaleString()} XP</strong>{' '}
            （AGENTSタブで契約先を切替可能）
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-10">
          {AGENT_CONTRACT_TIERS.map((ct) => {
            const done = activeAgentXp >= ct.xpRequired;
            return (
              <div
                key={ct.tier}
                className={`border p-2 text-center ${
                  done
                    ? 'border-[#18e6b8]/60 bg-[#10262b]/80 text-white'
                    : 'border-white/10 bg-[#0a121b] text-[#9fb2c5]'
                }`}
              >
                <div className="font-mono text-[10px] font-bold text-[#18e6b8]">T{ct.tier}</div>
                <div className="mt-1 line-clamp-2 text-[10px] font-bold leading-snug">
                  {ct.rewardLabelJa}
                </div>
                <div className="mt-1 font-mono text-[9px] text-white/50 tabular-nums">
                  {done ? '✓ 達成' : `${ct.xpRequired} XP`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily & Weekly Missions Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[
          {
            heading: 'DAILY MISSIONS · デイリーミッション',
            accent: '#18e6b8',
            list: dailyMissions,
          },
          {
            heading: 'WEEKLY MISSIONS · ウィークリーミッション',
            accent: '#f5d16c',
            list: weeklyMissions,
          },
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
                  <div key={m.id} className="border border-white/10 bg-[#0a121b] p-3">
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
                        <span className="font-mono text-[10px] font-bold text-[#18e6b8]">完了</span>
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
