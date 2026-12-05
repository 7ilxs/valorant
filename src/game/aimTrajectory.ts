import type {
  AimTrajectorySample,
  AimTrajectorySegment,
  AimTrajectorySummary,
  FlickClassification,
} from './types';

export const MAX_TRAJECTORY_SEGMENTS = 12;
export const MAX_SAMPLES_PER_SEGMENT = 90;
const MIN_SAMPLE_INTERVAL_MS = 16;

function normalizeAngleDeltaDeg(deltaRad: number): number {
  let d = deltaRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return (d * 180) / Math.PI;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export interface FlickAnalysisResult {
  classification: FlickClassification;
  targetDistanceDeg: number;
  pathLengthDeg: number;
  efficiencyPct: number;
  overshootDeg: number;
  undershootDeg: number;
  peakOvershootPoint: { dxDeg: number; dyDeg: number } | null;
  shortStopPoint: { dxDeg: number; dyDeg: number } | null;
}

export function analyzeFlickTrajectory(
  samples: AimTrajectorySample[],
  targetDxDeg: number,
  targetDyDeg: number
): FlickAnalysisResult {
  const targetDistanceDeg = Math.hypot(targetDxDeg, targetDyDeg);
  if (samples.length < 2 || targetDistanceDeg < 0.75) {
    return {
      classification: 'optimal',
      targetDistanceDeg: round2(targetDistanceDeg),
      pathLengthDeg: round2(targetDistanceDeg),
      efficiencyPct: 100,
      overshootDeg: 0,
      undershootDeg: 0,
      peakOvershootPoint: null,
      shortStopPoint: null,
    };
  }

  const ux = targetDxDeg / targetDistanceDeg;
  const uy = targetDyDeg / targetDistanceDeg;

  let pathLength = 0;
  let maxProj = 0;
  let peakOvershootPoint: { dxDeg: number; dyDeg: number } | null = null;
  let maxSpeed = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      pathLength += Math.hypot(s.dxDeg - prev.dxDeg, s.dyDeg - prev.dyDeg);
    }
    if (s.speedDegPerSec > maxSpeed) {
      maxSpeed = s.speedDegPerSec;
    }
    const proj = s.dxDeg * ux + s.dyDeg * uy;
    if (proj > maxProj) {
      maxProj = proj;
      peakOvershootPoint = { dxDeg: s.dxDeg, dyDeg: s.dyDeg };
    }
  }

  const overshootThreshold = Math.max(0.65, targetDistanceDeg * 0.085);
  const overshootDeg = Math.max(0, maxProj - targetDistanceDeg);
  const isOverflick = overshootDeg > overshootThreshold;

  const shortThreshold = Math.max(0.55, targetDistanceDeg * 0.085);
  let shortStopPoint: { dxDeg: number; dyDeg: number } | null = null;
  let undershootDeg = 0;

  if (!isOverflick && targetDistanceDeg >= 2.2) {
    let sawFastPhase = false;
    for (let i = 1; i < samples.length - 1; i++) {
      const s = samples[i];
      const proj = s.dxDeg * ux + s.dyDeg * uy;
      const remaining = targetDistanceDeg - proj;

      if (s.isShot && !s.isHit && proj > targetDistanceDeg * 0.2 && remaining > shortThreshold) {
        undershootDeg = Math.max(undershootDeg, remaining);
        shortStopPoint = { dxDeg: s.dxDeg, dyDeg: s.dyDeg };
        break;
      }

      if (s.speedDegPerSec >= Math.max(18, maxSpeed * 0.55)) {
        sawFastPhase = true;
      } else if (
        sawFastPhase &&
        proj >= targetDistanceDeg * 0.35 &&
        remaining > shortThreshold &&
        s.speedDegPerSec <= Math.max(8, maxSpeed * 0.22)
      ) {
        const later = samples[samples.length - 1];
        const laterProj = later.dxDeg * ux + later.dyDeg * uy;
        if (laterProj - proj >= shortThreshold * 0.5) {
          undershootDeg = remaining;
          shortStopPoint = { dxDeg: s.dxDeg, dyDeg: s.dyDeg };
          break;
        }
      }
    }
  }

  const classification: FlickClassification = isOverflick
    ? 'overflick'
    : shortStopPoint !== null
      ? 'shortflick'
      : 'optimal';

  const efficiencyPct =
    pathLength > 0.01
      ? Math.min(100, Math.max(10, Math.round((targetDistanceDeg / pathLength) * 100)))
      : 100;

  return {
    classification,
    targetDistanceDeg: round2(targetDistanceDeg),
    pathLengthDeg: round2(pathLength),
    efficiencyPct,
    overshootDeg: round2(isOverflick ? overshootDeg : 0),
    undershootDeg: round2(classification === 'shortflick' ? undershootDeg : 0),
    peakOvershootPoint: isOverflick ? peakOvershootPoint : null,
    shortStopPoint: classification === 'shortflick' ? shortStopPoint : null,
  };
}

export class AimTrajectoryRecorder {
  private segments: AimTrajectorySegment[] = [];
  private activeSamples: AimTrajectorySample[] = [];
  private anchorYawRad = 0;
  private anchorPitchRad = 0;
  private segmentStartMs = 0;
  private lastSampleMs = 0;
  private lastDxDeg = 0;
  private lastDyDeg = 0;
  private initialized = false;
  private nextSegmentId = 1;
  private cachedSummary: AimTrajectorySummary | null = null;

  public reset(currentYawRad = 0, currentPitchRad = 0, nowMs = performance.now()): void {
    this.segments = [];
    this.nextSegmentId = 1;
    this.cachedSummary = null;
    this.startSegment(currentYawRad, currentPitchRad, nowMs);
  }

  public startSegment(yawRad: number, pitchRad: number, nowMs = performance.now()): void {
    this.anchorYawRad = yawRad;
    this.anchorPitchRad = pitchRad;
    this.segmentStartMs = nowMs;
    this.lastSampleMs = nowMs;
    this.lastDxDeg = 0;
    this.lastDyDeg = 0;
    this.initialized = true;
    this.activeSamples = [
      {
        tMs: 0,
        dxDeg: 0,
        dyDeg: 0,
        speedDegPerSec: 0,
      },
    ];
  }

  public recordPose(
    yawRad: number,
    pitchRad: number,
    nowMs = performance.now(),
    flags?: { isShot?: boolean; isHit?: boolean; force?: boolean }
  ): void {
    if (!this.initialized) {
      this.startSegment(yawRad, pitchRad, nowMs);
      return;
    }

    const dtMs = nowMs - this.lastSampleMs;
    const isEvent = Boolean(flags?.isShot || flags?.isHit || flags?.force);
    if (!isEvent && dtMs < MIN_SAMPLE_INTERVAL_MS) return;

    const dxDeg = round2(-normalizeAngleDeltaDeg(yawRad - this.anchorYawRad));
    const dyDeg = round2(normalizeAngleDeltaDeg(pitchRad - this.anchorPitchRad));

    const distFromPrev = Math.hypot(dxDeg - this.lastDxDeg, dyDeg - this.lastDyDeg);
    if (!isEvent && distFromPrev < 0.08 && dtMs < 120) return;

    const speedDegPerSec = dtMs > 1 ? round2((distFromPrev / dtMs) * 1000) : 0;

    const sample: AimTrajectorySample = {
      tMs: Math.max(0, Math.round(nowMs - this.segmentStartMs)),
      dxDeg,
      dyDeg,
      speedDegPerSec,
      ...(flags?.isShot ? { isShot: true } : {}),
      ...(flags?.isHit ? { isHit: true } : {}),
    };

    if (this.activeSamples.length >= MAX_SAMPLES_PER_SEGMENT) {
      this.activeSamples.splice(1, 1);
    }
    this.activeSamples.push(sample);
    this.lastSampleMs = nowMs;
    this.lastDxDeg = dxDeg;
    this.lastDyDeg = dyDeg;
  }

  public recordShot(yawRad: number, pitchRad: number, isHit: boolean, nowMs = performance.now()): void {
    this.recordPose(yawRad, pitchRad, nowMs, { isShot: true, isHit, force: true });
  }

  public completeKill(
    yawRad: number,
    pitchRad: number,
    headshot: boolean,
    nowMs = performance.now(),
    targetYawRad?: number,
    targetPitchRad?: number
  ): AimTrajectorySegment {
    if (!this.initialized) {
      this.startSegment(yawRad, pitchRad, nowMs);
    }
    this.recordPose(yawRad, pitchRad, nowMs, { isShot: true, isHit: true, force: true });

    const finalTargetDx =
      targetYawRad !== undefined
        ? round2(-normalizeAngleDeltaDeg(targetYawRad - this.anchorYawRad))
        : this.lastDxDeg;
    const finalTargetDy =
      targetPitchRad !== undefined
        ? round2(normalizeAngleDeltaDeg(targetPitchRad - this.anchorPitchRad))
        : this.lastDyDeg;

    const analysis = analyzeFlickTrajectory(this.activeSamples, finalTargetDx, finalTargetDy);
    const durationMs = Math.max(1, Math.round(nowMs - this.segmentStartMs));

    const segment: AimTrajectorySegment = {
      id: this.nextSegmentId++,
      headshot,
      durationMs,
      targetDxDeg: finalTargetDx,
      targetDyDeg: finalTargetDy,
      classification: analysis.classification,
      targetDistanceDeg: analysis.targetDistanceDeg,
      pathLengthDeg: analysis.pathLengthDeg,
      efficiencyPct: analysis.efficiencyPct,
      overshootDeg: analysis.overshootDeg,
      undershootDeg: analysis.undershootDeg,
      peakOvershootPoint: analysis.peakOvershootPoint,
      shortStopPoint: analysis.shortStopPoint,
      samples: this.activeSamples.slice(),
    };

    this.segments.push(segment);
    if (this.segments.length > MAX_TRAJECTORY_SEGMENTS) {
      this.segments.shift();
    }
    this.cachedSummary = null;

    this.startSegment(yawRad, pitchRad, nowMs);
    return segment;
  }

  public getSummary(): AimTrajectorySummary {
    if (this.cachedSummary) return this.cachedSummary;

    let optimalCount = 0;
    let overflickCount = 0;
    let shortflickCount = 0;
    let efficiencySum = 0;
    let durationSum = 0;

    for (const seg of this.segments) {
      if (seg.classification === 'overflick') overflickCount++;
      else if (seg.classification === 'shortflick') shortflickCount++;
      else optimalCount++;
      efficiencySum += seg.efficiencyPct;
      durationSum += seg.durationMs;
    }

    const total = this.segments.length;
    this.cachedSummary = {
      segments: this.segments.slice(),
      optimalCount,
      overflickCount,
      shortflickCount,
      avgEfficiencyPct: total > 0 ? Math.round(efficiencySum / total) : 0,
      avgAcquisitionMs: total > 0 ? Math.round(durationSum / total) : 0,
    };
    return this.cachedSummary;
  }
}
