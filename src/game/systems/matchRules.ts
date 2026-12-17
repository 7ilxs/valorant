import type { RoundPhase, SiteId, Team, WeaponId } from '../types';

/**
 * Task 1: Round Progression, Bomb Defusal Rules & Economy Manager
 *
 * Implements exact 5v5 Bomb Defusal rules & Economy:
 * - Buy Phase: 30 seconds (in spawn barriers)
 * - Combat Phase: 100 seconds (barriers drop; 4s plant on Site A/B/C)
 * - Post-Plant Phase: 45 seconds until detonation; 7s total defuse with 3.5s locked half-defuse checkpoint
 * - Round End Phase: 7 seconds transition to next round
 * - Halftime Swap: after 12 rounds (Round 13 swaps Attackers <-> Defenders, resets credits to 800 & wipes gear)
 * - Win Condition: First to 13 rounds (12-12 triggers Overtime)
 * - Economy:
 *   - Start: 800, Max: 9000
 *   - Win: +3000
 *   - Loss streak: +1900 (1 loss), +2400 (2 consecutive losses), +2900 (3+ consecutive losses)
 *   - Kill reward: +200
 *   - Spike Plant reward: +300 to ALL attackers
 *   - Survival gear carryover: surviving players keep weapons & remaining shield; dead players reset to Classic + 0 shield
 */

export const MATCH_RULE_CONSTANTS = {
  TEAM_SIZE: 5,
  BUY_PHASE_DURATION_SEC: 15,
  BUY_PHASE_INITIAL_OR_HALFTIME_SEC: 30,
  BUY_PHASE_STANDARD_SEC: 15,
  COMBAT_PHASE_DURATION_SEC: 100,
  SPIKE_PLANT_TIME_SEC: 4.0,
  SPIKE_FUSE_DURATION_SEC: 45.0,
  POST_PLANT_DURATION_SEC: 45.0,
  SPIKE_DEFUSE_TOTAL_SEC: 7.0,
  SPIKE_DEFUSE_HALF_SEC: 3.5,
  ROUND_END_DURATION_SEC: 7.0,
  HALFTIME_SWAP_AFTER_ROUNDS: 12,
  ROUNDS_TO_WIN: 13,
  OVERTIME_TIED_SCORE: 12,
  START_CREDITS: 800,
  MAX_CREDITS: 9000,
  OVERTIME_START_CREDITS: 5000,
  WIN_CREDIT_REWARD: 3000,
  LOSS_STREAK_REWARDS: [1900, 2400, 2900] as const,
  KILL_CREDIT_REWARD: 200,
  PLANT_TEAM_CREDIT_REWARD: 300,
  SPIKE_EXPLOSION_KILL_RADIUS_METERS: 24.0,
  KILLFEED_EXPIRY_MS: 5000,
} as const;

export interface MatchParticipantLoadout {
  id: string;
  team: Team;
  alive: boolean;
  credits: number;
  primaryWeapon: WeaponId | null;
  secondaryWeapon: WeaponId;
  shield: number;
  maxShield: number;
}

export interface RoundEconomyOutcome {
  id: string;
  nextCredits: number;
  keepPrimary: WeaponId | null;
  keepSecondary: WeaponId;
  keepShield: number;
  keepMaxShield: number;
}

export class TacticalMatchRulesEngine {
  /**
   * Computes loss streak bonus (+1900 for 1st loss, +2400 for 2nd consecutive, +2900 for 3rd+).
   */
  public static getLossBonusForStreak(consecutiveLosses: number): number {
    const idx = Math.min(
      MATCH_RULE_CONSTANTS.LOSS_STREAK_REWARDS.length - 1,
      Math.max(0, consecutiveLosses - 1)
    );
    return MATCH_RULE_CONSTANTS.LOSS_STREAK_REWARDS[idx] ?? 1900;
  }

  /**
   * clamps credits into [0, 9000].
   */
  public static clampCredits(credits: number): number {
    return Math.max(0, Math.min(MATCH_RULE_CONSTANTS.MAX_CREDITS, Math.floor(credits)));
  }

  /**
   * Grants +200 kill reward capped at 9000.
   */
  public static awardKillCredits(currentCredits: number): number {
    return this.clampCredits(currentCredits + MATCH_RULE_CONSTANTS.KILL_CREDIT_REWARD);
  }

  /**
   * Grants +300 spike plant reward to all Attackers capped at 9000.
   */
  public static awardPlantCreditsToTeam(currentCredits: number, memberTeam: Team): number {
    if (memberTeam !== 'attackers') return currentCredits;
    return this.clampCredits(currentCredits + MATCH_RULE_CONSTANTS.PLANT_TEAM_CREDIT_REWARD);
  }

  /**
   * Checks if the match has reached Halftime (start of Round 13 in standard 12-round halves).
   */
  public static isHalftimeSwapRound(
    roundNumber: number,
    halftimeRounds: number = MATCH_RULE_CONSTANTS.HALFTIME_SWAP_AFTER_ROUNDS
  ): boolean {
    return roundNumber === halftimeRounds + 1;
  }

  /**
   * Returns pre-round buy phase wait time:
   * - 30s on Round 1 and on any side-swap (Halftime / Overtime side swap) round
   * - 15s on all other rounds
   */
  public static getBuyPhaseDurationSec(
    roundNumber: number,
    isSideSwapRound: boolean
  ): number {
    if (roundNumber <= 1 || isSideSwapRound) {
      return MATCH_RULE_CONSTANTS.BUY_PHASE_INITIAL_OR_HALFTIME_SEC;
    }
    return MATCH_RULE_CONSTANTS.BUY_PHASE_STANDARD_SEC;
  }

  /**
   * Checks if scores are tied 12-12 (or maxRoundsToWin - 1 each) entering Overtime.
   */
  public static isOvertimeState(
    attackersScore: number,
    defendersScore: number,
    maxRoundsToWin: number = MATCH_RULE_CONSTANTS.ROUNDS_TO_WIN
  ): boolean {
    return attackersScore >= maxRoundsToWin - 1 && defendersScore >= maxRoundsToWin - 1;
  }

  /**
   * Checks if a team has won the match (13 rounds, or +2 lead if win-by-two overtime is enabled).
   */
  public static checkMatchWinner(
    attackersScore: number,
    defendersScore: number,
    maxRoundsToWin: number = MATCH_RULE_CONSTANTS.ROUNDS_TO_WIN,
    overtimeWinByTwo = false
  ): Team | null {
    const attReached = attackersScore >= maxRoundsToWin;
    const defReached = defendersScore >= maxRoundsToWin;
    if (!attReached && !defReached) return null;

    if (overtimeWinByTwo) {
      if (Math.abs(attackersScore - defendersScore) < 2) {
        return null;
      }
    }
    return attackersScore > defendersScore ? 'attackers' : 'defenders';
  }

  /**
   * Evaluates end-of-round credit payouts and survival weapon/shield carryover for all 10 participants.
   */
  public static resolveRoundEndLoadouts(params: {
    winner: Team;
    enteringHalftime: boolean;
    enteringOvertime: boolean;
    attackersLossStreak: number;
    defendersLossStreak: number;
    participants: MatchParticipantLoadout[];
  }): RoundEconomyOutcome[] {
    return params.participants.map((p) => {
      if (params.enteringHalftime) {
        return {
          id: p.id,
          nextCredits: MATCH_RULE_CONSTANTS.START_CREDITS,
          keepPrimary: null,
          keepSecondary: 'classic',
          keepShield: 0,
          keepMaxShield: 0,
        };
      }

      if (params.enteringOvertime) {
        return {
          id: p.id,
          nextCredits: MATCH_RULE_CONSTANTS.OVERTIME_START_CREDITS,
          keepPrimary: null,
          keepSecondary: 'classic',
          keepShield: 0,
          keepMaxShield: 0,
        };
      }

      const wonRound = p.team === params.winner;
      const streak =
        p.team === 'attackers' ? params.attackersLossStreak : params.defendersLossStreak;
      const roundBonus = wonRound
        ? MATCH_RULE_CONSTANTS.WIN_CREDIT_REWARD
        : this.getLossBonusForStreak(streak);

      const nextCredits = this.clampCredits(p.credits + roundBonus);

      if (p.alive) {
        return {
          id: p.id,
          nextCredits,
          keepPrimary: p.primaryWeapon,
          keepSecondary: p.secondaryWeapon || 'classic',
          keepShield: Math.max(0, p.shield),
          keepMaxShield: Math.max(0, p.maxShield),
        };
      }

      return {
        id: p.id,
        nextCredits,
        keepPrimary: null,
        keepSecondary: 'classic',
        keepShield: 0,
        keepMaxShield: 0,
      };
    });
  }

  /**
   * Steps Spike Defusal progress (7.0s total) with authentic 3.5s (0.50) half-defuse checkpoint lock.
   */
  public static stepSpikeDefuse(params: {
    currentProgress01: number;
    halfDefusedLocked: boolean;
    holdingDefuse: boolean;
    dt: number;
  }): {
    nextProgress01: number;
    halfDefusedLocked: boolean;
    justReachedHalf: boolean;
    completed: boolean;
  } {
    if (!params.holdingDefuse) {
      return {
        nextProgress01: params.halfDefusedLocked ? 0.5 : 0,
        halfDefusedLocked: params.halfDefusedLocked,
        justReachedHalf: false,
        completed: false,
      };
    }

    const startProgress =
      params.halfDefusedLocked && params.currentProgress01 < 0.5
        ? 0.5
        : params.currentProgress01;
    const nextProgress01 = Math.min(
      1.0,
      startProgress + params.dt / MATCH_RULE_CONSTANTS.SPIKE_DEFUSE_TOTAL_SEC
    );
    const justReachedHalf = !params.halfDefusedLocked && nextProgress01 >= 0.5;
    const halfDefusedLocked = params.halfDefusedLocked || nextProgress01 >= 0.5;
    const completed = nextProgress01 >= 1.0;

    return {
      nextProgress01,
      halfDefusedLocked,
      justReachedHalf,
      completed,
    };
  }
}

export interface SpikePlantValidationInput {
  mode: string;
  phase: RoundPhase | 'lobby';
  team: Team;
  alive: boolean;
  isCarrier: boolean;
  pos: { x: number; z: number };
  sites: Array<{ id: SiteId; x: number; z: number; radius: number }>;
}
