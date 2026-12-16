import { AbilityKey, AgentId } from './types';

export type SentinelControlMode =
  | 'equip'
  | 'equip_wall_preview'
  | 'equip_heal_target'
  | 'equip_corpse_target'
  | 'equip_remote_trap'
  | 'equip_cam_or_turret'
  | 'equip_weapon'
  | 'equip_tp_anchor'
  | 'instant';

export interface SentinelAbilityControlConfig {
  agentId: AgentId;
  key: AbilityKey;
  abilityId: string;
  mode: SentinelControlMode;
  hintJa: string;
  activeHintJa?: string;
}

export const SENTINEL_AGENT_IDS: ReadonlyArray<AgentId> = [
  'sage',
  'cypher',
  'killjoy',
  'chamber',
  'deadlock',
  'vyse',
  'veto',
];

export function isSentinelAgent(agentId: AgentId): boolean {
  return (SENTINEL_AGENT_IDS as ReadonlyArray<string>).includes(agentId);
}

/**
 * Exact Patch 13.11 Sentinel control & gameplay parameters.
 * Used by both TacticalGameEngine and automated unit tests.
 */
export const SENTINEL_CONSTANTS = {
  sage: {
    barrierInitialHp: 400,
    barrierFortifiedHp: 800,
    barrierFortifyDelaySec: 3.3,
    barrierDurationSec: 40.0,
    barrierLength: 8.5,
    barrierHeight: 2.6,
    barrierThickness: 0.9,
    slowOrbDurationSec: 7.0,
    slowOrbRadius: 4.8,
    slowOrbSpeedMult: 0.5,
    healDurationSec: 5.0,
    healAllyTotalHp: 100,
    healSelfTotalHp: 50,
    healCooldownSec: 45.0,
    healRange: 18.0,
    resurrectChannelSec: 1.5,
    resurrectRange: 6.5,
    resurrectHp: 100,
  },
  cypher: {
    trapwireMaxCount: 2,
    trapwirePlaceRange: 10.0,
    trapwireMaxPlaceRange: 20.0,
    trapwireSpanLength: 15.0,
    trapwireDeployArmSec: 1.5,
    trapwireEquipSec: 0.8,
    trapwireUnequipSec: 0.7,
    trapwireRecallSec: 0.5,
    trapwireRecallCooldownSec: 0.0,
    trapwireDetectRadius: 3.0,
    trapwireTriggerRadius: 3.0,
    trapwireContactSlowRatio: 0.5,
    trapwireContactSlowSec: 1.25,
    trapwireTetherDelaySec: 0.7,
    tripwireConcussDelaySec: 0.7,
    trapwireEscapeZapDist: 4.0,
    trapwireZapDamage: 5,
    trapwireZapDebuffSec: 1.0,
    trapwireRearmSec: 2.0,
    trapwireHp: 20,
    cyberCageDurationSec: 7.0,
    cyberCageRadius: 3.8,
    spycamPlaceRange: 14.0,
    spycamRecallCooldownSec: 15.0,
    spycamDestroyCooldownSec: 45.0,
    spycamDartIntervalSec: 2.0,
    spycamDartCooldownSec: 5.0,
    spycamDartRemoveHoldSec: 1.5,
    spycamHp: 40,
    neuralTheftRange: 16.0,
    neuralTheftDelaySec: 2.0,
    neuralTheftPulses: 2,
    neuralTheftSecondPulseGapSec: 2.0,
    neuralTheftRevealSec: 1.8,
  },
  killjoy: {
    nanoswarmDurationSec: 5.0,
    nanoswarmRadius: 4.2,
    nanoswarmDps: 45,
    alarmbotPlaceRange: 10.0,
    alarmbotDetectRadius: 5.5,
    alarmbotDamage: 30,
    alarmbotVulnerableSec: 4.0,
    alarmbotRecallCooldownSec: 20.0,
    alarmbotHp: 50,
    turretPlaceRange: 11.0,
    turretConeCos: 0.0, // 180-degree front hemisphere (dot >= 0)
    turretRange: 28.0,
    turretBurstIntervalSec: 1.15,
    turretBurstDamage: 18,
    turretRecallCooldownSec: 20.0,
    turretDestroyCooldownSec: 45.0,
    turretHp: 100,
    lockdownCountdownSec: 13.0,
    lockdownWindupSec: 13.0,
    lockdownRadius: 22.0,
    lockdownRadiusMeters: 22.0,
    lockdownDetainSec: 8.0,
    lockdownHp: 200,
  },
  chamber: {
    trademarkPlaceRange: 11.0,
    trademarkDetectRadius: 6.0,
    trademarkCountdownSec: 0.85,
    trademarkSlowDurationSec: 4.0,
    trademarkSlowRadius: 4.8,
    trademarkHp: 40,
    headhunterBulletCost: 100,
    headhunterMaxBullets: 8,
    headhunterHeadDamage: 159,
    headhunterBodyDamage: 55,
    headhunterLegDamage: 46,
    headhunterAdsZoom: 1.5,
    rendezvousPlaceRange: 14.0,
    rendezvousRadius: 13.0,
    rendezvousRadiusMeters: 13.0,
    rendezvousRecallCooldownSec: 30.0,
    rendezvousHp: 50,
    tourDeForceBullets: 5,
    tourDeForceDamage: 150,
    tourDeForceZoom1: 2.5,
    tourDeForceZoom2: 5.0,
    tourDeForceSlowDurationSec: 4.0,
    tourDeForceSlowRadius: 4.5,
  },
  deadlock: {
    gravNetRadius: 4.6,
    gravNetRemoveHoldSec: 1.5,
    gravNetMaxDurationSec: 10.0,
    sonicSensorPlaceRange: 11.0,
    sonicSensorDetectRadius: 6.0,
    sonicSensorArmDelaySec: 0.5,
    sonicSensorWindupSec: 0.5,
    sonicSensorStunSec: 3.5,
    sonicSensorConcussSec: 3.5,
    sonicSensorHp: 40,
    barrierMeshDurationSec: 30.0,
    barrierMeshArmLength: 5.8,
    barrierMeshCoreHp: 550,
    annihilationMaxRange: 26.0,
    annihilationReelDurationSec: 3.5,
    annihilationPullSec: 3.5,
    annihilationCocoonHp: 300,
  },
  vyse: {
    razorvineDurationSec: 6.0,
    razorvineRadius: 4.5,
    razorvineMoveDps: 25,
    shearPlaceRange: 10.0,
    shearTriggerRadius: 2.8,
    shearWallDurationSec: 6.0,
    shearWallWidth: 6.0,
    shearWallHeight: 2.8,
    arcRosePlaceRange: 12.0,
    arcRoseThroughWallOffset: 1.4,
    arcRoseWarnSec: 0.25,
    arcRoseWindupSec: 0.25,
    arcRoseBlindSec: 2.0,
    arcRoseReuseCooldownSec: 20.0,
    arcRoseCooldownSec: 20.0,
    arcRoseRecallCooldownSec: 20.0,
    arcRoseDestroyCooldownSec: 45.0,
    arcRoseHp: 40,
    steelGardenChargeSec: 4.4,
    steelGardenWindupSec: 4.4,
    steelGardenRadius: 28.0,
    steelGardenRadiusMeters: 28.0,
    steelGardenJamDurationSec: 8.0,
    steelGardenJamSec: 8.0,
  },
  veto: {
    crosscutPlaceRange: 14.0,
    crosscutArmDelaySec: 0.75,
    crosscutTeleportRange: 30.0,
    crosscutMaxRangeMeters: 30.0,
    chokeholdTriggerRadius: 3.8,
    chokeholdDetainSec: 3.5,
    chokeholdDeafenSec: 3.5,
    chokeholdDecayAmount: 75,
    chokeholdHp: 40,
    interceptorPlaceRange: 12.0,
    interceptorActiveDurationSec: 9.0,
    interceptorActiveSec: 9.0,
    interceptorRadius: 9.5,
    interceptorRadiusMeters: 9.5,
    interceptorRecallCooldownSec: 20.0,
    interceptorHp: 60,
    evolutionFireRateBonus: 1.15,
    evolutionReloadMult: 0.85,
    evolutionRegenDelaySec: 3.0,
    evolutionRegenPerSec: 18.0,
  },
} as const;

export const SENTINEL_ABILITY_CONTROLS: Record<string, SentinelAbilityControlConfig> = {
  // Sage
  sage_c: {
    agentId: 'sage',
    key: 'C',
    abilityId: 'sage_c',
    mode: 'equip_wall_preview',
    hintJa: '右クリック: 縦/横切替 · [C長押し+マウス] 角度微調整 · 左クリック: 氷の壁を設置（3.3秒後400→800HP硬化・40秒）',
  },
  sage_q: {
    agentId: 'sage',
    key: 'Q',
    abilityId: 'sage_q',
    mode: 'equip',
    hintJa: '左クリック: スロウオーブ投擲（壁反射・床着弾で7秒間氷の遅延エリア＋足音増大）',
  },
  sage_e: {
    agentId: 'sage',
    key: 'E',
    abilityId: 'sage_e',
    mode: 'equip_heal_target',
    hintJa: '左クリック: 照準先の味方を回復（5秒で最大100HP） · 右クリック: 自身を回復（5秒で最大50HP）',
  },
  sage_x: {
    agentId: 'sage',
    key: 'X',
    abilityId: 'sage_x',
    mode: 'equip_corpse_target',
    hintJa: '左クリック: 味方の死体に照準を合わせて蘇生（1.5秒処置後にHP全快で復活）',
  },

  // Cypher
  cypher_c: {
    agentId: 'cypher',
    key: 'C',
    abilityId: 'cypher_c',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 壁と壁を結ぶ不可視ワイヤーを設置（接触で即位置特定＋0.7秒後スタン拘束 / [F]回収）',
  },
  cypher_q: {
    agentId: 'cypher',
    key: 'Q',
    abilityId: 'cypher_q',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: サイバーケージを床に投擲（照準を合わせて[F]で壁越し起動・7秒展開＆通過警告音）',
  },
  cypher_e: {
    agentId: 'cypher',
    key: 'E',
    abilityId: 'cypher_e',
    mode: 'equip_cam_or_turret',
    hintJa: '左クリック: 壁・天井にスパイカメラ設置（設置後[E]でカメラ視点＆ダーツ発射 / [F]回収15s・破壊45s）',
    activeHintJa: 'スパイカメラ設置中 — [E] カメラ視点切替（左クリックでマーキングダーツ） · [F] 回収',
  },
  cypher_x: {
    agentId: 'cypher',
    key: 'X',
    abilityId: 'cypher_x',
    mode: 'equip_corpse_target',
    hintJa: '左クリック: 敵の死体を対象にニューラルセフト発動（2秒後に生存する全敵の位置を2回壁越し表示）',
  },

  // Killjoy
  killjoy_c: {
    agentId: 'killjoy',
    key: 'C',
    abilityId: 'killjoy_c',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げでステルス設置（照準を合わせて[F]で壁越し起動・5秒継続ダメージ）',
  },
  killjoy_q: {
    agentId: 'killjoy',
    key: 'Q',
    abilityId: 'killjoy_q',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 床にステルス設置（敵を追尾爆発し4秒間弱体化2倍 / [Q]再押し・[F]で遠隔回収）',
    activeHintJa: 'アラームボット稼働中 — [Q] 遠隔回収',
  },
  killjoy_e: {
    agentId: 'killjoy',
    key: 'E',
    abilityId: 'killjoy_e',
    mode: 'equip_cam_or_turret',
    hintJa: '右クリック: 向き180度反転 · 左クリック: タレット設置（前方180度に3点バースト射撃 / [E]遠隔回収20s・破壊45s）',
    activeHintJa: 'タレット稼働中 — [E] 遠隔回収（20秒CD）',
  },
  killjoy_x: {
    agentId: 'killjoy',
    key: 'X',
    abilityId: 'killjoy_x',
    mode: 'equip',
    hintJa: '左クリック: 足元にロックダウン設置（13秒チャージ後に広範囲の敵全員を8秒間拘束・破壊可）',
    activeHintJa: 'ロックダウン起動カウントダウン中（13秒チャージ→8秒拘束）',
  },

  // Chamber
  chamber_c: {
    agentId: 'chamber',
    key: 'C',
    abilityId: 'chamber_c',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 床にトレードマーク設置（敵検知でカウントダウン後に4秒遅延フィールド / [C/F]回収）',
    activeHintJa: 'トレードマーク設置中 — [C] 遠隔回収',
  },
  chamber_q: {
    agentId: 'chamber',
    key: 'Q',
    abilityId: 'chamber_q',
    mode: 'equip_weapon',
    hintJa: 'ヘッドハンター装備中 — 左クリック: 距離減衰なし高威力射撃（頭159・胴55） · 右クリック: ADS覗き込み',
    activeHintJa: 'ヘッドハンター装備中 — 左クリック: 射撃(頭159/胴55) · 右クリック: ADS · [Q] 収納',
  },
  chamber_e: {
    agentId: 'chamber',
    key: 'E',
    abilityId: 'chamber_e',
    mode: 'equip_tp_anchor',
    hintJa: '左クリック: 床にランデヴーアンカー設置（効果円内で[E]即時テレポート / [F]アンカー回収30s）',
    activeHintJa: 'ランデヴー設置中 — 効果円内で[E]即時テレポート · [F] 回収（30秒CD）',
  },
  chamber_x: {
    agentId: 'chamber',
    key: 'X',
    abilityId: 'chamber_x',
    mode: 'equip_weapon',
    hintJa: 'ツール・ド・フォース装備中（5発） — 左クリック: 全身一撃必殺(150)＋4秒遅延エリア · 右クリック: 2段階スコープ',
    activeHintJa: 'ツール・ド・フォース装備中 — 左クリック: 一撃必殺(150)＋遅延エリア · 右クリック: 2段階スコープ',
  },

  // Deadlock
  deadlock_c: {
    agentId: 'deadlock',
    key: 'C',
    abilityId: 'deadlock_c',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（着弾即起爆・強制しゃがみ＆スロウ・敵が[F長押し]解除まで持続）',
  },
  deadlock_q: {
    agentId: 'deadlock',
    key: 'Q',
    abilityId: 'deadlock_q',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 壁面にソニックセンサー貼付（足音・射撃音・スパイク音検知で0.5秒後3.5秒スタン / [F]回収）',
  },
  deadlock_e: {
    agentId: 'deadlock',
    key: 'E',
    abilityId: 'deadlock_e',
    mode: 'equip',
    hintJa: '左クリック: バリアメッシュディスク投擲（床着弾で30秒間透明十字バリア展開・銃弾通過・移動遮断）',
  },
  deadlock_x: {
    agentId: 'deadlock',
    key: 'X',
    abilityId: 'deadlock_x',
    mode: 'equip',
    hintJa: '左クリック: 壁1回反射のナノワイヤー発射（最初の敵をコクーン化し手繰り寄せて終点到達で即死）',
  },

  // Vyse
  vyse_c: {
    agentId: 'vyse',
    key: 'C',
    abilityId: 'vyse_c',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: ステルス茨トラップ投擲（設置後[C]再押しまたは照準＋[F]で遠隔起動・6秒間スロウ＋移動ダメージ）',
    activeHintJa: 'レーザーヴァイン待機中 — [C] または 照準＋[F] で遠隔起動（6秒展開）',
  },
  vyse_q: {
    agentId: 'vyse',
    key: 'Q',
    abilityId: 'vyse_q',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 近距離の床にシアー設置（敵通過時に背後から6秒間破壊不能の金属壁がせり上がり分断）',
  },
  vyse_e: {
    agentId: 'vyse',
    key: 'E',
    abilityId: 'vyse_e',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 手前の壁面に貼付 / 右クリック: 壁貫通で反対側に貼付（設置後[E]で2.0秒閃光・20秒CD / [F]回収）',
    activeHintJa: 'アークローズ待機中 — [E] 壁越し閃光起爆（2.0秒盲目・20秒再使用） · [F] 回収',
  },
  vyse_x: {
    agentId: 'vyse',
    key: 'X',
    abilityId: 'vyse_x',
    mode: 'equip',
    hintJa: '左クリック: 周囲28m（壁貫通）に金属のトゲを噴出（4.4秒チャージ後、範囲内の全敵プライマリ武器を8秒間使用不能）',
    activeHintJa: 'スチールガーデン展開中（4.4秒チャージ→半径28m敵プライマリ武器8秒ジャム）',
  },

  // Veto
  veto_c: {
    agentId: 'veto',
    key: 'C',
    abilityId: 'veto_c',
    mode: 'equip_tp_anchor',
    hintJa: '左クリック: 地面に渦を設置（0.75秒後起動・30m以内で渦を見て[C]または[F]で壁越しテレポート）',
    activeHintJa: 'クロスカット設置中 — 30m以内で渦を向いて[C]または[F]で瞬間テレポート',
  },
  veto_q: {
    agentId: 'veto',
    key: 'Q',
    abilityId: 'veto_q',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（壁反射・床トラップ展開で接近した敵を即拘束＋聴覚喪失＋衰弱）',
  },
  veto_e: {
    agentId: 'veto',
    key: 'E',
    abilityId: 'veto_e',
    mode: 'equip_remote_trap',
    hintJa: '左クリック: 床または空中にインタセプター配置（設置後[E]で9秒間起動し敵の破壊可能/反射スキルを自動迎撃 / [F]回収20s）',
    activeHintJa: 'インタセプター配置中 — [E] 9秒間迎撃モード起動 · [F] 回収（20秒CD）',
  },
  veto_x: {
    agentId: 'veto',
    key: 'X',
    abilityId: 'veto_x',
    mode: 'instant',
    hintJa: 'Xキーで即時発動: ラウンド終了まで完全変異（射速・リロード強化＋非戦闘時HP自動回復＋敵スキルダメージ/デバフ完全無効）',
    activeHintJa: 'エヴォリューション完全変異中 — スティム＋自動回復＋敵アビリティダメージ/デバフ完全無効',
  },
};

export function getSentinelControlConfig(abilityId: string): SentinelAbilityControlConfig | null {
  return SENTINEL_ABILITY_CONTROLS[abilityId] ?? null;
}

/**
 * Pure helper: compute Sage Barrier Orb HP at elapsed seconds after placement (400 HP -> 800 HP at 3.3s).
 */
export function computeSageBarrierMaxHp(elapsedSec: number): number {
  return elapsedSec >= SENTINEL_CONSTANTS.sage.barrierFortifyDelaySec
    ? SENTINEL_CONSTANTS.sage.barrierFortifiedHp
    : SENTINEL_CONSTANTS.sage.barrierInitialHp;
}

/**
 * Pure helper: compute Chamber Headhunter damage (no distance falloff: Head 159, Body 55, Leg 46).
 */
export function computeChamberHeadhunterDamage(zone: 'head' | 'body' | 'leg'): number {
  if (zone === 'head') return SENTINEL_CONSTANTS.chamber.headhunterHeadDamage;
  if (zone === 'body') return SENTINEL_CONSTANTS.chamber.headhunterBodyDamage;
  return SENTINEL_CONSTANTS.chamber.headhunterLegDamage;
}
