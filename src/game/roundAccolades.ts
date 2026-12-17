import { AGENTS, WEAPONS } from './constants';
import type { AbilityChargeState, AgentId, Team, WeaponId } from './types';

export type RoundAccoladeId = 'ACE' | 'TEAM_ACE' | 'PERFECT' | 'CLUTCH' | 'THRIFTY';
export type RoundOutcomeCode = RoundAccoladeId | 'WON' | 'LOST';

export const THRIFTY_AVG_LOADOUT_DIFF = 2500;
export const STANDARD_TEAM_SIZE = 5;

export interface RoundOutcomeMeta {
  code: RoundOutcomeCode;
  title: string;
  labelJa: string;
  descriptionJa: string;
  accent: 'gold' | 'cyan' | 'emerald' | 'crimson';
}

export const ROUND_OUTCOME_META: Record<RoundOutcomeCode, RoundOutcomeMeta> = {
  ACE: {
    code: 'ACE',
    title: 'ACE',
    labelJa: 'エース',
    descriptionJa: '1人のプレイヤーが敵チーム全5人全員を1回以上撃破してラウンドを終了',
    accent: 'gold',
  },
  TEAM_ACE: {
    code: 'TEAM_ACE',
    title: 'TEAM ACE',
    labelJa: 'チームエース',
    descriptionJa: '味方チームの5人全員がそれぞれ別々の敵を撃破してラウンド勝利',
    accent: 'gold',
  },
  PERFECT: {
    code: 'PERFECT',
    title: 'PERFECT',
    labelJa: 'パーフェクト',
    descriptionJa: '勝利チームの5人全員が生存（0デス）した状態でラウンド勝利',
    accent: 'emerald',
  },
  CLUTCH: {
    code: 'CLUTCH',
    title: 'CLUTCH',
    labelJa: 'クラッチ',
    descriptionJa: '味方が残り1人になった状態から逆転してラウンド勝利',
    accent: 'cyan',
  },
  THRIFTY: {
    code: 'THRIFTY',
    title: 'THRIFTY',
    labelJa: 'スリフティ',
    descriptionJa: '勝利チームの1人あたり平均装備額が敵より2,500クレジット以上低い状態で勝利',
    accent: 'gold',
  },
  WON: {
    code: 'WON',
    title: 'WON',
    labelJa: 'ラウンド勝利',
    descriptionJa: 'ラウンドに勝利',
    accent: 'emerald',
  },
  LOST: {
    code: 'LOST',
    title: 'LOST',
    labelJa: 'ラウンド敗北',
    descriptionJa: 'ラウンドに敗北',
    accent: 'crimson',
  },
};

export interface ParticipantLoadoutInput {
  primaryWeapon?: WeaponId | null;
  secondaryWeapon?: WeaponId | null;
  activeWeapon?: WeaponId | null;
  shield: number;
  agentId?: AgentId;
  abilities?: AbilityChargeState[];
  botUtilityCharges?: number;
}

/**
 * Computes a single combatant's total equipped credit value (weapons + armor + purchased abilities)
 * used for authentic VALORANT THRIFTY average loadout comparison at buy-phase close.
 */
export function computeParticipantLoadoutValue(input: ParticipantLoadoutInput): number {
  let total = 0;

  if (input.primaryWeapon !== undefined || input.secondaryWeapon !== undefined) {
    if (input.primaryWeapon) {
      total += WEAPONS[input.primaryWeapon]?.cost ?? 0;
    }
    if (input.secondaryWeapon) {
      total += WEAPONS[input.secondaryWeapon]?.cost ?? 0;
    }
  } else if (input.activeWeapon) {
    total += WEAPONS[input.activeWeapon]?.cost ?? 0;
  }

  // Armor value: Heavy Shield (50) = 1000, Light Shield (25) = 400
  if (input.shield >= 40) {
    total += 1000;
  } else if (input.shield > 0) {
    total += 400;
  }

  // Purchased ability charges (excluding free signature charges & Ultimate X)
  if (input.agentId && input.abilities && input.abilities.length > 0) {
    const cfg = AGENTS[input.agentId];
    if (cfg) {
      for (const st of input.abilities) {
        if (st.key === 'X') continue;
        const def = cfg.abilities.find((a) => a.key === st.key);
        const unitCost = def?.creditCost ?? 0;
        if (!def || unitCost <= 0) continue;
        const freeBase = def.initialCharges ?? (def.isSignature ? 1 : 0);
        const paidCharges = Math.max(0, st.charges - freeBase);
        total += paidCharges * unitCost;
      }
    }
  } else if (typeof input.botUtilityCharges === 'number' && input.botUtilityCharges > 0) {
    // Bots receive 1 free signature utility charge; additional charges cost 200 credits each
    const paidUtility = Math.max(0, Math.floor(input.botUtilityCharges) - 1);
    total += paidUtility * 200;
  }

  return total;
}

export interface RoundParticipantInit {
  id: string;
  name: string;
  team: Team;
}

export interface TeamLoadoutEntry {
  id: string;
  team: Team;
  loadoutValue: number;
}

export interface RoundAccoladeEvaluation {
  winner: Team;
  loser: Team;
  isAce: boolean;
  acePlayerId: string | null;
  acePlayerName: string | null;
  aceTeam: Team | null;
  isTeamAce: boolean;
  isPerfect: boolean;
  isClutch: boolean;
  clutchPlayerId: string | null;
  clutchPlayerName: string | null;
  clutchEnemyCount: number;
  isThrifty: boolean;
  winningTeamAvgLoadout: number;
  losingTeamAvgLoadout: number;
  loadoutDiffCredits: number;
  /** Ordered special accolades earned by the winning team (priority: ACE > TEAM_ACE > PERFECT > CLUTCH > THRIFTY) */
  winningTeamAccolades: RoundAccoladeId[];
}

export interface ResolvedViewerRoundBanner {
  outcome: RoundOutcomeCode;
  title: string;
  labelJa: string;
  subtitle: string;
  badge?: RoundAccoladeId;
  tone: 'attackers' | 'defenders' | 'neutral';
  viewerWon: boolean;
  accoladeDetail?: string;
}

/**
 * Checks whether `killers` (length N) can be bijectively matched 1-to-1 with `victims` (length N)
 * such that every killer eliminated their assigned distinct victim at least once this round.
 */
function hasDistinctVictimBijection(
  killers: string[],
  victims: string[],
  killsByKiller: Map<string, Set<string>>
): boolean {
  const n = killers.length;
  if (n === 0 || n !== victims.length) return false;

  // Quick necessary check: every killer must have killed at least 1 enemy from `victims`
  const victimSet = new Set(victims);
  const adj: string[][] = [];
  for (const kId of killers) {
    const killed = killsByKiller.get(kId);
    if (!killed || killed.size === 0) return false;
    const validTargets: string[] = [];
    for (const vId of killed) {
      if (victimSet.has(vId)) validTargets.push(vId);
    }
    if (validTargets.length === 0) return false;
    adj.push(validTargets);
  }

  // Augmenting-path bipartite matching (N=5 -> instantaneous)
  const matchedVictimToKiller = new Map<string, number>();
  const tryMatch = (kIdx: number, visited: Set<string>): boolean => {
    for (const vId of adj[kIdx]) {
      if (visited.has(vId)) continue;
      visited.add(vId);
      const existing = matchedVictimToKiller.get(vId);
      if (existing === undefined || tryMatch(existing, visited)) {
        matchedVictimToKiller.set(vId, kIdx);
        return true;
      }
    }
    return false;
  };

  let matches = 0;
  for (let i = 0; i < n; i++) {
    if (tryMatch(i, new Set<string>())) {
      matches++;
    }
  }
  return matches === n;
}

function computeAvgLoadoutByTeam(entries: TeamLoadoutEntry[]): Record<Team, number> {
  const sums: Record<Team, number> = { attackers: 0, defenders: 0 };
  const counts: Record<Team, number> = { attackers: 0, defenders: 0 };
  for (const e of entries) {
    sums[e.team] += Math.max(0, e.loadoutValue);
    counts[e.team] += 1;
  }
  return {
    attackers: counts.attackers > 0 ? Math.round(sums.attackers / counts.attackers) : 0,
    defenders: counts.defenders > 0 ? Math.round(sums.defenders / counts.defenders) : 0,
  };
}

/**
 * Stateful per-round tracker shared by Solo and Multiplayer Host to evaluate
 * ACE, TEAM ACE, PERFECT, CLUTCH, THRIFTY, WON, and LOST with zero drift.
 */
export class RoundAccoladeTracker {
  private rosters: Record<Team, string[]> = { attackers: [], defenders: [] };
  private namesById = new Map<string, string>();
  private teamById = new Map<string, Team>();
  private killsByKiller = new Map<string, Set<string>>();
  private deathsByTeam: Record<Team, number> = { attackers: 0, defenders: 0 };
  private clutchPlayerByTeam: Record<Team, string | null> = { attackers: null, defenders: null };
  private clutchEnemiesByTeam: Record<Team, number> = { attackers: 0, defenders: 0 };
  private avgLoadoutSnapshot: Record<Team, number> | null = null;

  public reset(participants: RoundParticipantInit[]): void {
    this.rosters = { attackers: [], defenders: [] };
    this.namesById.clear();
    this.teamById.clear();
    this.killsByKiller.clear();
    this.deathsByTeam = { attackers: 0, defenders: 0 };
    this.clutchPlayerByTeam = { attackers: null, defenders: null };
    this.clutchEnemiesByTeam = { attackers: 0, defenders: 0 };
    this.avgLoadoutSnapshot = null;

    for (const p of participants) {
      if (!this.rosters[p.team].includes(p.id)) {
        this.rosters[p.team].push(p.id);
      }
      this.namesById.set(p.id, p.name);
      this.teamById.set(p.id, p.team);
    }
  }

  public snapshotLoadouts(entries: TeamLoadoutEntry[]): void {
    if (entries.length === 0) return;
    this.avgLoadoutSnapshot = computeAvgLoadoutByTeam(entries);
  }

  public hasLoadoutSnapshot(): boolean {
    return this.avgLoadoutSnapshot !== null;
  }

  public recordKill(params: {
    killerId: string | null;
    killerTeam: Team | null;
    victimId: string;
    victimTeam: Team;
    aliveIdsByTeam: Record<Team, string[]>;
  }): void {
    const { killerId, killerTeam, victimId, victimTeam, aliveIdsByTeam } = params;
    this.deathsByTeam[victimTeam] += 1;

    if (killerId && killerTeam && killerTeam !== victimTeam) {
      let set = this.killsByKiller.get(killerId);
      if (!set) {
        set = new Set<string>();
        this.killsByKiller.set(killerId, set);
      }
      set.add(victimId);
    }

    this.updateClutchState(aliveIdsByTeam);
  }

  public recordNonPlayerDeath(params: {
    victimTeam: Team;
    aliveIdsByTeam: Record<Team, string[]>;
  }): void {
    this.deathsByTeam[params.victimTeam] += 1;
    this.updateClutchState(params.aliveIdsByTeam);
  }

  private updateClutchState(aliveIdsByTeam: Record<Team, string[]>): void {
    const teams: Team[] = ['attackers', 'defenders'];
    for (const team of teams) {
      const enemy: Team = team === 'attackers' ? 'defenders' : 'attackers';
      const teamAlive = aliveIdsByTeam[team];
      const enemyAlive = aliveIdsByTeam[enemy];
      if (
        this.clutchPlayerByTeam[team] === null &&
        this.rosters[team].length >= 2 &&
        teamAlive.length === 1 &&
        enemyAlive.length >= 1
      ) {
        this.clutchPlayerByTeam[team] = teamAlive[0];
        this.clutchEnemiesByTeam[team] = enemyAlive.length;
      }
    }
  }

  public evaluate(params: {
    winner: Team;
    aliveIdsByTeam: Record<Team, string[]>;
    fallbackLoadouts?: TeamLoadoutEntry[];
  }): RoundAccoladeEvaluation {
    const winner = params.winner;
    const loser: Team = winner === 'attackers' ? 'defenders' : 'attackers';
    const winRoster = this.rosters[winner];
    const loseRoster = this.rosters[loser];

    // 1. ACE: A single player eliminated all 5 enemy players at least once before round end
    let acePlayerId: string | null = null;
    let aceTeam: Team | null = null;
    const checkTeamForAce = (team: Team, enemyRoster: string[]): string | null => {
      if (enemyRoster.length < STANDARD_TEAM_SIZE) return null;
      for (const playerId of this.rosters[team]) {
        const killed = this.killsByKiller.get(playerId);
        if (!killed || killed.size < enemyRoster.length) continue;
        if (enemyRoster.every((eId) => killed.has(eId))) {
          return playerId;
        }
      }
      return null;
    };

    const winAce = checkTeamForAce(winner, loseRoster);
    if (winAce) {
      acePlayerId = winAce;
      aceTeam = winner;
    } else {
      const loseAce = checkTeamForAce(loser, winRoster);
      if (loseAce) {
        acePlayerId = loseAce;
        aceTeam = loser;
      }
    }
    const isAce = acePlayerId !== null;

    // 2. TEAM ACE: All 5 winning team members each got >= 1 kill on a distinct enemy player
    const isTeamAce =
      winRoster.length === STANDARD_TEAM_SIZE &&
      loseRoster.length === STANDARD_TEAM_SIZE &&
      hasDistinctVictimBijection(winRoster, loseRoster, this.killsByKiller);

    // 3. PERFECT: All 5 winning team members survived with 0 deaths across the winning team
    const winAliveSet = new Set(params.aliveIdsByTeam[winner]);
    const isPerfect =
      winRoster.length === STANDARD_TEAM_SIZE &&
      this.deathsByTeam[winner] === 0 &&
      winRoster.every((id) => winAliveSet.has(id));

    // 4. CLUTCH: Winning team had been reduced to 1 remaining player vs >= 1 living enemy and came back to win
    const clutchPlayerId = this.clutchPlayerByTeam[winner];
    const isClutch = clutchPlayerId !== null;

    // 5. THRIFTY: Winning team's average equipment value was >= 2,500 credits lower than losing team
    const avgLoadouts =
      this.avgLoadoutSnapshot ??
      (params.fallbackLoadouts && params.fallbackLoadouts.length > 0
        ? computeAvgLoadoutByTeam(params.fallbackLoadouts)
        : { attackers: 0, defenders: 0 });
    const winningTeamAvgLoadout = avgLoadouts[winner];
    const losingTeamAvgLoadout = avgLoadouts[loser];
    const loadoutDiffCredits = losingTeamAvgLoadout - winningTeamAvgLoadout;
    const isThrifty =
      winRoster.length > 0 &&
      loseRoster.length > 0 &&
      loadoutDiffCredits >= THRIFTY_AVG_LOADOUT_DIFF;

    // Priority order matching specification: ACE > TEAM ACE > PERFECT > CLUTCH > THRIFTY
    const winningTeamAccolades: RoundAccoladeId[] = [];
    if (isAce && aceTeam === winner) winningTeamAccolades.push('ACE');
    if (isTeamAce) winningTeamAccolades.push('TEAM_ACE');
    if (isPerfect) winningTeamAccolades.push('PERFECT');
    if (isClutch) winningTeamAccolades.push('CLUTCH');
    if (isThrifty) winningTeamAccolades.push('THRIFTY');

    return {
      winner,
      loser,
      isAce,
      acePlayerId,
      acePlayerName: acePlayerId ? this.namesById.get(acePlayerId) ?? null : null,
      aceTeam,
      isTeamAce,
      isPerfect,
      isClutch,
      clutchPlayerId,
      clutchPlayerName: clutchPlayerId ? this.namesById.get(clutchPlayerId) ?? null : null,
      clutchEnemyCount: isClutch ? this.clutchEnemiesByTeam[winner] : 0,
      isThrifty,
      winningTeamAvgLoadout,
      losingTeamAvgLoadout,
      loadoutDiffCredits,
      winningTeamAccolades,
    };
  }
}

/**
 * Resolves the exact viewer-relative round-end banner (ACE / TEAM ACE / PERFECT / CLUTCH / THRIFTY / WON / LOST)
 * so both Solo play and Multiplayer clients on either team display accurate localized callouts.
 */
export function resolveRoundBannerForViewer(
  evalResult: RoundAccoladeEvaluation,
  viewerTeam: Team,
  reason: string,
  nextRoundNotice?: string
): ResolvedViewerRoundBanner {
  const viewerWon = evalResult.winner === viewerTeam;
  let outcome: RoundOutcomeCode;

  if (viewerWon) {
    outcome =
      evalResult.winningTeamAccolades.length > 0
        ? evalResult.winningTeamAccolades[0]
        : 'WON';
  } else if (evalResult.isAce && evalResult.aceTeam === viewerTeam) {
    // ACE triggers on round end even if the ace player's team lost the objective (e.g. spike detonation)
    outcome = 'ACE';
  } else {
    outcome = 'LOST';
  }

  const meta = ROUND_OUTCOME_META[outcome];
  let accoladeDetail: string | undefined;

  if (outcome === 'ACE' && evalResult.acePlayerName) {
    accoladeDetail = `${evalResult.acePlayerName} · 敵全5人を撃破`;
  } else if (outcome === 'TEAM_ACE') {
    accoladeDetail = '味方5人全員が各自1キル以上';
  } else if (outcome === 'PERFECT') {
    accoladeDetail = '味方5人全員生存（0デス）';
  } else if (outcome === 'CLUTCH') {
    const who = evalResult.clutchPlayerName ? `${evalResult.clutchPlayerName} · ` : '';
    const vs = evalResult.clutchEnemyCount > 0 ? `1v${evalResult.clutchEnemyCount} ` : '';
    accoladeDetail = `${who}${vs}逆転勝利`;
  } else if (outcome === 'THRIFTY') {
    accoladeDetail = `平均装備額差 -¤${evalResult.loadoutDiffCredits.toLocaleString()}`;
  } else if (!viewerWon && evalResult.winningTeamAccolades.length > 0) {
    const enemyTop = ROUND_OUTCOME_META[evalResult.winningTeamAccolades[0]];
    accoladeDetail = `敵チーム: ${enemyTop.title}（${enemyTop.labelJa}）`;
  }

  const subtitleParts: string[] = [reason];
  if (accoladeDetail) subtitleParts.push(accoladeDetail);
  if (nextRoundNotice) subtitleParts.push(nextRoundNotice);

  const badge: RoundAccoladeId | undefined =
    outcome === 'WON' || outcome === 'LOST' ? undefined : outcome;

  return {
    outcome,
    title: meta.title,
    labelJa: meta.labelJa,
    subtitle: subtitleParts.join(' — '),
    badge,
    tone: evalResult.winner,
    viewerWon,
    accoladeDetail,
  };
}
