import { AGENT_IDS, AGENTS } from './constants';
import { isRankedQueueType, type AgentId, type MatchQueueType, type WeaponId } from './types';
import { unlockSkin } from './weaponSkinsData';

const PROGRESSION_STORAGE_KEY = 'radiant_point_progression_v2';

export interface RankTierInfo {
  id: string;
  name: string;
  nameJa: string;
  minRr: number;
  maxRr: number;
  color: string;
  accent: string;
  imageUrl: string;
}

export const UNRANKED_TIER: RankTierInfo = {
  id: 'unranked',
  name: 'UNRANKED',
  nameJa: 'ランク無し',
  minRr: 0,
  maxRr: 0,
  color: '#64748b',
  accent: '#cbd5e1',
  imageUrl: '',
};

export const PLACEMENT_MIN_RR = 20; // IRON I (20 RR)
export const PLACEMENT_MAX_RR = 1465; // PLATINUM III (65 RR, strictly <= 1499)

export const RANK_TIERS: RankTierInfo[] = [
  { id: 'iron_1', name: 'IRON I', nameJa: 'アイアン 1', minRr: 0, maxRr: 99, color: '#6b7280', accent: '#9ca3af', imageUrl: '/assets/aistudio/Iron_1_Rank_e5fdf4f3.png' },
  { id: 'iron_2', name: 'IRON II', nameJa: 'アイアン 2', minRr: 100, maxRr: 199, color: '#6b7280', accent: '#cbd5e1', imageUrl: '/assets/aistudio/Iron_2_Rank_84a4a08e.png' },
  { id: 'iron_3', name: 'IRON III', nameJa: 'アイアン 3', minRr: 200, maxRr: 299, color: '#78716c', accent: '#d6d3d1', imageUrl: '/assets/aistudio/Iron_3_Rank_4fd91fd2.png' },
  { id: 'bronze_1', name: 'BRONZE I', nameJa: 'ブロンズ 1', minRr: 300, maxRr: 399, color: '#a16207', accent: '#f59e0b', imageUrl: '/assets/aistudio/Bronze_1_Rank_a7dcdab3.png' },
  { id: 'bronze_2', name: 'BRONZE II', nameJa: 'ブロンズ 2', minRr: 400, maxRr: 499, color: '#b45309', accent: '#fbbf24', imageUrl: '/assets/aistudio/Bronze_2_Rank_565f5509.png' },
  { id: 'bronze_3', name: 'BRONZE III', nameJa: 'ブロンズ 3', minRr: 500, maxRr: 599, color: '#c2410c', accent: '#fdba74', imageUrl: '/assets/aistudio/Bronze_3_Rank_d661bc9a.png' },
  { id: 'silver_1', name: 'SILVER I', nameJa: 'シルバー 1', minRr: 600, maxRr: 699, color: '#94a3b8', accent: '#e2e8f0', imageUrl: '/assets/aistudio/Silver_1_Rank_f6ba78a2.png' },
  { id: 'silver_2', name: 'SILVER II', nameJa: 'シルバー 2', minRr: 700, maxRr: 799, color: '#cbd5e1', accent: '#f8fafc', imageUrl: '/assets/aistudio/Silver_2_Rank_1689049c.png' },
  { id: 'silver_3', name: 'SILVER III', nameJa: 'シルバー 3', minRr: 800, maxRr: 899, color: '#e2e8f0', accent: '#ffffff', imageUrl: '/assets/aistudio/Silver_3_Rank_771dad77.png' },
  { id: 'gold_1', name: 'GOLD I', nameJa: 'ゴールド 1', minRr: 900, maxRr: 999, color: '#eab308', accent: '#fef08a', imageUrl: '/assets/aistudio/Gold_1_Rank_abf89f45.png' },
  { id: 'gold_2', name: 'GOLD II', nameJa: 'ゴールド 2', minRr: 1000, maxRr: 1099, color: '#f59e0b', accent: '#fde047', imageUrl: '/assets/aistudio/Gold_2_Rank_393da94c.png' },
  { id: 'gold_3', name: 'GOLD III', nameJa: 'ゴールド 3', minRr: 1100, maxRr: 1199, color: '#fbbf24', accent: '#fef9c3', imageUrl: '/assets/aistudio/Gold_3_Rank_9bcf3a0a.png' },
  { id: 'platinum_1', name: 'PLATINUM I', nameJa: 'プラチナ 1', minRr: 1200, maxRr: 1299, color: '#06b6d4', accent: '#67e8f9', imageUrl: '/assets/aistudio/Platinum_1_Rank_f07deac7.png' },
  { id: 'platinum_2', name: 'PLATINUM II', nameJa: 'プラチナ 2', minRr: 1300, maxRr: 1399, color: '#0891b2', accent: '#a5f3fc', imageUrl: '/assets/aistudio/Platinum_2_Rank_d56cb1c5.png' },
  { id: 'platinum_3', name: 'PLATINUM III', nameJa: 'プラチナ 3', minRr: 1400, maxRr: 1499, color: '#22d3ee', accent: '#cffafe', imageUrl: '/assets/aistudio/Platinum_3_Rank_5f08ca77.png' },
  { id: 'diamond_1', name: 'DIAMOND I', nameJa: 'ダイヤモンド 1', minRr: 1500, maxRr: 1599, color: '#a855f7', accent: '#d8b4fe', imageUrl: '/assets/aistudio/Diamond_1_Rank_e984aa76.png' },
  { id: 'diamond_2', name: 'DIAMOND II', nameJa: 'ダイヤモンド 2', minRr: 1600, maxRr: 1699, color: '#c084fc', accent: '#e9d5ff', imageUrl: '/assets/aistudio/Diamond_2_Rank_3c0a0631.png' },
  { id: 'diamond_3', name: 'DIAMOND III', nameJa: 'ダイヤモンド 3', minRr: 1700, maxRr: 1799, color: '#d946ef', accent: '#f5d0fe', imageUrl: '/assets/aistudio/Diamond_3_Rank_2f95f628.png' },
  { id: 'ascendant_1', name: 'ASCENDANT I', nameJa: 'アセンダント 1', minRr: 1800, maxRr: 1899, color: '#10b981', accent: '#6ee7b7', imageUrl: '/assets/aistudio/Ascendant_1_Rank_552d7416.png' },
  { id: 'ascendant_2', name: 'ASCENDANT II', nameJa: 'アセンダント 2', minRr: 1900, maxRr: 1999, color: '#059669', accent: '#a7f3d0', imageUrl: '/assets/aistudio/Ascendant_2_Rank_86cd9143.png' },
  { id: 'ascendant_3', name: 'ASCENDANT III', nameJa: 'アセンダント 3', minRr: 2000, maxRr: 2099, color: '#34d399', accent: '#d1fae5', imageUrl: '/assets/aistudio/Ascendant_3_Rank_b0c5dfe2.png' },
  { id: 'immortal_1', name: 'IMMORTAL I', nameJa: 'イモータル 1', minRr: 2100, maxRr: 2199, color: '#ff4655', accent: '#fda4af', imageUrl: '/assets/aistudio/Immortal_1_Rank_ccbeb17f.png' },
  { id: 'immortal_2', name: 'IMMORTAL II', nameJa: 'イモータル 2', minRr: 2200, maxRr: 2299, color: '#e11d48', accent: '#fecdd3', imageUrl: '/assets/aistudio/Immortal_2_Rank_569d81e0.png' },
  { id: 'immortal_3', name: 'IMMORTAL III', nameJa: 'イモータル 3', minRr: 2300, maxRr: 2399, color: '#f43f5e', accent: '#ffe4e6', imageUrl: '/assets/aistudio/Immortal_3_Rank_484df362.png' },
  { id: 'radiant', name: 'RADIANT', nameJa: 'レディアント', minRr: 2400, maxRr: 9999, color: '#fef08a', accent: '#ffffff', imageUrl: '/assets/aistudio/Radiant_Rank_f1629f24.png' },
];

export interface RankedPerformanceInput {
  kills: number;
  deaths: number;
  assists?: number;
  abilitiesUsed?: number;
  roundsPlayed: number;
  result: 'victory' | 'defeat' | 'draw';
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes normalized match performance in [0, 1] driven primarily by:
 * - K/D ratio (45%)
 * - Kill count (35%, combining kills-per-round and match-length-aware raw kills)
 * - Ability / skill usage (20%, combining abilities-per-round and total casts)
 */
export function computeMatchPerformanceScore(input: RankedPerformanceInput): number {
  const safeKills = Math.max(0, Number(input.kills) || 0);
  const safeDeaths = Math.max(0, Number(input.deaths) || 0);
  const safeAssists = Math.max(0, Number(input.assists) || 0);
  const safeAbilities = Math.max(0, Number(input.abilitiesUsed) || 0);
  const rounds = Math.max(1, Number(input.roundsPlayed) || 1);

  // 1. K/D Ratio (45%): 0.20 -> 0.0, 1.00 -> 0.40, 2.20+ -> 1.0
  const kd = safeKills === 0 ? 0 : safeKills / Math.max(1, safeDeaths);
  const kdScore = clamp01((kd - 0.2) / 2.0);

  // 2. Kill Count (35%): blends KPR with match-length-aware total kills (fair across Swiftplay 5-9R and Standard 13-24R)
  const kpr = safeKills / rounds;
  const kprScore = clamp01((kpr - 0.15) / 1.45);
  const rawKillTarget = rounds <= 10 ? 12 : 24;
  const rawKillScore = clamp01(safeKills / rawKillTarget);
  const killScore = kprScore * 0.65 + rawKillScore * 0.35;

  // 3. Skill / Ability Usage (20%): blends casts-per-round with match-length-aware total casts
  const apr = safeAbilities / rounds;
  const aprScore = clamp01(apr / 2.2);
  const rawAbilityTarget = rounds <= 10 ? 14 : 28;
  const rawAbilityScore = clamp01(safeAbilities / rawAbilityTarget);
  const abilityScore = aprScore * 0.7 + rawAbilityScore * 0.3;

  // Slight assist tiebreaker (max +0.05) without overshadowing K/D, kills, and skill usage
  const assistsBonus = Math.min(0.05, (safeAssists / rounds) * 0.08);

  return clamp01(kdScore * 0.45 + killScore * 0.35 + abilityScore * 0.2 + assistsBonus);
}

/**
 * Computes initial placement RR after the 1st ranked match.
 * Strictly maps performance within IRON I (0 RR) to PLATINUM III (1499 RR).
 */
export function computePlacementRr(input: RankedPerformanceInput): number {
  const perf = computeMatchPerformanceScore(input);
  const resultShift =
    input.result === 'victory' ? 0.12 : input.result === 'defeat' ? -0.1 : 0;
  const placementFactor = clamp01(perf * 0.94 + resultShift);
  const rawRr = Math.round(
    PLACEMENT_MIN_RR + placementFactor * (PLACEMENT_MAX_RR - PLACEMENT_MIN_RR)
  );
  return Math.max(0, Math.min(1499, rawRr));
}

/**
 * Computes post-placement RR delta based on match outcome & performance:
 * - Victory: +10 to +40 RR (higher performance -> larger gain)
 * - Defeat: -5 to -30 RR (higher performance -> smaller loss)
 * - Draw: 0 to +10 RR
 */
export function computeRankedRrDelta(input: RankedPerformanceInput): number {
  const perf = computeMatchPerformanceScore(input);
  if (input.result === 'victory') {
    return Math.max(10, Math.min(40, Math.round(10 + perf * 30)));
  }
  if (input.result === 'defeat') {
    return -Math.max(5, Math.min(30, Math.round(30 - perf * 25)));
  }
  return Math.max(0, Math.min(10, Math.round(perf * 10)));
}

export function getRankInfoFromRr(
  totalRr: number,
  isPlaced = true
): {
  tier: RankTierInfo;
  tierIndex: number;
  rrInTier: number;
  isUnranked: boolean;
} {
  if (!isPlaced) {
    return {
      tier: UNRANKED_TIER,
      tierIndex: -1,
      rrInTier: 0,
      isUnranked: true,
    };
  }
  const clamped = Math.max(0, Math.round(totalRr));
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (clamped >= RANK_TIERS[i].minRr) idx = i;
  }
  const tier = RANK_TIERS[idx];
  const span = Math.max(100, tier.maxRr - tier.minRr + 1);
  const rrInTier =
    tier.id === 'radiant'
      ? clamped - tier.minRr
      : Math.min(99, Math.floor(((clamped - tier.minRr) / span) * 100));
  return { tier, tierIndex: idx, rrInTier, isUnranked: false };
}

export function getPlayerRankInfo(
  prog: Pick<ProgressionState, 'totalRr' | 'isRankedPlaced'>
): {
  tier: RankTierInfo;
  tierIndex: number;
  rrInTier: number;
  isUnranked: boolean;
} {
  return getRankInfoFromRr(prog.totalRr, prog.isRankedPlaced);
}

export function getTierForRr(totalRr: number, isPlaced = true): RankTierInfo {
  return getRankInfoFromRr(totalRr, isPlaced).tier;
}

export function getRankImageByTierName(tierName?: string): string {
  if (!tierName) return '';
  const normalized = tierName.trim().toUpperCase();
  if (normalized === 'UNRANKED' || tierName.trim() === 'ランク無し') return '';
  const exact = RANK_TIERS.find(
    (t) => t.name.toUpperCase() === normalized || t.nameJa === tierName.trim()
  );
  if (exact) return exact.imageUrl;
  const prefix = RANK_TIERS.find((t) => normalized.startsWith(t.name.split(' ')[0]));
  return prefix ? prefix.imageUrl : RANK_TIERS[0].imageUrl;
}

export interface SkinChromaDef {
  id: string;
  name: string;
  nameJa: string;
  swatchHex: string;
  secondaryHex: string;
  tintHex: number;
  emissiveHex: number;
  rpCost: number;
}

export const SKIN_CHROMAS: SkinChromaDef[] = [
  { id: 'base', name: 'DEFAULT', nameJa: '標準カラー', swatchHex: '#94a3b8', secondaryHex: '#1e293b', tintHex: 0xffffff, emissiveHex: 0x000000, rpCost: 0 },
  { id: 'crimson', name: 'CRIMSON PROTOCOL', nameJa: 'クリムゾン', swatchHex: '#ff4655', secondaryHex: '#2a0f16', tintHex: 0xff5a67, emissiveHex: 0xff2a3c, rpCost: 15 },
  { id: 'emerald', name: 'RADIANITE MINT', nameJa: 'ミントエメラルド', swatchHex: '#18e6b8', secondaryHex: '#0b2926', tintHex: 0x2ef2c8, emissiveHex: 0x10b981, rpCost: 15 },
  { id: 'auric', name: 'SOLAR GOLD', nameJa: 'ソーラーゴールド', swatchHex: '#facc15', secondaryHex: '#2b2009', tintHex: 0xfde047, emissiveHex: 0xf59e0b, rpCost: 15 },
  { id: 'obsidian', name: 'VOID VIOLET', nameJa: 'ヴォイドバイオレット', swatchHex: '#a855f7', secondaryHex: '#1e1033', tintHex: 0xc084fc, emissiveHex: 0x9333ea, rpCost: 15 },
];

export const DEFAULT_PLAYER_CARD_ID = 'card_valorant_default';

export function getAgentBannerCardId(agentId: AgentId): string {
  return `card_agent_${agentId}`;
}

export interface PlayerCardItem {
  id: string;
  name: string;
  nameJa: string;
  subtitle: string;
  accentFrom: string;
  accentTo: string;
  motif:
    | 'valorant_default'
    | 'agent'
    | 'protocol'
    | 'horizon'
    | 'vanguard'
    | 'eclipse'
    | 'radiant'
    | 'cyber';
  category: 'default' | 'agent' | 'collection';
  agentId?: AgentId;
  vpCost: number;
}

const AGENT_BANNER_CARDS: PlayerCardItem[] = AGENT_IDS.map((agentId) => {
  const ag = AGENTS[agentId];
  return {
    id: getAgentBannerCardId(agentId),
    name: ag.codename,
    nameJa: ag.nameJa,
    subtitle: `${ag.roleJa} バナー`,
    accentFrom: ag.accentHex,
    accentTo: '#0c1520',
    motif: 'agent',
    category: 'agent',
    agentId,
    vpCost: 0,
  };
});

export const PLAYER_CARDS: PlayerCardItem[] = [
  {
    id: DEFAULT_PLAYER_CARD_ID,
    name: 'VALORANT',
    nameJa: 'VALORANT デフォルト',
    subtitle: 'DEFAULT BANNER',
    accentFrom: '#2b0e18',
    accentTo: '#0e1621',
    motif: 'valorant_default',
    category: 'default',
    vpCost: 0,
  },
  ...AGENT_BANNER_CARDS,
  { id: 'card_protocol', name: 'RADIANT PROTOCOL', nameJa: 'レディアント・プロトコル', subtitle: 'STANDARD ISSUE', accentFrom: '#163547', accentTo: '#0c1824', motif: 'protocol', category: 'collection', vpCost: 0 },
  { id: 'card_crimson', name: 'SCARLET VANGUARD', nameJa: 'スカーレット・ヴァンガード', subtitle: 'ACT I COLLECTION', accentFrom: '#581523', accentTo: '#140c14', motif: 'vanguard', category: 'collection', vpCost: 375 },
  { id: 'card_horizon', name: 'TEAL HORIZON', nameJa: 'ティール・ホライズン', subtitle: 'BATTLE PASS TIER 2', accentFrom: '#0d4a46', accentTo: '#0b1824', motif: 'horizon', category: 'collection', vpCost: 375 },
  { id: 'card_eclipse', name: 'MIDNIGHT ECLIPSE', nameJa: 'ミッドナイト・エクリプス', subtitle: 'EXCLUSIVE EDITION', accentFrom: '#3b155e', accentTo: '#0d0c1d', motif: 'eclipse', category: 'collection', vpCost: 475 },
  { id: 'card_radiant', name: 'APEX RADIANCE', nameJa: 'エイペックス・ラディアンス', subtitle: 'BATTLE PASS TIER 8', accentFrom: '#7c5308', accentTo: '#18140d', motif: 'radiant', category: 'collection', vpCost: 575 },
  { id: 'card_cyber', name: 'TACTICAL GRID', nameJa: 'タクティカル・グリッド', subtitle: 'NIGHT OPS', accentFrom: '#0c3954', accentTo: '#08121c', motif: 'cyber', category: 'collection', vpCost: 375 },
];

export function getPlayerCardById(cardId?: string): PlayerCardItem {
  if (!cardId) return PLAYER_CARDS[0];
  return PLAYER_CARDS.find((c) => c.id === cardId) || PLAYER_CARDS[0];
}

export interface PlayerTitleItem {
  id: string;
  text: string;
  source: string;
}

export const PLAYER_TITLES: PlayerTitleItem[] = [
  { id: 'title_recruit', text: 'RECRUIT', source: '初期解放' },
  { id: 'title_vanguard', text: 'VANGUARD', source: '初期解放' },
  { id: 'title_clutch', text: 'CLUTCH MASTER', source: 'バトルパス Tier 1' },
  { id: 'title_sharpshooter', text: 'ONE TAP', source: 'バトルパス Tier 4' },
  { id: 'title_phantom', text: 'SILENT STRIKER', source: 'バトルパス Tier 6' },
  { id: 'title_radiant', text: 'ONORANT', source: 'バトルパス Tier 10' },
  { id: 'title_tactician', text: 'IGL // TACTICIAN', source: 'エージェント契約' },
];

export interface SprayItem {
  id: string;
  name: string;
  nameJa: string;
  glyph: string;
  color: string;
  tagline: string;
}

export const SPRAYS_CATALOG: SprayItem[] = [
  { id: 'spray_gg', name: 'GGWP EMBLEM', nameJa: 'GGWP エンブレム', glyph: 'GG', color: '#18e6b8', tagline: 'GOOD GAME' },
  { id: 'spray_ace', name: 'ACE CROWN', nameJa: 'エース・クラウン', glyph: 'ACE', color: '#facc15', tagline: '5K STREAK' },
  { id: 'spray_hs', name: 'HEADHUNTER', nameJa: 'ヘッドハンター', glyph: '◎', color: '#ff4655', tagline: 'PRECISION' },
  { id: 'spray_spike', name: 'DEFUSE THIS', nameJa: '解除してみろ', glyph: '◆', color: '#f97316', tagline: 'SITE LOCKED' },
  { id: 'spray_vanguard', name: 'RP CREST', nameJa: 'RP クレスト', glyph: 'RP', color: '#38bdf8', tagline: 'PROTOCOL' },
];

export interface GunBuddyItem {
  id: string;
  name: string;
  nameJa: string;
  color: string;
  accent: string;
  shape: 'diamond' | 'shield' | 'star' | 'cube' | 'hex';
  source: string;
}

export const GUN_BUDDIES: GunBuddyItem[] = [
  { id: 'buddy_none', name: 'NONE', nameJa: 'なし', color: '#475569', accent: '#94a3b8', shape: 'diamond', source: '標準' },
  { id: 'buddy_rp', name: 'RADIANT SHARD', nameJa: 'レディアント・シャード', color: '#18e6b8', accent: '#a7f3d0', shape: 'diamond', source: '初期解放' },
  { id: 'buddy_crimson', name: 'CRIMSON CORE', nameJa: 'クリムゾン・コア', color: '#ff4655', accent: '#fecdd3', shape: 'hex', source: 'バトルパス Tier 3' },
  { id: 'buddy_gold', name: 'APEX MEDALLION', nameJa: 'エイペックス・メダル', color: '#facc15', accent: '#fef9c3', shape: 'star', source: 'バトルパス Tier 7' },
  { id: 'buddy_obsidian', name: 'VOID CUBE', nameJa: 'ヴォイド・キューブ', color: '#a855f7', accent: '#e9d5ff', shape: 'cube', source: 'ストア / 契約' },
  { id: 'buddy_tactical', name: 'AEGIS CREST', nameJa: 'イージス・クレスト', color: '#38bdf8', accent: '#bae6fd', shape: 'shield', source: 'バトルパス Tier 5' },
];

export interface BattlePassTier {
  tier: number;
  xpRequired: number;
  rewardType: 'title' | 'card' | 'buddy' | 'spray' | 'rp' | 'vp' | 'skin';
  rewardId: string;
  label: string;
  labelJa: string;
  amount?: number;
  freeTier?: boolean;
}

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  { tier: 1, xpRequired: 500, rewardType: 'title', rewardId: 'title_clutch', label: 'CLUTCH MASTER', labelJa: '称号: CLUTCH MASTER', freeTier: true },
  { tier: 2, xpRequired: 1200, rewardType: 'card', rewardId: 'card_horizon', label: 'TEAL HORIZON', labelJa: 'プレイヤーカード: ティール・ホライズン' },
  { tier: 3, xpRequired: 2000, rewardType: 'buddy', rewardId: 'buddy_crimson', label: 'CRIMSON CORE', labelJa: 'ガンバディ: クリムゾン・コア', freeTier: true },
  { tier: 4, xpRequired: 3000, rewardType: 'rp', rewardId: 'rp_20', label: '+20 RP', labelJa: 'レディアナイトポイント +20', amount: 20, freeTier: true },
  { tier: 5, xpRequired: 4200, rewardType: 'buddy', rewardId: 'buddy_tactical', label: 'AEGIS CREST', labelJa: 'ガンバディ: イージス・クレスト' },
  { tier: 6, xpRequired: 5600, rewardType: 'spray', rewardId: 'spray_ace', label: 'ACE CROWN', labelJa: 'スプレー: エース・クラウン', freeTier: true },
  { tier: 7, xpRequired: 7200, rewardType: 'buddy', rewardId: 'buddy_gold', label: 'APEX MEDALLION', labelJa: 'ガンバディ: エイペックス・メダル' },
  { tier: 8, xpRequired: 9000, rewardType: 'card', rewardId: 'card_radiant', label: 'APEX RADIANCE', labelJa: 'プレイヤーカード: エイペックス・ラディアンス', freeTier: true },
  { tier: 9, xpRequired: 11000, rewardType: 'vp', rewardId: 'vp_500', label: '+500 VP', labelJa: 'バーチャルポイント +500', amount: 500 },
  { tier: 10, xpRequired: 13500, rewardType: 'skin', rewardId: 'araxys_iridescence', label: 'ARAXYS IRIDESCENCE', labelJa: '限定スキン: アラキシス // イリデッセンス', freeTier: true },
];

export interface AgentContractTierDef {
  tier: number;
  xpRequired: number;
  rewardLabelJa: string;
  rewardType: 'spray' | 'title' | 'rp' | 'card' | 'AgentUnlock' | 'buddy' | 'sidearmSkin';
}

export const AGENT_CONTRACT_TIERS: AgentContractTierDef[] = [
  { tier: 1, xpRequired: 250, rewardLabelJa: 'エージェント・エンブレム スプレー', rewardType: 'spray' },
  { tier: 2, xpRequired: 600, rewardLabelJa: 'エージェント専用プレイヤーカード', rewardType: 'card' },
  { tier: 3, xpRequired: 1100, rewardLabelJa: 'エージェント初期称号', rewardType: 'title' },
  { tier: 4, xpRequired: 1750, rewardLabelJa: 'レディアナイトポイント +10 RP', rewardType: 'rp' },
  { tier: 5, xpRequired: 2500, rewardLabelJa: 'エージェント正式契約マスター称号', rewardType: 'AgentUnlock' },
  { tier: 6, xpRequired: 3500, rewardLabelJa: 'シグネチャー・ガンバディ', rewardType: 'buddy' },
  { tier: 7, xpRequired: 4800, rewardLabelJa: 'タクティカル・ホロ スプレー', rewardType: 'spray' },
  { tier: 8, xpRequired: 6400, rewardLabelJa: 'レディアナイトポイント +15 RP', rewardType: 'rp' },
  { tier: 9, xpRequired: 8200, rewardLabelJa: '契約完了記念プレイヤーカード', rewardType: 'card' },
  { tier: 10, xpRequired: 10000, rewardLabelJa: '契約限定サイドアームフィニッシュ', rewardType: 'sidearmSkin' },
];

export function getAgentContractTierInfo(xp: number): {
  currentTier: number;
  maxTier: number;
  nextTierXp: number;
  prevTierXp: number;
  pctInTier: number;
  completed: boolean;
} {
  let currentTier = 0;
  for (const t of AGENT_CONTRACT_TIERS) {
    if (xp >= t.xpRequired) currentTier = t.tier;
  }
  const maxTier = AGENT_CONTRACT_TIERS.length;
  const completed = currentTier >= maxTier;
  const prevTierXp = currentTier === 0 ? 0 : AGENT_CONTRACT_TIERS[currentTier - 1].xpRequired;
  const nextTierXp = completed
    ? AGENT_CONTRACT_TIERS[maxTier - 1].xpRequired
    : AGENT_CONTRACT_TIERS[currentTier].xpRequired;
  const span = Math.max(1, nextTierXp - prevTierXp);
  const pctInTier = completed ? 100 : Math.min(100, Math.max(0, Math.round(((xp - prevTierXp) / span) * 100)));
  return { currentTier, maxTier, nextTierXp, prevTierXp, pctInTier, completed };
}

export interface MissionEntry {
  id: string;
  kind: 'daily' | 'weekly';
  title: string;
  description: string;
  metric: 'kills' | 'headshots' | 'matches' | 'wins' | 'damage' | 'rounds';
  progress: number;
  target: number;
  xpReward: number;
  vpReward: number;
  claimed: boolean;
}

export interface StoreOfferItem {
  id: string;
  skinId: string;
  weaponId: WeaponId;
  title: string;
  jpTitle: string;
  basePriceVp: number;
  discountPct: number;
  rarity: string;
  rarityColor: string;
  revealed?: boolean;
  purchased?: boolean;
}

export interface PurchaseTransactionRecord {
  id: string;
  timestamp: string;
  itemType: 'daily_offer' | 'night_market' | 'bundle' | 'card' | 'chroma' | 'premium_pass' | 'accessory';
  itemId: string;
  itemNameJa: string;
  currency: 'VP' | 'RP' | 'KC';
  cost: number;
  balanceAfter: number;
}

export interface KcAccessoryOffer {
  id: string;
  kind: 'card' | 'title' | 'spray' | 'buddy';
  itemId: string;
  name: string;
  nameJa: string;
  kcCost: number;
  subtitle: string;
}

export const ACCESSORIES_KC_OFFERS: KcAccessoryOffer[] = [
  { id: 'kc_card_crimson', kind: 'card', itemId: 'card_crimson', name: 'SCARLET VANGUARD CARD', nameJa: 'スカーレット・ヴァンガード カード', kcCost: 2000, subtitle: 'PLAYER CARD' },
  { id: 'kc_card_eclipse', kind: 'card', itemId: 'card_eclipse', name: 'MIDNIGHT ECLIPSE CARD', nameJa: 'ミッドナイト・エクリプス カード', kcCost: 2250, subtitle: 'PLAYER CARD' },
  { id: 'kc_spray_ace', kind: 'spray', itemId: 'spray_ace', name: 'ACE CROWN SPRAY', nameJa: 'エース・クラウン スプレー', kcCost: 1500, subtitle: 'EXPRESSION' },
  { id: 'kc_spray_spike', kind: 'spray', itemId: 'spray_spike', name: 'DEFUSE THIS SPRAY', nameJa: '解除してみろ スプレー', kcCost: 1500, subtitle: 'EXPRESSION' },
  { id: 'kc_buddy_obsidian', kind: 'buddy', itemId: 'buddy_obsidian', name: 'VOID CUBE BUDDY', nameJa: 'ヴォイド・キューブ バディ', kcCost: 2500, subtitle: 'GUN BUDDY' },
  { id: 'kc_title_phantom', kind: 'title', itemId: 'title_phantom', name: 'SILENT STRIKER TITLE', nameJa: '称号: SILENT STRIKER', kcCost: 1000, subtitle: 'TITLE' },
];

export interface PremierTeamState {
  enrolled: boolean;
  name: string;
  tag: string;
  zone: string;
  crestPrimary: string;
  crestSecondary: string;
  crestIcon: 'chevron' | 'blade' | 'crown' | 'phoenix';
  division: string;
  premierScore: number;
}

export interface PracticePersonalBest {
  bestScore: number;
  bestAccuracyPct: number;
  bestHeadshotPct: number;
  bestReactionMs: number | null;
  totalSessions: number;
  byMode?: Record<string, { bestScore: number; bestKills: number }>;
}

export interface MatchProgressionRewardSummary {
  xpGained: number;
  vpGained: number;
  rrDelta: number;
  prevTotalRr: number;
  nextTotalRr: number;
  rankChange: { fromTier: string; toTier: string; direction: 'up' | 'down' } | null;
  levelBefore: number;
  levelAfter: number;
  rpLevelUpBonus?: number;
  contractAgentId?: AgentId;
  contractXpBefore?: number;
  contractXpAfter?: number;
  contractTierBefore?: number;
  contractTierAfter?: number;
  completedMissionTitles?: string[];
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  isPlacementMatch?: boolean;
  prevIsRankedPlaced?: boolean;
  performanceScore?: number;
  abilitiesUsed?: number;
}

export interface ProgressionState {
  vp: number; // Virtual Point (local-only, zero real-money billing)
  rp: number; // Radianite Point (for chromas)
  kc: number; // Kingdom Credits (for accessories & agent unlocks)
  level: number;
  xp: number;
  dailyCheckpoints: number; // 0..4 daily diamond checkpoints
  dailyCheckpointProgress: number; // 0..1000 progress toward next checkpoint
  isRankedPlaced: boolean; // false until player completes 1st ranked match
  rankedMatchesPlayed: number;
  totalRr: number; // Competitive RR (0 while unranked)
  peakRr: number; // Season peak RR
  seasonWins: number;
  seasonMatches: number;
  lastRrDelta: number;
  lastRankUp?: { fromTier: string; toTier: string; direction: 'up' | 'down' } | null;
  battlePassXp: number;
  battlePassPremium: boolean;
  claimedBpTiers: number[];
  missions: MissionEntry[];
  // Cosmetics
  equippedCardId: string;
  bannerCustomized?: boolean;
  unlockedCardIds: string[];
  favoriteCardIds: string[];
  equippedTitleId: string;
  unlockedTitleIds: string[];
  favoriteTitleIds: string[];
  equippedSprayId: string;
  equippedSprayWheel: string[];
  unlockedSprayIds: string[];
  favoriteSprayIds: string[];
  equippedBuddyByWeapon: Record<string, string>;
  unlockedBuddyIds: string[];
  favoriteBuddyIds: string[];
  equippedChromaByWeapon: Record<string, string>;
  unlockedChromaIds: string[];
  // Agent Contract Progress (agentId -> xp) & Favorites
  activeContractAgentId: AgentId;
  agentContractXp: Record<string, number>;
  favoriteAgentIds: AgentId[];
  completedContractAgentIds: AgentId[];
  // Store Rotation, Night Market & Transaction History
  storeDateKey: string;
  nightMarketExpiresAt: string;
  dailyOffers: StoreOfferItem[];
  nightMarketOffers: StoreOfferItem[];
  ownedBundleIds: string[];
  purchaseHistory: PurchaseTransactionRecord[];
  // Practice Range personal bests
  practiceBest: PracticePersonalBest;
  // Last match reward summary
  lastMatchRewardSummary?: MatchProgressionRewardSummary | null;
  // Persisted match keys to prevent duplicate rewards across sessions
  recentRewardedMatchKeys?: string[];
  // Premier Stage team
  premierTeam?: PremierTeamState;
}

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getNightMarketExpiryIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-28T23:59:59`;
}

function createDefaultMissions(): MissionEntry[] {
  return [
    {
      id: 'd_kills',
      kind: 'daily',
      title: 'タクティカル排除',
      description: '任意のモードで敵を 15 キルする',
      metric: 'kills',
      progress: 0,
      target: 15,
      xpReward: 750,
      vpReward: 150,
      claimed: false,
    },
    {
      id: 'd_hs',
      kind: 'daily',
      title: '精密ヘッドショット',
      description: 'ヘッドショットを 5 回決める',
      metric: 'headshots',
      progress: 0,
      target: 5,
      xpReward: 600,
      vpReward: 120,
      claimed: false,
    },
    {
      id: 'd_match',
      kind: 'daily',
      title: '作戦完了',
      description: 'マッチを 1 戦完了する',
      metric: 'matches',
      progress: 0,
      target: 1,
      xpReward: 500,
      vpReward: 100,
      claimed: false,
    },
    {
      id: 'w_damage',
      kind: 'weekly',
      title: '重火力制圧 (WEEKLY)',
      description: '累計 3,500 ダメージを与える',
      metric: 'damage',
      progress: 0,
      target: 3500,
      xpReward: 1800,
      vpReward: 400,
      claimed: false,
    },
    {
      id: 'w_wins',
      kind: 'weekly',
      title: '勝利の証明 (WEEKLY)',
      description: 'マッチで 3 勝する',
      metric: 'wins',
      progress: 0,
      target: 3,
      xpReward: 2200,
      vpReward: 500,
      claimed: false,
    },
  ];
}

function buildDailyOffers(): StoreOfferItem[] {
  return [
    {
      id: 'daily_1',
      skinId: 'elderflame_fantasy',
      weaponId: 'vandal',
      title: 'ELDERFLAME VANDAL',
      jpTitle: 'エルダーフレイム ヴァンダル',
      basePriceVp: 2175,
      discountPct: 0,
      rarity: 'ULTRA',
      rarityColor: '#ef4444',
      purchased: false,
    },
    {
      id: 'daily_2',
      skinId: 'kuronami_ronin',
      weaponId: 'operator',
      title: 'KURONAMI OPERATOR',
      jpTitle: 'クロナミ オペレーター',
      basePriceVp: 2375,
      discountPct: 0,
      rarity: 'EXCLUSIVE',
      rarityColor: '#a855f7',
      purchased: false,
    },
    {
      id: 'daily_3',
      skinId: 'reaver_wraith',
      weaponId: 'ghost',
      title: 'REAVER GHOST',
      jpTitle: 'リーヴァー ゴースト',
      basePriceVp: 1775,
      discountPct: 0,
      rarity: 'PREMIUM',
      rarityColor: '#ec4899',
      purchased: false,
    },
    {
      id: 'daily_4',
      skinId: 'araxys_iridescence',
      weaponId: 'phantom',
      title: 'ARAXYS PHANTOM',
      jpTitle: 'アラキシス ファントム',
      basePriceVp: 2175,
      discountPct: 0,
      rarity: 'EXCLUSIVE',
      rarityColor: '#eab308',
      purchased: false,
    },
  ];
}

function buildNightMarketOffers(): StoreOfferItem[] {
  return [
    {
      id: 'nm_1',
      skinId: 'elderflame_fantasy',
      weaponId: 'sheriff',
      title: 'ELDERFLAME SHERIFF',
      jpTitle: 'エルダーフレイム シェリフ',
      basePriceVp: 1775,
      discountPct: 38,
      rarity: 'ULTRA',
      rarityColor: '#ef4444',
      revealed: false,
      purchased: false,
    },
    {
      id: 'nm_2',
      skinId: 'kuronami_ronin',
      weaponId: 'vandal',
      title: 'KURONAMI VANDAL',
      jpTitle: 'クロナミ ヴァンダル',
      basePriceVp: 2175,
      discountPct: 44,
      rarity: 'EXCLUSIVE',
      rarityColor: '#a855f7',
      revealed: false,
      purchased: false,
    },
    {
      id: 'nm_3',
      skinId: 'reaver_wraith',
      weaponId: 'phantom',
      title: 'REAVER PHANTOM',
      jpTitle: 'リーヴァー ファントム',
      basePriceVp: 1775,
      discountPct: 29,
      rarity: 'PREMIUM',
      rarityColor: '#ec4899',
      revealed: false,
      purchased: false,
    },
    {
      id: 'nm_4',
      skinId: 'araxys_iridescence',
      weaponId: 'operator',
      title: 'ARAXYS OPERATOR',
      jpTitle: 'アラキシス オペレーター',
      basePriceVp: 2175,
      discountPct: 47,
      rarity: 'EXCLUSIVE',
      rarityColor: '#eab308',
      revealed: false,
      purchased: false,
    },
    {
      id: 'nm_5',
      skinId: 'prime_luxury',
      weaponId: 'knife',
      title: 'PRIME BLADE',
      jpTitle: 'プライム ブレード',
      basePriceVp: 2550,
      discountPct: 35,
      rarity: 'PREMIUM',
      rarityColor: '#f59e0b',
      revealed: false,
      purchased: false,
    },
    {
      id: 'nm_6',
      skinId: 'iceland_frost',
      weaponId: 'spectre',
      title: 'AVALANCHE SPECTRE',
      jpTitle: 'アヴァランチ スペクター',
      basePriceVp: 1275,
      discountPct: 49,
      rarity: 'DELUXE',
      rarityColor: '#06b6d4',
      revealed: false,
      purchased: false,
    },
  ];
}

function createInitialProgression(): ProgressionState {
  return {
    vp: 4200,
    rp: 100,
    kc: 2375,
    level: 17,
    xp: 420,
    dailyCheckpoints: 0,
    dailyCheckpointProgress: 0,
    isRankedPlaced: false,
    rankedMatchesPlayed: 0,
    totalRr: 0, // Starts Unranked; placed Iron I - Platinum III after 1st ranked match
    peakRr: 0,
    seasonWins: 0,
    seasonMatches: 0,
    lastRrDelta: 0,
    lastRankUp: null,
    battlePassXp: 1350,
    battlePassPremium: false,
    claimedBpTiers: [1],
    missions: createDefaultMissions(),
    equippedCardId: DEFAULT_PLAYER_CARD_ID,
    bannerCustomized: false,
    unlockedCardIds: [DEFAULT_PLAYER_CARD_ID, 'card_protocol', 'card_cyber'],
    favoriteCardIds: [DEFAULT_PLAYER_CARD_ID],
    equippedTitleId: 'title_vanguard',
    unlockedTitleIds: ['title_recruit', 'title_vanguard', 'title_clutch'],
    favoriteTitleIds: ['title_vanguard'],
    equippedSprayId: 'spray_gg',
    equippedSprayWheel: ['spray_gg', 'spray_hs', 'spray_vanguard', 'spray_ace'],
    unlockedSprayIds: ['spray_gg', 'spray_hs', 'spray_vanguard'],
    favoriteSprayIds: ['spray_gg'],
    equippedBuddyByWeapon: { '*': 'buddy_rp' },
    unlockedBuddyIds: ['buddy_none', 'buddy_rp'],
    favoriteBuddyIds: ['buddy_rp'],
    equippedChromaByWeapon: {},
    unlockedChromaIds: ['base', 'emerald'],
    activeContractAgentId: 'jett',
    agentContractXp: { jett: 1200, sova: 600 },
    favoriteAgentIds: ['jett'],
    completedContractAgentIds: [],
    storeDateKey: getTodayKey(),
    nightMarketExpiresAt: getNightMarketExpiryIso(),
    dailyOffers: buildDailyOffers(),
    nightMarketOffers: buildNightMarketOffers(),
    ownedBundleIds: [],
    purchaseHistory: [],
    practiceBest: {
      bestScore: 0,
      bestAccuracyPct: 0,
      bestHeadshotPct: 0,
      bestReactionMs: null,
      totalSessions: 0,
      byMode: {},
    },
    lastMatchRewardSummary: null,
    recentRewardedMatchKeys: [],
    premierTeam: {
      enrolled: false,
      name: '',
      tag: '',
      zone: 'TOKYO // APAC',
      crestPrimary: '#c89b54',
      crestSecondary: '#16202a',
      crestIcon: 'chevron',
      division: 'OPEN 1',
      premierScore: 0,
    },
  };
}

export function loadProgressionState(): ProgressionState {
  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressionState>;
      const base = createInitialProgression();
      const hasExplicitPlacementFlag = typeof parsed.isRankedPlaced === 'boolean';
      const legacyPlayedRanked =
        (typeof parsed.rankedMatchesPlayed === 'number' && parsed.rankedMatchesPlayed > 0) ||
        (typeof parsed.lastRrDelta === 'number' && parsed.lastRrDelta !== 0) ||
        Boolean(parsed.lastMatchRewardSummary?.isCompetitive);
      const isRankedPlaced = hasExplicitPlacementFlag
        ? Boolean(parsed.isRankedPlaced)
        : legacyPlayedRanked;
      const totalRr = isRankedPlaced
        ? typeof parsed.totalRr === 'number'
          ? parsed.totalRr
          : base.totalRr
        : 0;
      const peakRr = isRankedPlaced
        ? Math.max(typeof parsed.peakRr === 'number' ? parsed.peakRr : totalRr, totalRr)
        : 0;
      const rankedMatchesPlayed =
        typeof parsed.rankedMatchesPlayed === 'number'
          ? parsed.rankedMatchesPlayed
          : isRankedPlaced
            ? Math.max(1, parsed.seasonMatches ?? 1)
            : 0;
      const rawCardId =
        typeof parsed.equippedCardId === 'string' && parsed.equippedCardId.length > 0
          ? parsed.equippedCardId
          : DEFAULT_PLAYER_CARD_ID;
      // Migrate legacy untouched 'card_protocol' default to the new VALORANT default text banner
      const migratedCardId =
        !parsed.bannerCustomized && rawCardId === 'card_protocol'
          ? DEFAULT_PLAYER_CARD_ID
          : PLAYER_CARDS.some((c) => c.id === rawCardId)
            ? rawCardId
            : DEFAULT_PLAYER_CARD_ID;
      const merged: ProgressionState = {
        ...base,
        ...parsed,
        equippedCardId: migratedCardId,
        unlockedCardIds: Array.isArray(parsed.unlockedCardIds)
          ? Array.from(new Set([DEFAULT_PLAYER_CARD_ID, ...parsed.unlockedCardIds]))
          : base.unlockedCardIds,
        isRankedPlaced,
        rankedMatchesPlayed,
        totalRr,
        peakRr,
        missions:
          Array.isArray(parsed.missions) && parsed.missions.length > 0
            ? parsed.missions
            : base.missions,
        dailyOffers:
          Array.isArray(parsed.dailyOffers) && parsed.dailyOffers.length === 4
            ? parsed.dailyOffers
            : base.dailyOffers,
        nightMarketOffers:
          Array.isArray(parsed.nightMarketOffers) && parsed.nightMarketOffers.length === 6
            ? parsed.nightMarketOffers
            : base.nightMarketOffers,
        favoriteAgentIds: Array.isArray(parsed.favoriteAgentIds)
          ? parsed.favoriteAgentIds
          : base.favoriteAgentIds,
        completedContractAgentIds: Array.isArray(parsed.completedContractAgentIds)
          ? parsed.completedContractAgentIds
          : base.completedContractAgentIds,
        favoriteCardIds: Array.isArray(parsed.favoriteCardIds)
          ? parsed.favoriteCardIds
          : base.favoriteCardIds,
        favoriteTitleIds: Array.isArray(parsed.favoriteTitleIds)
          ? parsed.favoriteTitleIds
          : base.favoriteTitleIds,
        favoriteSprayIds: Array.isArray(parsed.favoriteSprayIds)
          ? parsed.favoriteSprayIds
          : base.favoriteSprayIds,
        favoriteBuddyIds: Array.isArray(parsed.favoriteBuddyIds)
          ? parsed.favoriteBuddyIds
          : base.favoriteBuddyIds,
        purchaseHistory: Array.isArray(parsed.purchaseHistory)
          ? parsed.purchaseHistory
          : base.purchaseHistory,
        kc: typeof parsed.kc === 'number' ? parsed.kc : base.kc,
        dailyCheckpoints:
          typeof parsed.dailyCheckpoints === 'number' ? parsed.dailyCheckpoints : base.dailyCheckpoints,
        dailyCheckpointProgress:
          typeof parsed.dailyCheckpointProgress === 'number'
            ? parsed.dailyCheckpointProgress
            : base.dailyCheckpointProgress,
        equippedSprayWheel:
          Array.isArray(parsed.equippedSprayWheel) && parsed.equippedSprayWheel.length === 4
            ? parsed.equippedSprayWheel
            : base.equippedSprayWheel,
        premierTeam: {
          ...base.premierTeam!,
          ...(parsed.premierTeam || {}),
        },
        practiceBest: { ...base.practiceBest, ...(parsed.practiceBest || {}) },
        recentRewardedMatchKeys: Array.isArray(parsed.recentRewardedMatchKeys)
          ? parsed.recentRewardedMatchKeys.slice(-50)
          : base.recentRewardedMatchKeys,
      };
      return merged;
    }
  } catch {
    // ignore storage errors
  }
  return createInitialProgression();
}

export function saveProgressionState(next: ProgressionState): boolean {
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rp-progression-updated'));
    }
    return true;
  } catch {
    return false;
  }
}

export function getWeaponChromaId(weaponId: string): string {
  const st = loadProgressionState();
  return st.equippedChromaByWeapon[weaponId] || st.equippedChromaByWeapon['*'] || 'base';
}

export function getWeaponChromaDef(weaponId: string): SkinChromaDef {
  const id = getWeaponChromaId(weaponId);
  return SKIN_CHROMAS.find((c) => c.id === id) || SKIN_CHROMAS[0];
}

export function setWeaponChromaId(weaponId: string, chromaId: string): ProgressionState {
  const st = loadProgressionState();
  st.equippedChromaByWeapon = { ...st.equippedChromaByWeapon, [weaponId]: chromaId };
  saveProgressionState(st);
  window.dispatchEvent(
    new CustomEvent('val-weapon-skin-changed', { detail: { weaponId, chromaId } })
  );
  return st;
}

export function setActiveAgentContract(agentId: AgentId): ProgressionState {
  const st = loadProgressionState();
  st.activeContractAgentId = agentId;
  saveProgressionState(st);
  return st;
}

export function toggleFavoriteAgent(agentId: AgentId): ProgressionState {
  const st = loadProgressionState();
  const exists = st.favoriteAgentIds.includes(agentId);
  st.favoriteAgentIds = exists
    ? st.favoriteAgentIds.filter((id) => id !== agentId)
    : [...st.favoriteAgentIds, agentId];
  saveProgressionState(st);
  return st;
}

export function toggleFavoriteItem(
  kind: 'card' | 'title' | 'spray' | 'buddy',
  itemId: string
): ProgressionState {
  const st = loadProgressionState();
  const toggle = (list: string[]) =>
    list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId];
  if (kind === 'card') st.favoriteCardIds = toggle(st.favoriteCardIds);
  else if (kind === 'title') st.favoriteTitleIds = toggle(st.favoriteTitleIds);
  else if (kind === 'spray') st.favoriteSprayIds = toggle(st.favoriteSprayIds);
  else if (kind === 'buddy') st.favoriteBuddyIds = toggle(st.favoriteBuddyIds);
  saveProgressionState(st);
  return st;
}

export function equipPlayerCard(cardId: string): ProgressionState {
  const st = loadProgressionState();
  const card = getPlayerCardById(cardId);
  st.equippedCardId = card.id;
  st.bannerCustomized = true;
  if (!st.unlockedCardIds.includes(card.id)) {
    st.unlockedCardIds = [...st.unlockedCardIds, card.id];
  }
  saveProgressionState(st);
  return st;
}

function appendTransaction(
  st: ProgressionState,
  tx: Omit<PurchaseTransactionRecord, 'id' | 'timestamp'>
): void {
  const record: PurchaseTransactionRecord = {
    ...tx,
    id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  st.purchaseHistory = [record, ...(st.purchaseHistory || [])].slice(0, 60);
}

export function unlockChroma(
  chromaId: string
): { ok: boolean; state: ProgressionState; error?: string } {
  const st = loadProgressionState();
  if (st.unlockedChromaIds.includes(chromaId)) return { ok: true, state: st };
  const def = SKIN_CHROMAS.find((c) => c.id === chromaId);
  if (!def) return { ok: false, state: st, error: '無効なクロマです' };
  if (st.rp < def.rpCost) {
    return { ok: false, state: st, error: `RPが不足しています（必要: ${def.rpCost} RP）` };
  }
  const prevState = loadProgressionState();
  st.rp -= def.rpCost;
  st.unlockedChromaIds = [...st.unlockedChromaIds, chromaId];
  appendTransaction(st, {
    itemType: 'chroma',
    itemId: chromaId,
    itemNameJa: `クロマ: ${def.nameJa}`,
    currency: 'RP',
    cost: def.rpCost,
    balanceAfter: st.rp,
  });
  if (!saveProgressionState(st)) {
    return { ok: false, state: prevState, error: '保存に失敗したためロールバックしました' };
  }
  return { ok: true, state: st };
}

export function revealNightMarketOffer(offerId: string): ProgressionState {
  const st = loadProgressionState();
  st.nightMarketOffers = st.nightMarketOffers.map((o) =>
    o.id === offerId ? { ...o, revealed: true } : o
  );
  saveProgressionState(st);
  return st;
}

export function purchaseStoreOffer(
  offerId: string,
  source: 'daily' | 'nightMarket'
): { ok: boolean; state: ProgressionState; error?: string } {
  const st = loadProgressionState();
  const list = source === 'daily' ? st.dailyOffers : st.nightMarketOffers;
  const offer = list.find((o) => o.id === offerId);
  if (!offer) return { ok: false, state: st, error: '商品が見つかりません' };
  if (offer.purchased) return { ok: false, state: st, error: 'すでに所有しています' };
  const finalPrice = Math.round(offer.basePriceVp * (1 - offer.discountPct / 100));
  if (st.vp < finalPrice) {
    return {
      ok: false,
      state: st,
      error: `VPが不足しています（必要: ${finalPrice.toLocaleString()} VP）`,
    };
  }
  const prevState = loadProgressionState();
  st.vp -= finalPrice;
  const updated = list.map((o) =>
    o.id === offerId ? { ...o, purchased: true, revealed: true } : o
  );
  if (source === 'daily') st.dailyOffers = updated;
  else st.nightMarketOffers = updated;
  appendTransaction(st, {
    itemType: source === 'daily' ? 'daily_offer' : 'night_market',
    itemId: offer.id,
    itemNameJa: offer.jpTitle,
    currency: 'VP',
    cost: finalPrice,
    balanceAfter: st.vp,
  });
  if (!saveProgressionState(st)) {
    return { ok: false, state: prevState, error: '保存に失敗したため取引をロールバックしました' };
  }
  unlockSkin(offer.skinId);
  return { ok: true, state: st };
}

export function purchaseFeaturedBundle(
  bundleId: string,
  priceVp: number,
  skinIds: string[],
  cardId?: string,
  buddyId?: string
): { ok: boolean; state: ProgressionState; error?: string } {
  const st = loadProgressionState();
  if (st.ownedBundleIds.includes(bundleId)) return { ok: true, state: st };
  if (st.vp < priceVp) {
    return {
      ok: false,
      state: st,
      error: `VPが不足しています（必要: ${priceVp.toLocaleString()} VP）`,
    };
  }
  const prevState = loadProgressionState();
  st.vp -= priceVp;
  st.ownedBundleIds = [...st.ownedBundleIds, bundleId];
  if (cardId && !st.unlockedCardIds.includes(cardId))
    st.unlockedCardIds = [...st.unlockedCardIds, cardId];
  if (buddyId && !st.unlockedBuddyIds.includes(buddyId))
    st.unlockedBuddyIds = [...st.unlockedBuddyIds, buddyId];
  appendTransaction(st, {
    itemType: 'bundle',
    itemId: bundleId,
    itemNameJa: 'レディアント・エクリプス コレクション',
    currency: 'VP',
    cost: priceVp,
    balanceAfter: st.vp,
  });
  if (!saveProgressionState(st)) {
    return { ok: false, state: prevState, error: '保存に失敗したため取引をロールバックしました' };
  }
  for (const s of skinIds) unlockSkin(s);
  return { ok: true, state: st };
}

export function claimMissionReward(missionId: string): { ok: boolean; state: ProgressionState } {
  const st = loadProgressionState();
  const m = st.missions.find((item) => item.id === missionId);
  if (!m || m.claimed || m.progress < m.target) return { ok: false, state: st };
  m.claimed = true;
  st.vp += m.vpReward;
  addXpToState(st, m.xpReward);
  saveProgressionState(st);
  return { ok: true, state: st };
}

export function claimBattlePassTier(tierNumber: number): { ok: boolean; state: ProgressionState } {
  const st = loadProgressionState();
  const tier = BATTLE_PASS_TIERS.find((t) => t.tier === tierNumber);
  if (!tier) return { ok: false, state: st };
  if (st.battlePassXp < tier.xpRequired) return { ok: false, state: st };
  if (st.claimedBpTiers.includes(tierNumber)) return { ok: false, state: st };
  if (!tier.freeTier && !st.battlePassPremium) return { ok: false, state: st };

  st.claimedBpTiers = [...st.claimedBpTiers, tierNumber];
  if (tier.rewardType === 'title' && !st.unlockedTitleIds.includes(tier.rewardId)) {
    st.unlockedTitleIds = [...st.unlockedTitleIds, tier.rewardId];
  } else if (tier.rewardType === 'card' && !st.unlockedCardIds.includes(tier.rewardId)) {
    st.unlockedCardIds = [...st.unlockedCardIds, tier.rewardId];
  } else if (tier.rewardType === 'buddy' && !st.unlockedBuddyIds.includes(tier.rewardId)) {
    st.unlockedBuddyIds = [...st.unlockedBuddyIds, tier.rewardId];
  } else if (tier.rewardType === 'spray' && !st.unlockedSprayIds.includes(tier.rewardId)) {
    st.unlockedSprayIds = [...st.unlockedSprayIds, tier.rewardId];
  } else if (tier.rewardType === 'rp') {
    st.rp += tier.amount || 10;
  } else if (tier.rewardType === 'vp') {
    st.vp += tier.amount || 250;
  } else if (tier.rewardType === 'skin') {
    unlockSkin(tier.rewardId);
  }
  saveProgressionState(st);
  return { ok: true, state: st };
}

export function upgradeBattlePassPremium(): {
  ok: boolean;
  state: ProgressionState;
  error?: string;
} {
  const st = loadProgressionState();
  if (st.battlePassPremium) return { ok: true, state: st };
  if (st.vp < 1000) return { ok: false, state: st, error: 'VPが不足しています（必要: 1,000 VP）' };
  const prevState = loadProgressionState();
  st.vp -= 1000;
  st.battlePassPremium = true;
  appendTransaction(st, {
    itemType: 'premium_pass',
    itemId: 'bp_act1_premium',
    itemNameJa: 'ACT I プレミアムバトルパス解放',
    currency: 'VP',
    cost: 1000,
    balanceAfter: st.vp,
  });
  if (!saveProgressionState(st)) {
    return { ok: false, state: prevState, error: '保存に失敗したためロールバックしました' };
  }
  return { ok: true, state: st };
}

function addXpToState(st: ProgressionState, xpGain: number): number {
  let rpBonus = 0;
  st.xp += xpGain;
  st.battlePassXp += xpGain;
  const curContract = st.activeContractAgentId || 'jett';
  const nextContractXp = (st.agentContractXp[curContract] || 0) + xpGain;
  st.agentContractXp = {
    ...st.agentContractXp,
    [curContract]: nextContractXp,
  };
  const contractInfo = getAgentContractTierInfo(nextContractXp);
  if (
    contractInfo.completed &&
    !st.completedContractAgentIds.includes(curContract)
  ) {
    st.completedContractAgentIds = [...st.completedContractAgentIds, curContract];
    if (!st.unlockedTitleIds.includes('title_tactician')) {
      st.unlockedTitleIds = [...st.unlockedTitleIds, 'title_tactician'];
    }
  }
  while (st.xp >= 1000) {
    st.xp -= 1000;
    st.level += 1;
    st.rp += 5;
    rpBonus += 5;
  }
  return rpBonus;
}

const rewardedMatchKeys = new Set<string>();

export function clearRewardedMatchKeysCache(): void {
  rewardedMatchKeys.clear();
}

/**
 * Applies real match statistics to XP, Level, Battle Pass, Missions, Agent Contract, and Competitive RR.
 * Deduplicated per matchKey so re-renders never double-grant rewards.
 */
export function recordMatchProgression(params: {
  matchKey: string;
  result: 'victory' | 'defeat' | 'draw';
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damageDealt: number;
  roundsPlayed: number;
  abilitiesUsed?: number;
  agentId: AgentId;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
}): MatchProgressionRewardSummary {
  const st = loadProgressionState();
  const isCompetitive =
    params.isCompetitive ??
    (params.queueType ? isRankedQueueType(params.queueType) : false);
  const storedKeys = Array.isArray(st.recentRewardedMatchKeys)
    ? st.recentRewardedMatchKeys
    : [];
  if (rewardedMatchKeys.has(params.matchKey) || storedKeys.includes(params.matchKey)) {
    rewardedMatchKeys.add(params.matchKey);
    if (st.lastMatchRewardSummary) return st.lastMatchRewardSummary;
    return {
      xpGained: 0,
      vpGained: 0,
      rrDelta: 0,
      prevTotalRr: st.totalRr,
      nextTotalRr: st.totalRr,
      rankChange: null,
      levelBefore: st.level,
      levelAfter: st.level,
      queueType: params.queueType,
      isCompetitive,
      isPlacementMatch: false,
      prevIsRankedPlaced: st.isRankedPlaced,
    };
  }
  rewardedMatchKeys.add(params.matchKey);

  const prevLevel = st.level;
  const prevTotalRr = st.totalRr;
  const prevIsRankedPlaced = Boolean(st.isRankedPlaced);
  const prevRank = getRankInfoFromRr(prevTotalRr, prevIsRankedPlaced);
  const contractAgentId = st.activeContractAgentId || params.agentId;
  const contractXpBefore = st.agentContractXp[contractAgentId] || 0;
  const contractTierBefore = getAgentContractTierInfo(contractXpBefore).currentTier;

  const xpGained =
    350 +
    params.roundsPlayed * 75 +
    params.kills * 35 +
    params.assists * 15 +
    (params.result === 'victory' ? 300 : 120);
  const vpGained = params.result === 'victory' ? 180 : 90;

  const abilitiesUsed = Math.max(0, Math.round(params.abilitiesUsed ?? 0));
  const perfInput: RankedPerformanceInput = {
    kills: params.kills,
    deaths: params.deaths,
    assists: params.assists,
    abilitiesUsed,
    roundsPlayed: params.roundsPlayed,
    result: params.result,
  };
  const performanceScore = computeMatchPerformanceScore(perfInput);

  let rrDelta = 0;
  let isPlacementMatch = false;
  let rankChange: { fromTier: string; toTier: string; direction: 'up' | 'down' } | null = null;
  if (isCompetitive) {
    if (!prevIsRankedPlaced) {
      // 1st ranked match: place player between Iron I (0) and Platinum III (1499)
      const placedRr = computePlacementRr(perfInput);
      isPlacementMatch = true;
      rrDelta = placedRr;
      st.isRankedPlaced = true;
      st.totalRr = placedRr;
      st.peakRr = Math.max(st.peakRr || 0, placedRr);
      st.lastRrDelta = placedRr;

      const nextRank = getRankInfoFromRr(st.totalRr, true);
      rankChange = {
        fromTier: UNRANKED_TIER.name,
        toTier: nextRank.tier.name,
        direction: 'up',
      };
      st.lastRankUp = rankChange;
    } else {
      // Post-placement performance-weighted RR delta (+10..+40 win, -5..-30 loss)
      rrDelta = computeRankedRrDelta(perfInput);
      st.totalRr = Math.max(0, st.totalRr + rrDelta);
      st.peakRr = Math.max(st.peakRr || 0, st.totalRr);
      st.lastRrDelta = rrDelta;

      const nextRank = getRankInfoFromRr(st.totalRr, true);
      if (nextRank.tierIndex > prevRank.tierIndex) {
        rankChange = { fromTier: prevRank.tier.name, toTier: nextRank.tier.name, direction: 'up' };
      } else if (nextRank.tierIndex < prevRank.tierIndex) {
        rankChange = { fromTier: prevRank.tier.name, toTier: nextRank.tier.name, direction: 'down' };
      }
      st.lastRankUp = rankChange;
    }
    st.rankedMatchesPlayed = (st.rankedMatchesPlayed || 0) + 1;
  }

  st.seasonMatches = (st.seasonMatches || 0) + 1;
  if (params.result === 'victory') {
    st.seasonWins = (st.seasonWins || 0) + 1;
  }
  st.vp += vpGained;
  const rpLevelUpBonus = addXpToState(st, xpGained);

  // Advance VALORANT 4-diamond daily checkpoints (+1,000 XP & +150 KC each checkpoint)
  const prevCheckpoints = st.dailyCheckpoints ?? 0;
  if (prevCheckpoints < 4) {
    let cpProg = (st.dailyCheckpointProgress ?? 0) + xpGained;
    let cpCount = prevCheckpoints;
    while (cpProg >= 1000 && cpCount < 4) {
      cpProg -= 1000;
      cpCount += 1;
      st.kc = Math.min(10000, (st.kc ?? 2375) + 150);
    }
    st.dailyCheckpoints = cpCount;
    st.dailyCheckpointProgress = cpCount >= 4 ? 1000 : cpProg;
  } else {
    st.kc = Math.min(10000, (st.kc ?? 2375) + 75);
  }

  const contractXpAfter = st.agentContractXp[contractAgentId] || 0;
  const contractTierAfter = getAgentContractTierInfo(contractXpAfter).currentTier;

  const completedMissionTitles: string[] = [];
  st.missions = st.missions.map((m) => {
    if (m.claimed) return m;
    const wasDone = m.progress >= m.target;
    let delta = 0;
    if (m.metric === 'kills') delta = params.kills;
    else if (m.metric === 'headshots') delta = params.headshots;
    else if (m.metric === 'matches') delta = 1;
    else if (m.metric === 'wins') delta = params.result === 'victory' ? 1 : 0;
    else if (m.metric === 'damage') delta = params.damageDealt;
    else if (m.metric === 'rounds') delta = params.roundsPlayed;
    const nextProgress = Math.min(m.target, m.progress + delta);
    if (!wasDone && nextProgress >= m.target) {
      completedMissionTitles.push(m.title);
    }
    return { ...m, progress: nextProgress };
  });

  const summary: MatchProgressionRewardSummary = {
    xpGained,
    vpGained,
    rrDelta,
    prevTotalRr,
    nextTotalRr: st.totalRr,
    rankChange,
    levelBefore: prevLevel,
    levelAfter: st.level,
    rpLevelUpBonus,
    contractAgentId,
    contractXpBefore,
    contractXpAfter,
    contractTierBefore,
    contractTierAfter,
    completedMissionTitles,
    queueType: params.queueType,
    isCompetitive,
    isPlacementMatch,
    prevIsRankedPlaced,
    performanceScore,
    abilitiesUsed,
  };

  st.recentRewardedMatchKeys = [...storedKeys.filter((k) => k !== params.matchKey), params.matchKey].slice(-50);
  st.lastMatchRewardSummary = summary;
  saveProgressionState(st);

  return summary;
}

export function recordPracticeSessionBest(stats: {
  subMode?: string;
  kills?: number;
  score: number;
  accuracyPct: number;
  headshotPct: number;
  avgReactionMs: number | null;
}): PracticePersonalBest {
  const st = loadProgressionState();
  const prev = st.practiceBest;
  const nextByMode = { ...(prev.byMode || {}) };
  if (stats.subMode) {
    const curMode = nextByMode[stats.subMode] || { bestScore: 0, bestKills: 0 };
    nextByMode[stats.subMode] = {
      bestScore: Math.max(curMode.bestScore, stats.score),
      bestKills: Math.max(curMode.bestKills, stats.kills ?? 0),
    };
  }
  const next: PracticePersonalBest = {
    bestScore: Math.max(prev.bestScore, stats.score),
    bestAccuracyPct: Math.max(prev.bestAccuracyPct, stats.accuracyPct),
    bestHeadshotPct: Math.max(prev.bestHeadshotPct, stats.headshotPct),
    bestReactionMs:
      stats.avgReactionMs !== null
        ? prev.bestReactionMs === null
          ? stats.avgReactionMs
          : Math.min(prev.bestReactionMs, stats.avgReactionMs)
        : prev.bestReactionMs,
    totalSessions: prev.totalSessions + 1,
    byMode: nextByMode,
  };
  st.practiceBest = next;
  saveProgressionState(st);
  return next;
}

export function purchaseAccessoryWithKc(offerId: string): {
  ok: boolean;
  state: ProgressionState;
  error?: string;
} {
  const st = loadProgressionState();
  const offer = ACCESSORIES_KC_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, state: st, error: 'アクセサリーが見つかりません' };
  const owned =
    (offer.kind === 'card' && st.unlockedCardIds.includes(offer.itemId)) ||
    (offer.kind === 'title' && st.unlockedTitleIds.includes(offer.itemId)) ||
    (offer.kind === 'spray' && st.unlockedSprayIds.includes(offer.itemId)) ||
    (offer.kind === 'buddy' && st.unlockedBuddyIds.includes(offer.itemId));
  if (owned) return { ok: false, state: st, error: 'すでに所有しています' };
  if ((st.kc ?? 0) < offer.kcCost) {
    return { ok: false, state: st, error: `キングダムクレジット不足 (必要: ${offer.kcCost.toLocaleString()} KC)` };
  }
  st.kc = (st.kc ?? 0) - offer.kcCost;
  if (offer.kind === 'card') st.unlockedCardIds = [...st.unlockedCardIds, offer.itemId];
  else if (offer.kind === 'title') st.unlockedTitleIds = [...st.unlockedTitleIds, offer.itemId];
  else if (offer.kind === 'spray') st.unlockedSprayIds = [...st.unlockedSprayIds, offer.itemId];
  else if (offer.kind === 'buddy') st.unlockedBuddyIds = [...st.unlockedBuddyIds, offer.itemId];
  appendTransaction(st, {
    itemType: 'accessory',
    itemId: offer.id,
    itemNameJa: offer.nameJa,
    currency: 'KC',
    cost: offer.kcCost,
    balanceAfter: st.kc,
  });
  saveProgressionState(st);
  return { ok: true, state: st };
}

export function setSprayWheelSlot(slotIndex: number, sprayId: string): ProgressionState {
  const st = loadProgressionState();
  const wheel = Array.isArray(st.equippedSprayWheel) && st.equippedSprayWheel.length === 4
    ? [...st.equippedSprayWheel]
    : ['spray_gg', 'spray_hs', 'spray_vanguard', 'spray_ace'];
  if (slotIndex >= 0 && slotIndex < 4) {
    wheel[slotIndex] = sprayId;
    st.equippedSprayWheel = wheel;
    if (slotIndex === 0) st.equippedSprayId = sprayId;
    saveProgressionState(st);
  }
  return st;
}

export function updatePremierTeam(partial: Partial<PremierTeamState>): ProgressionState {
  const st = loadProgressionState();
  const cur: PremierTeamState = st.premierTeam || {
    enrolled: false,
    name: '',
    tag: '',
    zone: 'TOKYO // APAC',
    crestPrimary: '#c89b54',
    crestSecondary: '#16202a',
    crestIcon: 'chevron',
    division: 'OPEN 1',
    premierScore: 0,
  };
  st.premierTeam = { ...cur, ...partial };
  saveProgressionState(st);
  return st;
}
