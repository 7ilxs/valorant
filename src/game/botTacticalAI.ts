import { AGENTS, ECONOMY, SHIELD_OPTIONS, WEAPONS } from './constants';
import { isPointInSitePlantZone } from './officialMinimap';
import { globalMapMarkerRegistry } from './systems/mapMarkers';
import type { AgentId, GameMode, MapId, RoundPhase, SiteId, Team, WeaponId } from './types';

const LIGHT_SHIELD_COST = SHIELD_OPTIONS.find((s) => s.id === 'light')?.cost ?? 400;
const HEAVY_SHIELD_COST = SHIELD_OPTIONS.find((s) => s.id === 'heavy')?.cost ?? 1000;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface SitePoint {
  id: SiteId;
  x: number;
  y?: number;
  z: number;
  radius: number;
  plantRects?: Array<[number, number, number, number]>;
}

/**
 * Hierarchical VALORANT Tactical Bot State Machine states.
 */
export enum BotTacticalState {
  BUY_PHASE = 'BUY_PHASE',

  // Priority 1 & 2 survival states
  SURVIVAL_EVADE_HAZARD = 'SURVIVAL_EVADE_HAZARD',
  COMBAT_LOW_HP_COVER_RETREAT = 'COMBAT_LOW_HP_COVER_RETREAT',

  // Attacker tactical pipeline
  ATK_DEFAULT_PROBE = 'ATK_DEFAULT_PROBE',
  ATK_PREPARE_EXECUTE = 'ATK_PREPARE_EXECUTE',
  ATK_ENTRY_PUSH = 'ATK_ENTRY_PUSH',
  ATK_TRADE_FOLLOW = 'ATK_TRADE_FOLLOW',
  ATK_RETRIEVE_SPIKE = 'ATK_RETRIEVE_SPIKE',
  ATK_PLANT_SPIKE = 'ATK_PLANT_SPIKE',
  ATK_PLANT_GUARD = 'ATK_PLANT_GUARD',
  ATK_POSTPLANT_HOLD = 'ATK_POSTPLANT_HOLD',
  ATK_POSTPLANT_DEFUSE_PEEK = 'ATK_POSTPLANT_DEFUSE_PEEK',

  // Defender tactical pipeline
  DEF_ANCHOR_HOLD = 'DEF_ANCHOR_HOLD',
  DEF_DELAY_AND_CALLOUT = 'DEF_DELAY_AND_CALLOUT',
  DEF_ROTATE = 'DEF_ROTATE',
  DEF_RETAKE_GROUP = 'DEF_RETAKE_GROUP',
  DEF_RETAKE_EXECUTE = 'DEF_RETAKE_EXECUTE',
  DEF_DEFUSE_SPIKE = 'DEF_DEFUSE_SPIKE',
  DEF_DEFUSE_COVER = 'DEF_DEFUSE_COVER',

  // Combat & Deathmatch states
  COMBAT_STOP_AND_SHOOT = 'COMBAT_STOP_AND_SHOOT',
  DEATHMATCH_ROAM = 'DEATHMATCH_ROAM',
}

export enum BuyDecisionType {
  PISTOL = 'PISTOL',
  FULL_BUY = 'FULL_BUY',
  FORCE_BUY = 'FORCE_BUY',
  ECO_SAVE = 'ECO_SAVE',
  HALF_BUY = 'HALF_BUY',
  BONUS = 'BONUS',
}

export type BotUtilityKind = 'smoke' | 'flash' | 'recon' | 'delay';

export interface BotUtilityInventory {
  smoke: number;
  flash: number;
  recon: number;
  delay: number;
}

export interface TeamEconomyContext {
  team: Team;
  roundNumber: number;
  isHalftime: boolean;
  isOvertime: boolean;
  isSuddenDeath: boolean;
  ownScore: number;
  opponentScore: number;
  maxRoundsToWin: number;
  lossStreak: number;
  memberCredits: number[];
}

export interface BotBuyInput {
  agentId: AgentId;
  botRole: 'entry' | 'lurker' | 'anchor' | 'midControl' | 'support';
  credits: number;
  currentWeaponId: WeaponId;
  currentShield: number;
  survivedLastRound: boolean;
  isPistolRound: boolean;
}

export interface BotBuyResult {
  policy: BuyDecisionType;
  weaponId: WeaponId;
  shield: number;
  remainingCredits: number;
  utility: BotUtilityInventory;
}

export const FULL_BUY_TARGET_CREDITS = 4300; // Rifle (2900) + Heavy Shield (1000) + Abilities (400) = 4300
export const BOT_LOW_HP_RETREAT_THRESHOLD = 40; // HP <= 40 triggers tactical retreat to nearest cover marker
export const BOT_STAND_HEAD_HEIGHT = 1.6;
export const BOT_CROUCH_HEAD_HEIGHT = 1.05;
export const BOT_STOP_SHOOT_SPEED_THRESHOLD = 0.25; // m/s: below this, shot has 0 movement spread
export const BOT_MAX_SPREAD_MOVE_SPEED = 2.2; // m/s: at/above this, movement spread hits maximum
export const BOT_COUNTER_STRAFE_DECEL = 62.0; // m/s^2: instant VALORANT counter-strafe braking
export const BOT_RUN_SPEED = 4.95; // m/s (emits footsteps)
export const BOT_SHIFT_WALK_SPEED = 2.55; // m/s (zero footsteps)
export const FOOTSTEP_AUDIBLE_RADIUS = 16.5; // meters
export const GUNSHOT_AUDIBLE_RADIUS = 38.0; // meters
export const DEFUSE_AUDIBLE_RADIUS = 28.0; // meters
export const PLANT_AUDIBLE_RADIUS = 24.0; // meters
export const ABILITY_AUDIBLE_RADIUS = 22.0; // meters

/**
 * Classifies each VALORANT Agent's role into primary tactical utility capacities.
 */
export function getAgentUtilityProfile(agentId: AgentId): BotUtilityInventory {
  const agent = AGENTS[agentId];
  const role = (agent?.role || 'Duelist').toLowerCase();
  const inv: BotUtilityInventory = { smoke: 0, flash: 0, recon: 0, delay: 0 };

  if (agent?.abilities) {
    for (const ab of agent.abilities) {
      if (ab.key === 'X') continue;
      if (ab.effect === 'smoke' || ab.effect === 'wall') inv.smoke = Math.min(2, inv.smoke + 1);
      if (ab.effect === 'flash') inv.flash = Math.min(2, inv.flash + 1);
      if (ab.effect === 'recon') inv.recon = Math.min(2, inv.recon + 1);
      if (ab.effect === 'slow' || ab.effect === 'damage') {
        inv.delay = Math.min(2, inv.delay + 1);
      }
    }
  }

  // Ensure every tactical role has reliable baseline utility matching VALORANT class identities
  if (role.includes('controller') && inv.smoke === 0) inv.smoke = 2;
  if (role.includes('initiator') && inv.recon === 0 && inv.flash === 0) {
    inv.recon = 1;
    inv.flash = 1;
  }
  if (role.includes('duelist') && inv.flash === 0 && inv.smoke === 0) inv.flash = 1;
  if (role.includes('sentinel') && inv.delay === 0) inv.delay = 1;

  return inv;
}

/**
 * BotEconomyManager: Authentic VALORANT team-aware buy logic.
 * Evaluates Pistol, Full Buy (>= 4300 team average), Force Buy (match point / OT), and Eco Save (protecting 4300 next round).
 */
export class BotEconomyManager {
  public static evaluateTeamBuyPolicy(ctx: TeamEconomyContext): {
    policy: BuyDecisionType;
    teamAvgCredits: number;
    minSaveTarget: number;
  } {
    const count = Math.max(1, ctx.memberCredits.length);
    const total = ctx.memberCredits.reduce((acc, c) => acc + c, 0);
    const teamAvgCredits = Math.round(total / count);

    const isPistol = ctx.roundNumber === 1 || ctx.isHalftime;
    if (isPistol) {
      return { policy: BuyDecisionType.PISTOL, teamAvgCredits, minSaveTarget: 0 };
    }

    // Match point (own or opponent) or Overtime / Sudden Death -> Force Buy / Full Buy everything!
    const isMatchPoint =
      ctx.opponentScore >= Math.max(1, ctx.maxRoundsToWin - 1) ||
      ctx.ownScore >= Math.max(1, ctx.maxRoundsToWin - 1);
    if (isMatchPoint || ctx.isOvertime || ctx.isSuddenDeath) {
      return { policy: BuyDecisionType.FORCE_BUY, teamAvgCredits, minSaveTarget: 0 };
    }

    // Next round's guaranteed loss bonus based on VALORANT loss streak table (1900 / 2400 / 2900)
    const nextLossIdx = Math.min(ECONOMY.lossRewards.length - 1, Math.max(0, ctx.lossStreak));
    const nextMinLossBonus = ECONOMY.lossRewards[nextLossIdx] ?? 1900;
    // Save baseline so even if we lose this Eco round, next round >= 4,300 credits!
    const minSaveTarget = Math.max(0, FULL_BUY_TARGET_CREDITS - nextMinLossBonus);

    if (teamAvgCredits >= FULL_BUY_TARGET_CREDITS) {
      return { policy: BuyDecisionType.FULL_BUY, teamAvgCredits, minSaveTarget: 0 };
    }

    // Team average is under 4,300 -> coordinated Eco round protecting next round's 4,300 full-buy line
    return { policy: BuyDecisionType.ECO_SAVE, teamAvgCredits, minSaveTarget };
  }

  public static decideBotPurchase(
    input: BotBuyInput,
    teamPolicy: BuyDecisionType,
    minSaveTarget: number
  ): BotBuyResult {
    let credits = Math.max(0, Math.floor(input.credits));
    let weaponId: WeaponId = input.survivedLastRound ? input.currentWeaponId : 'classic';
    let shield = input.survivedLastRound ? input.currentShield : 0;
    const maxProfile = getAgentUtilityProfile(input.agentId);
    const utility: BotUtilityInventory = { smoke: 0, flash: 0, recon: 0, delay: 0 };

    const tryBuyUtility = (budgetFloor: number, priority: BotUtilityKind[]) => {
      const unitCost = 200;
      for (const kind of priority) {
        const cap = maxProfile[kind];
        while (utility[kind] < cap && credits - unitCost >= budgetFloor) {
          credits -= unitCost;
          utility[kind] += 1;
        }
      }
    };

    const agentRole = (AGENTS[input.agentId]?.role || 'Duelist').toLowerCase();
    const utilOrder: BotUtilityKind[] = agentRole.includes('controller')
      ? ['smoke', 'delay', 'flash', 'recon']
      : agentRole.includes('initiator')
      ? ['recon', 'flash', 'delay', 'smoke']
      : agentRole.includes('sentinel')
      ? ['delay', 'smoke', 'recon', 'flash']
      : ['flash', 'smoke', 'delay', 'recon'];

    // 1) PISTOL ROUND (Round 1 / Halftime - ¤800)
    if (teamPolicy === BuyDecisionType.PISTOL || input.isPistolRound) {
      weaponId = 'classic';
      shield = 0;
      if (maxProfile[utilOrder[0]] > 0) {
        utility[utilOrder[0]] = 1;
      }
      if (input.botRole === 'entry' && credits >= WEAPONS.sheriff.cost && Math.random() < 0.35) {
        weaponId = 'sheriff';
        credits -= WEAPONS.sheriff.cost;
      } else if (
        (input.botRole === 'entry' || input.botRole === 'midControl' || input.botRole === 'lurker') &&
        credits >= WEAPONS.ghost.cost
      ) {
        weaponId = 'ghost';
        credits -= WEAPONS.ghost.cost;
        tryBuyUtility(0, utilOrder);
      } else {
        if (credits >= LIGHT_SHIELD_COST) {
          shield = 25;
          credits -= LIGHT_SHIELD_COST;
        }
        tryBuyUtility(0, utilOrder);
      }
      return { policy: BuyDecisionType.PISTOL, weaponId, shield, remainingCredits: credits, utility };
    }

    // Free signature charge every round
    if (maxProfile[utilOrder[0]] > 0) {
      utility[utilOrder[0]] = 1;
    }

    const hasPrimary =
      weaponId !== 'classic' &&
      weaponId !== 'shorty' &&
      weaponId !== 'frenzy' &&
      weaponId !== 'ghost' &&
      weaponId !== 'sheriff' &&
      weaponId !== 'knife';

    // 2) FULL BUY
    if (teamPolicy === BuyDecisionType.FULL_BUY) {
      if (!hasPrimary) {
        if (
          (input.botRole === 'anchor' || input.botRole === 'midControl') &&
          credits >= WEAPONS.operator.cost + HEAVY_SHIELD_COST &&
          Math.random() < 0.22
        ) {
          weaponId = 'operator';
          credits -= WEAPONS.operator.cost;
        } else if (credits >= WEAPONS.vandal.cost) {
          weaponId = Math.random() < 0.54 ? 'vandal' : 'phantom';
          credits -= WEAPONS[weaponId].cost;
        } else if (credits >= WEAPONS.bulldog.cost) {
          weaponId = 'bulldog';
          credits -= WEAPONS.bulldog.cost;
        } else if (credits >= WEAPONS.spectre.cost) {
          weaponId = 'spectre';
          credits -= WEAPONS.spectre.cost;
        }
      }
      if (shield < 50 && credits >= HEAVY_SHIELD_COST) {
        shield = 50;
        credits -= HEAVY_SHIELD_COST;
      } else if (shield < 25 && credits >= LIGHT_SHIELD_COST) {
        shield = 25;
        credits -= LIGHT_SHIELD_COST;
      }
      tryBuyUtility(0, utilOrder);
      return { policy: BuyDecisionType.FULL_BUY, weaponId, shield, remainingCredits: credits, utility };
    }

    // 3) FORCE BUY (Match point / Overtime / Must-win round -> spend all remaining credits!)
    if (teamPolicy === BuyDecisionType.FORCE_BUY) {
      if (!hasPrimary) {
        const forceTiers: WeaponId[] = ['vandal', 'phantom', 'guardian', 'bulldog', 'spectre', 'stinger', 'sheriff', 'ghost'];
        for (const w of forceTiers) {
          const wCost = WEAPONS[w].cost;
          if (credits >= wCost + LIGHT_SHIELD_COST) {
            weaponId = w;
            credits -= wCost;
            break;
          }
        }
        if (weaponId === 'classic') {
          for (const w of forceTiers) {
            if (credits >= WEAPONS[w].cost) {
              weaponId = w;
              credits -= WEAPONS[w].cost;
              break;
            }
          }
        }
      }
      if (shield < 50 && credits >= HEAVY_SHIELD_COST) {
        shield = 50;
        credits -= HEAVY_SHIELD_COST;
      } else if (shield < 25 && credits >= LIGHT_SHIELD_COST) {
        shield = 25;
        credits -= LIGHT_SHIELD_COST;
      }
      tryBuyUtility(0, utilOrder);
      return { policy: BuyDecisionType.FORCE_BUY, weaponId, shield, remainingCredits: credits, utility };
    }

    // 4) ECO / SAVE ROUND — NEVER dip below `minSaveTarget` so next round guarantees 4,300 Full Buy!
    if (!hasPrimary) {
      if (credits - WEAPONS.sheriff.cost >= minSaveTarget) {
        weaponId = 'sheriff';
        credits -= WEAPONS.sheriff.cost;
      } else if (credits - WEAPONS.ghost.cost >= minSaveTarget) {
        weaponId = 'ghost';
        credits -= WEAPONS.ghost.cost;
      } else if (credits - WEAPONS.shorty.cost >= minSaveTarget && input.botRole === 'anchor') {
        weaponId = 'shorty';
        credits -= WEAPONS.shorty.cost;
      }
    }
    if (shield < 25 && credits - LIGHT_SHIELD_COST >= minSaveTarget) {
      shield = 25;
      credits -= LIGHT_SHIELD_COST;
    }
    tryBuyUtility(minSaveTarget, utilOrder);

    return { policy: BuyDecisionType.ECO_SAVE, weaponId, shield, remainingCredits: credits, utility };
  }
}

export type SoundEventKind = 'footstep' | 'gunshot' | 'defuse' | 'plant' | 'ability';

export interface SoundEvent {
  id: number;
  kind: SoundEventKind;
  emitterId: string;
  team: Team;
  pos: Vec3Like;
  radius: number;
  createdAtSec: number;
  expiresAtSec: number;
}

/**
 * Spatial sound propagation system for Bot perception (footsteps, defuse/plant audio, gunshots, utility).
 * Shift-walking emits ZERO SoundEvents; running emits audible circles.
 */
export class BotSoundSystem {
  private events: SoundEvent[] = [];
  private seq = 1;

  public clear(): void {
    this.events = [];
  }

  public emit(
    kind: SoundEventKind,
    emitterId: string,
    team: Team,
    pos: Vec3Like,
    nowSec: number,
    customRadius?: number
  ): void {
    const radius =
      customRadius ??
      (kind === 'footstep'
        ? FOOTSTEP_AUDIBLE_RADIUS
        : kind === 'gunshot'
        ? GUNSHOT_AUDIBLE_RADIUS
        : kind === 'defuse'
        ? DEFUSE_AUDIBLE_RADIUS
        : kind === 'plant'
        ? PLANT_AUDIBLE_RADIUS
        : ABILITY_AUDIBLE_RADIUS);
    const ttl = kind === 'defuse' ? 3.2 : kind === 'gunshot' ? 2.8 : kind === 'plant' ? 3.0 : 1.9;
    this.events.push({
      id: this.seq++,
      kind,
      emitterId,
      team,
      pos: { x: pos.x, y: pos.y, z: pos.z },
      radius,
      createdAtSec: nowSec,
      expiresAtSec: nowSec + ttl,
    });
    if (this.events.length > 80) {
      this.events.splice(0, this.events.length - 80);
    }
  }

  public prune(nowSec: number): void {
    if (this.events.length === 0) return;
    this.events = this.events.filter((e) => e.expiresAtSec > nowSec);
  }

  public queryAudibleForBot(
    botPos: Vec3Like,
    botTeam: Team,
    nowSec: number,
    includeOwnTeam = false
  ): SoundEvent[] {
    const heard: SoundEvent[] = [];
    for (const ev of this.events) {
      if (ev.expiresAtSec <= nowSec) continue;
      if (!includeOwnTeam && ev.team === botTeam) continue;
      const dist = Math.hypot(ev.pos.x - botPos.x, ev.pos.z - botPos.z);
      if (dist <= ev.radius) {
        heard.push(ev);
      }
    }
    return heard;
  }

  public countDistinctEnemySoundSourcesNear(
    center: Vec3Like,
    areaRadius: number,
    enemyTeam: Team,
    nowSec: number
  ): number {
    const emitters = new Set<string>();
    for (const ev of this.events) {
      if (ev.expiresAtSec <= nowSec || ev.team !== enemyTeam) continue;
      if (Math.hypot(ev.pos.x - center.x, ev.pos.z - center.z) <= areaRadius) {
        emitters.add(ev.emitterId);
      }
    }
    return emitters.size;
  }
}

export interface BotStopShootMotionState {
  velX: number;
  velZ: number;
  strafeDir: number;
  strafeTimer: number;
  burstPause: number;
  isStoppingForShot: boolean;
}

export interface StopShootStepResult {
  stepX: number;
  stepZ: number;
  horizSpeed: number;
  isStopped: boolean;
  movementSpread: number;
  crouching: boolean;
}

/**
 * BotStopAndShootController: Enforces VALORANT Stopping / Counter-Strafing mechanics on Bots.
 * - Moving > 0.25 m/s induces heavy spread up to max movement inaccuracy.
 * - Before firing, bots actively brake to horizontal speed 0 (counter-strafe stop) and ONLY fire once stopped.
 * - Fires 3-4 shot bursts, then briefly steps laterally to reset recoil/spread.
 */
export class BotStopAndShootController {
  public static computeMovementSpread(horizSpeed: number, weaponId: WeaponId): number {
    if (horizSpeed <= BOT_STOP_SHOOT_SPEED_THRESHOLD) {
      return 0;
    }
    const cfg = WEAPONS[weaponId];
    const moveRatio = Math.min(
      1,
      (horizSpeed - BOT_STOP_SHOOT_SPEED_THRESHOLD) /
        Math.max(0.1, BOT_MAX_SPREAD_MOVE_SPEED - BOT_STOP_SHOOT_SPEED_THRESHOLD)
    );
    return cfg.moveSpread * (0.65 + moveRatio * moveRatio * 3.15);
  }

  public static applyCounterStrafeBrake(velX: number, velZ: number, dt: number): { velX: number; velZ: number; speed: number } {
    const speed = Math.hypot(velX, velZ);
    if (speed <= 0.08) {
      return { velX: 0, velZ: 0, speed: 0 };
    }
    const decel = BOT_COUNTER_STRAFE_DECEL * dt;
    if (decel >= speed) {
      return { velX: 0, velZ: 0, speed: 0 };
    }
    const scale = (speed - decel) / speed;
    return { velX: velX * scale, velZ: velZ * scale, speed: speed - decel };
  }

  public static stepCombatMotion(
    motion: BotStopShootMotionState,
    botYaw: number,
    distToTarget: number,
    combatStyle: 'strafe' | 'crouch' | 'jiggle' | 'push',
    weaponId: WeaponId,
    speedMult: number,
    reactionReady: boolean,
    dt: number
  ): StopShootStepResult {
    motion.strafeTimer -= dt;
    if (motion.strafeTimer <= 0) {
      motion.strafeDir *= -1;
      motion.strafeTimer =
        combatStyle === 'jiggle'
          ? 0.34 + Math.random() * 0.32
          : combatStyle === 'push'
          ? 0.6 + Math.random() * 0.65
          : 0.78 + Math.random() * 0.95;
    }

    // Strict Stop-and-Shoot window:
    // When burstPause <= 0.14s (about to shoot or actively firing a 3-4 round burst), cut ALL movement input and counter-strafe brake to 0!
    const wantToFireNow = reactionReady && motion.burstPause <= 0.14;
    const canCounterStrafeStep =
      !wantToFireNow &&
      motion.burstPause > 0.14 &&
      distToTarget > 4.8 &&
      distToTarget < 28 &&
      combatStyle !== 'crouch';

    let desiredVx = 0;
    let desiredVz = 0;
    let crouching = false;

    if (wantToFireNow) {
      motion.isStoppingForShot = true;
      const braked = this.applyCounterStrafeBrake(motion.velX, motion.velZ, dt);
      motion.velX = braked.velX;
      motion.velZ = braked.velZ;
      crouching = combatStyle === 'crouch' && distToTarget > 4.5 && braked.speed <= BOT_STOP_SHOOT_SPEED_THRESHOLD;
    } else if (canCounterStrafeStep) {
      motion.isStoppingForShot = false;
      const sideX = Math.cos(botYaw) * motion.strafeDir;
      const sideZ = -Math.sin(botYaw) * motion.strafeDir;
      if (combatStyle === 'jiggle') {
        const spd = 2.65 * speedMult;
        desiredVx = sideX * spd;
        desiredVz = sideZ * spd;
      } else if (combatStyle === 'push') {
        const fwdX = -Math.sin(botYaw);
        const fwdZ = -Math.cos(botYaw);
        const spd = 2.4 * speedMult;
        desiredVx = (fwdX * 0.55 + sideX * 0.85) * spd;
        desiredVz = (fwdZ * 0.55 + sideZ * 0.85) * spd;
      } else {
        const spd = 2.25 * speedMult;
        desiredVx = sideX * spd;
        desiredVz = sideZ * spd;
      }
      const accel = Math.min(1, dt * 16.0);
      motion.velX += (desiredVx - motion.velX) * accel;
      motion.velZ += (desiredVz - motion.velZ) * accel;
    } else {
      motion.isStoppingForShot = true;
      const braked = this.applyCounterStrafeBrake(motion.velX, motion.velZ, dt);
      motion.velX = braked.velX;
      motion.velZ = braked.velZ;
      crouching = combatStyle === 'crouch' && distToTarget > 4.5 && reactionReady;
    }

    const horizSpeed = Math.hypot(motion.velX, motion.velZ);
    const isStopped = horizSpeed <= BOT_STOP_SHOOT_SPEED_THRESHOLD;
    const movementSpread = this.computeMovementSpread(horizSpeed, weaponId);

    return {
      stepX: motion.velX * dt,
      stepZ: motion.velZ * dt,
      horizSpeed,
      isStopped,
      movementSpread,
      crouching,
    };
  }
}

/**
 * BotAimHeadliner: Computes VALORANT pre-aim yaw & headshot-height pitch while moving or holding angles.
 */
export class BotAimHeadliner {
  public static computeHeadlinePitch(
    botPos: Vec3Like,
    botCrouching: boolean,
    targetFloorPos: Vec3Like,
    targetCrouching = false
  ): number {
    const botEyeY = botPos.y + (botCrouching ? BOT_CROUCH_HEAD_HEIGHT : BOT_STAND_HEAD_HEIGHT);
    const targetHeadY = targetFloorPos.y + (targetCrouching ? BOT_CROUCH_HEAD_HEIGHT : BOT_STAND_HEAD_HEIGHT);
    const horizDist = Math.max(1.2, Math.hypot(targetFloorPos.x - botPos.x, targetFloorPos.z - botPos.z));
    const rawPitch = Math.atan2(targetHeadY - botEyeY, horizDist);
    return Math.max(-0.55, Math.min(0.55, rawPitch));
  }

  public static computePreAimYaw(
    botPos: Vec3Like,
    baseMoveYaw: number,
    lookOverridePos: Vec3Like | null,
    probeClearDist: (dirX: number, dirZ: number, maxDist: number) => number
  ): number {
    if (lookOverridePos) {
      const lx = lookOverridePos.x - botPos.x;
      const lz = lookOverridePos.z - botPos.z;
      const lookDist = Math.hypot(lx, lz);
      if (lookDist > 0.35) {
        const clearToLook = probeClearDist(lx / lookDist, lz / lookDist, Math.min(lookDist, 12.0));
        // Only aim at lookOverridePos if there is an open line of sight / corridor (never track through walls!)
        if (clearToLook >= Math.min(lookDist - 0.55, 5.2)) {
          return Math.atan2(-lx, -lz);
        }
      }
    }

    const fwdX = -Math.sin(baseMoveYaw);
    const fwdZ = -Math.cos(baseMoveYaw);
    const centerClear = probeClearDist(fwdX, fwdZ, 12.0);
    if (centerClear >= 6.5) {
      return baseMoveYaw;
    }

    let bestYaw = baseMoveYaw;
    let bestClear = centerClear;
    for (const offset of [0.42, -0.42, 0.85, -0.85, 1.3, -1.3]) {
      const candYaw = baseMoveYaw + offset;
      const rx = -Math.sin(candYaw);
      const rz = -Math.cos(candYaw);
      const clear = probeClearDist(rx, rz, 14.0);
      if (clear > bestClear + 0.8) {
        bestClear = clear;
        bestYaw = candYaw;
      }
    }
    return bestYaw;
  }
}

export interface EnemyRushAlert {
  active: boolean;
  siteIdx: number;
  pos: Vec3Like;
  enemyCount: number;
  reportedAtSec: number;
}

export interface TeamTacticalBlackboard {
  // Attacker coordinated strategy
  attackTargetSiteIdx: number;
  defaultPhaseDurationSec: number;
  roundCombatStartSec: number;
  attackExecuteStarted: boolean;
  attackReconUsed: boolean;
  attackSmokeUsed: boolean;
  attackFlashUsed: boolean;
  entryLeaderId: string | null;
  recentAllyDeath: { pos: Vec3Like; killerPos: Vec3Like | null; atSec: number; team: Team } | null;

  // Post-plant defuse sound reaction
  defuseAudioHeardAtSec: number;
  defuseAudioPos: Vec3Like | null;

  // Defender coordinated strategy
  enemyRushAlert: EnemyRushAlert | null;
  spikeSpottedSiteIdx: number | null;
  spikeSpottedPos: Vec3Like | null;
  spikeSpottedAtSec: number;

  // Defender Retake grouping & defuse coordination
  retakeStagingPos: Vec3Like | null;
  retakeGroupStartSec: number;
  retakeExecuteReady: boolean;
  retakeUtilityUsed: boolean;
  defuserBotId: string | null;
  halfFakeCompleted: boolean;
  defuseFakeUntilSec: number;
}

export function createInitialTeamBlackboard(siteCount: number, nowSec: number): TeamTacticalBlackboard {
  return {
    attackTargetSiteIdx: Math.floor(Math.random() * Math.max(1, siteCount)),
    defaultPhaseDurationSec: 8.0,
    roundCombatStartSec: nowSec,
    attackExecuteStarted: false,
    attackReconUsed: false,
    attackSmokeUsed: false,
    attackFlashUsed: false,
    entryLeaderId: null,
    recentAllyDeath: null,
    defuseAudioHeardAtSec: -999,
    defuseAudioPos: null,
    enemyRushAlert: null,
    spikeSpottedSiteIdx: null,
    spikeSpottedPos: null,
    spikeSpottedAtSec: -999,
    retakeStagingPos: null,
    retakeGroupStartSec: -1,
    retakeExecuteReady: false,
    retakeUtilityUsed: false,
    defuserBotId: null,
    halfFakeCompleted: false,
    defuseFakeUntilSec: -999,
  };
}

export interface BotNavWaypoint {
  id: string;
  x: number;
  y?: number;
  z: number;
  neighbors?: string[];
}

export interface BotEntityView {
  id: string;
  team: Team;
  agentId: AgentId;
  alive: boolean;
  isBot?: boolean;
  hp?: number;
  pos: Vec3Like;
  botRole: 'entry' | 'lurker' | 'anchor' | 'midControl' | 'support';
  assignedSiteIdx: number;
  laneBias: number;
  utility: BotUtilityInventory;
  utilityCooldown: number;
  defusingProgress: number;
  plantingProgress: number;
}

export interface BotWorldContext {
  mapId?: MapId;
  mode: GameMode;
  phase: RoundPhase;
  nowSec: number;
  roundNumber: number;
  sites: SitePoint[];
  waypoints?: BotNavWaypoint[];
  mapMid: Vec3Like;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikeCarrierId: string | null;
  spikePos: Vec3Like;
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  spikeHalfDefused: boolean;
  allies: BotEntityView[];
  visibleEnemies: Array<{ id: string; pos: Vec3Like; isSpikeCarrier: boolean }>;
  aliveEnemyCount: number;
  heardEnemySounds: SoundEvent[];
  // Task 3 Priority 2 hazard & deployable awareness
  activeHazards?: Array<{ pos: Vec3Like; radius: number; ownerTeam?: Team; dps?: number }>;
  incomingFlashes?: Array<{ pos: Vec3Like; detonateAtSec: number; ownerTeam?: Team }>;
  enemyDeployables?: Array<{ id: string; pos: Vec3Like; hp: number }>;
  // Human ally leadership & co-op combat awareness
  allyHumanLeader?: {
    id: string;
    pos: Vec3Like;
    yaw: number;
    alive: boolean;
    combatTargetPos: Vec3Like | null;
    inCombat: boolean;
  } | null;
  allySpottedEnemies?: Array<{ id: string; pos: Vec3Like }>;
}

export interface BotTacticalDecision {
  state: BotTacticalState;
  goalPos: Vec3Like | null;
  lookAtPos: Vec3Like | null;
  holdPosition: boolean;
  shouldWalk: boolean; // Shift-walk (zero footsteps)
  wantUtility: BotUtilityKind | null;
  utilityTargetPos: Vec3Like | null;
  wantPlant: boolean;
  wantDefuse: boolean;
  wantFakeDefuseRelease: boolean;
  // Task 3 Priority 2 & 4 extensions
  evadingFlashPos?: Vec3Like | null;
  targetDeployableId?: string | null;
  wantEntryDash?: boolean;
}

function distXZ(a: Vec3Like, b: Vec3Like): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function getSiteByIndex(sites: SitePoint[], idx: number): SitePoint {
  if (sites.length === 0) return { id: 'A', x: 0, y: 0, z: 0, radius: 6 };
  return sites[((idx % sites.length) + sites.length) % sites.length];
}

function findNearestSiteIdx(sites: SitePoint[], pos: Vec3Like): number {
  if (sites.length === 0) return 0;
  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < sites.length; i++) {
    const d = Math.hypot(sites[i].x - pos.x, sites[i].z - pos.z);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Shortest-path (Dijkstra) waypoint graph router so bots navigate around walls/corners/doorways
 * instead of walking straight into walls toward Euclidean goals, and NEVER bounce backward away
 * from the objective once they reach the final waypoint closest to `goalPos`.
 */
export function findNextWaypointOnPath<T extends BotNavWaypoint>(
  botPos: Vec3Like,
  goalPos: Vec3Like,
  waypoints: T[],
  hasClearance: (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number) => boolean,
  isBlocked?: (wpId: string) => boolean
): { waypoint: T | null; reachedFinalWaypoint: boolean } {
  if (waypoints.length === 0) {
    return { waypoint: null, reachedFinalWaypoint: true };
  }

  const byId = new Map<string, T>();
  for (const w of waypoints) {
    byId.set(w.id, w);
  }

  // 1) Find Goal Waypoint (closest unblocked waypoint to goalPos, preferring one with LOS to goalPos)
  let goalWp: T = waypoints[0];
  let bestGoalScore = Infinity;
  for (const w of waypoints) {
    const d = Math.hypot(w.x - goalPos.x, w.z - goalPos.z);
    const wy = w.y ?? goalPos.y;
    const clearToGoal = d < 12 && hasClearance(w.x, wy, w.z, goalPos.x, goalPos.y, goalPos.z);
    const score = d - (clearToGoal ? 3.5 : 0);
    if (score < bestGoalScore) {
      bestGoalScore = score;
      goalWp = w;
    }
  }

  const distBotToGoalWp = Math.hypot(botPos.x - goalWp.x, botPos.z - goalWp.z);
  const distBotToGoal = Math.hypot(botPos.x - goalPos.x, botPos.z - goalPos.z);

  // If bot is already at the goal waypoint (or closer to goalPos than the goal waypoint is), steer directly to goalPos!
  if (distBotToGoalWp < 2.2 || distBotToGoal <= Math.min(4.2, distBotToGoalWp + 0.6)) {
    return { waypoint: goalWp, reachedFinalWaypoint: true };
  }

  // 2) Find Start Waypoint (closest visible/clear waypoint to botPos; fallback to nearest waypoint)
  let startWp: T | null = null;
  let bestStartScore = Infinity;
  for (const w of waypoints) {
    if (isBlocked && isBlocked(w.id) && w.id !== goalWp.id) continue;
    const d = Math.hypot(w.x - botPos.x, w.z - botPos.z);
    if (d > 26) continue;
    const wy = w.y ?? botPos.y;
    const clear = hasClearance(botPos.x, botPos.y, botPos.z, w.x, wy, w.z);
    if (!clear) continue;
    // Slight bonus for waypoints that are in the general direction of goalPos
    const dToGoal = Math.hypot(w.x - goalPos.x, w.z - goalPos.z);
    const score = d + dToGoal * 0.18;
    if (score < bestStartScore) {
      bestStartScore = score;
      startWp = w;
    }
  }

  if (!startWp) {
    let bestD = Infinity;
    for (const w of waypoints) {
      if (isBlocked && isBlocked(w.id) && w.id !== goalWp.id) continue;
      const d = Math.hypot(w.x - botPos.x, w.z - botPos.z);
      if (d < bestD) {
        bestD = d;
        startWp = w;
      }
    }
  }
  if (!startWp) {
    return { waypoint: goalWp, reachedFinalWaypoint: true };
  }
  if (startWp.id === goalWp.id) {
    return { waypoint: goalWp, reachedFinalWaypoint: distBotToGoalWp < 2.2 };
  }

  // 3) Run Dijkstra shortest path from startWp to goalWp on the waypoint neighbor graph
  const distMap = new Map<string, number>();
  const prevMap = new Map<string, string>();
  const visited = new Set<string>();

  for (const w of waypoints) {
    distMap.set(w.id, Infinity);
  }
  distMap.set(startWp.id, 0);

  while (visited.size < waypoints.length) {
    let uId: string | null = null;
    let uDist = Infinity;
    for (const [id, d] of distMap.entries()) {
      if (!visited.has(id) && d < uDist) {
        uDist = d;
        uId = id;
      }
    }
    if (!uId || uDist === Infinity) break;
    if (uId === goalWp.id) break;
    visited.add(uId);

    const u = byId.get(uId);
    if (!u) continue;
    const nbs = u.neighbors && u.neighbors.length > 0 ? u.neighbors : [];
    for (const nbId of nbs) {
      if (visited.has(nbId)) continue;
      if (isBlocked && isBlocked(nbId) && nbId !== goalWp.id) continue;
      const v = byId.get(nbId);
      if (!v) continue;
      const edgeCost = Math.hypot(v.x - u.x, v.z - u.z);
      const alt = uDist + edgeCost;
      if (alt < (distMap.get(nbId) ?? Infinity)) {
        distMap.set(nbId, alt);
        prevMap.set(nbId, uId);
      }
    }
  }

  // Reconstruct path [startWp, w1, w2, ..., goalWp]
  const path: T[] = [];
  if (prevMap.has(goalWp.id)) {
    let curId: string | undefined = goalWp.id;
    while (curId) {
      const node = byId.get(curId);
      if (node) path.unshift(node);
      if (curId === startWp.id) break;
      curId = prevMap.get(curId);
    }
  }

  // Fallback if graph is disconnected between startWp and goalWp: pick the best waypoint that advances away from botPos toward goalPos
  if (path.length === 0) {
    let bestFallback: T | null = null;
    let bestFbScore = Infinity;
    for (const w of waypoints) {
      if (isBlocked && isBlocked(w.id) && w.id !== goalWp.id) continue;
      const dSelf = Math.hypot(w.x - botPos.x, w.z - botPos.z);
      if (dSelf < 2.1 || dSelf > 26) continue;
      const wy = w.y ?? botPos.y;
      const clear = hasClearance(botPos.x, botPos.y, botPos.z, w.x, wy, w.z);
      const dGoal = Math.hypot(w.x - goalPos.x, w.z - goalPos.z);
      const score = dGoal + dSelf * 0.35 + (clear ? 0 : 12.0);
      if (score < bestFbScore) {
        bestFbScore = score;
        bestFallback = w;
      }
    }
    return { waypoint: bestFallback ?? goalWp, reachedFinalWaypoint: false };
  }

  // If bot hasn't reached startWp yet (distance >= 1.55m) and next node isn't directly clear, go to startWp first;
  // otherwise advance to path[1].
  const distToStart = Math.hypot(botPos.x - startWp.x, botPos.z - startWp.z);
  if (path.length === 1) {
    return { waypoint: path[0], reachedFinalWaypoint: distToStart < 2.2 };
  }

  const nextWp = path[1];
  const nextY = nextWp.y ?? botPos.y;
  const clearToNext = hasClearance(botPos.x, botPos.y, botPos.z, nextWp.x, nextY, nextWp.z);
  const canSkipStart =
    distToStart < 1.45 ||
    (distToStart < 2.35 && clearToNext) ||
    (Math.hypot(botPos.x - nextWp.x, botPos.z - nextWp.z) < 15 && clearToNext);

  if (!canSkipStart) {
    return { waypoint: startWp, reachedFinalWaypoint: false };
  }

  return { waypoint: nextWp, reachedFinalWaypoint: false };
}

/**
 * Core VALORANT Tactical Decision Evaluator (State Machine / Behavior Tree).
 * Implements Priority 1 (Combat & Low-HP Cover Retreat), Priority 2 (Flash 180-deg turn-away, DoT escape, Deployable destruction),
 * Priority 3 (Economy), and Priority 4 (Team Coordination & Map Markers).
 */
export class BotTacticalDecisionEngine {
  private static offsetPointFrom(center: Vec3Like, toward: Vec3Like, desiredDist: number, lateralBias = 0): Vec3Like {
    const dx = toward.x - center.x;
    const dz = toward.z - center.z;
    const len = Math.hypot(dx, dz);
    const nx = len > 0.01 ? dx / len : 0;
    const nz = len > 0.01 ? dz / len : 1;
    const px = -nz;
    const pz = nx;
    return {
      x: center.x + nx * desiredDist + px * lateralBias,
      y: center.y,
      z: center.z + nz * desiredDist + pz * lateralBias,
    };
  }

  /**
   * Snaps any tactical target point (cover, anchor, staging, lurk) to the nearest validated walkable
   * waypoint on the 3D map so `offsetPointFrom(...)` NEVER places a bot's goal inside a solid wall!
   */
  private static snapToWalkableWaypoint(
    candidate: Vec3Like,
    waypoints: BotNavWaypoint[] | undefined,
    fallbackPos: Vec3Like,
    maxSnapDist = 16.0,
    lateralBias = 0
  ): Vec3Like {
    if (!waypoints || waypoints.length === 0) {
      return candidate;
    }
    let best: BotNavWaypoint | null = null;
    let bestD = Infinity;
    for (const w of waypoints) {
      const d = Math.hypot(w.x - candidate.x, w.z - candidate.z);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    if (!best || bestD > maxSnapDist) {
      return fallbackPos;
    }
    return {
      x: best.x + lateralBias * 0.45,
      y: best.y ?? candidate.y,
      z: best.z + lateralBias * 0.35,
    };
  }

  /**
   * Independent Tactical Wingman Follow & Co-op Combat Support:
   * Keeps ally bots loosely accompanying the human player at distinct per-bot tactical
   * offsets/waypoints (4.5m–8.5m away, NEVER mirroring the player's exact path or inputs)
   * and coordinates flanking angles to shoot enemies together when combat breaks out.
   */
  private static evaluateWingmanSupport(
    bot: BotEntityView,
    ctx: BotWorldContext,
    objectiveRef: Vec3Like
  ): BotTacticalDecision | null {
    const leader = ctx.allyHumanLeader;
    if (!leader || !leader.alive || leader.id === bot.id) return null;

    // 1. Co-op Firefight Assist: if the player or a nearby ally is engaging an enemy,
    // move to an independent flanking/support angle to fight the enemy together!
    const teamThreat =
      leader.combatTargetPos ||
      ctx.allySpottedEnemies
        ?.slice()
        .sort((a, b) => distXZ(a.pos, leader.pos) - distXZ(b.pos, leader.pos))[0]?.pos ||
      null;

    if (teamThreat && distXZ(teamThreat, leader.pos) <= 28.0) {
      const distToThreat = distXZ(bot.pos, teamThreat);
      // Pick a distinct lateral wingman firing angle off the player-to-enemy vector
      const wingmanLateral = (bot.laneBias === 0 ? 1 : Math.sign(bot.laneBias)) * (3.2 + Math.abs(bot.laneBias) * 2.2);
      const rawAssistPos = this.offsetPointFrom(
        leader.pos,
        teamThreat,
        Math.min(5.0, Math.max(1.5, distToThreat * 0.28)),
        wingmanLateral
      );
      const assistSpot = this.snapToWalkableWaypoint(
        rawAssistPos,
        ctx.waypoints,
        leader.pos,
        14.0,
        bot.laneBias
      );
      const nearAssist = distXZ(bot.pos, assistSpot) < 2.3;
      return {
        state: BotTacticalState.ATK_TRADE_FOLLOW,
        goalPos: nearAssist && distToThreat < 18.0 ? null : assistSpot,
        lookAtPos: { ...teamThreat },
        holdPosition: nearAssist && distToThreat < 18.0,
        shouldWalk: false,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // 2. Independent Wingman Accompaniment:
    // Each bot gets a distinct role-based offset around the player's general area so bots stay
    // nearby without mimicking the player's exact path, strafes, or speed.
    const fwdX = -Math.sin(leader.yaw);
    const fwdZ = -Math.cos(leader.yaw);
    const rightX = Math.cos(leader.yaw);
    const rightZ = -Math.sin(leader.yaw);

    const roleForwardOffset =
      bot.botRole === 'entry'
        ? 4.2
        : bot.botRole === 'midControl'
        ? 2.2
        : bot.botRole === 'support'
        ? -2.8
        : bot.botRole === 'anchor'
        ? -3.5
        : 1.5;
    const lateralSign = bot.laneBias >= 0 ? 1 : -1;
    const roleLateralOffset =
      (bot.botRole === 'lurker' ? 7.2 : bot.botRole === 'entry' ? 4.4 : 5.4) *
      lateralSign *
      (0.85 + Math.abs(bot.laneBias) * 0.3);

    const desiredAnchor: Vec3Like = {
      x: leader.pos.x + fwdX * roleForwardOffset + rightX * roleLateralOffset,
      y: leader.pos.y,
      z: leader.pos.z + fwdZ * roleForwardOffset + rightZ * roleLateralOffset,
    };
    const snappedAnchor = this.snapToWalkableWaypoint(
      desiredAnchor,
      ctx.waypoints,
      leader.pos,
      14.0,
      bot.laneBias
    );

    const distToPlayer = distXZ(bot.pos, leader.pos);
    const distToAnchor = distXZ(bot.pos, snappedAnchor);
    const lookForward: Vec3Like = ctx.heardEnemySounds[0]?.pos ?? {
      x: leader.pos.x + fwdX * 14.0 + rightX * (roleLateralOffset * 0.5),
      y: leader.pos.y,
      z: leader.pos.z + fwdZ * 14.0 + rightZ * (roleLateralOffset * 0.5),
    };

    // Hysteresis comfort ring (3.4m..9.2m from player): hold/watch an independent angle calmly
    // instead of shadowing every micro-step of the player!
    if (distToPlayer >= 3.4 && distToPlayer <= 9.2 && distToAnchor <= 3.6) {
      return {
        state: BotTacticalState.ATK_TRADE_FOLLOW,
        goalPos: null,
        lookAtPos: lookForward,
        holdPosition: true,
        shouldWalk: true,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // If too close to the player (< 3.2m), step out to own flank spot rather than bumping/stacking
    if (distToPlayer < 3.2) {
      return {
        state: BotTacticalState.ATK_TRADE_FOLLOW,
        goalPos: snappedAnchor,
        lookAtPos: lookForward,
        holdPosition: false,
        shouldWalk: true,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // Advance independently along the waypoint graph toward own wingman spot near the player
    const catchupGoal = distToPlayer > 14.0 ? snappedAnchor : snappedAnchor;
    return {
      state: BotTacticalState.ATK_TRADE_FOLLOW,
      goalPos: catchupGoal || objectiveRef,
      lookAtPos: lookForward,
      holdPosition: false,
      shouldWalk: distToPlayer < 11.5 && ctx.heardEnemySounds.length === 0,
      wantUtility: null,
      utilityTargetPos: null,
      wantPlant: false,
      wantDefuse: false,
      wantFakeDefuseRelease: false,
    };
  }

  public static decide(
    bot: BotEntityView,
    ctx: BotWorldContext,
    bb: TeamTacticalBlackboard,
    soundSys: BotSoundSystem
  ): BotTacticalDecision {
    const base: BotTacticalDecision = {
      state: BotTacticalState.BUY_PHASE,
      goalPos: null,
      lookAtPos: null,
      holdPosition: false,
      shouldWalk: false,
      wantUtility: null,
      utilityTargetPos: null,
      wantPlant: false,
      wantDefuse: false,
      wantFakeDefuseRelease: false,
      evadingFlashPos: null,
      targetDeployableId: null,
      wantEntryDash: false,
    };

    if (ctx.phase === 'buy') {
      return { ...base, state: BotTacticalState.BUY_PHASE, holdPosition: true };
    }

    const mapId: MapId = ctx.mapId ?? 'ascent';
    const isPostPlantDef =
      bot.team === 'defenders' && (ctx.phase === 'planted' || ctx.spikeState === 'planted');

    // =========================================================================
    // PRIORITY 2 (HIGHEST SURVIVAL): Flash 180° Turn-Away & Ground DoT Hazard Escape
    // =========================================================================
    let evadingFlashPos: Vec3Like | null = null;
    if (ctx.incomingFlashes && ctx.incomingFlashes.length > 0) {
      for (const fl of ctx.incomingFlashes) {
        if (fl.ownerTeam && fl.ownerTeam === bot.team) continue;
        if (fl.detonateAtSec >= ctx.nowSec && distXZ(bot.pos, fl.pos) <= 22.0) {
          // Turn 180 degrees away from the incoming flash projectile!
          evadingFlashPos = {
            x: bot.pos.x - (fl.pos.x - bot.pos.x),
            y: bot.pos.y,
            z: bot.pos.z - (fl.pos.z - bot.pos.z),
          };
          break;
        }
      }
    }

    if (ctx.activeHazards && ctx.activeHazards.length > 0 && !isPostPlantDef) {
      for (const hz of ctx.activeHazards) {
        if (hz.ownerTeam && hz.ownerTeam === bot.team) continue;
        const d = distXZ(bot.pos, hz.pos);
        if (d <= hz.radius + 0.75) {
          // Inside an enemy DoT hazard zone -> immediately move out to the nearest walkable waypoint outside the hazard
          const rawEscape = this.offsetPointFrom(
            hz.pos,
            bot.pos.x === hz.pos.x && bot.pos.z === hz.pos.z ? ctx.mapMid : bot.pos,
            hz.radius + 2.6,
            bot.laneBias * 1.2
          );
          const escapeGoal = this.snapToWalkableWaypoint(rawEscape, ctx.waypoints, rawEscape, 12.0);
          return {
            ...base,
            state: BotTacticalState.SURVIVAL_EVADE_HAZARD,
            goalPos: escapeGoal,
            lookAtPos: evadingFlashPos ?? ctx.visibleEnemies[0]?.pos ?? escapeGoal,
            holdPosition: false,
            shouldWalk: false,
            evadingFlashPos,
          };
        }
      }
    }

    // Check if an enemy deployable (recon dart, Leer eye, turret, tripwire, camera) is nearby and destroy it
    let targetDeployableId: string | null = null;
    if (ctx.enemyDeployables && ctx.enemyDeployables.length > 0) {
      const nearestDep = ctx.enemyDeployables
        .filter((d) => d.hp > 0 && distXZ(bot.pos, d.pos) <= 20.0)
        .sort((a, b) => distXZ(bot.pos, a.pos) - distXZ(bot.pos, b.pos))[0];
      if (nearestDep) {
        targetDeployableId = nearestDep.id;
      }
    }

    // =========================================================================
    // PRIORITY 1 (LOW-HP COVER RETREAT): If HP <= 40 and enemies are visible, retreat to nearest walkable cover
    // (Never retreat when Defender must defuse a planted Spike!)
    // =========================================================================
    const botHp = bot.hp ?? 100;
    if (
      !isPostPlantDef &&
      botHp <= BOT_LOW_HP_RETREAT_THRESHOLD &&
      ctx.visibleEnemies.length > 0
    ) {
      const threatPos = ctx.visibleEnemies[0].pos;
      const rawRetreat = this.offsetPointFrom(threatPos, bot.pos, 9.5, bot.laneBias * 2.5);
      const fallbackGoal = this.snapToWalkableWaypoint(rawRetreat, ctx.waypoints, bot.pos, 14.0, bot.laneBias);
      const atCover = distXZ(bot.pos, fallbackGoal) < 2.2;
      return {
        ...base,
        state: BotTacticalState.COMBAT_LOW_HP_COVER_RETREAT,
        goalPos: atCover ? null : fallbackGoal,
        lookAtPos: evadingFlashPos ?? threatPos,
        holdPosition: atCover,
        shouldWalk: atCover,
        evadingFlashPos,
        targetDeployableId,
      };
    }

    if (ctx.mode === 'deathmatch') {
      return {
        ...base,
        state: BotTacticalState.DEATHMATCH_ROAM,
        shouldWalk: false,
        evadingFlashPos,
        targetDeployableId,
      };
    }

    const decision =
      bot.team === 'attackers'
        ? this.evaluateAttacker(bot, ctx, bb, mapId)
        : this.evaluateDefender(bot, ctx, bb, soundSys, mapId);

    if (evadingFlashPos) {
      decision.evadingFlashPos = evadingFlashPos;
      decision.lookAtPos = evadingFlashPos;
    }
    if (targetDeployableId) {
      decision.targetDeployableId = targetDeployableId;
    }
    return decision;
  }

  // =========================================================================
  // ATTACKER TACTICAL BEHAVIOR TREE
  // =========================================================================
  private static evaluateAttacker(
    bot: BotEntityView,
    ctx: BotWorldContext,
    bb: TeamTacticalBlackboard,
    mapId: MapId
  ): BotTacticalDecision {
    // Always use authoritative 3D site coordinates from ctx.sites so bots never walk to stale 2D coordinates
    const targetSite = getSiteByIndex(ctx.sites, bb.attackTargetSiteIdx);
    const siteCenter: Vec3Like = {
      x: targetSite.x,
      y: targetSite.y ?? bot.pos.y,
      z: targetSite.z,
    };
    const isCarrier = ctx.spikeCarrierId === bot.id && ctx.spikeState === 'carried';
    const elapsed = Math.max(0, ctx.nowSec - bb.roundCombatStartSec);

    // Ensure an alive entry leader (prefer Duelist / entry role)
    const aliveAllies = ctx.allies.filter((a) => a.alive);
    const currentLeader = aliveAllies.find((a) => a.id === bb.entryLeaderId);
    if (!currentLeader && aliveAllies.length > 0) {
      const preferred =
        aliveAllies.find((a) => a.botRole === 'entry') ||
        aliveAllies.find((a) => (AGENTS[a.agentId]?.role || '').toLowerCase().includes('duelist')) ||
        aliveAllies[0];
      bb.entryLeaderId = preferred.id;
    }

    // ---------------------------------------------------------------------
    // PHASE A: POST-PLANT (Spike is planted!)
    // Rule: Hold walkable perimeter waypoint around the planted spike; when DEFUSE SOUND is heard, swing & peek!
    // ---------------------------------------------------------------------
    if (ctx.phase === 'planted' || ctx.spikeState === 'planted') {
      const defuseSound = ctx.heardEnemySounds.find((s) => s.kind === 'defuse');
      if (defuseSound) {
        bb.defuseAudioHeardAtSec = ctx.nowSec;
        bb.defuseAudioPos = { ...defuseSound.pos };
      }

      const defuseRecentlyHeard = ctx.nowSec - bb.defuseAudioHeardAtSec <= 4.5;
      const distSpike = distXZ(bot.pos, ctx.spikePos);

      if (defuseRecentlyHeard) {
        const wantDelay =
          bot.utilityCooldown <= 0 && bot.utility.delay > 0 && distSpike < 20 ? 'delay' : null;
        return {
          state: BotTacticalState.ATK_POSTPLANT_DEFUSE_PEEK,
          goalPos: distSpike > 3.8 ? { ...ctx.spikePos } : null,
          lookAtPos: { ...ctx.spikePos },
          holdPosition: distSpike <= 3.8,
          shouldWalk: false,
          wantUtility: wantDelay,
          utilityTargetPos: wantDelay ? { ...ctx.spikePos } : null,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }

      const holdRadius = bot.botRole === 'lurker' ? 11.5 : bot.botRole === 'anchor' ? 7.5 : 9.2;
      const rawHold = this.offsetPointFrom(ctx.spikePos, ctx.mapMid, holdRadius, bot.laneBias * 3.8);
      const holdSpot = this.snapToWalkableWaypoint(
        rawHold,
        ctx.waypoints,
        ctx.spikePos,
        14.0,
        bot.laneBias
      );
      const distToHold = distXZ(bot.pos, holdSpot);
      const inGoodPostPlantRing = distSpike >= 4.5 && distSpike <= 15.0;

      return {
        state: BotTacticalState.ATK_POSTPLANT_HOLD,
        goalPos: inGoodPostPlantRing && distToHold < 3.5 ? null : holdSpot,
        lookAtPos: { ...ctx.spikePos },
        holdPosition: inGoodPostPlantRing && distToHold < 3.5,
        shouldWalk: true,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // ---------------------------------------------------------------------
    // PHASE B: DROPPED SPIKE RECOVERY (Bot-only attacking team only)
    // When the attacking team has at least one human player, bots never pick up the Spike.
    // When the attacking team consists solely of bots, the closest alive bot retrieves it.
    // ---------------------------------------------------------------------
    const teamHasHuman = ctx.allies.some((a) => a.isBot === false);
    if (!teamHasHuman && ctx.spikeState === 'dropped' && ctx.phase === 'combat') {
      const retriever = aliveAllies
        .filter((a) => a.isBot !== false)
        .slice()
        .sort((a, b) => distXZ(a.pos, ctx.spikePos) - distXZ(b.pos, ctx.spikePos))[0];
      if (retriever && retriever.id === bot.id) {
        return {
          state: BotTacticalState.ATK_RETRIEVE_SPIKE,
          goalPos: { ...ctx.spikePos },
          lookAtPos: { ...ctx.spikePos },
          holdPosition: false,
          shouldWalk: false,
          wantUtility: null,
          utilityTargetPos: null,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }
    }

    // ---------------------------------------------------------------------
    // PHASE C: EARLY DEFAULT / INFO GATHERING -> SITE EXECUTE
    // ---------------------------------------------------------------------
    const rawStaging = this.offsetPointFrom(
      siteCenter,
      ctx.mapMid,
      Math.max(8.5, targetSite.radius + 4.0),
      bot.laneBias * 2.5
    );
    const chokeStaging = this.snapToWalkableWaypoint(
      rawStaging,
      ctx.waypoints,
      siteCenter,
      14.0,
      bot.laneBias
    );
    const distToSite = distXZ(bot.pos, siteCenter);

    // If a human teammate is alive and this bot is not carrying the Spike, accompany the human player
    // as an independent wingman and fight enemies together!
    if (!isCarrier && ctx.allyHumanLeader?.alive) {
      const wingmanDecision = this.evaluateWingmanSupport(bot, ctx, siteCenter);
      if (wingmanDecision) {
        return wingmanDecision;
      }
    }

    if (!bb.attackExecuteStarted) {
      const alliesNearStaging = aliveAllies.filter(
        (a) => a.botRole !== 'lurker' && distXZ(a.pos, siteCenter) <= targetSite.radius + 14.5
      ).length;
      const neededForExec = Math.min(2, Math.max(1, aliveAllies.length - 1));

      if (
        elapsed >= Math.min(10.0, bb.defaultPhaseDurationSec) ||
        isCarrier ||
        (elapsed >= 6.0 && alliesNearStaging >= neededForExec)
      ) {
        bb.attackExecuteStarted = true;
      }
    }

    if (!bb.attackExecuteStarted) {
      if (bot.botRole === 'lurker') {
        const altSite = getSiteByIndex(ctx.sites, bb.attackTargetSiteIdx + 1);
        const rawLurk = this.offsetPointFrom(
          { x: altSite.x, y: bot.pos.y, z: altSite.z },
          ctx.mapMid,
          10.0,
          bot.laneBias * 2.5
        );
        const lurkSpot = this.snapToWalkableWaypoint(
          rawLurk,
          ctx.waypoints,
          { x: altSite.x, y: bot.pos.y, z: altSite.z },
          14.0,
          bot.laneBias
        );
        const nearLurk = distXZ(bot.pos, lurkSpot) < 2.8;
        return {
          state: BotTacticalState.ATK_DEFAULT_PROBE,
          goalPos: nearLurk ? null : lurkSpot,
          lookAtPos: { x: altSite.x, y: bot.pos.y, z: altSite.z },
          holdPosition: nearLurk,
          shouldWalk: true,
          wantUtility: null,
          utilityTargetPos: null,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }

      const wantRecon =
        !bb.attackReconUsed &&
        bot.utilityCooldown <= 0 &&
        bot.utility.recon > 0 &&
        distToSite < 24
          ? 'recon'
          : null;
      if (wantRecon) bb.attackReconUsed = true;

      const atStaging = distXZ(bot.pos, chokeStaging) < 2.8;
      return {
        state: BotTacticalState.ATK_DEFAULT_PROBE,
        goalPos: atStaging ? siteCenter : chokeStaging,
        lookAtPos: siteCenter,
        holdPosition: false,
        shouldWalk: distToSite < 16,
        wantUtility: wantRecon,
        utilityTargetPos: wantRecon ? siteCenter : null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // ---------------------------------------------------------------------
    // PHASE D: PREPARE EXECUTE (1. Smoke -> 2. Flash -> 3. Duelist Entry Dash)
    // ---------------------------------------------------------------------
    const anyAllyHasSmoke = aliveAllies.some((a) => a.utility.smoke > 0);
    const anyAllyHasFlash = aliveAllies.some((a) => a.utility.flash > 0);

    if (!bb.attackSmokeUsed && anyAllyHasSmoke && distToSite < 26) {
      if (bot.utility.smoke > 0 && bot.utilityCooldown <= 0) {
        bb.attackSmokeUsed = true;
        const smokeMarker = globalMapMarkerRegistry.findSmokeTargetForSite(mapId, targetSite.id, 'attackers');
        const smokePos =
          smokeMarker && distXZ(smokeMarker.position, siteCenter) < 18
            ? { ...smokeMarker.position }
            : this.offsetPointFrom(siteCenter, ctx.mapMid, -3.5, 1.2);
        return {
          state: BotTacticalState.ATK_PREPARE_EXECUTE,
          goalPos: siteCenter,
          lookAtPos: smokePos,
          holdPosition: false,
          shouldWalk: false,
          wantUtility: 'smoke',
          utilityTargetPos: smokePos,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }
    }

    if (!bb.attackFlashUsed && anyAllyHasFlash && distToSite < 24) {
      if (bot.utility.flash > 0 && bot.utilityCooldown <= 0) {
        bb.attackFlashUsed = true;
        const flashPos = this.offsetPointFrom(siteCenter, bot.pos, 3.0, 0);
        return {
          state: BotTacticalState.ATK_PREPARE_EXECUTE,
          goalPos: siteCenter,
          lookAtPos: siteCenter,
          holdPosition: false,
          shouldWalk: false,
          wantUtility: 'flash',
          utilityTargetPos: flashPos,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }
    }

    // ---------------------------------------------------------------------
    // PHASE E: SPIKE PLANTING (Carrier plants once inside site radius)
    // ---------------------------------------------------------------------
    const plantRadius = Math.max(3.2, targetSite.radius - 0.4);
    const onTargetSite =
      isPointInSitePlantZone(bot.pos.x, bot.pos.z, targetSite, 0.0) ||
      distToSite <= plantRadius;
    if (isCarrier) {
      const siteSafeToPlant =
        onTargetSite &&
        (ctx.visibleEnemies.length === 0 || bot.plantingProgress > 0.45);
      if (siteSafeToPlant) {
        return {
          state: BotTacticalState.ATK_PLANT_SPIKE,
          goalPos: null,
          lookAtPos: siteCenter,
          holdPosition: true,
          shouldWalk: false,
          wantUtility: null,
          utilityTargetPos: null,
          wantPlant: true,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }
      return {
        state: BotTacticalState.ATK_TRADE_FOLLOW,
        goalPos: siteCenter,
        lookAtPos: siteCenter,
        holdPosition: false,
        shouldWalk: false,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // If carrier is actively planting on site, teammates guard walkable perimeter!
    const carrierAlly = aliveAllies.find((a) => a.id === ctx.spikeCarrierId);
    if (carrierAlly && carrierAlly.plantingProgress > 0.02) {
      const rawGuard = this.offsetPointFrom(carrierAlly.pos, ctx.mapMid, 5.2, bot.laneBias * 3.2);
      const guardSpot = this.snapToWalkableWaypoint(
        rawGuard,
        ctx.waypoints,
        siteCenter,
        12.0,
        bot.laneBias
      );
      const nearGuard = distXZ(bot.pos, guardSpot) < 2.6;
      return {
        state: BotTacticalState.ATK_PLANT_GUARD,
        goalPos: nearGuard ? null : guardSpot,
        lookAtPos: ctx.mapMid,
        holdPosition: nearGuard,
        shouldWalk: nearGuard,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // ---------------------------------------------------------------------
    // PHASE F: DUELIST ENTRY DASH & FOLLOW-UP TRADE-KILL COVERAGE
    // ---------------------------------------------------------------------
    const recentTrade =
      bb.recentAllyDeath &&
      bb.recentAllyDeath.team === 'attackers' &&
      ctx.nowSec - bb.recentAllyDeath.atSec <= 3.5 &&
      bb.recentAllyDeath.killerPos &&
      distXZ(bot.pos, bb.recentAllyDeath.pos) < 15;

    if (recentTrade && bb.recentAllyDeath?.killerPos) {
      return {
        state: BotTacticalState.ATK_TRADE_FOLLOW,
        goalPos: { ...bb.recentAllyDeath.pos },
        lookAtPos: { ...bb.recentAllyDeath.killerPos },
        holdPosition: false,
        shouldWalk: false,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    if (bot.id === bb.entryLeaderId) {
      const isDuelist = (AGENTS[bot.agentId]?.role || '').toLowerCase().includes('duelist');
      return {
        state: BotTacticalState.ATK_ENTRY_PUSH,
        goalPos: siteCenter,
        lookAtPos: siteCenter,
        holdPosition: false,
        shouldWalk: false,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
        wantEntryDash: isDuelist && distToSite >= 4.0 && distToSite <= 16.0,
      };
    }

    return {
      state: BotTacticalState.ATK_TRADE_FOLLOW,
      goalPos: siteCenter,
      lookAtPos: siteCenter,
      holdPosition: false,
      shouldWalk: bot.botRole === 'lurker' && distToSite > 14,
      wantUtility: null,
      utilityTargetPos: null,
      wantPlant: false,
      wantDefuse: false,
      wantFakeDefuseRelease: false,
    };
  }

  // =========================================================================
  // DEFENDER TACTICAL BEHAVIOR TREE
  // =========================================================================
  private static evaluateDefender(
    bot: BotEntityView,
    ctx: BotWorldContext,
    bb: TeamTacticalBlackboard,
    soundSys: BotSoundSystem,
    _mapId: MapId
  ): BotTacticalDecision {
    const aliveAllies = ctx.allies.filter((a) => a.alive);
    const aliveBots = aliveAllies.filter((a) => a.isBot !== false);

    // ---------------------------------------------------------------------
    // PHASE 1: SPIKE PLANTED -> IMMEDIATE RETAKE & RELIABLE SPIKE DEFUSAL
    // ---------------------------------------------------------------------
    if (ctx.phase === 'planted' || ctx.spikeState === 'planted') {
      const distSpike = distXZ(bot.pos, ctx.spikePos);
      const urgentFuse = ctx.spikeFuseRemaining <= 16.0;

      // Initialize retake blackboard state once per plant
      if (!bb.retakeStagingPos) {
        bb.retakeStagingPos = { ...ctx.spikePos };
        bb.retakeGroupStartSec = ctx.nowSec;
        bb.retakeExecuteReady = true;
        bb.retakeUtilityUsed = false;
        bb.defuserBotId = null;
        bb.halfFakeCompleted = false;
        bb.defuseFakeUntilSec = -999;
      }

      // Synchronized Retake Utility burst as defenders approach the planted site
      let retakeUtil: BotUtilityKind | null = null;
      if (!bb.retakeUtilityUsed && bot.utilityCooldown <= 0 && distSpike < 22) {
        if (bot.utility.flash > 0) retakeUtil = 'flash';
        else if (bot.utility.recon > 0) retakeUtil = 'recon';
        else if (bot.utility.smoke > 0) retakeUtil = 'smoke';
        if (retakeUtil) bb.retakeUtilityUsed = true;
      }

      // Check if ANY teammate (bot or human player) is currently defusing the spike right now
      const activeDefuser = aliveAllies.find(
        (a) => a.defusingProgress > 0.01 && distXZ(a.pos, ctx.spikePos) <= 3.5
      );

      if (activeDefuser) {
        bb.defuserBotId = activeDefuser.id;
      } else {
        // Dynamically pick the closest alive BOT to the planted spike every tick!
        // Never assign a non-defusing human player as bb.defuserBotId, otherwise bots will wait forever!
        const candidatePool = aliveBots.length > 0 ? aliveBots : aliveAllies;
        const sortedBots = candidatePool
          .slice()
          .sort((a, b) => distXZ(a.pos, ctx.spikePos) - distXZ(b.pos, ctx.spikePos));
        bb.defuserBotId = sortedBots[0]?.id ?? bot.id;
      }

      // Any defender bot within 3.2m of the spike when no other ally is actively defusing can immediately defuse!
      const someoneElseActivelyDefusing = aliveAllies.some(
        (a) => a.id !== bot.id && a.defusingProgress > 0.01 && distXZ(a.pos, ctx.spikePos) <= 3.5
      );
      if (!someoneElseActivelyDefusing && distSpike <= 3.2) {
        bb.defuserBotId = bot.id;
      }

      const isDesignatedDefuser = bb.defuserBotId === bot.id;
      const canStickDefuse = ctx.visibleEnemies.length === 0;

      if (isDesignatedDefuser || !someoneElseActivelyDefusing) {
        // Holding bait angle after a 3.5s half-defuse fake (only when enemy footsteps/gunshots are heard nearby and plenty of fuse remains)
        if (
          isDesignatedDefuser &&
          ctx.nowSec < bb.defuseFakeUntilSec &&
          ctx.aliveEnemyCount > 0 &&
          ctx.heardEnemySounds.length > 0 &&
          ctx.spikeFuseRemaining > 16.0
        ) {
          return {
            state: BotTacticalState.DEF_DEFUSE_COVER,
            goalPos: null,
            lookAtPos: ctx.heardEnemySounds[0]?.pos ?? ctx.mapMid,
            holdPosition: true,
            shouldWalk: true,
            wantUtility: null,
            utilityTargetPos: null,
            wantPlant: false,
            wantDefuse: false,
            wantFakeDefuseRelease: true,
          };
        }

        if (distSpike <= 3.1 && canStickDefuse && !someoneElseActivelyDefusing) {
          bb.defuserBotId = bot.id;
          const shouldFakeAtHalf =
            ctx.aliveEnemyCount > 0 &&
            ctx.heardEnemySounds.length > 0 &&
            ctx.spikeFuseRemaining > 18.0 &&
            ctx.spikeHalfDefused &&
            !bb.halfFakeCompleted;

          if (shouldFakeAtHalf) {
            bb.halfFakeCompleted = true;
            bb.defuseFakeUntilSec = ctx.nowSec + 2.0;
            return {
              state: BotTacticalState.DEF_DEFUSE_COVER,
              goalPos: null,
              lookAtPos: ctx.heardEnemySounds[0]?.pos ?? ctx.mapMid,
              holdPosition: true,
              shouldWalk: true,
              wantUtility: null,
              utilityTargetPos: null,
              wantPlant: false,
              wantDefuse: false,
              wantFakeDefuseRelease: true,
            };
          }

          return {
            state: BotTacticalState.DEF_DEFUSE_SPIKE,
            goalPos: distSpike > 0.9 ? { ...ctx.spikePos } : null,
            lookAtPos: { ...ctx.spikePos },
            holdPosition: distSpike <= 0.9,
            shouldWalk: false,
            wantUtility:
              bot.utilityCooldown <= 0 && bot.utility.smoke > 0 && ctx.aliveEnemyCount > 0
                ? 'smoke'
                : null,
            utilityTargetPos: { ...ctx.spikePos },
            wantPlant: false,
            wantDefuse: true,
            wantFakeDefuseRelease: false,
          };
        }

        // Advance directly along the waypoint graph to the planted Spike!
        return {
          state: BotTacticalState.DEF_RETAKE_EXECUTE,
          goalPos: { ...ctx.spikePos },
          lookAtPos: { ...ctx.spikePos },
          holdPosition: false,
          shouldWalk: !urgentFuse && distSpike > 5.5 && distSpike < 12.0 && ctx.visibleEnemies.length === 0,
          wantUtility: retakeUtil,
          utilityTargetPos: retakeUtil ? { ...ctx.spikePos } : null,
          wantPlant: false,
          wantDefuse: false,
          wantFakeDefuseRelease: false,
        };
      }

      // Another teammate is ALREADY actively defusing on the spike -> guard a walkable cover waypoint nearby!
      const rawCover = this.offsetPointFrom(ctx.spikePos, ctx.mapMid, 4.5, bot.laneBias * 3.5);
      const coverSpot = this.snapToWalkableWaypoint(
        rawCover,
        ctx.waypoints,
        ctx.spikePos,
        10.0,
        bot.laneBias
      );
      const atCover = distXZ(bot.pos, coverSpot) < 2.4;
      return {
        state: BotTacticalState.DEF_DEFUSE_COVER,
        goalPos: atCover ? null : coverSpot,
        lookAtPos: ctx.mapMid,
        holdPosition: atCover,
        shouldWalk: atCover,
        wantUtility: retakeUtil,
        utilityTargetPos: retakeUtil ? ctx.mapMid : null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // ---------------------------------------------------------------------
    // PHASE 2: PRE-PLANT DEFENSE — SITE ANCHORING (2 Site A / 1 Mid / 2 Site B), RUSH DETECTION, DELAY & ROTATE
    // ---------------------------------------------------------------------
    const mySite = getSiteByIndex(ctx.sites, bot.assignedSiteIdx);
    const mySiteCenter: Vec3Like = { x: mySite.x, y: mySite.y ?? bot.pos.y, z: mySite.z };

    // Spot spike carrier or dropped spike -> broadcast to whole Defender team!
    const spottedCarrier = ctx.visibleEnemies.find((e) => e.isSpikeCarrier);
    if (spottedCarrier) {
      bb.spikeSpottedPos = { ...spottedCarrier.pos };
      bb.spikeSpottedSiteIdx = findNearestSiteIdx(ctx.sites, spottedCarrier.pos);
      bb.spikeSpottedAtSec = ctx.nowSec;
    } else if (ctx.spikeState === 'dropped' && distXZ(bot.pos, ctx.spikePos) < 22) {
      bb.spikeSpottedPos = { ...ctx.spikePos };
      bb.spikeSpottedSiteIdx = findNearestSiteIdx(ctx.sites, ctx.spikePos);
      bb.spikeSpottedAtSec = ctx.nowSec;
    }

    // Detect multi-enemy Rush via sight OR multiple distinct enemy footsteps near this site!
    const heardCountNearMySite = soundSys.countDistinctEnemySoundSourcesNear(
      mySiteCenter,
      19.0,
      'attackers',
      ctx.nowSec
    );
    const detectedCount = Math.max(ctx.visibleEnemies.length, heardCountNearMySite);

    if (detectedCount >= 2 && distXZ(bot.pos, mySiteCenter) < 18.0) {
      const threatPos =
        ctx.visibleEnemies[0]?.pos ??
        ctx.heardEnemySounds[0]?.pos ??
        this.offsetPointFrom(mySiteCenter, ctx.mapMid, 6.0, 0);

      bb.enemyRushAlert = {
        active: true,
        siteIdx: bot.assignedSiteIdx,
        pos: { ...threatPos },
        enemyCount: detectedCount,
        reportedAtSec: ctx.nowSec,
      };

      let stallUtil: BotUtilityKind | null = null;
      if (bot.utilityCooldown <= 0) {
        if (bot.utility.delay > 0) stallUtil = 'delay';
        else if (bot.utility.smoke > 0) stallUtil = 'smoke';
      }

      const rawFallback = this.offsetPointFrom(mySiteCenter, threatPos, -2.5, bot.laneBias * 2.0);
      const fallbackPos = this.snapToWalkableWaypoint(
        rawFallback,
        ctx.waypoints,
        mySiteCenter,
        10.0,
        bot.laneBias
      );
      return {
        state: BotTacticalState.DEF_DELAY_AND_CALLOUT,
        goalPos: distXZ(bot.pos, fallbackPos) > 2.2 ? fallbackPos : null,
        lookAtPos: threatPos,
        holdPosition: distXZ(bot.pos, fallbackPos) <= 2.2,
        shouldWalk: false,
        wantUtility: stallUtil,
        utilityTargetPos: stallUtil ? { ...threatPos } : null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // Expire stale rush alert after 11 seconds with no fresh contact
    if (bb.enemyRushAlert && ctx.nowSec - bb.enemyRushAlert.reportedAtSec > 11.0) {
      bb.enemyRushAlert = null;
    }

    // Check if THIS defender should rotate from another site
    const confirmedTargetSiteIdx =
      bb.enemyRushAlert?.active
        ? bb.enemyRushAlert.siteIdx
        : ctx.nowSec - bb.spikeSpottedAtSec <= 9.0 && bb.spikeSpottedSiteIdx !== null
        ? bb.spikeSpottedSiteIdx
        : null;

    if (confirmedTargetSiteIdx !== null && confirmedTargetSiteIdx !== bot.assignedSiteIdx) {
      const rotateSite = getSiteByIndex(ctx.sites, confirmedTargetSiteIdx);
      const rotateSitePos: Vec3Like = { x: rotateSite.x, y: rotateSite.y ?? bot.pos.y, z: rotateSite.z };
      const distGoal = distXZ(bot.pos, rotateSitePos);
      return {
        state: BotTacticalState.DEF_ROTATE,
        goalPos: rotateSitePos,
        lookAtPos: bb.enemyRushAlert?.pos ?? rotateSitePos,
        holdPosition: false,
        shouldWalk: distGoal < 12.0,
        wantUtility: null,
        utilityTargetPos: null,
        wantPlant: false,
        wantDefuse: false,
        wantFakeDefuseRelease: false,
      };
    }

    // If a human Defender teammate is alive and no urgent rush rotate is overriding us,
    // accompany the human player at an independent wingman cover angle and engage enemies together!
    if (ctx.allyHumanLeader?.alive) {
      const wingmanDecision = this.evaluateWingmanSupport(bot, ctx, mySiteCenter);
      if (wingmanDecision) {
        return wingmanDecision;
      }
    }

    // Otherwise anchor on assigned site or Mid walkable waypoint (never inside a wall!)
    const rawAnchor =
      bot.botRole === 'midControl'
        ? { x: ctx.mapMid.x + bot.laneBias * 2.5, y: bot.pos.y, z: ctx.mapMid.z }
        : this.offsetPointFrom(mySiteCenter, ctx.mapMid, 1.5, bot.laneBias * 2.6);
    const holdAnchorCenter = this.snapToWalkableWaypoint(
      rawAnchor,
      ctx.waypoints,
      mySiteCenter,
      12.0,
      bot.laneBias
    );

    const distAnchor = distXZ(bot.pos, holdAnchorCenter);
    const atAnchor = distAnchor < 2.6;

    const chokeLook = atAnchor
      ? ctx.heardEnemySounds[0]?.pos ?? this.offsetPointFrom(mySiteCenter, ctx.mapMid, 8.5, 0)
      : null;

    return {
      state: BotTacticalState.DEF_ANCHOR_HOLD,
      goalPos: atAnchor ? null : holdAnchorCenter,
      lookAtPos: chokeLook,
      holdPosition: atAnchor,
      shouldWalk: distAnchor < 7.0,
      wantUtility: null,
      utilityTargetPos: null,
      wantPlant: false,
      wantDefuse: false,
      wantFakeDefuseRelease: false,
    };
  }
}
