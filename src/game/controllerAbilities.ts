import { AbilityKey, AgentId } from './types';

export type ControllerControlMode =
  | 'equip'
  | 'equip_map'
  | 'equip_marker'
  | 'equip_3d_smoke'
  | 'equip_toggle'
  | 'astral_form'
  | 'star_remote'
  | 'instant_kill_window'
  | 'dead_instant';

export interface ControllerAbilityControlConfig {
  agentId: AgentId;
  key: AbilityKey;
  abilityId: string;
  mode: ControllerControlMode;
  hintJa: string;
  activeHintJa?: string;
}

export const CONTROLLER_AGENT_IDS: ReadonlyArray<AgentId> = [
  'brimstone',
  'omen',
  'viper',
  'astra',
  'harbor',
  'clove',
  'miks',
];

export function isControllerAgent(agentId: AgentId): boolean {
  return (CONTROLLER_AGENT_IDS as ReadonlyArray<string>).includes(agentId);
}

/**
 * Exact Patch 13.11 Controller control & gameplay parameters.
 * Used by both TacticalGameEngine and automated unit tests.
 */
export const CONTROLLER_CONSTANTS = {
  brimstone: {
    stimDurationSec: 12.0,
    stimRadius: 5.0,
    stimFireRateBonus: 1.1,
    stimMoveSpeedBonus: 1.1,
    stimHandlingMult: 0.9,
    mollyDurationSec: 8.0,
    mollyDps: 60,
    mollyRadius: 4.5,
    skySmokeMapRange: 44.0,
    skySmokeMaxTargets: 3,
    skySmokeDeployDelaySec: 1.0,
    skySmokeDurationSec: 19.25,
    skySmokeRadius: 4.0,
    orbitalMapRange: 52.0,
    orbitalWarnSec: 2.0,
    orbitalDurationSec: 3.5,
    orbitalDps: 120,
    orbitalRadius: 6.0,
  },
  omen: {
    shroudRange: 15.0,
    shroudCastSec: 1.0,
    paranoiaRange: 25.0,
    paranoiaSpeed: 22.0,
    paranoiaRadius: 4.2,
    paranoiaNearsightSec: 2.0,
    paranoiaDeafenSec: 2.0,
    darkCoverMinRange: 4.0,
    darkCoverMaxRange: 78.0,
    darkCoverStartRange: 18.0,
    darkCoverDurationSec: 15.0,
    darkCoverRadius: 4.0,
    shadowChannelSec: 4.0,
    shadowHp: 100,
    shadowMapRange: 90.0,
  },
  viper: {
    snakeBiteDurationSec: 6.5,
    snakeBiteDps: 25,
    snakeBiteRadius: 4.0,
    snakeBiteVulnerableSec: 4.0,
    fuelMax: 100,
    fuelSingleDrainPerSec: 100 / 15.0, // 15s solo
    fuelDualDrainPerSec: 100 / 10.0, // 10s dual
    fuelRegenPerSec: 5.0,
    orbPickupRadius: 3.6,
    orbRadius: 4.0,
    screenLength: 42.0,
    screenHeight: 5.0,
    pitRadius: 14.5,
    pitOutGraceSec: 15.0,
    decayPerSec: 30,
  },
  astra: {
    maxStars: 4,
    starArmSec: 1.4,
    starFakeSmokeSec: 2.0,
    gravityPullSec: 2.75,
    gravityRadius: 5.0,
    gravityVulnerableSec: 5.0,
    novaChargeSec: 1.25,
    novaStunSec: 2.5,
    novaRadius: 5.0,
    nebulaDurationSec: 14.25,
    nebulaRadius: 4.0,
    divideWarmupSec: 1.5,
    divideDurationSec: 21.0,
    divideLength: 140.0,
    divideHeight: 16.0,
  },
  harbor: {
    stormSurgeDelaySec: 0.6,
    stormSurgeRadius: 4.8,
    stormSurgeNearsightSec: 2.5,
    stormSurgeSlowSec: 2.0,
    highTideDurationSec: 15.0,
    highTideMaxLength: 42.0,
    highTideSlowSec: 2.0,
    coveMinRange: 4.0,
    coveMaxRange: 72.0,
    coveStartRange: 16.0,
    coveDurationSec: 15.0,
    coveRadius: 4.0,
    coveShieldHp: 500,
    reckoningSpeed: 12.0,
    reckoningDurationSec: 7.0,
    reckoningRadius: 6.5,
    reckoningNearsightSec: 2.5,
    reckoningSlowSec: 2.0,
  },
  clove: {
    pickMeUpKillWindowSec: 4.5,
    pickMeUpDurationSec: 9.0,
    pickMeUpOverheal: 50,
    pickMeUpSpeedBonus: 1.1,
    meddleAirFuseSec: 0.75,
    meddleRadius: 4.0,
    meddleDecaySec: 5.0,
    meddleDecayAmount: 90,
    ruseMapRange: 50.0,
    ruseAliveDurationSec: 13.5,
    ruseDeadDurationSec: 6.0,
    ruseRadius: 4.0,
    notDeadYetGraceSec: 3.8,
    notDeadYetGhostSec: 2.0,
    notDeadYetTimerSec: 10.0,
  },
  miks: {
    pulseMaxPulses: 3,
    pulseIntervalSec: 1.75,
    pulseRadius: 5.0,
    pulseHp: 60,
    pulseStunSec: 2.2,
    pulseHealInstant: 20,
    pulseHealTick: 12,
    harmonizeDurationSec: 8.0,
    harmonizeRange: 18.0,
    harmonizeFireRateBonus: 1.12,
    harmonizeReloadMult: 0.85,
    waveformMapRange: 50.0,
    waveformDurationSec: 15.0,
    waveformRadius: 4.0,
    bassQuakeChargeSec: 0.55,
    bassQuakeRange: 26.0,
    bassQuakeConeHalfAngleRad: Math.PI / 4, // 90 deg fan
    bassQuakeKnockback: 11.0,
    bassQuakeDeafenSec: 5.0,
    bassQuakeSlowSec: 4.0,
  },
} as const;

export const CONTROLLER_ABILITY_CONTROLS: Record<string, ControllerAbilityControlConfig> = {
  // Brimstone
  brimstone_c: {
    agentId: 'brimstone',
    key: 'C',
    abilityId: 'brimstone_c',
    mode: 'equip',
    hintJa: '左クリック: スティムビーコン投擲（12秒間 射速+10%・移動+10%・リロード/構え90%）',
  },
  brimstone_q: {
    agentId: 'brimstone',
    key: 'Q',
    abilityId: 'brimstone_q',
    mode: 'equip',
    hintJa: '左クリック: 焼夷弾を発射（壁反射・床着弾で8秒間高火力炎上）',
  },
  brimstone_e: {
    agentId: 'brimstone',
    key: 'E',
    abilityId: 'brimstone_e',
    mode: 'equip_map',
    hintJa: 'タクティカルマップ表示中 — [左クリック] 最大3箇所指定 · [右クリック] スモーク投下',
  },
  brimstone_x: {
    agentId: 'brimstone',
    key: 'X',
    abilityId: 'brimstone_x',
    mode: 'equip_map',
    hintJa: 'タクティカルマップ表示中 — [左クリック] オービタルストライク照射地点を決定',
  },

  // Omen
  omen_c: {
    agentId: 'omen',
    key: 'C',
    abilityId: 'omen_c',
    mode: 'equip_marker',
    hintJa: '左クリック: マーカー位置へテレポート（1秒詠唱・射程15m）',
  },
  omen_q: {
    agentId: 'omen',
    key: 'Q',
    abilityId: 'omen_q',
    mode: 'equip',
    hintJa: '左クリック: 壁・床貫通の闇弾を発射（射程25m・近視7m＆聴覚喪失2秒）',
  },
  omen_e: {
    agentId: 'omen',
    key: 'E',
    abilityId: 'omen_e',
    mode: 'equip_3d_smoke',
    hintJa: '左クリック長押し: 遠くへ / 右クリック長押し: 近くへ / [R] 専用空間・通常視点切替 / [E/Space] 配置',
  },
  omen_x: {
    agentId: 'omen',
    key: 'X',
    abilityId: 'omen_x',
    mode: 'equip_map',
    hintJa: 'マップ全体表示中 — [左クリック] 任意地点へ影テレポート開始 · [X] キャンセル',
    activeHintJa: 'フロム・ザ・シャドウズ詠唱中 — [X] 再押しでキャンセル',
  },

  // Viper
  viper_c: {
    agentId: 'viper',
    key: 'C',
    abilityId: 'viper_c',
    mode: 'equip',
    hintJa: '左クリック: 酸カプセル投擲（壁反射・6.5秒間継続ダメージ＋弱体化2倍）',
  },
  viper_q: {
    agentId: 'viper',
    key: 'Q',
    abilityId: 'viper_q',
    mode: 'equip_toggle',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（設置後は[Q]オン/オフ・近くで[F]回収）',
    activeHintJa: 'ポイズンクラウド稼働中 — [Q] オフ切替',
  },
  viper_e: {
    agentId: 'viper',
    key: 'E',
    abilityId: 'viper_e',
    mode: 'equip_toggle',
    hintJa: '左クリック: 壁貫通ガスエミッターを一列設置（設置後は[E]オン/オフ切替）',
    activeHintJa: 'トキシックスクリーン稼働中 — [E] オフ切替',
  },
  viper_x: {
    agentId: 'viper',
    key: 'X',
    abilityId: 'viper_x',
    mode: 'equip_marker',
    hintJa: '左クリック: 巨大毒雲を展開（雲内にいる限り無制限・雲外15秒で消滅）',
    activeHintJa: 'ヴァイパーズピット展開中 — 雲内に留まると持続無制限',
  },

  // Astra
  astra_c: {
    agentId: 'astra',
    key: 'C',
    abilityId: 'astra_c',
    mode: 'star_remote',
    hintJa: '通常視点で星に照準を合わせて[C]: グラビティウェル（2.75秒引き寄せ→弱体化）',
  },
  astra_q: {
    agentId: 'astra',
    key: 'Q',
    abilityId: 'astra_q',
    mode: 'star_remote',
    hintJa: '通常視点で星に照準を合わせて[Q]: ノヴァパルス（1.25秒チャージ→2.5秒スタン）',
  },
  astra_e: {
    agentId: 'astra',
    key: 'E',
    abilityId: 'astra_e',
    mode: 'star_remote',
    hintJa: '通常視点で星に照準を合わせて[E]: ネビュラ（14.25秒スモーク） / [F] 星回収',
  },
  astra_x: {
    agentId: 'astra',
    key: 'X',
    abilityId: 'astra_x',
    mode: 'astral_form',
    hintJa: 'アストラルフォーム — [左クリック] 星を配置 / [右クリック] コズミックディバイド切替 / [X] 通常視点へ戻る',
    activeHintJa: 'アストラルフォーム展開中 — WASD移動 · [左クリック] 星配置 · [右クリック] ULT壁モード · [X] 終了',
  },

  // Harbor (Rework)
  harbor_c: {
    agentId: 'harbor',
    key: 'C',
    abilityId: 'harbor_c',
    mode: 'equip',
    hintJa: '左クリック: 渦を投擲（0.6秒後爆発・視界悪化＋2秒スロウ）',
  },
  harbor_q: {
    agentId: 'harbor',
    key: 'Q',
    abilityId: 'harbor_q',
    mode: 'equip',
    hintJa: '左クリック: 水の壁を展開（長押しでマウス方向へカーブ / [右クリック] 早期停止）',
    activeHintJa: 'ハイタイド展開中 — 左クリック長押しで曲げる · [右クリック] 早期停止',
  },
  harbor_e: {
    agentId: 'harbor',
    key: 'E',
    abilityId: 'harbor_e',
    mode: 'equip_3d_smoke',
    hintJa: '左クリック長押し: 遠くへ / 右クリック長押し: 近くへ / [R] 専用空間・通常視点切替 / [E/Space] 配置（展開中[E]で防弾化）',
    activeHintJa: 'コーヴ展開中 — [E] 再発動で防弾シールド化（500HP）',
  },
  harbor_x: {
    agentId: 'harbor',
    key: 'X',
    abilityId: 'harbor_x',
    mode: 'equip',
    hintJa: '左クリック: 前方へ水の奔流を放つ（進行中[X]再発動でその場に停止）',
    activeHintJa: 'レコニング進行中 — [X] 再発動で波を停止',
  },

  // Clove
  clove_c: {
    agentId: 'clove',
    key: 'C',
    abilityId: 'clove_c',
    mode: 'instant_kill_window',
    hintJa: 'キル/アシスト獲得後に[C]即時発動: 9秒間 +50増加体力＆移動速度+10%',
  },
  clove_q: {
    agentId: 'clove',
    key: 'Q',
    abilityId: 'clove_q',
    mode: 'equip',
    hintJa: '左クリック: 破片投擲（壁反射・空中爆発で半径4m全員に5秒衰弱）',
  },
  clove_e: {
    agentId: 'clove',
    key: 'E',
    abilityId: 'clove_e',
    mode: 'equip_map',
    hintJa: '周囲50mマップ表示中 — [左クリック] 地点指定 · [右クリック] スモーク展開（デス後も6秒1回可）',
  },
  clove_x: {
    agentId: 'clove',
    key: 'X',
    abilityId: 'clove_x',
    mode: 'dead_instant',
    hintJa: 'デス直後の猶予時間内に[X]即時発動: 2秒無敵霊体→自己蘇生（10秒以内にキル/アシストで生存）',
    activeHintJa: 'ノット・デッド・イェット発動中 — 10秒以内にキル/アシストで生存確定',
  },

  // Miks
  miks_c: {
    agentId: 'miks',
    key: 'C',
    abilityId: 'miks_c',
    mode: 'equip',
    hintJa: '右クリック: スタン(オレンジ)/回復(緑)切替 · 左クリック: 投擲（床固定・最大3回パルス・破壊可）',
  },
  miks_q: {
    agentId: 'miks',
    key: 'Q',
    abilityId: 'miks_q',
    mode: 'equip',
    hintJa: '左クリック: 照準先の味方＋自分にスティム（キルで時間リセット） / 右クリック: 自分のみ',
  },
  miks_e: {
    agentId: 'miks',
    key: 'E',
    abilityId: 'miks_e',
    mode: 'equip_map',
    hintJa: '周囲50mマップ表示中 — [左クリック] 地点指定 · [右クリック] ウェーブフォーム展開（15秒）',
  },
  miks_x: {
    agentId: 'miks',
    key: 'X',
    abilityId: 'miks_x',
    mode: 'equip',
    hintJa: '左クリック: 前方扇状範囲へ壁貫通の音波放射（ノックバック＋聴覚喪失＋スロウ）',
  },
};

export function getControllerControlConfig(abilityId: string): ControllerAbilityControlConfig | null {
  return CONTROLLER_ABILITY_CONTROLS[abilityId] ?? null;
}

/**
 * Pure helper: step Viper shared toxin fuel (15s solo drain, 10s dual drain, 5/s regen when both off).
 */
export function stepViperFuel(
  currentFuel: number,
  orbActive: boolean,
  wallActive: boolean,
  dt: number
): number {
  const activeCount = (orbActive ? 1 : 0) + (wallActive ? 1 : 0);
  if (activeCount === 2) {
    return Math.max(0, currentFuel - CONTROLLER_CONSTANTS.viper.fuelDualDrainPerSec * dt);
  }
  if (activeCount === 1) {
    return Math.max(0, currentFuel - CONTROLLER_CONSTANTS.viper.fuelSingleDrainPerSec * dt);
  }
  return Math.min(CONTROLLER_CONSTANTS.viper.fuelMax, currentFuel + CONTROLLER_CONSTANTS.viper.fuelRegenPerSec * dt);
}

/**
 * Pure helper: adjust 3D smoke target distance for Omen E (4..78m) or Harbor E (4..52m).
 */
export function stepSmokePlacementDistance(
  currentDist: number,
  holdingFar: boolean,
  holdingNear: boolean,
  minDist: number,
  maxDist: number,
  dt: number
): number {
  const rate = 26.0;
  let next = currentDist;
  if (holdingFar) next += rate * dt;
  if (holdingNear) next -= rate * dt;
  return Math.max(minDist, Math.min(maxDist, next));
}
