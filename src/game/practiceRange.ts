import type {
  PracticeConfig,
  PracticeDifficulty,
  PracticeDistance,
  PracticeStats,
  PracticeSubMode,
  WeaponId,
} from './types';

export const DEFAULT_PRACTICE_CONFIG: PracticeConfig = {
  subMode: 'aim',
  difficulty: 'medium',
  botCount: 5,
  botHp: 100,
  botArmor: 50,
  botSpeed: 2.8,
  botMotion: 'static',
  infiniteAmmo: true,
  infiniteAbilities: true,
  godMode: true,
  durationSec: 60,
  targetDistance: 'medium',
  headshotOnly: false,
};

export const PRACTICE_DIFFICULTY_PRESETS: Record<
  PracticeDifficulty,
  { labelJa: string; labelEn: string; speedMult: number; botSpeed: number; botArmor: 0 | 25 | 50; exposureSec: number }
> = {
  easy: {
    labelJa: 'EASY (初級)',
    labelEn: 'EASY',
    speedMult: 0.65,
    botSpeed: 1.6,
    botArmor: 0,
    exposureSec: 2.6,
  },
  medium: {
    labelJa: 'MEDIUM (中級)',
    labelEn: 'MEDIUM',
    speedMult: 1.0,
    botSpeed: 2.8,
    botArmor: 25,
    exposureSec: 1.6,
  },
  hard: {
    labelJa: 'HARD (上級)',
    labelEn: 'HARD',
    speedMult: 1.35,
    botSpeed: 4.1,
    botArmor: 50,
    exposureSec: 0.95,
  },
  radiant: {
    labelJa: 'RADIANT (最高難度)',
    labelEn: 'RADIANT',
    speedMult: 1.65,
    botSpeed: 5.2,
    botArmor: 50,
    exposureSec: 0.65,
  },
};

export const PRACTICE_SUBMODE_PRESETS: Record<
  PracticeSubMode,
  Partial<PracticeConfig>
> = {
  aim: {
    botCount: 5,
    botHp: 100,
    botArmor: 50,
    botSpeed: 0,
    botMotion: 'static',
    headshotOnly: false,
    durationSec: 60,
  },
  moving: {
    botCount: 5,
    botHp: 100,
    botArmor: 50,
    botSpeed: 3.1,
    botMotion: 'strafe',
    headshotOnly: false,
    durationSec: 60,
  },
  random: {
    botCount: 4,
    botHp: 100,
    botArmor: 50,
    botSpeed: 3.6,
    botMotion: 'random',
    headshotOnly: false,
    durationSec: 60,
  },
  tracking: {
    botCount: 2,
    botHp: 250,
    botArmor: 50,
    botSpeed: 4.4,
    botMotion: 'strafe',
    headshotOnly: false,
    durationSec: 60,
  },
  flick: {
    botCount: 1,
    botHp: 100,
    botArmor: 50,
    botSpeed: 0,
    botMotion: 'static',
    headshotOnly: false,
    durationSec: 45,
  },
  recoil: {
    botCount: 1,
    botHp: 500,
    botArmor: 50,
    botSpeed: 0,
    botMotion: 'static',
    headshotOnly: false,
    durationSec: 0,
  },
  headshot: {
    botCount: 5,
    botHp: 100,
    botArmor: 50,
    botSpeed: 2.9,
    botMotion: 'strafe',
    headshotOnly: true,
    durationSec: 60,
  },
  timed: {
    botCount: 3,
    botHp: 100,
    botArmor: 50,
    botSpeed: 3.0,
    botMotion: 'strafe',
    headshotOnly: false,
    durationSec: 30,
  },
  free: {
    botCount: 6,
    botHp: 100,
    botArmor: 50,
    botSpeed: 2.4,
    botMotion: 'strafe',
    headshotOnly: false,
    infiniteAmmo: true,
    infiniteAbilities: true,
    durationSec: 0,
  },
};

export interface PracticeTargetSlot {
  botId: string;
  anchorX: number;
  anchorZ: number;
  strafeDir: number;
  strafeTimer: number;
  spawnedAtMs: number;
  scoredFirstHit: boolean;
}

export class PracticeRangeController {
  private config: PracticeConfig = { ...DEFAULT_PRACTICE_CONFIG };
  private active = false;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private kills = 0;
  private score = 0;
  private elapsedSec = 0;
  private lastDamage = 0;
  private lastHitHeadshot = false;
  private reactionSumMs = 0;
  private reactionCount = 0;
  private fastestReactionMs: number | null = null;
  private weaponUsed: WeaponId = 'vandal';
  private timerCompleted = false;
  private slots = new Map<string, PracticeTargetSlot>();

  public getConfig(): PracticeConfig {
    return { ...this.config };
  }

  public isActive(): boolean {
    return this.active;
  }

  public setWeaponUsed(weaponId: WeaponId): void {
    this.weaponUsed = weaponId;
  }

  public start(partial?: Partial<PracticeConfig>): PracticeConfig {
    const subMode = partial?.subMode ?? this.config.subMode;
    const preset = PRACTICE_SUBMODE_PRESETS[subMode];
    this.config = {
      ...DEFAULT_PRACTICE_CONFIG,
      ...preset,
      ...partial,
      subMode,
    };
    this.clampConfig();
    this.resetStats();
    this.active = true;
    return this.getConfig();
  }

  public updateConfig(partial: Partial<PracticeConfig>): PracticeConfig {
    const switchingMode = partial.subMode && partial.subMode !== this.config.subMode;
    const switchingDifficulty =
      partial.difficulty && partial.difficulty !== this.config.difficulty;

    if (switchingMode && partial.subMode) {
      const preset = PRACTICE_SUBMODE_PRESETS[partial.subMode];
      this.config = {
        ...this.config,
        ...preset,
        ...partial,
      };
    } else if (switchingDifficulty && partial.difficulty) {
      const diff = PRACTICE_DIFFICULTY_PRESETS[partial.difficulty];
      this.config = {
        ...this.config,
        botSpeed: this.config.botMotion === 'static' ? 0 : diff.botSpeed,
        botArmor: diff.botArmor,
        ...partial,
      };
    } else {
      this.config = {
        ...this.config,
        ...partial,
      };
    }
    this.clampConfig();
    return this.getConfig();
  }

  private clampConfig(): void {
    this.config.botCount = Math.max(1, Math.min(8, Math.round(this.config.botCount)));
    this.config.botHp = Math.max(25, Math.min(600, Math.round(this.config.botHp)));
    this.config.botSpeed = Math.max(0, Math.min(7.5, Number(this.config.botSpeed)));
    this.config.durationSec = Math.max(0, Math.min(300, Math.round(this.config.durationSec)));
    if (this.config.botArmor !== 0 && this.config.botArmor !== 25 && this.config.botArmor !== 50) {
      this.config.botArmor = 50;
    }
    if (typeof this.config.infiniteAbilities !== 'boolean') {
      this.config.infiniteAbilities = true;
    }
  }

  public stop(): void {
    this.active = false;
    this.slots.clear();
  }

  public resetStats(): void {
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.kills = 0;
    this.score = 0;
    this.elapsedSec = 0;
    this.lastDamage = 0;
    this.lastHitHeadshot = false;
    this.reactionSumMs = 0;
    this.reactionCount = 0;
    this.fastestReactionMs = null;
    this.timerCompleted = false;
    this.slots.clear();
  }

  public getDistanceMeters(distance: PracticeDistance = this.config.targetDistance): number {
    if (distance === 'close') return 9.5;
    if (distance === 'far') return 26.5;
    return 17.0;
  }

  public computeSpawnPosition(
    originX: number,
    originZ: number,
    forwardX: number,
    forwardZ: number,
    slotIndex: number,
    totalSlots: number
  ): { x: number; z: number } {
    const baseDist = this.getDistanceMeters();
    const rightX = -forwardZ;
    const rightZ = forwardX;

    let lateral = 0;
    let depthJitter = 0;

    if (this.config.subMode === 'flick' || this.config.subMode === 'random') {
      lateral = (Math.random() - 0.5) * 14.0;
      depthJitter = (Math.random() - 0.5) * 4.5;
    } else if (this.config.subMode === 'recoil') {
      lateral = 0;
      depthJitter = 0;
    } else {
      const span = Math.min(15, Math.max(5.5, (totalSlots - 1) * 3.1));
      const t = totalSlots <= 1 ? 0.5 : slotIndex / (totalSlots - 1);
      lateral = (t - 0.5) * span + (Math.random() - 0.5) * 1.1;
      depthJitter = (Math.random() - 0.5) * 3.2;
    }

    const dist = Math.max(6.5, baseDist + depthJitter);
    return {
      x: originX + forwardX * dist + rightX * lateral,
      z: originZ + forwardZ * dist + rightZ * lateral,
    };
  }

  public registerTargetSpawn(botId: string, anchorX: number, anchorZ: number): void {
    this.slots.set(botId, {
      botId,
      anchorX,
      anchorZ,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 0.9 + Math.random() * 1.3,
      spawnedAtMs: performance.now(),
      scoredFirstHit: false,
    });
  }

  public getSlot(botId: string): PracticeTargetSlot | undefined {
    return this.slots.get(botId);
  }

  public recordShot(): void {
    if (!this.active) return;
    if (this.config.durationSec > 0 && this.elapsedSec >= this.config.durationSec) return;
    this.shotsFired++;
  }

  public recordHit(botId: string, dmg: number, headshot: boolean, killed: boolean): void {
    if (!this.active) return;
    if (this.config.durationSec > 0 && this.elapsedSec >= this.config.durationSec) return;

    this.shotsHit++;
    this.lastDamage = Math.round(dmg);
    this.lastHitHeadshot = headshot;
    if (headshot) this.headshots++;

    const slot = this.slots.get(botId);
    if (slot && !slot.scoredFirstHit) {
      slot.scoredFirstHit = true;
      const reactionMs = Math.round(performance.now() - slot.spawnedAtMs);
      if (reactionMs >= 40 && reactionMs <= 12000) {
        this.reactionSumMs += reactionMs;
        this.reactionCount++;
        if (this.fastestReactionMs === null || reactionMs < this.fastestReactionMs) {
          this.fastestReactionMs = reactionMs;
        }
      }
    }

    const diffMult =
      this.config.difficulty === 'radiant'
        ? 1.5
        : this.config.difficulty === 'hard'
        ? 1.25
        : this.config.difficulty === 'easy'
        ? 0.8
        : 1.0;

    let deltaScore = headshot ? 25 : 10;
    if (killed) {
      this.kills++;
      deltaScore += headshot ? 125 : 75;
    }
    this.score += Math.round(deltaScore * diffMult);
  }

  public tick(dt: number): boolean {
    if (!this.active) return false;
    if (this.timerCompleted) return false;
    this.elapsedSec += dt;
    if (this.config.durationSec > 0 && this.elapsedSec >= this.config.durationSec) {
      this.elapsedSec = this.config.durationSec;
      this.timerCompleted = true;
      return true; // timer just completed
    }
    return false;
  }

  public isTimerCompleted(): boolean {
    return this.config.durationSec > 0 && this.elapsedSec >= this.config.durationSec;
  }

  public getStats(): PracticeStats {
    const accuracyPct =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0;
    const headshotPct =
      this.shotsHit > 0 ? Math.min(100, Math.round((this.headshots / this.shotsHit) * 100)) : 0;
    const avgReactionMs =
      this.reactionCount > 0 ? Math.round(this.reactionSumMs / this.reactionCount) : null;
    const remainingSec =
      this.config.durationSec > 0
        ? Math.max(0, Math.ceil(this.config.durationSec - this.elapsedSec))
        : null;

    return {
      active: this.active,
      subMode: this.config.subMode,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      kills: this.kills,
      accuracyPct,
      headshotPct,
      avgReactionMs,
      fastestReactionMs: this.fastestReactionMs,
      elapsedSec: Math.round(this.elapsedSec * 10) / 10,
      remainingSec,
      score: this.score,
      lastDamage: this.lastDamage,
      lastHitHeadshot: this.lastHitHeadshot,
      weaponUsed: this.weaponUsed,
      timerCompleted: this.timerCompleted,
    };
  }
}
