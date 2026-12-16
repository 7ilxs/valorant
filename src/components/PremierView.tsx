import React, { useState } from 'react';
import {
  getRankInfoFromRr,
  loadProgressionState,
  ProgressionState,
  updatePremierTeam,
} from '../game/progressionStore';
import { audioEngine } from '../game/audio';

interface PremierViewProps {
  subTab?: 'hub' | 'rewards' | 'crest';
  onChangeSubTab?: (tab: 'hub' | 'rewards' | 'crest') => void;
  onPlayCompetitive: () => void;
  onProgressionChanged?: (st: ProgressionState) => void;
}

const PREMIER_SCHEDULE = [
  { week: 'WEEK 1', date: '1月15日 - 1月19日', map: 'ASCENT (アセント)', status: '受付中' },
  { week: 'WEEK 2', date: '1月22日 - 1月26日', map: 'BIND (バインド)', status: '予定' },
  { week: 'WEEK 3', date: '1月29日 - 2月02日', map: 'HAVEN (ヘイヴン)', status: '予定' },
  { week: 'WEEK 4', date: '2月05日 - 2月09日', map: 'SPLIT (スプリット)', status: '予定' },
  { week: 'WEEK 5', date: '2月12日 - 2月16日', map: 'LOTUS (ロータス)', status: '予定' },
  { week: 'WEEK 6', date: '2月19日 - 2月23日', map: 'SUNSET (サンセット)', status: '予定' },
  { week: 'PLAYOFF', date: '3月02日', map: 'トーナメント決勝 (BO3)', status: '要Premierスコア 600' },
];

const ZONES = [
  { id: 'TOKYO // APAC', label: '東京 (TOKYO)', ping: '12 ms', hours: '木・土・日 20:00 JST' },
  { id: 'SEOUL // KR', label: 'ソウル (SEOUL)', ping: '28 ms', hours: '木・土・日 20:00 KST' },
  { id: 'SINGAPORE // SEA', label: 'シンガポール (SG)', ping: '54 ms', hours: '木・土・日 21:00 SGT' },
  { id: 'SYDNEY // OCE', label: 'シドニー (SYDNEY)', ping: '88 ms', hours: '木・土・日 19:00 AEST' },
  { id: 'NA WEST // US', label: '北米西部 (OREGON)', ping: '98 ms', hours: '木・土・日 19:00 PST' },
];

const CREST_ICONS: Array<{ id: 'chevron' | 'blade' | 'crown' | 'phoenix'; label: string }> = [
  { id: 'chevron', label: 'VANGUARD' },
  { id: 'blade', label: 'BLADE' },
  { id: 'crown', label: 'CROWN' },
  { id: 'phoenix', label: 'FLARE' },
];

const CREST_COLORS = ['#c89b54', '#18e6b8', '#ff4655', '#38bdf8', '#a855f7', '#ece8e1'];

export const PremierCrestMark: React.FC<{
  icon: 'chevron' | 'blade' | 'crown' | 'phoenix';
  primary: string;
  secondary?: string;
  sizeClass?: string;
}> = ({ icon, primary, secondary = '#16202a', sizeClass = 'h-12 w-12' }) => (
  <svg viewBox="0 0 64 64" className={sizeClass} aria-hidden="true">
    <polygon points="32,4 58,18 52,48 32,60 12,48 6,18" fill={secondary} stroke={primary} strokeWidth="2.5" />
    {icon === 'chevron' && (
      <g fill={primary}>
        <polygon points="32,14 48,26 44,30 32,20 20,30 16,26" />
        <polygon points="32,25 46,36 42,40 32,32 22,40 18,36" />
        <polygon points="32,36 42,45 32,52 22,45" />
      </g>
    )}
    {icon === 'blade' && (
      <g fill={primary}>
        <polygon points="32,12 38,40 32,50 26,40" />
        <polygon points="18,34 46,34 42,38 22,38" />
      </g>
    )}
    {icon === 'crown' && (
      <polygon points="16,44 18,22 27,32 32,18 37,32 46,22 48,44" fill={primary} />
    )}
    {icon === 'phoenix' && (
      <g fill={primary}>
        <polygon points="32,12 46,34 36,34 32,48 28,34 18,34" />
        <polygon points="12,24 26,30 22,36" />
        <polygon points="52,24 38,30 42,36" />
      </g>
    )}
  </svg>
);

export const PremierView: React.FC<PremierViewProps> = ({
  subTab: externalSubTab,
  onChangeSubTab,
  onPlayCompetitive,
  onProgressionChanged,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<'hub' | 'rewards' | 'crest'>('hub');
  const subTab = externalSubTab ?? internalSubTab;
  const setSubTab = (t: 'hub' | 'rewards' | 'crest') => {
    audioEngine.playUiClick(true);
    setInternalSubTab(t);
    onChangeSubTab?.(t);
  };

  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);

  const team = prog.premierTeam || {
    enrolled: false,
    name: '',
    tag: '',
    zone: 'TOKYO // APAC',
    crestPrimary: '#c89b54',
    crestSecondary: '#16202a',
    crestIcon: 'chevron' as const,
    division: 'OPEN 1',
    premierScore: 0,
  };

  const [draftName, setDraftName] = useState(team.name || 'RADIANT SQUAD');
  const [draftTag, setDraftTag] = useState(team.tag || 'RAD1');

  const rankInfo = getRankInfoFromRr(prog.totalRr, prog.isRankedPlaced);
  const hasPlayedPlacement = Boolean(prog.isRankedPlaced);

  const saveTeamUpdate = (partial: Partial<typeof team>) => {
    const next = updatePremierTeam(partial);
    setProg(next);
    onProgressionChanged?.(next);
  };

  return (
    <div className="val-premier-backdrop relative flex flex-1 flex-col overflow-y-auto text-[#ece8e1] rp-screen-enter">
      {/* Subtle bottom topographic wireframe */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 60%, rgba(200,155,84,0.18) 0%, transparent 55%), linear-gradient(125deg, transparent 48%, rgba(200,155,84,0.08) 49%, transparent 50%)',
        }}
      />

      {/* Top Secondary Sub-Tab Strip (for standalone mode; MenuOverlay can also pass subTab directly) */}
      {!externalSubTab && (
        <div className="relative z-10 flex items-center gap-8 border-b border-white/10 bg-[#0b1016]/75 px-6 py-2">
          <span className="flex items-center gap-2 text-xs font-bold tracking-wider text-white/75">
            <span className="text-[10px]">▶</span> PREMIER
          </span>
          <div className="flex items-center gap-6">
            {(
              [
                { id: 'hub', label: 'ハブ' },
                { id: 'rewards', label: '褒賞' },
                { id: 'crest', label: 'クレスト' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`relative cursor-pointer py-1 text-xs font-bold tracking-wider transition-colors ${
                  subTab === item.id ? 'text-white' : 'text-white/50 hover:text-white/85'
                }`}
              >
                {item.label}
                {subTab === item.id && (
                  <span className="absolute inset-x-0 -bottom-2 h-[2px] bg-[#c89b54]" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* HUB VIEW (Matching Screenshots 9 & 10) */}
      {subTab === 'hub' && (
        <div className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-6 py-5">
          {/* Top-right Info button */}
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setInfoModalOpen(true)}
              className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-white/65 hover:text-[#e5c27b]"
            >
              <span>PREMIERとは</span>
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white/40 text-[9px]">
                i
              </span>
            </button>
          </div>

          <div className="my-auto grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Left Schedule Card */}
            <div className="flex h-[480px] flex-col items-center justify-center border border-white/10 bg-[#171618]/72 px-6 py-8 text-center lg:col-span-3">
              <div className="mb-4 flex h-16 w-16 items-center justify-center border border-[#c89b54]/55 bg-[#c89b54]/10 text-[#c89b54]">
                <svg viewBox="0 0 24 24" className="h-9 w-9 fill-none stroke-current" strokeWidth="1.6">
                  <rect x="3" y="5" width="18" height="16" rx="1" />
                  <path d="M8 3v4M16 3v4M3 10h18M8 14h3M13 14h3M8 17h3M13 17h3" />
                </svg>
              </div>
              <p className="max-w-[200px] text-xs leading-relaxed text-[#cfd6de]">
                自分のチームに最適なスケジュールを確認しよう。
              </p>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick(true);
                  setScheduleOpen(true);
                }}
                className="mt-5 cursor-pointer border border-[#c89b54] bg-[#241e14]/70 px-5 py-2 text-xs font-bold tracking-wider text-[#e5c27b] transition-colors hover:bg-[#c89b54] hover:text-[#121214]"
              >
                すべてのスケジュールを表示
              </button>
              {team.enrolled && (
                <div className="mt-6 w-full border-t border-white/10 pt-4 text-left text-[11px]">
                  <div className="font-mono text-[10px] text-[#c89b54]">次回対戦スケジュール</div>
                  <div className="mt-1 font-bold text-white">WEEK 1 · ASCENT</div>
                  <div className="text-white/60">{team.zone}</div>
                </div>
              )}
            </div>

            {/* Center PREMIER STAGE V26A6 + 3 Interactive Steps */}
            <div className="flex flex-col items-center justify-center py-6 lg:col-span-6">
              <PremierCrestMark
                icon={team.crestIcon}
                primary={team.crestPrimary}
                secondary={team.crestSecondary}
                sizeClass="h-14 w-14"
              />
              <h2 className="mt-2 font-valorant text-3xl font-bold tracking-[0.14em] text-[#b8925a]">
                PREMIER
              </h2>
              <div className="font-mono text-xs font-bold tracking-[0.22em] text-[#c89b54]">
                STAGE V26A6
              </div>
              <div className="my-4 h-px w-64 bg-gradient-to-r from-transparent via-[#c89b54]/70 to-transparent" />

              {team.enrolled && (
                <div className="mb-4 flex items-center gap-3 border border-[#c89b54]/45 bg-[#201911]/85 px-4 py-1.5 text-xs">
                  <span className="font-mono font-bold text-[#e5c27b]">[{team.tag}]</span>
                  <span className="font-bold text-white">{team.name}</span>
                  <span className="text-[#c89b54]">·</span>
                  <span className="font-mono text-[#18e6b8]">{team.division}</span>
                </div>
              )}

              <div className="mt-2 w-full max-w-[360px] space-y-6">
                {/* STEP 1 */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setTeamModalOpen(true);
                  }}
                  className="group flex w-full cursor-pointer items-center gap-4 text-left transition-transform hover:translate-x-1"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 rotate-45 items-center justify-center border ${
                      team.enrolled
                        ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                        : 'border-[#c89b54]/70 text-[#c89b54] group-hover:border-[#e5c27b]'
                    }`}
                  >
                    <span className="-rotate-45 text-[10px] font-bold">
                      {team.enrolled ? '✓' : ''}
                    </span>
                  </span>
                  <div>
                    <div className="font-mono text-[10px] font-bold tracking-wider text-white/55">
                      STEP 1
                    </div>
                    <div className="text-xl font-bold tracking-wide text-[#d4aa6a] group-hover:text-[#f0cc8e]">
                      {team.enrolled ? `チーム: ${team.name} [${team.tag}]` : 'チームを作成'}
                    </div>
                  </div>
                </button>

                {/* STEP 2 */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setZoneModalOpen(true);
                  }}
                  className="group flex w-full cursor-pointer items-center gap-4 text-left transition-transform hover:translate-x-1"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 rotate-45 items-center justify-center border ${
                      team.zone
                        ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                        : 'border-[#c89b54]/70 text-[#c89b54] group-hover:border-[#e5c27b]'
                    }`}
                  >
                    <span className="-rotate-45 text-[10px] font-bold">
                      {team.enrolled ? '✓' : ''}
                    </span>
                  </span>
                  <div>
                    <div className="font-mono text-[10px] font-bold tracking-wider text-white/55">
                      STEP 2
                    </div>
                    <div className="text-xl font-bold tracking-wide text-[#d4aa6a] group-hover:text-[#f0cc8e]">
                      ゾーンを選択 {team.zone ? `(${team.zone.split(' // ')[0]})` : ''}
                    </div>
                  </div>
                </button>

                {/* STEP 3 */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiConfirm();
                    onPlayCompetitive();
                  }}
                  className="group flex w-full cursor-pointer items-center gap-4 text-left transition-transform hover:translate-x-1"
                >
                  <span className="flex h-6 w-6 shrink-0 rotate-45 items-center justify-center border border-[#c89b54]/70 group-hover:border-[#e5c27b]" />
                  <div>
                    <div className="font-mono text-[10px] font-bold tracking-wider text-white/55">
                      STEP 3
                    </div>
                    <div className="text-xl font-bold tracking-wide text-[#d4aa6a] group-hover:text-[#f0cc8e]">
                      PREMIERの試合をプレイ
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Right Eligibility & Current Rank Card */}
            <div className="flex h-[480px] flex-col justify-between border border-white/10 bg-[#171618]/78 lg:col-span-3">
              <div className="flex items-center justify-center gap-2 border-b border-white/10 bg-[#25211d]/90 py-3.5">
                <PremierCrestMark
                  icon={team.crestIcon}
                  primary={team.crestPrimary}
                  secondary="#1b1815"
                  sizeClass="h-6 w-6"
                />
                <span className="font-valorant text-lg font-bold tracking-[0.14em] text-[#b8925a]">
                  PREMIER
                </span>
              </div>

              <div className="flex flex-1 flex-col items-center justify-between px-5 py-6 text-center">
                <div>
                  <div className="text-xs font-bold tracking-wider text-white/90">参加資格</div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#9fb2c5]">
                    {hasPlayedPlacement
                      ? 'コンペティティブ資格を満たしています。チームを作成してSTAGE V26A6へエントリー可能です。'
                      : 'PREMIERに参加するには、コンペティティブの振り分け戦を完了する必要があります。'}
                  </p>
                </div>

                <div className="w-full border-t border-[#c89b54]/45 pt-5">
                  <div className="text-xs font-bold tracking-wider text-white/85">現在のランク</div>
                  {hasPlayedPlacement ? (
                    <div className="mt-3 flex flex-col items-center">
                      <img
                        src={rankInfo.tier.imageUrl}
                        alt={rankInfo.tier.nameJa}
                        className="h-14 w-14 object-contain"
                      />
                      <div
                        className="mt-1.5 text-base font-black"
                        style={{ color: rankInfo.tier.accent }}
                      >
                        {rankInfo.tier.nameJa}
                      </div>
                      <div className="font-mono text-[10px] text-[#18e6b8]">
                        {rankInfo.rrInTier} RR
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-col items-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/25 bg-white/10 font-valorant text-3xl font-bold text-white/80">
                        ?
                      </div>
                      <div className="mt-2 text-base font-bold text-white">ランク無し</div>
                      <p className="mt-1 text-[10px] leading-snug text-[#9fb2c5]">
                        コンペティティブまたはスイフトコンペティティブを1戦プレイするとランクが認定されます。
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiConfirm();
                    onPlayCompetitive();
                  }}
                  className="w-full cursor-pointer bg-[#ece8e1] py-2.5 text-xs font-bold tracking-wider text-[#0f1923] ring-1 ring-[#ece8e1]/40 ring-offset-4 ring-offset-[#171618] transition-colors hover:bg-white"
                >
                  コンペティティブをプレイ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REWARDS TAB (褒賞) */}
      {subTab === 'rewards' && (
        <div className="relative z-10 mx-auto w-full max-w-[1100px] flex-1 px-6 py-8">
          <div className="mb-5 border-b border-[#c89b54]/35 pb-3">
            <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#c89b54]">
              PREMIER STAGE V26A6 REWARDS
            </div>
            <h2 className="font-valorant text-3xl font-bold tracking-wider text-white">
              ステージ褒賞＆プレイオフ特典
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                title: 'ステージ V26A6 バナー',
                cond: 'チーム参加後、週間マッチを1戦完了',
                done: prog.seasonMatches > 0 && team.enrolled,
                reward: 'PREMIER PARTICIPATION CARD',
              },
              {
                title: 'ディビジョン・チャンピオン ガンバディ',
                cond: 'Premier スコア 600 到達・プレイオフ進出',
                done: team.premierScore >= 600,
                reward: 'GOLD CREST GUN BUDDY',
              },
              {
                title: 'チャンピオン称号',
                cond: 'ステージ・プレイオフトーナメント優勝',
                done: false,
                reward: '「PREMIER STAGE CHAMPION」',
              },
            ].map((rw) => (
              <div
                key={rw.title}
                className="flex flex-col justify-between border border-[#c89b54]/35 bg-[#171514]/88 p-5"
              >
                <div>
                  <div className="font-mono text-[10px] font-bold text-[#c89b54]">{rw.reward}</div>
                  <div className="mt-1 text-base font-bold text-white">{rw.title}</div>
                  <p className="mt-2 text-xs text-[#9fb2c5]">{rw.cond}</p>
                </div>
                <div className="mt-5 border-t border-white/10 pt-3 font-mono text-xs font-bold">
                  {rw.done ? (
                    <span className="text-[#18e6b8]">✓ 獲得条件達成</span>
                  ) : (
                    <span className="text-white/45">未獲得 · ステージ進行中</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CREST TAB (クレスト編集) */}
      {subTab === 'crest' && (
        <div className="relative z-10 mx-auto w-full max-w-[920px] flex-1 px-6 py-8">
          <div className="grid grid-cols-1 gap-6 border border-[#c89b54]/35 bg-[#171514]/90 p-6 md:grid-cols-12">
            <div className="flex flex-col items-center justify-center border border-white/10 bg-[#0d1014] p-6 md:col-span-5">
              <PremierCrestMark
                icon={team.crestIcon}
                primary={team.crestPrimary}
                secondary={team.crestSecondary}
                sizeClass="h-32 w-32"
              />
              <div className="mt-4 font-valorant text-2xl font-bold tracking-wider text-white">
                {team.name || 'MY PREMIER TEAM'} [{team.tag || 'TAG'}]
              </div>
              <div className="font-mono text-xs text-[#c89b54]">{team.zone}</div>
            </div>

            <div className="space-y-5 md:col-span-7">
              <div>
                <div className="mb-2 text-xs font-bold text-white/75">クレストエンブレム</div>
                <div className="grid grid-cols-4 gap-2">
                  {CREST_ICONS.map((ic) => (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => saveTeamUpdate({ crestIcon: ic.id })}
                      className={`cursor-pointer border py-2 text-[11px] font-bold ${
                        team.crestIcon === ic.id
                          ? 'border-[#c89b54] bg-[#c89b54]/20 text-[#e5c27b]'
                          : 'border-white/15 bg-[#0d1218] text-white/65'
                      }`}
                    >
                      {ic.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-bold text-white/75">プライマリカラー</div>
                <div className="flex flex-wrap gap-2">
                  {CREST_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => saveTeamUpdate({ crestPrimary: c })}
                      className={`h-8 w-8 cursor-pointer border-2 ${
                        team.crestPrimary === c ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-bold text-white/75">セカンダリカラー</div>
                <div className="flex flex-wrap gap-2">
                  {['#16202a', '#2a1218', '#0e2824', '#1f1636', '#0a0c10'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => saveTeamUpdate({ crestSecondary: c })}
                      className={`h-8 w-8 cursor-pointer border-2 ${
                        team.crestSecondary === c ? 'border-[#c89b54] scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {scheduleOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-2xl border border-[#c89b54]/45 bg-[#121316] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-[10px] text-[#c89b54]">STAGE V26A6</div>
                <h3 className="font-valorant text-2xl font-bold text-white">PREMIER スケジュール</h3>
              </div>
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="cursor-pointer border border-white/20 px-3 py-1 text-xs font-bold text-white hover:bg-white/10"
              >
                閉じる
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {PREMIER_SCHEDULE.map((row) => (
                <div
                  key={row.week}
                  className="flex items-center justify-between border border-white/10 bg-[#1a1a1d] px-4 py-2.5 text-xs"
                >
                  <span className="w-24 font-mono font-bold text-[#c89b54]">{row.week}</span>
                  <span className="w-36 text-white/75">{row.date}</span>
                  <span className="flex-1 font-bold text-white">{row.map}</span>
                  <span className="font-mono text-[11px] text-[#18e6b8]">{row.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Team Modal */}
      {teamModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-[#c89b54]/50 bg-[#121316] p-6">
            <div className="font-mono text-[10px] text-[#c89b54]">STEP 1 · ENROLL ROSTER</div>
            <h3 className="mt-0.5 font-valorant text-2xl font-bold text-white">チームを作成</h3>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-white/70">チーム名 (3〜15文字)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full border border-white/20 bg-[#0b0d10] px-3 py-2 text-white focus:border-[#c89b54] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/70">チームタグ (1〜5文字)</label>
                <input
                  type="text"
                  maxLength={5}
                  value={draftTag}
                  onChange={(e) => setDraftTag(e.target.value.toUpperCase())}
                  className="w-full border border-white/20 bg-[#0b0d10] px-3 py-2 font-mono uppercase text-white focus:border-[#c89b54] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTeamModalOpen(false)}
                className="cursor-pointer border border-white/20 px-4 py-2 text-xs font-bold text-white/80"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  saveTeamUpdate({
                    enrolled: true,
                    name: draftName.trim() || 'RADIANT SQUAD',
                    tag: draftTag.trim() || 'RAD1',
                  });
                  setTeamModalOpen(false);
                }}
                className="cursor-pointer bg-[#ece8e1] px-5 py-2 text-xs font-bold text-[#0f1923]"
              >
                チーム登録を確定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zone Select Modal */}
      {zoneModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg border border-[#c89b54]/50 bg-[#121316] p-6">
            <div className="font-mono text-[10px] text-[#c89b54]">STEP 2 · SELECT ZONE</div>
            <h3 className="mt-0.5 font-valorant text-2xl font-bold text-white">対戦ゾーンを選択</h3>
            <div className="mt-4 space-y-2">
              {ZONES.map((z) => {
                const active = team.zone === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      saveTeamUpdate({ zone: z.id });
                      setZoneModalOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between border px-4 py-3 text-left text-xs ${
                      active
                        ? 'border-[#c89b54] bg-[#c89b54]/15 text-white'
                        : 'border-white/15 bg-[#18191d] text-white/75 hover:border-white/40'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{z.label}</div>
                      <div className="text-[10px] text-white/55">{z.hours}</div>
                    </div>
                    <span className="font-mono text-[#18e6b8]">{z.ping}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Info Modal */}
      {infoModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-[#c89b54]/45 bg-[#121316] p-6 text-xs leading-relaxed text-[#cfd6de]">
            <h3 className="font-valorant text-2xl font-bold text-[#e5c27b]">PREMIER とは</h3>
            <p className="mt-2">
              PREMIER は 5人チームで週間マッチを戦い抜き、プレイオフトーナメント優勝を目指す競技モードです。チーム作成（STEP 1）、ゾーン選択（STEP 2）後、公式ルールで試合に参加できます。
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="cursor-pointer bg-[#ece8e1] px-5 py-1.5 font-bold text-[#0f1923]"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
