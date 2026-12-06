import React, { useEffect, useRef, useState } from 'react';
import { WEAPONS } from '../game/constants';
import {
  loadProgressionState,
  PracticePersonalBest,
  recordPracticeSessionBest,
} from '../game/progressionStore';
import type {
  BulletImpactStyle,
  HitEffectMode,
  PracticeBotMotion,
  PracticeConfig,
  PracticeDifficulty,
  PracticeDistance,
  PracticeStats,
  PracticeSubMode,
  WeaponId,
} from '../game/types';
import { AimTrajectoryCanvas } from './AimTrajectoryCanvas';

interface PracticeHudProps {
  stats: PracticeStats;
  config: PracticeConfig;
  currentWeapon: WeaponId;
  movementErrorDeg?: number;
  speedRatio?: number;
  counterStrafeState?: 'ok' | 'decel' | 'moving' | 'air';
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onUpdateConfig: (partial: Partial<PracticeConfig>) => void;
  onResetSession: () => void;
  onSelectWeapon: (wId: WeaponId) => void;
  onClearDecals: () => void;
  headLevelGuideLines?: boolean;
  groundGridOverlay?: boolean;
  hitFlashEnabled?: boolean;
  deathMarkerEnabled?: boolean;
  weaponTracersEnabled?: boolean;
  bulletImpactStyle?: BulletImpactStyle;
  bulletImpactScale?: number;
  bulletImpactDuration?: number;
  hitEffectMode?: HitEffectMode;
  onToggleHeadLevelGuideLines?: (enabled: boolean) => void;
  onToggleGroundGridOverlay?: (enabled: boolean) => void;
  onToggleHitFlash?: (enabled: boolean) => void;
  onToggleDeathMarker?: (enabled: boolean) => void;
  onToggleWeaponTracers?: (enabled: boolean) => void;
  onChangeBulletImpactStyle?: (style: BulletImpactStyle) => void;
  onChangeBulletImpactScale?: (scale: number) => void;
  onChangeBulletImpactDuration?: (duration: number) => void;
  onChangeHitEffectMode?: (mode: HitEffectMode) => void;
}

const SUBMODES: Array<{ id: PracticeSubMode; label: string; desc: string }> = [
  { id: 'aim', label: '静止ターゲット', desc: '固定位置のBOTに対する正確な初弾エイム練習' },
  { id: 'moving', label: '移動ターゲット', desc: '左右にストレイフ移動するBOTへの追いエイム・置きエイム' },
  { id: 'random', label: 'ランダム出現', desc: 'ランダム座標・移動で出現するターゲットへの即応練習' },
  { id: 'flick', label: 'フリック練習', desc: '1体ずつ高速に切り替わるターゲットへの瞬間フリック' },
  { id: 'tracking', label: 'トラッキング', desc: '高耐久・連続移動ターゲットへの持続トラッキング' },
  { id: 'headshot', label: 'ヘッドショット', desc: 'ヘッドショットのみダメージが通る精密HS練習' },
  { id: 'recoil', label: 'リコイル制御', desc: 'フルオート射撃時の反動制御と弾道グループ確認' },
  { id: 'timed', label: '制限時間テスト', desc: '制限時間内にどれだけ撃破・高スコアを出せるか計測' },
  { id: 'free', label: '自由練習', desc: '時間無制限・自由設定での総合ウォームアップ' },
];

const DIFFICULTIES: Array<{ id: PracticeDifficulty; label: string }> = [
  { id: 'easy', label: 'EASY' },
  { id: 'medium', label: 'MEDIUM' },
  { id: 'hard', label: 'HARD' },
  { id: 'radiant', label: 'RADIANT' },
];

const QUICK_WEAPONS: WeaponId[] = [
  'vandal',
  'phantom',
  'sheriff',
  'guardian',
  'operator',
  'outlaw',
  'marshal',
  'spectre',
  'stinger',
  'bulldog',
  'ares',
  'odin',
  'judge',
  'bucky',
  'ghost',
  'classic',
];

type PracticeZoneTab = 'shooting' | 'weapons' | 'ability_move' | 'replay';

export const PracticeHud: React.FC<PracticeHudProps> = ({
  stats,
  config,
  currentWeapon,
  movementErrorDeg = 0,
  counterStrafeState = 'ok',
  drawerOpen,
  onToggleDrawer,
  onUpdateConfig,
  onResetSession,
  onSelectWeapon,
  onClearDecals,
  headLevelGuideLines = false,
  groundGridOverlay = false,
  hitFlashEnabled = true,
  deathMarkerEnabled = true,
  weaponTracersEnabled = true,
  bulletImpactStyle = 'default',
  bulletImpactScale = 1.0,
  bulletImpactDuration = 12,
  hitEffectMode = 'blood',
  onToggleHeadLevelGuideLines,
  onToggleGroundGridOverlay,
  onToggleHitFlash,
  onToggleDeathMarker,
  onToggleWeaponTracers,
  onChangeBulletImpactStyle,
  onChangeBulletImpactScale,
  onChangeBulletImpactDuration,
  onChangeHitEffectMode,
}) => {
  const [showResults, setShowResults] = useState(false);
  const [zoneTab, setZoneTab] = useState<PracticeZoneTab>('shooting');
  const [personalBest, setPersonalBest] = useState<PracticePersonalBest>(
    () => loadProgressionState().practiceBest
  );
  const sessionRecordedRef = useRef(false);

  // Reset duplicate guard whenever a new session starts or resets
  useEffect(() => {
    if (stats.remainingSec === null || stats.remainingSec > 0) {
      sessionRecordedRef.current = false;
    }
  }, [stats.remainingSec, config.subMode]);

  // Automatically present Shooting Test Results when a timed session finishes
  useEffect(() => {
    if (
      !sessionRecordedRef.current &&
      config.durationSec > 0 &&
      stats.remainingSec !== null &&
      stats.remainingSec <= 0 &&
      stats.shotsFired > 0
    ) {
      sessionRecordedRef.current = true;
      const updated = recordPracticeSessionBest({
        subMode: config.subMode,
        kills: stats.kills,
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
    config.subMode,
    stats.remainingSec,
    stats.shotsFired,
    stats.kills,
    stats.score,
    stats.accuracyPct,
    stats.headshotPct,
    stats.avgReactionMs,
  ]);

  const handleOpenManualResults = () => {
    if (stats.shotsFired > 0) {
      const updated = recordPracticeSessionBest({
        subMode: config.subMode,
        kills: stats.kills,
        score: stats.score,
        accuracyPct: stats.accuracyPct,
        headshotPct: stats.headshotPct,
        avgReactionMs: stats.avgReactionMs,
      });
      setPersonalBest(updated);
    }
    setShowResults(true);
  };

  const handleStartShootingTest = () => {
    setShowResults(false);
    if (config.durationSec === 0) {
      onUpdateConfig({ durationSec: 60 });
    } else {
      onResetSession();
    }
  };

  const activeModeMeta = SUBMODES.find((m) => m.id === config.subMode) ?? SUBMODES[0];
  const weaponDisplayName = WEAPONS[stats.weaponUsed ?? currentWeapon]?.name ?? WEAPONS[currentWeapon].name;
  const currentDifficulty = config.difficulty ?? 'medium';
  const currentArmor = config.botArmor ?? 50;
  const infiniteAbilities = config.infiniteAbilities !== false;

  return (
    <>
      {/* Top-center AimPro compact single bar: Score / Time / Accuracy / HS% */}
      <div className="pointer-events-none fixed left-1/2 top-2.5 z-30 -translate-x-1/2">
        <div className="flex items-center gap-3.5 border border-white/14 bg-[#0b121c]/88 px-4 py-1.5 font-mono text-xs tabular-nums text-white shadow-xl">
          <div className="flex items-center gap-1.5 border-r border-white/15 pr-3">
            <span className="font-valorant text-xs font-bold tracking-wider text-[#18e6b8]">
              {activeModeMeta.label}
            </span>
            <span className="text-[10px] text-cyan-300/90">{currentDifficulty.toUpperCase()}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[10px] tracking-wider text-white/55">SCORE</span>
            <strong className="text-base font-bold text-amber-300">{stats.score}</strong>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-white/12 pl-3">
            <span className="text-[10px] tracking-wider text-white/55">TIME</span>
            <strong
              className={`text-base font-bold ${
                stats.remainingSec !== null && stats.remainingSec <= 10
                  ? 'text-[#ff4655]'
                  : 'text-white'
              }`}
            >
              {stats.remainingSec !== null
                ? `${stats.remainingSec.toFixed(1)}s`
                : `${stats.elapsedSec.toFixed(0)}s`}
            </strong>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-white/12 pl-3">
            <span className="text-[10px] tracking-wider text-white/55">ACC</span>
            <strong className="text-base font-bold text-[#18e6b8]">{stats.accuracyPct}%</strong>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-white/12 pl-3">
            <span className="text-[10px] tracking-wider text-white/55">HS</span>
            <strong className="text-base font-bold text-[#ff4655]">{stats.headshotPct}%</strong>
          </div>
          <div className="hidden items-baseline gap-2.5 border-l border-white/12 pl-3 text-[11px] sm:flex">
            <span>
              <span className="text-[10px] text-white/50">K </span>
              <strong>{stats.kills}</strong>
            </span>
            <span>
              <span className="text-[10px] text-white/50">RT </span>
              <strong>{stats.avgReactionMs !== null ? `${stats.avgReactionMs}ms` : '--'}</strong>
            </span>
            <strong
              style={{
                color: counterStrafeState === 'ok' ? '#5ad1a0' : '#ffb84d',
              }}
            >
              {counterStrafeState === 'ok'
                ? 'READY'
                : counterStrafeState === 'air'
                  ? 'AIR'
                  : counterStrafeState === 'decel'
                    ? 'STOP'
                    : 'MOVE'}{' '}
              {movementErrorDeg.toFixed(1)}°
            </strong>
            {stats.lastDamage > 0 && (
              <span className={stats.lastHitHeadshot ? 'font-bold text-[#ff4655]' : 'text-white/85'}>
                -{stats.lastDamage}
                {stats.lastHitHeadshot ? ' HS' : ''}
              </span>
            )}
          </div>
        </div>
        <div className="mt-1 text-center text-[10px] tracking-wider text-white/65 val-text-shadow">
          {weaponDisplayName} · [F2] コントロール({drawerOpen ? '表示中' : '非表示'}) · [B] 武器変更 · [R] リロード · [ESC] メニュー
        </div>
      </div>

      {/* Shooting Test Results Summary Modal (Section 4 + Phase 6 Aim Trajectory Replay) */}
      {showResults && (
        <div
          className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.90)' }}
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-white/20 bg-[#0f1924] p-6 text-[#ece8e1] shadow-2xl rp-screen-enter">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#18e6b8]">
                  SHOOTING TEST REPORT · {activeModeMeta.label} ({currentDifficulty.toUpperCase()})
                </div>
                <h3 className="font-valorant text-3xl font-bold tracking-wider text-white">
                  射撃練習・テスト結果
                </h3>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] text-[#9fb2c5]">SCORE</div>
                <div className="font-valorant text-4xl font-bold leading-none text-amber-300">
                  {stats.score}
                </div>
              </div>
            </div>

            {/* Primary 11 required metrics grid */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 font-mono tabular-nums sm:grid-cols-4">
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">命中率 (ACCURACY)</div>
                <div className="mt-1 text-2xl font-black text-[#18e6b8]">{stats.accuracyPct}%</div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">ヘッドショット率 (HS%)</div>
                <div className="mt-1 text-2xl font-black text-[#ff4655]">{stats.headshotPct}%</div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">撃破数 (KILLS)</div>
                <div className="mt-1 text-2xl font-black text-white">{stats.kills}</div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">発射数 / 命中数</div>
                <div className="mt-1 text-xl font-black text-white">
                  {stats.shotsFired} <span className="text-xs text-white/45">/</span>{' '}
                  <span className="text-[#18e6b8]">{stats.shotsHit}</span>
                </div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">平均反応時間</div>
                <div className="mt-1 text-xl font-black text-white">
                  {stats.avgReactionMs !== null ? `${stats.avgReactionMs} ms` : '未計測'}
                </div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">最速反応時間</div>
                <div className="mt-1 text-xl font-black text-cyan-300">
                  {stats.fastestReactionMs !== null ? `${stats.fastestReactionMs} ms` : '未計測'}
                </div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">練習時間</div>
                <div className="mt-1 text-xl font-black text-white">
                  {stats.elapsedSec.toFixed(1)} 秒
                </div>
              </div>
              <div className="border border-white/10 bg-[#09111a] p-3">
                <div className="text-[10px] text-[#9fb2c5]">使用武器</div>
                <div className="mt-1 truncate text-lg font-black text-amber-200">
                  {weaponDisplayName}
                </div>
              </div>
            </div>

            {/* Mode Best & All-Time Personal Best */}
            <div className="mt-4 border border-white/10 bg-[#0a121b] p-3 font-mono text-xs tabular-nums">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-bold tracking-[0.2em] text-amber-300">
                  過去最高記録 (PERSONAL BEST · 累計 {personalBest.totalSessions} セッション)
                </span>
                {(stats.bestForMode || personalBest.byMode?.[config.subMode]) && (() => {
                  const modeBest = stats.bestForMode ?? personalBest.byMode?.[config.subMode];
                  return modeBest ? (
                    <span className="text-[10px] text-[#18e6b8]">
                      モード最高スコア: {modeBest.bestScore} ({modeBest.bestKills} KILLS)
                    </span>
                  ) : null;
                })()}
              </div>
              <div className="grid grid-cols-2 gap-2 text-white/85 sm:grid-cols-4">
                <div>最高スコア: <strong className="text-amber-300">{personalBest.bestScore}</strong></div>
                <div>最高命中率: <strong className="text-[#18e6b8]">{personalBest.bestAccuracyPct}%</strong></div>
                <div>最高HS率: <strong className="text-[#ff4655]">{personalBest.bestHeadshotPct}%</strong></div>
                <div>
                  最速反応記録:{' '}
                  <strong className="text-cyan-300">
                    {personalBest.bestReactionMs !== null ? `${personalBest.bestReactionMs}ms` : '--'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Phase 6: 2D Aim Trajectory Summary & Flick Replay */}
            <div className="mt-4">
              <AimTrajectoryCanvas summary={stats.trajectorySummary} />
            </div>

            <div className="mt-5 flex items-center justify-between">
              <div className="text-[11px] text-white/50">
                ※反応時間はターゲット出現から有効命中までの実測値、軌道は直近12キルの相対Yaw/Pitch軌跡です。
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowResults(false)}
                  className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/10"
                >
                  練習を続ける
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowResults(false);
                    onResetSession();
                  }}
                  className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
                >
                  リセットして再挑戦
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Live Practice Range Control Panel */}
      {drawerOpen && (
        <div className="pointer-events-auto fixed left-4 top-[256px] z-50 w-[360px] max-h-[calc(100vh-27rem)] overflow-y-auto border border-white/15 bg-[#0b131f]/95 p-4 text-white shadow-2xl">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="text-[10px] font-bold tracking-[0.22em] text-[#ff4655]">
                PRACTICE RANGE CONTROL
              </div>
              <div className="text-sm font-black">射撃練習場・射撃テスト設定</div>
            </div>
            <button
              type="button"
              onClick={onToggleDrawer}
              className="cursor-pointer border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10"
            >
              閉じる [F2]
            </button>
          </div>

          {/* Zone / Area Navigation Tabs (Section 2 + Phase 6 Trajectory Replay) */}
          <div className="mb-3 grid grid-cols-4 gap-1 border-b border-white/10 pb-2.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setZoneTab('shooting')}
              className={`cursor-pointer border py-1.5 ${
                zoneTab === 'shooting'
                  ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-white'
                  : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
              }`}
            >
              BOT・テスト
            </button>
            <button
              type="button"
              onClick={() => setZoneTab('replay')}
              className={`cursor-pointer border py-1.5 ${
                zoneTab === 'replay'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
              }`}
            >
              軌道リプレイ
            </button>
            <button
              type="button"
              onClick={() => setZoneTab('weapons')}
              className={`cursor-pointer border py-1.5 ${
                zoneTab === 'weapons'
                  ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-white'
                  : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
              }`}
            >
              武器選択
            </button>
            <button
              type="button"
              onClick={() => setZoneTab('ability_move')}
              className={`cursor-pointer border py-1.5 ${
                zoneTab === 'ability_move'
                  ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-white'
                  : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
              }`}
            >
              移動・スキル
            </button>
          </div>

          {zoneTab === 'replay' && (
            <div className="space-y-2.5 text-xs">
              <AimTrajectoryCanvas summary={stats.trajectorySummary} compact />
              <div className="border border-white/10 bg-black/30 p-2 text-[10px] leading-relaxed text-white/65">
                直近ターゲット撃破までの視点移動（Yaw/Pitch）を記録・再生します。
                <span className="text-[#ff8b95]">赤＝オーバーフリック</span>、
                <span className="text-amber-300">黄＝ショートフリック</span>、
                <span className="text-[#18e6b8]">緑＝適正フリック</span>として自動判定されます。
              </div>
              <button
                type="button"
                onClick={handleOpenManualResults}
                className="w-full cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 py-1.5 text-[11px] font-bold text-[#18e6b8] hover:bg-[#18e6b8]/25"
              >
                拡大リザルト＆軌道レポートを開く
              </button>
            </div>
          )}

          {zoneTab === 'shooting' && (
            <div className="space-y-3 text-xs">
              {/* 9 Training Modes */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-white/55">
                    射撃テスト・練習モード (9種)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SUBMODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateConfig({ subMode: m.id })}
                      className={`cursor-pointer border px-1.5 py-1.5 text-[10px] font-bold tracking-tight ${
                        config.subMode === m.id
                          ? 'border-[#ff4655] bg-[#ff4655]/25 text-white'
                          : 'border-white/10 bg-black/30 text-white/65 hover:bg-white/10'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="mt-1 text-[10px] text-white/55">{activeModeMeta.desc}</div>
              </div>

              {/* Difficulty Selection */}
              <div>
                <div className="mb-1 text-[10px] font-bold text-white/55">難易度選択 (DIFFICULTY)</div>
                <div className="grid grid-cols-4 gap-1">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onUpdateConfig({ difficulty: d.id })}
                      className={`cursor-pointer border py-1 text-[10px] font-bold ${
                        currentDifficulty === d.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bot Behavior (5 practical modes + Random Crouch) */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-white/55">BOT移動・実戦挙動 (BEHAVIOR)</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'static', label: '静止' },
                      { id: 'strafe', label: '左右ストレイフ' },
                      { id: 'random', label: 'ランダム移動' },
                      { id: 'strafe_shoot', label: 'Strafe Shooting' },
                      { id: 'corner_peek', label: 'Corner Peek' },
                    ] as Array<{ id: PracticeBotMotion; label: string }>
                  ).map((mot) => (
                    <button
                      key={mot.id}
                      type="button"
                      onClick={() => onUpdateConfig({ botMotion: mot.id })}
                      className={`cursor-pointer border px-1 py-1 text-[10px] font-bold ${
                        config.botMotion === mot.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                      }`}
                    >
                      {mot.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ randomCrouch: !config.randomCrouch })}
                    className={`cursor-pointer border px-1 py-1 text-[10px] font-bold ${
                      config.randomCrouch
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                    }`}
                  >
                    Random Crouch: {config.randomCrouch ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Distance & Bot Armor */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-1 text-[10px] font-bold text-white/55">ターゲット距離</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['close', 'medium', 'far'] as PracticeDistance[]).map((dist) => (
                      <button
                        key={dist}
                        type="button"
                        onClick={() => onUpdateConfig({ targetDistance: dist })}
                        className={`cursor-pointer border py-1 text-[10px] font-bold ${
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
                <div>
                  <div className="mb-1 text-[10px] font-bold text-white/55">BOTアーマー</div>
                  <div className="grid grid-cols-3 gap-1">
                    {([0, 25, 50] as const).map((armor) => (
                      <button
                        key={armor}
                        type="button"
                        onClick={() => onUpdateConfig({ botArmor: armor })}
                        className={`cursor-pointer border py-1 text-[10px] font-bold ${
                          currentArmor === armor
                            ? 'border-cyan-400 bg-cyan-500/20 text-white'
                            : 'border-white/10 bg-black/30 text-white/60'
                        }`}
                      >
                        +{armor}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sliders */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[10px] text-white/65">
                    <span>BOTスポーン数</span>
                    <span className="font-mono text-cyan-300">{config.botCount}体</span>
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
                    <span>BOTベースHP</span>
                    <span className="font-mono text-cyan-300">
                      {config.botHp} (計{config.botHp + currentArmor})
                    </span>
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
                    <span className="font-mono text-cyan-300">{config.botSpeed.toFixed(1)} m/s</span>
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
                    <span>練習時間</span>
                    <span className="font-mono text-cyan-300">
                      {config.durationSec === 0 ? '無制限' : `${config.durationSec}秒`}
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
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ infiniteAmmo: !config.infiniteAmmo })}
                  className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                    config.infiniteAmmo
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-black/30 text-white/55'
                  }`}
                >
                  無限弾薬: {config.infiniteAmmo ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ infiniteAbilities: !infiniteAbilities })}
                  className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                    infiniteAbilities
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-black/30 text-white/55'
                  }`}
                >
                  無限アビリティ: {infiniteAbilities ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ headshotOnly: !config.headshotOnly })}
                  className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                    config.headshotOnly
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-black/30 text-white/55'
                  }`}
                >
                  HS限定判定: {config.headshotOnly ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ godMode: !config.godMode })}
                  className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                    config.godMode
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-black/30 text-white/55'
                  }`}
                >
                  プレイヤー無敵: {config.godMode ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ noRecoil: !config.noRecoil })}
                  className={`col-span-2 cursor-pointer border py-1.5 text-[10px] font-bold ${
                    config.noRecoil
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                  }`}
                >
                  No Recoil (反動なし・点射/フリック練習): {config.noRecoil ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* AimPro 3D Visual Guide & Feedback Toggles */}
              {(onToggleHeadLevelGuideLines ||
                onToggleGroundGridOverlay ||
                onToggleHitFlash ||
                onToggleDeathMarker) && (
                <div>
                  <div className="mb-1 text-[10px] font-bold tracking-wider text-cyan-300/90">
                    視認性・エイムガイド・被弾演出
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {onToggleHeadLevelGuideLines && (
                      <button
                        type="button"
                        onClick={() => onToggleHeadLevelGuideLines(!headLevelGuideLines)}
                        className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                          headLevelGuideLines
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-black/30 text-white/55 hover:bg-white/10'
                        }`}
                      >
                        壁ヘッドライン(シアン): {headLevelGuideLines ? 'ON' : 'OFF'}
                      </button>
                    )}
                    {onToggleGroundGridOverlay && (
                      <button
                        type="button"
                        onClick={() => onToggleGroundGridOverlay(!groundGridOverlay)}
                        className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                          groundGridOverlay
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-black/30 text-white/55 hover:bg-white/10'
                        }`}
                      >
                        地面グリッド: {groundGridOverlay ? 'ON' : 'OFF'}
                      </button>
                    )}
                    {onToggleHitFlash && (
                      <button
                        type="button"
                        onClick={() => onToggleHitFlash(!hitFlashEnabled)}
                        className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                          hitFlashEnabled
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-black/30 text-white/55 hover:bg-white/10'
                        }`}
                      >
                        被弾ヒットフラッシュ: {hitFlashEnabled ? 'ON' : 'OFF'}
                      </button>
                    )}
                    {onToggleDeathMarker && (
                      <button
                        type="button"
                        onClick={() => onToggleDeathMarker(!deathMarkerEnabled)}
                        className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                          deathMarkerEnabled
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-black/30 text-white/55 hover:bg-white/10'
                        }`}
                      >
                        撃破ドッグタグ柱: {deathMarkerEnabled ? 'ON' : 'OFF'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Phase 5: Bullet Impact, Weapon Tracers & Hit Effect Controls */}
              {(onToggleWeaponTracers ||
                onChangeBulletImpactStyle ||
                onChangeBulletImpactScale ||
                onChangeBulletImpactDuration ||
                onChangeHitEffectMode) && (
                <div className="space-y-2 border-t border-white/10 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-wider text-amber-300/90">
                      弾道トレーサー・着弾痕・ヒット演出
                    </span>
                    <button
                      type="button"
                      onClick={onClearDecals}
                      className="cursor-pointer border border-white/15 bg-black/35 px-1.5 py-0.5 text-[9px] font-bold text-white/70 hover:bg-white/15 hover:text-white"
                    >
                      着弾痕クリア
                    </button>
                  </div>

                  {onChangeBulletImpactStyle && (
                    <div>
                      <div className="mb-1 text-[10px] font-bold text-white/55">
                        着弾痕スタイル (BULLET IMPACT)
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'off', label: 'オフ' },
                            { id: 'default', label: '標準' },
                            { id: 'vibrant', label: '高視認カラー' },
                          ] as Array<{ id: BulletImpactStyle; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeBulletImpactStyle(opt.id)}
                            className={`cursor-pointer border py-1 text-[10px] font-bold ${
                              bulletImpactStyle === opt.id
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(onChangeBulletImpactScale || onChangeBulletImpactDuration) && (
                    <div
                      className={`grid grid-cols-2 gap-2.5 ${
                        bulletImpactStyle === 'off' ? 'opacity-45' : ''
                      }`}
                    >
                      {onChangeBulletImpactScale && (
                        <div>
                          <div className="flex justify-between text-[10px] text-white/65">
                            <span>着弾痕サイズ</span>
                            <span className="font-mono text-amber-300">
                              {bulletImpactScale.toFixed(1)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.1}
                            value={bulletImpactScale}
                            onChange={(e) => onChangeBulletImpactScale(Number(e.target.value))}
                            className="w-full accent-[#ff4655]"
                          />
                        </div>
                      )}
                      {onChangeBulletImpactDuration && (
                        <div>
                          <div className="flex justify-between text-[10px] text-white/65">
                            <span>表示時間</span>
                            <span className="font-mono text-amber-300">
                              {Math.round(bulletImpactDuration)}秒
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={30}
                            step={1}
                            value={Math.round(bulletImpactDuration)}
                            onChange={(e) =>
                              onChangeBulletImpactDuration(Number(e.target.value))
                            }
                            className="w-full accent-[#ff4655]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-1.5">
                    {onToggleWeaponTracers && (
                      <button
                        type="button"
                        onClick={() => onToggleWeaponTracers(!weaponTracersEnabled)}
                        className={`cursor-pointer border py-1.5 text-[10px] font-bold ${
                          weaponTracersEnabled
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/10 bg-black/30 text-white/55 hover:bg-white/10'
                        }`}
                      >
                        弾道トレーサー (TRACERS): {weaponTracersEnabled ? 'ON' : 'OFF'}
                      </button>
                    )}

                    {onChangeHitEffectMode && (
                      <div>
                        <div className="mb-1 text-[10px] font-bold text-white/55">
                          ヒット演出 (HIT EFFECT)
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'blood', label: 'Blood' },
                              { id: 'no_blood', label: '火花 (No Blood)' },
                              { id: 'off', label: 'OFF' },
                            ] as Array<{ id: HitEffectMode; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onChangeHitEffectMode(opt.id)}
                              className={`cursor-pointer border py-1 text-[10px] font-bold ${
                                hitEffectMode === opt.id
                                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                  : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/10'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {zoneTab === 'weapons' && (
            <div className="space-y-3 text-xs">
              <div className="border border-white/10 bg-black/30 p-2.5 text-[11px] text-white/75">
                現在の装備武器: <strong className="text-[#18e6b8]">{WEAPONS[currentWeapon].name}</strong>
                <div className="mt-1 text-[10px] text-white/50">
                  下のリストから即時装備変更、または [B] キーでフル購入メニューを開けます。
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_WEAPONS.map((wId) => (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => onSelectWeapon(wId)}
                    className={`cursor-pointer truncate border px-2 py-1.5 text-[10px] font-bold ${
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
          )}

          {zoneTab === 'ability_move' && (
            <div className="space-y-2.5 text-xs">
              <div className="border border-white/10 bg-black/30 p-2.5">
                <div className="text-[10px] font-bold text-[#18e6b8]">アビリティ練習エリア</div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/75">
                  [C] / [Q] / [E] / [X] キーでエージェント固有のスモーク・フラッシュ・索敵・ブリンク・アルティメットを実戦と同じ挙動で練習できます。
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] text-white/70">クールダウンなし（無限アビリティ）</span>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ infiniteAbilities: !infiniteAbilities })}
                    className={`cursor-pointer border px-3 py-1 text-[10px] font-bold ${
                      infiniteAbilities
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-black/40 text-white/55'
                    }`}
                  >
                    {infiniteAbilities ? '有効 (ON)' : '通常消費 (OFF)'}
                  </button>
                </div>
              </div>

              <div className="border border-white/10 bg-black/30 p-2.5">
                <div className="text-[10px] font-bold text-cyan-300">移動練習・ストッピング練習</div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/75">
                  ・[WASD] 移動 / [Shift] 静音ウォーク / [Ctrl] しゃがみ / [Space] ジャンプ
                  <br />
                  ・移動状態から逆キー入力または静止で移動誤差0（初弾完全精度）になるタイミングをクロスヘア開度とF3テレメトリで確認できます。
                </p>
              </div>
            </div>
          )}

          {/* Bottom Control Buttons: Shooting Test Start / Result View / Reset / Clear Decals */}
          <div className="mt-3.5 space-y-1.5 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={handleStartShootingTest}
              className="w-full cursor-pointer bg-[#18e6b8] py-2 text-xs font-black tracking-wider text-[#08121a] hover:bg-[#33f2c6]"
            >
              射撃テスト開始 ({config.durationSec > 0 ? `${config.durationSec}秒計測` : '60秒計測開始'})
            </button>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleOpenManualResults}
                className="cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 py-1.5 text-[11px] font-black tracking-wider text-[#18e6b8] hover:bg-[#18e6b8]/25"
              >
                結果表示
              </button>
              <button
                type="button"
                onClick={onResetSession}
                className="cursor-pointer bg-[#ff4655] py-1.5 text-[11px] font-black tracking-wider text-white hover:bg-[#ff5d6b]"
              >
                リセット
              </button>
              <button
                type="button"
                onClick={onClearDecals}
                className="cursor-pointer border border-white/15 bg-white/5 py-1.5 text-[11px] font-bold text-white/80 hover:bg-white/10"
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
