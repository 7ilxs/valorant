import type { AgentId, RoundPhase, SiteId, Team, WeaponId } from './types';

export interface ReplayActorFrame {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  shield: number;
  alive: boolean;
  crouching: boolean;
  weaponId: WeaponId;
}

export interface ReplayFrame {
  t: number; // Seconds since round recording started
  phase: RoundPhase | 'lobby';
  phaseTimer: number;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikeX: number;
  spikeY: number;
  spikeZ: number;
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  actors: ReplayActorFrame[];
}

export interface ReplayActorMeta {
  id: string;
  name: string;
  team: Team;
  agentId: AgentId;
  isBot: boolean;
}

export interface ReplayEventMarker {
  id: string;
  t: number;
  kind: 'kill' | 'plant' | 'defuse' | 'roundEnd';
  label: string;
  team: Team;
}

export interface RecordedRoundReplay {
  roundNumber: number;
  durationSec: number;
  actorMeta: ReplayActorMeta[];
  frames: ReplayFrame[];
  events: ReplayEventMarker[];
}

const SAMPLE_INTERVAL_SEC = 0.1; // 10 Hz snapshots (~1.5 MB max per round)
const MAX_FRAMES_PER_ROUND = 1600; // Up to 160 seconds per round

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class RoundReplayRecorder {
  private currentRoundNumber = 1;
  private elapsedSec = 0;
  private sampleAccum = 0;
  private activeFrames: ReplayFrame[] = [];
  private activeEvents: ReplayEventMarker[] = [];
  private activeActorMeta: ReplayActorMeta[] = [];
  private completedRounds: RecordedRoundReplay[] = [];

  public resetMatch() {
    this.completedRounds = [];
    this.activeFrames = [];
    this.activeEvents = [];
    this.activeActorMeta = [];
    this.elapsedSec = 0;
    this.sampleAccum = 0;
    this.currentRoundNumber = 1;
  }

  public startRound(roundNumber: number, actorMeta: ReplayActorMeta[]) {
    this.finalizeCurrentRoundIfValid();
    this.currentRoundNumber = roundNumber;
    this.elapsedSec = 0;
    this.sampleAccum = SAMPLE_INTERVAL_SEC; // Capture immediate initial frame
    this.activeFrames = [];
    this.activeEvents = [];
    this.activeActorMeta = actorMeta.map((m) => ({ ...m }));
  }

  public recordEvent(kind: ReplayEventMarker['kind'], label: string, team: Team) {
    if (this.activeFrames.length === 0 && this.elapsedSec <= 0) return;
    this.activeEvents.push({
      id: `${this.currentRoundNumber}-${kind}-${this.activeEvents.length}-${Math.round(this.elapsedSec * 10)}`,
      t: Number(this.elapsedSec.toFixed(2)),
      kind,
      label,
      team,
    });
  }

  public sampleTick(
    dt: number,
    capture: () => Omit<ReplayFrame, 't'>
  ) {
    this.elapsedSec += dt;
    this.sampleAccum += dt;
    if (this.sampleAccum < SAMPLE_INTERVAL_SEC) return;
    this.sampleAccum -= SAMPLE_INTERVAL_SEC;
    if (this.activeFrames.length >= MAX_FRAMES_PER_ROUND) return;

    const frame = capture();
    this.activeFrames.push({
      t: Number(this.elapsedSec.toFixed(2)),
      ...frame,
    });
  }

  public finalizeCurrentRoundIfValid() {
    if (this.activeFrames.length < 4) return;
    const existingIdx = this.completedRounds.findIndex(
      (r) => r.roundNumber === this.currentRoundNumber
    );
    const snapshot: RecordedRoundReplay = {
      roundNumber: this.currentRoundNumber,
      durationSec: this.activeFrames[this.activeFrames.length - 1].t,
      actorMeta: this.activeActorMeta,
      frames: this.activeFrames,
      events: this.activeEvents,
    };
    if (existingIdx >= 0) {
      this.completedRounds[existingIdx] = snapshot;
    } else {
      this.completedRounds.push(snapshot);
      // Retain up to 5 most recent rounds to keep memory strictly bounded
      if (this.completedRounds.length > 5) {
        this.completedRounds.shift();
      }
    }
  }

  public getLatestPlayableRound(): RecordedRoundReplay | null {
    if (this.activeFrames.length >= 6) {
      return {
        roundNumber: this.currentRoundNumber,
        durationSec: this.activeFrames[this.activeFrames.length - 1].t,
        actorMeta: this.activeActorMeta,
        frames: this.activeFrames,
        events: this.activeEvents,
      };
    }
    if (this.completedRounds.length > 0) {
      return this.completedRounds[this.completedRounds.length - 1];
    }
    return null;
  }

  public getRecordedRoundNumbers(): number[] {
    const nums = this.completedRounds.map((r) => r.roundNumber);
    if (this.activeFrames.length >= 6 && !nums.includes(this.currentRoundNumber)) {
      nums.push(this.currentRoundNumber);
    }
    return nums;
  }

  public getRoundByNumber(roundNumber: number): RecordedRoundReplay | null {
    if (roundNumber === this.currentRoundNumber && this.activeFrames.length >= 6) {
      return {
        roundNumber: this.currentRoundNumber,
        durationSec: this.activeFrames[this.activeFrames.length - 1].t,
        actorMeta: this.activeActorMeta,
        frames: this.activeFrames,
        events: this.activeEvents,
      };
    }
    return this.completedRounds.find((r) => r.roundNumber === roundNumber) ?? null;
  }

  public static sampleInterpolatedFrame(
    round: RecordedRoundReplay,
    timeSec: number
  ): ReplayFrame | null {
    const frames = round.frames;
    if (frames.length === 0) return null;
    if (timeSec <= frames[0].t || frames.length === 1) return frames[0];
    const last = frames[frames.length - 1];
    if (timeSec >= last.t) return last;

    // Binary search for bracketing frames
    let lo = 0;
    let hi = frames.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= timeSec) lo = mid;
      else hi = mid;
    }

    const a = frames[lo];
    const b = frames[hi];
    const span = Math.max(0.0001, b.t - a.t);
    const alpha = Math.max(0, Math.min(1, (timeSec - a.t) / span));

    const bMap = new Map<string, ReplayActorFrame>();
    for (let i = 0; i < b.actors.length; i++) {
      bMap.set(b.actors[i].id, b.actors[i]);
    }

    const actors: ReplayActorFrame[] = a.actors.map((fa) => {
      const fb = bMap.get(fa.id);
      if (!fb) return fa;
      const teleportDist = Math.hypot(fb.x - fa.x, fb.z - fa.z);
      if (teleportDist > 8) {
        return alpha < 0.5 ? fa : fb;
      }
      return {
        id: fa.id,
        x: fa.x + (fb.x - fa.x) * alpha,
        y: fa.y + (fb.y - fa.y) * alpha,
        z: fa.z + (fb.z - fa.z) * alpha,
        yaw: lerpAngle(fa.yaw, fb.yaw, alpha),
        pitch: fa.pitch + (fb.pitch - fa.pitch) * alpha,
        hp: Math.round(fa.hp + (fb.hp - fa.hp) * alpha),
        shield: Math.round(fa.shield + (fb.shield - fa.shield) * alpha),
        alive: alpha < 0.5 ? fa.alive : fb.alive,
        crouching: alpha < 0.5 ? fa.crouching : fb.crouching,
        weaponId: alpha < 0.5 ? fa.weaponId : fb.weaponId,
      };
    });

    return {
      t: timeSec,
      phase: alpha < 0.5 ? a.phase : b.phase,
      phaseTimer: a.phaseTimer + (b.phaseTimer - a.phaseTimer) * alpha,
      spikeState: alpha < 0.5 ? a.spikeState : b.spikeState,
      spikeX: a.spikeX + (b.spikeX - a.spikeX) * alpha,
      spikeY: a.spikeY + (b.spikeY - a.spikeY) * alpha,
      spikeZ: a.spikeZ + (b.spikeZ - a.spikeZ) * alpha,
      spikeSite: alpha < 0.5 ? a.spikeSite : b.spikeSite,
      spikeFuseRemaining:
        a.spikeFuseRemaining + (b.spikeFuseRemaining - a.spikeFuseRemaining) * alpha,
      actors,
    };
  }
}
