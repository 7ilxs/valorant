import React from 'react';
import lobbyHangarBg from '../assets/images/rp_lobby_hangar_bg_1795661927846.jpg';
import { audioEngine } from '../game/audio';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import { OnlineBackendMode, PartyMember } from '../game/netTypes';
import {
  BATTLE_PASS_TIERS,
  getPlayerCardById,
  getRankInfoFromRr,
  PLAYER_TITLES,
  ProgressionState,
} from '../game/progressionStore';
import { GameMode, MapPreference } from '../game/types';
import { RpButton, RpProgressBar } from './ui/RpUi';
import { PlayerCardBannerArt, RankBadgeIcon, ValorantMark } from './ValorantArt';

export type HomeDestinationTab =
  | 'play'
  | 'career'
  | 'agents'
  | 'collection'
  | 'store'
  | 'battlepass'
  | 'maps'
  | 'practice'
  | 'custom'
  | 'settings';

interface HomeHubViewProps {
  playerName: string;
  myDisplayTag: string;
  progression: ProgressionState;
  selectedMode: GameMode;
  selectedMap: MapPreference;
  partyMembers: PartyMember[];
  socialOnlineCount: number;
  onlineBackendMode: OnlineBackendMode;
  onNavigate: (tab: HomeDestinationTab) => void;
  onOpenSocial: () => void;
  onEditProfile?: () => void;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: HomeDestinationTab;
  labelEn: string;
  labelJa: string;
  accent?: 'crimson' | 'mint' | 'gold';
}> = [
  { id: 'play', labelEn: 'PLAY', labelJa: 'プレイ・ロビー', accent: 'crimson' },
  { id: 'agents', labelEn: 'AGENTS', labelJa: 'エージェント (30)' },
  { id: 'collection', labelEn: 'COLLECTION', labelJa: 'コレクション' },
  { id: 'battlepass', labelEn: 'BATTLE PASS', labelJa: 'バトルパス', accent: 'mint' },
  { id: 'store', labelEn: 'STORE', labelJa: 'ストア', accent: 'gold' },
  { id: 'career', labelEn: 'CAREER', labelJa: '戦績・履歴' },
  { id: 'maps', labelEn: 'MAPS', labelJa: `マップ一覧 (${MAP_IDS.length})` },
  { id: 'practice', labelEn: 'PRACTICE', labelJa: '射撃練習場' },
  { id: 'custom', labelEn: 'CUSTOM', labelJa: 'カスタムマッチ' },
  { id: 'settings', labelEn: 'SETTINGS', labelJa: '設定' },
];

export const HomeHubView: React.FC<HomeHubViewProps> = ({
  playerName,
  myDisplayTag,
  progression,
  selectedMode,
  selectedMap,
  partyMembers,
  socialOnlineCount,
  onlineBackendMode,
  onNavigate,
  onOpenSocial,
  onEditProfile,
}) => {
  const rankInfo = getRankInfoFromRr(progression.totalRr, progression.isRankedPlaced);
  const equippedCard = getPlayerCardById(progression.equippedCardId);
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === progression.equippedTitleId) || PLAYER_TITLES[0];
  const currentBpTier = BATTLE_PASS_TIERS.filter(
    (t) => progression.battlePassXp >= t.xpRequired
  ).length;
  const nextBpTier = BATTLE_PASS_TIERS[Math.min(currentBpTier, BATTLE_PASS_TIERS.length - 1)];
  const xpInLevel = progression.xp % 1000;

  const mapPreview =
    selectedMap === 'random' ? MAPS_DATA.ascent : MAPS_DATA[selectedMap] || MAPS_DATA.ascent;

  return (
    <div className="rp-screen-enter relative flex flex-1 flex-col justify-between overflow-hidden px-5 py-6 sm:px-10 lg:px-14">
      {/* Full-bleed atmospheric hangar backdrop accent */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: `url(${lobbyHangarBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(8,14,22,0.95) 0%, rgba(10,18,28,0.74) 48%, rgba(8,14,22,0.92) 100%)',
        }}
      />

      {/* Main Split Content: Left Tactical Menu List | Right Player & News Hub */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN: Commercial PC FPS Main Menu Navigation */}
        <div className="flex flex-col justify-between lg:col-span-5 xl:col-span-4">
          <div>
            <div className="mb-4 flex items-center gap-2.5 text-[#ff4655]">
              <ValorantMark className="h-7 w-7" />
              <div>
                <div className="font-valorant text-3xl font-bold leading-none tracking-[0.14em] text-white">
                  ONORANT
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[#8ea3b8]">
                  5v5 タクティカルシューター · ACT II
                </div>
              </div>
            </div>

            <nav aria-label="メインメニュー" className="mt-5 flex flex-col">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const isPlay = item.id === 'play';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => audioEngine.playUiHover()}
                    onClick={() => {
                      if (isPlay) audioEngine.playUiConfirm();
                      else audioEngine.playUiClick(true);
                      onNavigate(item.id);
                    }}
                    className={`group flex cursor-pointer items-baseline justify-between border-b border-white/8 py-2 text-left transition-colors ${
                      isPlay ? 'py-3' : ''
                    }`}
                  >
                    <span
                      className={`font-valorant font-bold tracking-[0.1em] transition-transform duration-150 group-hover:translate-x-2 ${
                        isPlay
                          ? 'text-5xl leading-none text-[#ff4655] group-hover:text-[#ff6472]'
                          : item.accent === 'mint'
                          ? 'text-2xl leading-none text-[#ece8e1] group-hover:text-[#18e6b8]'
                          : item.accent === 'gold'
                          ? 'text-2xl leading-none text-[#ece8e1] group-hover:text-amber-300'
                          : 'text-2xl leading-none text-[#d7dfe8] group-hover:text-white'
                      }`}
                    >
                      {item.labelEn}
                    </span>
                    <span className="text-xs font-medium text-[#8ea3b8] group-hover:text-[#ece8e1]">
                      {item.labelJa}
                    </span>
                  </button>
                );
              })}

              {/* Friends Drawer Shortcut */}
              <button
                type="button"
                onMouseEnter={() => audioEngine.playUiHover()}
                onClick={() => {
                  audioEngine.playUiClick(true);
                  onOpenSocial();
                }}
                className="group flex cursor-pointer items-baseline justify-between py-2.5 text-left"
              >
                <span className="font-valorant text-2xl font-bold leading-none tracking-[0.1em] text-[#18e6b8] transition-transform duration-150 group-hover:translate-x-2">
                  FRIENDS
                </span>
                <span className="font-mono text-xs font-semibold text-[#9fb2c5] tabular-nums group-hover:text-white">
                  フレンド ({socialOnlineCount} オンライン)
                </span>
              </button>
            </nav>
          </div>
        </div>

        {/* RIGHT COLUMN: Profile & Progression + Missions + Featured Tactical Briefing */}
        <div className="flex flex-col gap-5 lg:col-span-7 xl:col-span-8">
          {/* Featured Mode & News Hero Panel */}
          <div className="relative overflow-hidden border border-white/15 bg-[#0e1925]/90 p-6 shadow-2xl">
            <img
              src={mapPreview.splashUrl}
              alt={mapPreview.codename}
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-26"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(100deg, rgba(10,18,28,0.96) 0%, rgba(10,18,28,0.78) 58%, rgba(10,18,28,0.42) 100%)',
              }}
            />
            <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#18e6b8]">
                  <span>注目コンテンツ</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#cbd5e1]">
                    {onlineBackendMode === 'supabase'
                      ? 'オンライン対戦対応'
                      : 'オフライン / ローカル対応'}
                  </span>
                </div>
                <h2 className="mt-2 font-valorant text-4xl font-bold leading-tight tracking-wider text-white sm:text-5xl">
                  30 エージェント × {MAP_IDS.length} マップ、実戦展開中
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
                  コンペティティブ (ランク戦)・アンレート (13勝先取)・スイフトプレイ (5勝先取)・デスマッチ・カスタム5v5・射撃練習場に対応。ロビーからパーティ編成やマップ選択を行い、そのままエージェント選択へ移行できます。
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#9fb2c5]">
                  <span>現在の設定: {selectedMode === 'deathmatch' ? 'デスマッチ' : 'タクティカル 5v5'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    マップ:{' '}
                    <strong className="text-white">
                      {selectedMap === 'random'
                        ? `ランダム (${MAP_IDS.length})`
                        : `${mapPreview.codename} (${mapPreview.nameJa})`}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>パーティー: {Math.max(1, partyMembers.length)}/5 名</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2">
                <RpButton variant="primary" size="lg" onClick={() => onNavigate('play')}>
                  プレイロビーへ →
                </RpButton>
                <RpButton variant="secondary" size="sm" onClick={() => onNavigate('practice')}>
                  射撃練習場でウォームアップ
                </RpButton>
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Info Grid: Player Profile & Rank | Daily & Weekly Missions */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Player Profile / Level / Rank / Battle Pass */}
            <div className="flex flex-col justify-between border border-white/14 bg-[#0d1723]/92 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      onNavigate('collection');
                    }}
                    title={`${equippedCard.nameJa}（クリックでバナー変更）`}
                    className="relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden border border-white/25 transition-colors hover:border-[#18e6b8]"
                  >
                    <PlayerCardBannerArt card={equippedCard} variant="badge" showWatermark={false} />
                    <span className="absolute bottom-0.5 right-0.5 bg-[#08121c]/85 px-1 font-mono text-[10px] font-extrabold text-white tabular-nums">
                      Lv.{progression.level}
                    </span>
                  </button>
                  <div className="min-w-0">
                    <div className="truncate text-base font-bold text-white">{playerName}</div>
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="cursor-pointer font-mono text-xs font-semibold text-[#18e6b8] hover:underline"
                    >
                      {myDisplayTag}
                    </button>
                    <div className="mt-0.5 text-[11px] text-[#8ea3b8]">{equippedTitle.text}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 text-right">
                  <div>
                    <div
                      className="font-valorant text-2xl font-bold leading-none"
                      style={{ color: rankInfo.tier.color }}
                    >
                      {rankInfo.tier.nameJa}
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-semibold text-[#cbd5e1] tabular-nums">
                      {rankInfo.isUnranked ? '1戦プレイで認定' : `${rankInfo.rrInTier} / 100 RR`}
                    </div>
                  </div>
                  <RankBadgeIcon
                    imageUrl={rankInfo.tier.imageUrl}
                    alt={rankInfo.tier.nameJa}
                    className="h-12 w-12 drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                  />
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <RpProgressBar
                  value={xpInLevel}
                  max={1000}
                  label={`アカウントレベル ${progression.level} (次レベルまで ${1000 - xpInLevel} XP)`}
                  showPercent
                  tone="mint"
                />
                <RpProgressBar
                  value={progression.battlePassXp}
                  max={nextBpTier?.xpRequired || 10000}
                  label={`バトルパス TIER ${currentBpTier} / ${BATTLE_PASS_TIERS.length}`}
                  showPercent
                  tone="gold"
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                <span className="font-mono text-[#cbd5e1] tabular-nums">
                  {progression.vp.toLocaleString()} VP · {progression.rp} RP
                </span>
                <RpButton variant="ghost" size="sm" onClick={() => onNavigate('career')}>
                  戦績を見る →
                </RpButton>
              </div>
            </div>

            {/* Active Missions & Progression Status */}
            <div className="flex flex-col justify-between border border-white/14 bg-[#0d1723]/92 p-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="font-valorant text-xl font-bold tracking-wider text-white">
                  デイリー / ウィークリーミッション
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('battlepass')}
                  className="cursor-pointer text-xs font-bold text-[#18e6b8] hover:underline"
                >
                  すべて表示
                </button>
              </div>

              <div className="mt-3 flex-1 space-y-3">
                {progression.missions.slice(0, 3).map((m) => {
                  const done = m.progress >= m.target;
                  return (
                    <div key={m.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#ece8e1]">{m.title}</span>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                            done ? 'text-[#18e6b8]' : 'text-[#9fb2c5]'
                          }`}
                        >
                          {m.progress} / {m.target} · +{m.xpReward} XP
                        </span>
                      </div>
                      <RpProgressBar
                        value={Math.min(m.progress, m.target)}
                        max={m.target}
                        tone={done ? 'mint' : 'crimson'}
                        heightClass="h-1"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-[#8ea3b8]">
                <span>実績とミッション進行はローカルに自動保存されます</span>
                <span className="font-mono font-bold text-[#ece8e1] tabular-nums">
                  {progression.missions.filter((m) => m.progress >= m.target).length}/
                  {progression.missions.length} 達成
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
