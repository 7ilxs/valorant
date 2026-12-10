import { AbilityKey, AgentId } from './types';

export type InitiatorControlMode =
  | 'equip'
  | 'equip_charge'
  | 'equip_channel'
  | 'equip_drone'
  | 'equip_map'
  | 'equip_ult_shots'
  | 'instant';

export interface InitiatorAbilityControlConfig {
  agentId: AgentId;
  key: AbilityKey;
  abilityId: string;
  mode: InitiatorControlMode;
  hintJa: string;
  activeHintJa?: string;
}

export const INITIATOR_AGENT_IDS: ReadonlyArray<AgentId> = [
  'sova',
  'breach',
  'skye',
  'kayo',
  'fade',
  'gekko',
  'tejo',
];

export function isInitiatorAgent(agentId: AgentId): boolean {
  return (INITIATOR_AGENT_IDS as ReadonlyArray<string>).includes(agentId);
}

/**
 * Exact Patch 13.11 Initiator control & gameplay parameters.
 * Used by both TacticalGameEngine and automated unit tests.
 */
export const INITIATOR_CONSTANTS = {
  sova: {
    droneDurationSec: 7.0,
    droneHp: 100,
    droneSpeed: 10.2,
    droneDartCooldownSec: 1.6,
    droneDartReconSec: 5.0,
    shockMaxDamage: 75,
    shockRadius: 4.2,
    shockMinSpeed: 20,
    shockMaxSpeed: 46,
    boltChargeSec: 1.15,
    reconWarmupSec: 1.0,
    reconPulseCount: 3,
    reconPulseIntervalSec: 1.4,
    reconRadius: 24.0,
    reconHp: 20,
    furyWindowSec: 6.0,
    furyMaxShots: 3,
    furyDamage: 80,
    furyRange: 66.0,
    furyBeamRadius: 1.85,
    furyShotCooldownSec: 0.85,
    furyReconSec: 4.5,
  },
  breach: {
    aftershockChargeSec: 2.2,
    aftershockBursts: 3,
    aftershockBurstIntervalSec: 0.6,
    aftershockDamage: 60,
    aftershockRadius: 3.4,
    aftershockMaxWallRange: 22.0,
    flashpointFuseSec: 0.5,
    flashpointBlindSec: 2.25,
    flashpointMaxWallRange: 26.0,
    faultLineChargeSec: 1.0,
    faultLineMinRange: 10.0,
    faultLineMaxRange: 38.0,
    faultLineDelaySec: 1.1,
    faultLineWidth: 6.0,
    faultLineStunSec: 2.5,
    rollingThunderWidth: 18.0,
    rollingThunderLength: 36.0,
    rollingThunderWaves: 6,
    rollingThunderWaveIntervalSec: 0.24,
    rollingThunderStunSec: 4.0,
    rollingThunderKnockupVelY: 8.8,
  },
  skye: {
    regrowthMaxPool: 100,
    regrowthHealPerSec: 20,
    regrowthRadius: 16.0,
    trailblazerDurationSec: 6.0,
    trailblazerHp: 100,
    trailblazerSpeed: 11.4,
    trailblazerDirectDmg: 30,
    trailblazerStunSec: 4.0,
    trailblazerStunRadius: 4.2,
    guidingLightFlightSec: 2.5,
    guidingLightSpeed: 22.0,
    guidingLightBlindSec: 2.25,
    guidingLightHp: 60,
    seekersDurationSec: 15.0,
    seekersCount: 3,
    seekersHp: 150,
    seekersNearsightSec: 3.5,
    seekersNearsightRange: 7.0,
  },
  kayo: {
    fragmentDurationSec: 4.0,
    fragmentBursts: 4,
    fragmentBurstIntervalSec: 1.0,
    fragmentMaxDamage: 60,
    fragmentRadius: 4.2,
    flashPrimaryFuseSec: 1.6,
    flashPrimaryBlindSec: 2.25,
    flashSecondaryFuseSec: 1.0,
    flashSecondaryBlindSec: 1.5,
    flashBounceFuseSec: 0.8,
    zeroPointWarmupSec: 1.0,
    zeroPointRadius: 15.0,
    zeroPointSuppressSec: 8.0,
    zeroPointHp: 20,
    nullCmdDurationSec: 12.0,
    nullCmdPulseIntervalSec: 3.0,
    nullCmdPulseRadius: 20.0,
    nullCmdSuppressSec: 4.0,
    nullCmdFireRateBonus: 1.1,
    nullCmdHandlingMult: 0.9,
    nullCmdDownedSec: 15.0,
    nullCmdReviveHoldSec: 3.0,
  },
  fade: {
    prowlerDurationSec: 2.5,
    prowlerHp: 60,
    prowlerSpeed: 10.8,
    prowlerLockSpeed: 13.8,
    prowlerNearsightSec: 2.75,
    prowlerNearsightRange: 7.0,
    seizeLandWarmupSec: 0.5,
    seizeDurationSec: 4.5,
    seizeRadius: 5.0,
    seizeDecayAmount: 75,
    hauntLandWarmupSec: 0.5,
    hauntDurationSec: 2.0,
    hauntPulseCount: 2,
    hauntRadius: 22.0,
    hauntTrailSec: 12.0,
    hauntHp: 20,
    nightfallDurationSec: 12.0,
    nightfallWidth: 16.0,
    nightfallLength: 38.0,
    nightfallDecayAmount: 75,
  },
  gekko: {
    orbLifetimeSec: 15.0,
    orbPickupHoldSec: 1.5,
    orbPickupRadius: 3.8,
    orbRechargeCooldownSec: 10.0,
    moshPitDelaySec: 3.0,
    moshPitRadius: 5.0,
    moshPitMaxDamage: 150,
    wingmanDurationSec: 5.0,
    wingmanHp: 80,
    wingmanStunSec: 2.5,
    wingmanStunRadius: 4.0,
    dizzyChargeSec: 0.5,
    dizzyFlightSec: 1.8,
    dizzyBlindSec: 2.0,
    dizzyHp: 40,
    dizzySightRange: 26.0,
    thrashDurationSec: 6.0,
    thrashHp: 180,
    thrashSpeed: 12.2,
    thrashDetainSec: 6.0,
    thrashRadius: 5.0,
  },
  tejo: {
    droneDurationSec: 6.0,
    droneHp: 80,
    droneSpeed: 11.0,
    dronePulseRadius: 16.0,
    droneSuppressSec: 8.0,
    droneReconSec: 6.0,
    deliveryFuseSec: 0.8,
    deliveryMinDmg: 20,
    deliveryMaxDmg: 35,
    deliveryRadius: 4.4,
    deliveryStunSec: 2.5,
    salvoMapRange: 45.0,
    salvoMaxTargets: 2,
    salvoBurstsPerTarget: 3,
    salvoBurstIntervalSec: 0.65,
    salvoBurstDamage: 65,
    salvoRadius: 4.5,
    salvoArrivalSec: 1.15,
    armageddonMapRange: 48.0,
    armageddonWarnSec: 1.1,
    armageddonWaves: 6,
    armageddonWaveIntervalSec: 0.35,
    armageddonDamage: 60,
    armageddonRadius: 5.8,
  },
} as const;

export const INITIATOR_ABILITY_CONTROLS: Record<string, InitiatorAbilityControlConfig> = {
  // Sova
  sova_c: {
    agentId: 'sova',
    key: 'C',
    abilityId: 'sova_c',
    mode: 'equip_drone',
    hintJa: '左クリック: オウルドローン展開（WASD/Space/Ctrl操縦・左クリックでダーツ）',
    activeHintJa: 'オウルドローン操縦中 — WASD/Space/Ctrl 移動 · [左クリック] ダーツ発射 · [C] 終了',
  },
  sova_q: {
    agentId: 'sova',
    key: 'Q',
    abilityId: 'sova_q',
    mode: 'equip_charge',
    hintJa: '左クリック長押し: 飛距離チャージ（離して発射） / 右クリック: バウンド切替(0〜2)',
  },
  sova_e: {
    agentId: 'sova',
    key: 'E',
    abilityId: 'sova_e',
    mode: 'equip_charge',
    hintJa: '左クリック長押し: 飛距離チャージ（離して発射） / 右クリック: バウンド切替(0〜2)',
  },
  sova_x: {
    agentId: 'sova',
    key: 'X',
    abilityId: 'sova_x',
    mode: 'equip_ult_shots',
    hintJa: '左クリック: 壁貫通レーザー発射（6秒以内に最大3発・80ダメージ＋位置特定）',
    activeHintJa: 'ハンターズフューリー展開中 — [左クリック] レーザー発射',
  },

  // Breach
  breach_c: {
    agentId: 'breach',
    key: 'C',
    abilityId: 'breach_c',
    mode: 'equip',
    hintJa: '壁や床に照準を合わせて左クリック: 壁貫通の3連続爆発を設置',
  },
  breach_q: {
    agentId: 'breach',
    key: 'Q',
    abilityId: 'breach_q',
    mode: 'equip',
    hintJa: '壁や障害物に照準を合わせて左クリック: 壁貫通フラッシュ（0.5秒後起爆）',
  },
  breach_e: {
    agentId: 'breach',
    key: 'E',
    abilityId: 'breach_e',
    mode: 'equip_charge',
    hintJa: '左クリック長押し: 直線飛距離をチャージ → 離して1.1秒後に地震波スタン',
  },
  breach_x: {
    agentId: 'breach',
    key: 'X',
    abilityId: 'breach_x',
    mode: 'equip',
    hintJa: '左クリック: 前方幅18mの壁貫通・連続地震波（4秒スタン＋ノックアップ）',
  },

  // Skye
  skye_c: {
    agentId: 'skye',
    key: 'C',
    abilityId: 'skye_c',
    mode: 'equip_channel',
    hintJa: '左クリック長押し: 可視範囲の味方全員を継続回復（合計100HP・自身不可）',
  },
  skye_q: {
    agentId: 'skye',
    key: 'Q',
    abilityId: 'skye_q',
    mode: 'equip_drone',
    hintJa: '左クリック: トレイルブレイザー操作開始（W前進/マウス旋回・左クリックで飛び掛かり）',
    activeHintJa: 'トレイルブレイザー操縦中 — W前進・マウス旋回 · [左クリック] 飛び掛かり(30dmg+4sスタン)',
  },
  skye_e: {
    agentId: 'skye',
    key: 'E',
    abilityId: 'skye_e',
    mode: 'equip',
    hintJa: '左クリック: 鷹を放つ（長押しで軌道操作） / 飛行中 [E] でフラッシュ起爆',
    activeHintJa: 'ガイディングライト飛行中 — 左クリック長押しで操作 · [E] 再押しでフラッシュ起爆',
  },
  skye_x: {
    agentId: 'skye',
    key: 'X',
    abilityId: 'skye_x',
    mode: 'equip',
    hintJa: '左クリック: 最も近い敵3体を自動追尾するシーカーを展開（視界7m制限）',
  },

  // KAY/O
  kayo_c: {
    agentId: 'kayo',
    key: 'C',
    abilityId: 'kayo_c',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（着弾地点で4連続爆発）',
  },
  kayo_q: {
    agentId: 'kayo',
    key: 'Q',
    abilityId: 'kayo_q',
    mode: 'equip',
    hintJa: '左クリック: 上投げ(1.6秒起爆) / 右クリック: 下投げ(1.0秒起爆・バウンド後0.8秒)',
  },
  kayo_e: {
    agentId: 'kayo',
    key: 'E',
    abilityId: 'kayo_e',
    mode: 'equip',
    hintJa: '左クリック: 抑制ナイフを投擲（1秒後に壁貫通パルス・8秒抑制＋人数特定）',
  },
  kayo_x: {
    agentId: 'kayo',
    key: 'X',
    abilityId: 'kayo_x',
    mode: 'instant',
    hintJa: '即時発動: 12秒間強化＋3秒ごとに巨大抑制パルス（ダウン時は味方がF長押しで蘇生可）',
    activeHintJa: 'ヌル/コマンド稼働中 — 3秒ごとに壁貫通抑制パルス',
  },

  // Fade
  fade_c: {
    agentId: 'fade',
    key: 'C',
    abilityId: 'fade_c',
    mode: 'equip',
    hintJa: '左クリック短押し: 直進 / 左クリック長押し: マウス方向へプラウラー誘導',
  },
  fade_q: {
    agentId: 'fade',
    key: 'Q',
    abilityId: 'fade_q',
    mode: 'equip',
    hintJa: '左クリック: オーブ投擲 / 飛行中 [Q] 再押し: 真下へ急落下（拘束＋衰弱＋聴覚喪失）',
    activeHintJa: 'シーズ飛行中 — [Q] 再押しで真下へ急落下',
  },
  fade_e: {
    agentId: 'fade',
    key: 'E',
    abilityId: 'fade_e',
    mode: 'equip',
    hintJa: '左クリック: オーブ投擲 / 飛行中 [E] 再押し: 真下へ急落下（位置特定＋12秒痕跡）',
    activeHintJa: 'ホウント飛行中 — [E] 再押しで真下へ急落下',
  },
  fade_x: {
    agentId: 'fade',
    key: 'X',
    abilityId: 'fade_x',
    mode: 'equip',
    hintJa: '左クリック: 壁貫通の悪夢の波を放つ（12秒間 衰弱・聴覚喪失・痕跡）',
  },

  // Gekko
  gekko_c: {
    agentId: 'gekko',
    key: 'C',
    abilityId: 'gekko_c',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（着弾3秒後に広範囲大爆発）',
  },
  gekko_q: {
    agentId: 'gekko',
    key: 'Q',
    abilityId: 'gekko_q',
    mode: 'equip',
    hintJa: '左クリック: 前方へ索敵スタン / 右クリック: スパイク設置・解除代行（球体はF長押し1.5秒回収）',
  },
  gekko_e: {
    agentId: 'gekko',
    key: 'E',
    abilityId: 'gekko_e',
    mode: 'equip',
    hintJa: '左クリック: 空中へ投擲（0.5秒後プラズマブラインド・球体はF長押し1.5秒回収）',
  },
  gekko_x: {
    agentId: 'gekko',
    key: 'X',
    abilityId: 'gekko_x',
    mode: 'equip_drone',
    hintJa: '左クリック: スラッシュ操作開始（WASD/マウス操縦・左クリックで6秒拘束飛び掛かり）',
    activeHintJa: 'スラッシュ操縦中 — WASD/マウス移動 · [左クリック] 飛び掛かり爆発(6秒拘束)',
  },

  // Tejo
  tejo_c: {
    agentId: 'tejo',
    key: 'C',
    abilityId: 'tejo_c',
    mode: 'equip_drone',
    hintJa: '左クリック: ステルスドローン射出（WASD/マウス操縦・左クリックで16m抑制パルス）',
    activeHintJa: 'ステルスドローン操縦中 — WASD/マウス移動 · [左クリック] 半径16m抑制パルス発動',
  },
  tejo_q: {
    agentId: 'tejo',
    key: 'Q',
    abilityId: 'tejo_q',
    mode: 'equip',
    hintJa: '左クリック: 即貼り付き / 右クリック: 1回バウンド後に貼り付き（20〜35dmg＋2.5秒スタン）',
  },
  tejo_e: {
    agentId: 'tejo',
    key: 'E',
    abilityId: 'tejo_e',
    mode: 'equip_map',
    hintJa: 'ARマップ表示中 — マウスで照準 · [左クリック] 地点指定(最大2) · [右クリック] ミサイル発射',
  },
  tejo_x: {
    agentId: 'tejo',
    key: 'X',
    abilityId: 'tejo_x',
    mode: 'equip_map',
    hintJa: 'タクティカルマップ表示中 — [左クリック] 起点指定 → 再度[左クリック] 終点指定 · [右クリック] 起点キャンセル',
  },
};

export function getInitiatorControlConfig(abilityId: string): InitiatorAbilityControlConfig | null {
  return INITIATOR_ABILITY_CONTROLS[abilityId] ?? null;
}

/**
 * Pure helper: compute Sova bolt launch speed from charge [0..1].
 */
export function computeSovaBoltSpeed(charge: number): number {
  const clamped = Math.max(0, Math.min(1, charge));
  return (
    INITIATOR_CONSTANTS.sova.shockMinSpeed +
    (INITIATOR_CONSTANTS.sova.shockMaxSpeed - INITIATOR_CONSTANTS.sova.shockMinSpeed) * clamped
  );
}

/**
 * Pure helper: compute Breach Fault Line range from charge [0..1].
 */
export function computeBreachFaultLineRange(charge: number): number {
  const clamped = Math.max(0, Math.min(1, charge));
  return (
    INITIATOR_CONSTANTS.breach.faultLineMinRange +
    (INITIATOR_CONSTANTS.breach.faultLineMaxRange - INITIATOR_CONSTANTS.breach.faultLineMinRange) *
      clamped
  );
}

/**
 * Pure helper: compute Tejo Special Delivery damage (20..35) from distance to blast center.
 */
export function computeTejoDeliveryDamage(dist: number): number {
  const radius = INITIATOR_CONSTANTS.tejo.deliveryRadius;
  if (dist > radius) return 0;
  const t = Math.max(0, 1 - dist / radius);
  return Math.round(
    INITIATOR_CONSTANTS.tejo.deliveryMinDmg +
      (INITIATOR_CONSTANTS.tejo.deliveryMaxDmg - INITIATOR_CONSTANTS.tejo.deliveryMinDmg) * t
  );
}
