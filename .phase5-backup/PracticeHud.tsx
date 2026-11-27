import React, { useEffect, useState } from 'react';
import { WEAPONS } from '../game/constants';
import {
  loadProgressionState,
  PracticePersonalBest,
  recordPracticeSessionBest,
} from '../game/progressionStore';
import type {
  PracticeBotMotion,
  PracticeConfig,
  PracticeDistance,
  PracticeStats,
  PracticeSubMode,
  WeaponId,
} from '../game/types';

interface PracticeHudProps {
  stats: PracticeStats;
  config: PracticeConfig;
  currentWeapon: WeaponId;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onUpdateConfig: (partial: Partial<PracticeConfig>) => void;
  onResetSession: () => void;
  onSelectWeapon: (wId: WeaponId) => void;
  onClearDecals: () => void;
}

const SUBMODES: Array<{ id: PracticeSubMode; label: string }> = [
  { id: 'aim', label: 'AIM' },
  { id: 'tracking', label: 'TRACKING' },
  { id: 'flick', label: 'FLICK' },
  { id: 'recoil', label: 'RECOIL' },
  { id: 'headshot', label: 'HEADSHOT' },
];

const QUICK_WEAPONS: WeaponId[] = [
  'vandal',
  'phantom',
  'sheriff',
  'guardian',
  'operator',
  'spectre',
  'ghost',
  'classic',
];

export const PracticeHud: React.FC<PracticeHudProps> = ({
  stats,
  config,
  currentWeapon,
  drawerOpen,
  onToggleDrawer,
  onUpdateConfig,
  onResetSession,
  onSelectWeapon,
  onClearDecals,
}) => {
  const [showResults, setShowResults] = useState(false);
  const [personalBest, setPersonalBest] = useState<PracticePersonalBest>(
    () => loadProgressionState().practiceBest
  );

  // Automatically present Shooting Test Results when a timed session finishes
  useEffect(() => {
    if (
      config.durationSec > 0 &&
      stats.remainingSec !== null &&
      stats.remainingSec <= 0 &&
      stats.shotsFired > 0
    ) {
      const updated = recordPracticeSessionBest({
        score: stats.score,
        accuracyPct: stats.accuracyPct,
        headshotPct: stats.headshotPct,
        avgReactionMs: stats.avgReactionMs,
      });
      setPersonalBest(updated);
      setShowResults(true);
    }
  }, [
    config.durationSec,
    stats.remainingSec,
    stats.shotsFired,
    stats.score,
    stats.accuracyPct,
    stats.headshotPct,
    stats.avgReactionMs,
  ]);

  const handleOpenManualResults = () => {
    if (stats.shotsFired > 0) {
      const updated = recordPracticeSessionBest({
        score: stats.score,
        accuracyPct: stats.accuracyPct,
        headshotPct: stats.headshotPct,
        avgReactionMs: stats.avgReactionMs,
      });
      setPersonalBest(updated);
    }
    setShowResults(true);
  };

  return (
    <>
      {/* Top-center compact live stats bar (non-blocking) */}
      <div className="pointer-events-none fixed left-1/2 top-16 z-30 -translate-x-1/2">
        <div className="flex items-center gap-4 border border-white/15 bg-[#0b121c]/88 px-4 py-2 font-mono text-xs tabular-nums text-white backdrop-blur-sm">
          <div>
            <span className="text-[10px] text-white/50">MODE </span>
            <strong className="text-[#18e6b8]">{config.subMode.toUpperCase()}</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">SCORE </span>
            <strong className="text-amber-300">{stats.score}</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">KILLS </span>
            <strong>{stats.kills}</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">ACC </span>
            <strong>{stats.accuracyPct}%</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">HS </span>
            <strong className="text-[#ff4655]">{stats.headshotPct}%</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">REACT </span>
            <strong>{stats.avgReactionMs !== null ? `${stats.avgReactionMs}ms` : '--'}</strong>
          </div>
          <div>
            <span className="text-[10px] text-white/50">TIME </span>
            <strong>
              {stats.remainingSec !== null ? `${stats.remainingSec}s` : `${stats.elapsedSec.toFixed(0)}s`}
            </strong>
          </div>
          {stats.lastDamage > 0 && (
            <div className="border-l border-white/15 pl-3">
              <span className={stats.lastHitHeadshot ? 'font-bold text-[#ff4655]' : 'text-white/80'}>
                -{stats.lastDamage}
                {stats.lastHitHeadshot ? ' HS' : ''}
              </span>
            </div>
          )}
        </div>
        <div className="mt-1 text-center text-[10px] tracking-widest text-white/60">
          [F2] 練習設定パネル / [B] 全武器ショップ / [ESC] メニュー
        </div>
      </div>

      {/* Shooting Test Results Summary Modal */}
      {showResults && (
        <div
          className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.78)', backdropFilter: 'blur(6px)' }}
        >
          <div className="w-full max-w-lg border border-white/20 bg-[#0f1924] p-6 text-[#ece8e1] shadow-2xl rp-screen-enter">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#18e6b8]">
                  SHOOTING TEST COMPLETE · {config.subMode.toUpperCase()}
                </div>
                <h3 className="font-valorant text-3xl font-bold tracking-wider text-white">
                  射撃テスト結果サマリー
                </h3>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] text-[#9fb2c5]">FINAL SCORE</div>
                <div className="font-valorant text-4xl font-bold leading-none text-amber-300">
                  {stats.score}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 font-mono tabular-nums sm:grid-cols-4">
              <div className="bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">KILLS</div>
                <div className="mt-1 text-2xl font-black text-white">{stats.kills}</div>
              </div>
              <div className="bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">ACCURACY</div>
                <div className="mt-1 text-2xl font-black text-[#18e6b8]">{stats.accuracyPct}%</div>
              </div>
              <div className="bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">HEADSHOT</div>
                <div className="mt-1 text-2xl font-black text-[#ff4655]">{stats.headshotPct}%</div>
              </div>
              <div className="bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">AVG REACT</div>
                <div className="mt-1 text-2xl font-black text-white">
                  {stats.avgReactionMs !== null ? `${stats.avgReactionMs}ms` : '--'}
                </div>
              </div>
            </div>

            <div className="mt-4 border border-white/10 bg-[#0a121b] p-3 font-mono text-xs tabular-nums">
              <div className="mb-1.5 text-[10px] font-bold tracking-[0.2em] text-amber-300">
                PERSONAL BEST (ローカル自己ベスト · 累計 {personalBest.totalSessions} 回)
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-white/80">
                <span>BEST SCORE: {personalBest.bestScore}</span>
                <span>BEST ACC: {personalBest.bestAccuracyPct}%</span>
                <span>BEST HS: {personalBest.bestHeadshotPct}%</span>
                <span>
                  FASTEST REACT:{' '}
                  {personalBest.bestReactionMs !== null ? `${personalBest.bestReactionMs}ms` : '--'}
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowResults(false)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/10"
              >
                続ける
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResults(false);
                  onResetSession();
                }}
                className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
              >
                もう一度挑戦
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Live Settings Drawer */}
      {drawerOpen && (
        <div className="fixed left-4 top-20 z-50 w-[330px] border border-white/15 bg-[#0b131f]/95 p-4 text-white shadow-2xl backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="text-[10px] font-bold tracking-[0.22em] text-[#ff4655]">
                PRACTICE RANGE
              </div>
              <div className="text-sm font-black">射撃練習コントロール</div>
            </div>
            <button
              type="button"
              onClick={onToggleDrawer}
              className="border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10"
            >
              閉じる [F2]
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {/* Sub-mode */}
            <div>
              <div className="mb-1 text-[10px] font-bold tracking-wider text-white/55">
                トレーニングモード
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SUBMODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateConfig({ subMode: m.id })}
                    className={`border py-1.5 text-[10px] font-bold tracking-wider ${
                      config.subMode === m.id
                        ? 'border-[#ff4655] bg-[#ff4655]/25 text-white'
                        : 'border-white/10 bg-black/30 text-white/65 hover:bg-white/10'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Motion & Distance */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1 text-[10px] font-bold text-white/55">ターゲット挙動</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['static', 'strafe', 'random'] as PracticeBotMotion[]).map((mot) => (
                    <button
                      key={mot}
                      type="button"
                      onClick={() => onUpdateConfig({ botMotion: mot })}
                      className={`border py-1 text-[10px] font-bold uppercase ${
                        config.botMotion === mot
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-black/30 text-white/60'
                      }`}
                    >
                      {mot === 'static' ? '静止' : mot === 'strafe' ? '左右' : 'ランダム'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold text-white/55">距離</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['close', 'medium', 'far'] as PracticeDistance[]).map((dist) => (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => onUpdateConfig({ targetDistance: dist })}
                      className={`border py-1 text-[10px] font-bold ${
                        config.targetDistance === dist
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-black/30 text-white/60'
                      }`}
                    >
                      {dist === 'close' ? '近' : dist === 'medium' ? '中' : '遠'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[10px] text-white/65">
                  <span>BOT数</span>
                  <span className="font-mono text-cyan-300">{config.botCount}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  value={config.botCount}
                  onChange={(e) => onUpdateConfig({ botCount: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-white/65">
                  <span>BOT HP</span>
                  <span className="font-mono text-cyan-300">{config.botHp}</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={500}
                  step={25}
                  value={config.botHp}
                  onChange={(e) => onUpdateConfig({ botHp: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-white/65">
                  <span>移動速度</span>
                  <span className="font-mono text-cyan-300">{config.botSpeed.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6.5}
                  step={0.5}
                  value={config.botSpeed}
                  onChange={(e) => onUpdateConfig({ botSpeed: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-white/65">
                  <span>タイマー</span>
                  <span className="font-mono text-cyan-300">
                    {config.durationSec === 0 ? '無制限' : `${config.durationSec}s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={15}
                  value={config.durationSec}
                  onChange={(e) => onUpdateConfig({ durationSec: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { key: 'infiniteAmmo', label: '無限弾薬' },
                { key: 'godMode', label: '無敵' },
                { key: 'headshotOnly', label: 'HS限定' },
              ].map((item) => {
                const k = item.key as 'infiniteAmmo' | 'godMode' | 'headshotOnly';
                const on = config[k];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onUpdateConfig({ [k]: !on })}
                    className={`border py-1.5 text-[10px] font-bold ${
                      on
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-black/30 text-white/55'
                    }`}
                  >
                    {item.label}: {on ? 'ON' : 'OFF'}
                  </button>
                );
              })}
            </div>

            {/* Quick Weapon Picker */}
            <div>
              <div className="mb-1 text-[10px] font-bold tracking-wider text-white/55">
                クイック武器切替
              </div>
              <div className="grid grid-cols-4 gap-1">
                {QUICK_WEAPONS.map((wId) => (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => onSelectWeapon(wId)}
                    className={`truncate border px-1.5 py-1 text-[10px] font-bold ${
                      currentWeapon === wId
                        ? 'border-[#ff4655] bg-[#ff4655]/25 text-white'
                        : 'border-white/10 bg-black/30 text-white/65 hover:bg-white/10'
                    }`}
                  >
                    {WEAPONS[wId].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button
                type="button"
                onClick={handleOpenManualResults}
                className="cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 py-2 text-[11px] font-black tracking-wider text-[#18e6b8] hover:bg-[#18e6b8]/25"
              >
                結果サマリー
              </button>
              <button
                type="button"
                onClick={onResetSession}
                className="cursor-pointer bg-[#ff4655] py-2 text-[11px] font-black tracking-wider text-white hover:bg-[#ff5d6b]"
              >
                リセット
              </button>
              <button
                type="button"
                onClick={onClearDecals}
                className="cursor-pointer border border-white/15 bg-white/5 py-2 text-[11px] font-bold text-white/80 hover:bg-white/10"
              >
                弾痕クリア
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
