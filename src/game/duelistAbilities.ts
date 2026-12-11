import { AbilityKey, AgentId } from './types';

export type DuelistControlMode =
  | 'equip'
  | 'instant'
  | 'two_stage_instant'
  | 'toggle'
  | 'ult_weapon'
  | 'equip_ult';

export interface DuelistAbilityControlConfig {
  agentId: AgentId;
  key: AbilityKey;
  abilityId: string;
  mode: DuelistControlMode;
  hintJa: string;
  /** Optional secondary prompt when active/standby/armed stage 2 */
  activeHintJa?: string;
}

export const DUELIST_AGENT_IDS: ReadonlyArray<AgentId> = [
  'phoenix',
  'jett',
  'raze',
  'reyna',
  'yoru',
  'neon',
  'iso',
  'waylay',
  'hush',
];

export function isDuelistAgent(agentId: AgentId): boolean {
  return (DUELIST_AGENT_IDS as ReadonlyArray<string>).includes(agentId);
}

/**
 * Exact Patch 13.11 Duelist control & gameplay parameters.
 * Used by both GameEngine and automated unit tests.
 */
export const DUELIST_CONSTANTS = {
  phoenix: {
    blazeDurationSec: 8.0,
    blazeEnemyDps: 30,
    blazeResidualHealSec: 2.5,
    blazeHealPerSec: 25,
    hotHandsDurationSec: 3.25,
    hotHandsEnemyDps: 60,
    hotHandsHealPerSec: 25,
    hotHandsAirDropSec: 1.15,
    curveballFuseSec: 0.6,
    curveballBlindSec: 1.5,
    runItBackDurationSec: 10.0,
  },
  jett: {
    driftMaxFallSpeed: -1.8,
    cloudburstDurationSec: 4.5,
    updraftVelocityY: 12.2,
    tailwindWindowSec: 12.0,
    tailwindDashSpeed: 24.5,
    tailwindDashDurationSec: 0.26,
    bladeStormMaxKnives: 5,
    bladeStormHeadDmg: 150,
    bladeStormBodyDmg: 50,
    bladeStormLegDmg: 42,
  },
  raze: {
    boomBotDurationSec: 5.0,
    boomBotHp: 60,
    boomBotDamage: 80,
    boomBotDetectRange: 13.5,
    boomBotLockSpeed: 12.8,
    boomBotPatrolSpeed: 7.5,
    boomBotWarnSec: 0.32,
    blastPackAutoDetonateSec: 5.0,
    blastPackDamage: 50,
    blastPackRadius: 4.8,
    paintShellsFuseSec: 1.1,
    paintShellsSubFuseSec: 0.8,
    paintShellsPrimaryDmg: 55,
    paintShellsSubDmg: 55,
    paintShellsSubCount: 4,
    showstopperDurationSec: 10.0,
    showstopperDamage: 150,
    showstopperRadius: 6.2,
    showstopperRecoilSpeed: 7.5,
  },
  reyna: {
    leerDurationSec: 2.0,
    leerHp: 80,
    leerNearsightRange: 7.0,
    soulOrbLifetimeSec: 3.0,
    soulOrbUseRange: 26.0,
    devourDurationSec: 2.0,
    devourMaxHp: 150,
    dismissDurationSec: 2.0,
    dismissSpeedMult: 1.42,
    empressDurationSec: 30.0,
    empressFireRateBonus: 1.1, // +10% fire rate -> interval / 1.10
    empressHandlingMult: 0.9, // 90% reload & equip time
  },
  yoru: {
    fakeoutDurationSec: 10.0,
    fakeoutHp: 120,
    fakeoutFlashDelaySec: 0.5,
    fakeoutBlindSec: 1.75,
    blindsidePostBounceFuseSec: 0.6,
    blindsideBlindSec: 1.75,
    gatecrashDurationSec: 20.0,
    gatecrashSpeed: 6.8,
    gatecrashWarpRecoverySec: 0.35,
    driftDurationSec: 10.0,
    driftSpeedMult: 1.35,
    driftExitRecoverySec: 0.45,
  },
  neon: {
    fastLaneDurationSec: 4.0,
    fastLaneFadeSec: 2.0,
    fastLaneDps: 30,
    relayBoltFuseSec: 1.1,
    relayBoltStunSec: 2.5,
    relayBoltRadius: 4.8,
    batteryMaxSec: 16.0,
    batteryRechargeSec: 60.0,
    highGearSpeedMult: 1.46,
    slideDurationSec: 0.55,
    slideSpeed: 13.8,
    slideWeaponDrawSec: 0.2,
    overdriveDurationSec: 10.0,
    overdriveHeadDmg: 54,
    overdriveBodyDmg: 18,
    overdriveLegDmg: 15,
    overdriveFireIntervalSec: 0.068,
    overdriveJumpSpreadRad: 0.085,
  },
  iso: {
    doubleTapFocusSec: 1.0,
    doubleTapFlowSec: 12.0,
    doubleTapOrbLifeSec: 4.0,
    contingencyDurationSec: 5.5,
    contingencyNormalSpeed: 5.8,
    contingencySlowSpeed: 2.8,
    undercutVulnerableSec: 4.0,
    killContractDurationSec: 15.0,
    killContractRange: 44.0,
    killContractHalfWidth: 5.0,
  },
  waylay: {
    saturateAirDropSec: 0.9,
    saturateLandFuseSec: 0.45,
    saturateHinderSec: 3.0,
    saturateRadius: 5.2,
    lightspeedDash1Speed: 22.0,
    lightspeedDash1Sec: 0.22,
    lightspeedPivotSec: 0.14,
    lightspeedDash2Speed: 22.0,
    lightspeedDash2Sec: 0.22,
    refractBeaconSec: 9.0,
    refractRewindInvulnSec: 0.55,
    convergentWindupSec: 1.0,
    convergentWidth: 13.5,
    convergentLength: 36.0,
    convergentHinderSec: 6.0,
    convergentSelfSpeedMult: 1.1,
    convergentSelfSpeedSec: 6.0,
  },
  hush: {
    telekinesisCooldownSec: 30.0,
    telekinesisMaxRange: 37.0,
    flowRange: 16.0,
    flowAirHoverSec: 0.22,
    flowPullDurationSec: 0.36,
    flowPullSpeed: 21.5,
    flashValveStandbySec: 8.0,
    flashValveMaxFlightSec: 2.5,
    flashValveBlindSec: 1.5,
    flashValveRecoverySec: 0.18,
    displacementStandbySec: 8.0,
    displacementMaxFlightSec: 2.5,
    displacementRadius: 5.8,
    displacementCollisionStunSec: 2.5,
    suspensionMaxFlightSec: 6.0,
    suspensionMaxRange: 50.0,
    suspensionRadius: 7.5,
    suspensionLevitateSec: 4.0,
  },
} as const;

export const DUELIST_ABILITY_CONTROLS: Record<string, DuelistAbilityControlConfig> = {
  // Phoenix
  phoenix_c: {
    agentId: 'phoenix',
    key: 'C',
    abilityId: 'phoenix_c',
    mode: 'equip',
    hintJa: '左クリック短押し: 直進 / 長押し: クロスヘア方向へカーブ',
  },
  phoenix_q: {
    agentId: 'phoenix',
    key: 'Q',
    abilityId: 'phoenix_q',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ',
  },
  phoenix_e: {
    agentId: 'phoenix',
    key: 'E',
    abilityId: 'phoenix_e',
    mode: 'equip',
    hintJa: '左クリック: 左カーブ / 右クリック: 右カーブ',
  },
  phoenix_x: {
    agentId: 'phoenix',
    key: 'X',
    abilityId: 'phoenix_x',
    mode: 'instant',
    hintJa: '即時発動: 10秒間の炎状態',
  },

  // Jett
  jett_c: {
    agentId: 'jett',
    key: 'C',
    abilityId: 'jett_c',
    mode: 'instant',
    hintJa: 'C長押し中のみクロスヘア方向へスモークをカーブ',
  },
  jett_q: {
    agentId: 'jett',
    key: 'Q',
    abilityId: 'jett_q',
    mode: 'instant',
    hintJa: '即時発動: 真上へ跳躍',
  },
  jett_e: {
    agentId: 'jett',
    key: 'E',
    abilityId: 'jett_e',
    mode: 'two_stage_instant',
    hintJa: 'E待機中: もう一度Eで移動方向へ高速ダッシュ',
    activeHintJa: 'テイルウィンド待機中 — [E] で即時ダッシュ',
  },
  jett_x: {
    agentId: 'jett',
    key: 'X',
    abilityId: 'jett_x',
    mode: 'ult_weapon',
    hintJa: '左クリック: 単発高精度ナイフ / 右クリック: 残り全本拡散発射',
  },

  // Raze
  raze_c: {
    agentId: 'raze',
    key: 'C',
    abilityId: 'raze_c',
    mode: 'equip',
    hintJa: '左クリック: ブームボット展開',
  },
  raze_q: {
    agentId: 'raze',
    key: 'Q',
    abilityId: 'raze_q',
    mode: 'equip',
    hintJa: '左クリック: 爆薬投擲 / [Q] 再押し: 即起爆',
    activeHintJa: 'ブラストパック設置中 — [Q] で即起爆',
  },
  raze_e: {
    agentId: 'raze',
    key: 'E',
    abilityId: 'raze_e',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ',
  },
  raze_x: {
    agentId: 'raze',
    key: 'X',
    abilityId: 'raze_x',
    mode: 'ult_weapon',
    hintJa: '左クリック: ロケット発射（10秒で終了）',
  },

  // Reyna
  reyna_c: {
    agentId: 'reyna',
    key: 'C',
    abilityId: 'reyna_c',
    mode: 'equip',
    hintJa: '左クリック: リーア展開（壁貫通）',
  },
  reyna_q: {
    agentId: 'reyna',
    key: 'Q',
    abilityId: 'reyna_q',
    mode: 'instant',
    hintJa: 'ソウルオーブを見てQで即時回復',
  },
  reyna_e: {
    agentId: 'reyna',
    key: 'E',
    abilityId: 'reyna_e',
    mode: 'instant',
    hintJa: 'ソウルオーブ付近でEで2秒間無敵移動',
  },
  reyna_x: {
    agentId: 'reyna',
    key: 'X',
    abilityId: 'reyna_x',
    mode: 'instant',
    hintJa: '即時発動: 30秒間エンプレス状態',
  },

  // Yoru
  yoru_c: {
    agentId: 'yoru',
    key: 'C',
    abilityId: 'yoru_c',
    mode: 'equip',
    hintJa: '左クリック: 分身を前進 / 右クリック: 設置（Fで起動）',
  },
  yoru_q: {
    agentId: 'yoru',
    key: 'Q',
    abilityId: 'yoru_q',
    mode: 'equip',
    hintJa: '左クリック: 上投げ / 右クリック: 下投げ（1バウンド後起爆）',
  },
  yoru_e: {
    agentId: 'yoru',
    key: 'E',
    abilityId: 'yoru_e',
    mode: 'equip',
    hintJa: '左クリック: 前進ポータル / 右クリック: 固定設置',
    activeHintJa: 'ゲートクラッシュ展開中 — [E] ワープ / ポータルを見て [F] フェイク',
  },
  yoru_x: {
    agentId: 'yoru',
    key: 'X',
    abilityId: 'yoru_x',
    mode: 'equip_ult',
    hintJa: '左クリック: 仮面装着（別次元移動）',
    activeHintJa: 'ディメンショナルドリフト中 — [X] で早期解除',
  },

  // Neon
  neon_c: {
    agentId: 'neon',
    key: 'C',
    abilityId: 'neon_c',
    mode: 'instant',
    hintJa: '即時発動: 2本の帯電壁を展開',
  },
  neon_q: {
    agentId: 'neon',
    key: 'Q',
    abilityId: 'neon_q',
    mode: 'instant',
    hintJa: '即時投擲: バウンド地点と着弾地点に2.5秒スタン',
  },
  neon_e: {
    agentId: 'neon',
    key: 'E',
    abilityId: 'neon_e',
    mode: 'toggle',
    hintJa: 'ハイギア中: 右クリックでスライディング / [E] or 武器で解除',
    activeHintJa: 'ハイギア稼働中 — [右クリック] スライディング / [E] 解除',
  },
  neon_x: {
    agentId: 'neon',
    key: 'X',
    abilityId: 'neon_x',
    mode: 'ult_weapon',
    hintJa: '左クリック: 電撃ビーム連続照射 / 右クリック: スライディング',
  },

  // Iso
  iso_c: {
    agentId: 'iso',
    key: 'C',
    abilityId: 'iso_c',
    mode: 'instant',
    hintJa: '1秒フォーカス後フロー状態 — 敵の上の紫オーブを撃ってシールド獲得',
  },
  iso_q: {
    agentId: 'iso',
    key: 'Q',
    abilityId: 'iso_q',
    mode: 'equip',
    hintJa: '左クリック: 通常速度 / 右クリック: 低速で防弾壁を前進',
  },
  iso_e: {
    agentId: 'iso',
    key: 'E',
    abilityId: 'iso_e',
    mode: 'equip',
    hintJa: '左クリック: 壁貫通の弱体化ボルト発射',
  },
  iso_x: {
    agentId: 'iso',
    key: 'X',
    abilityId: 'iso_x',
    mode: 'equip',
    hintJa: '左クリック: 広幅エネルギーライン投射（1対1決闘）',
  },

  // Waylay
  waylay_c: {
    agentId: 'waylay',
    key: 'C',
    abilityId: 'waylay_c',
    mode: 'equip',
    hintJa: '左クリック: 光の塊を投擲（3秒間の行動妨害）',
  },
  waylay_q: {
    agentId: 'waylay',
    key: 'Q',
    abilityId: 'waylay_q',
    mode: 'equip',
    hintJa: '左クリック: 2回連続ダッシュ / 右クリック: 1回ダッシュ（上向きで大ジャンプ）',
  },
  waylay_e: {
    agentId: 'waylay',
    key: 'E',
    abilityId: 'waylay_e',
    mode: 'two_stage_instant',
    hintJa: 'ビーコン設置中: [E] で無敵のまま瞬時に巻き戻り',
    activeHintJa: 'リフラクト設置中 — [E] で無敵リコール',
  },
  waylay_x: {
    agentId: 'waylay',
    key: 'X',
    abilityId: 'waylay_x',
    mode: 'equip',
    hintJa: '左クリック: 幅13.5mの光線エリア展開（行動妨害＋加速）',
  },

  // Hush
  hush_c: {
    agentId: 'hush',
    key: 'C',
    abilityId: 'hush_c',
    mode: 'instant',
    hintJa: '即時発動: アンカー方向へ突進・跳躍（WASDで空中軌道変更可）',
  },
  hush_q: {
    agentId: 'hush',
    key: 'Q',
    abilityId: 'hush_q',
    mode: 'equip',
    hintJa: '左クリック: 投擲 / 右クリック: 8秒準備（[Q]再発動で軌道誘導）',
    activeHintJa: 'フラッシュバルブ待機/飛行中 — [Q] でクロスヘア方向へ誘導',
  },
  hush_e: {
    agentId: 'hush',
    key: 'E',
    abilityId: 'hush_e',
    mode: 'equip',
    hintJa: '左クリック: 投擲 / 右クリック: 8秒準備（[E]再発動で軌道誘導）',
    activeHintJa: 'ディスプレイスメント待機/飛行中 — [E] でクロスヘア方向へ誘導',
  },
  hush_x: {
    agentId: 'hush',
    key: 'X',
    abilityId: 'hush_x',
    mode: 'equip_ult',
    hintJa: '左クリック: 軌道操作ピンクオーブ発射（最大6秒/50m）',
    activeHintJa: 'サスペンション飛行中 — クロスヘアで操作 / [X]・左クリックで即起爆',
  },
};

export function getDuelistControlConfig(abilityId: string): DuelistAbilityControlConfig | null {
  return DUELIST_ABILITY_CONTROLS[abilityId] ?? null;
}

/**
 * Pure helper: calculate Neon battery level after delta time.
 * Full drain takes 16s, full recharge takes 60s.
 */
export function stepNeonBattery(currentPct: number, sprinting: boolean, dt: number): number {
  if (sprinting) {
    const drainPerSec = 100 / DUELIST_CONSTANTS.neon.batteryMaxSec;
    return Math.max(0, currentPct - drainPerSec * dt);
  }
  const regenPerSec = 100 / DUELIST_CONSTANTS.neon.batteryRechargeSec;
  return Math.min(100, currentPct + regenPerSec * dt);
}

/**
 * Pure helper: calculate Jett Blade Storm damage by hit zone.
 */
export function getJettKnifeDamage(hitZone: 'head' | 'body' | 'limb'): number {
  if (hitZone === 'head') return DUELIST_CONSTANTS.jett.bladeStormHeadDmg;
  if (hitZone === 'limb') return DUELIST_CONSTANTS.jett.bladeStormLegDmg;
  return DUELIST_CONSTANTS.jett.bladeStormBodyDmg;
}

/**
 * Pure helper: calculate Neon Overdrive beam damage by hit zone.
 */
export function getNeonOverdriveDamage(hitZone: 'head' | 'body' | 'limb'): number {
  if (hitZone === 'head') return DUELIST_CONSTANTS.neon.overdriveHeadDmg;
  if (hitZone === 'limb') return DUELIST_CONSTANTS.neon.overdriveLegDmg;
  return DUELIST_CONSTANTS.neon.overdriveBodyDmg;
}

export interface PhoenixCurveballVelocityInput {
  /** -1 = left curve (LMB), +1 = right curve (RMB) */
  curveSign: -1 | 1;
  /** Seconds elapsed since launch (0 .. curveballFuseSec) */
  elapsedSec: number;
  /** Normalized horizontal forward direction on XZ plane */
  baseForwardX: number;
  baseForwardZ: number;
  /** Initial vertical velocity component (m/s) */
  baseVelY?: number;
}

/**
 * Pure helper: computes authentic VALORANT Phoenix Curveball (E) 3D velocity.
 * Short forward clearance (~0.11s / ~1.9m) followed by a crisp ~104° snap left (LMB)
 * or right (RMB) in the horizontal plane regardless of vertical camera pitch.
 */
export function computePhoenixCurveballVelocity(
  input: PhoenixCurveballVelocityInput
): { vx: number; vy: number; vz: number; angleRad: number } {
  const horizLen = Math.hypot(input.baseForwardX, input.baseForwardZ);
  const fx = horizLen > 1e-5 ? input.baseForwardX / horizLen : 0;
  const fz = horizLen > 1e-5 ? input.baseForwardZ / horizLen : -1;
  // Right-handed Y-up basis: Right = Forward x Up = (-fz, 0, fx)
  const rx = -fz;
  const rz = fx;

  const t = Math.max(0, input.elapsedSec);
  const leadSec = 0.11;
  const turnDurSec = 0.32;
  const maxTurnRad = Math.PI * 0.58; // ~104.4 deg tight corner hook
  const horizSpeed = 17.5;

  const s = Math.max(0, Math.min(1, (t - leadSec) / turnDurSec));
  const ease = s * s * (3 - 2 * s);
  const angleRad = input.curveSign * maxTurnRad * ease;

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const dirX = cosA * fx + sinA * rx;
  const dirZ = cosA * fz + sinA * rz;

  const baseVy = input.baseVelY ?? 0;
  const vy = baseVy * (1 - 0.65 * ease);

  return {
    vx: dirX * horizSpeed,
    vy,
    vz: dirZ * horizSpeed,
    angleRad,
  };
}

