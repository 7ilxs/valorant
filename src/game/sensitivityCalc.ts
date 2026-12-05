/**
 * Exact VALORANT sensitivity & scope telemetry helper.
 * VALORANT yaw formula: rotationDeg = mouseCounts * inGameSens * 0.07
 */
export const VALORANT_YAW_DEG_PER_COUNT = 0.07;

export interface SensitivityTelemetryInput {
  sensitivity: number;
  dpi?: number;
  adsMultiplier?: number;
  scopeMultiplier?: number;
}

export interface SensitivityTelemetryResult {
  sensitivity: number;
  dpi: number;
  eDpi: number;
  degPerCount: number;
  countsPer360: number;
  countsPer180: number;
  cmPer360: number;
  cmPer180: number;
  effectiveAdsSens: number;
  adsCountsPer360: number;
  adsCmPer360: number;
  effectiveScopeSens: number;
  scope25xCountsPer360: number;
  scope25xCmPer360: number;
  scope50xCountsPer360: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function round(v: number, digits = 2): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}

export function computeSensitivityTelemetry(
  input: SensitivityTelemetryInput
): SensitivityTelemetryResult {
  const sens = clamp(
    Number.isFinite(input.sensitivity) && input.sensitivity > 0 ? input.sensitivity : 0.3,
    0.01,
    10.0
  );
  const dpi = clamp(
    Number.isFinite(input.dpi) && (input.dpi ?? 0) > 0 ? Math.round(input.dpi as number) : 800,
    100,
    6400
  );
  const adsMult = clamp(
    Number.isFinite(input.adsMultiplier) ? (input.adsMultiplier as number) : 1.0,
    0.1,
    3.0
  );
  const scopeMult = clamp(
    Number.isFinite(input.scopeMultiplier) ? (input.scopeMultiplier as number) : 1.0,
    0.1,
    3.0
  );

  const degPerCount = sens * VALORANT_YAW_DEG_PER_COUNT;
  const countsPer360 = 360 / degPerCount;
  const countsPer180 = countsPer360 / 2;
  const cmPer360 = (countsPer360 / dpi) * 2.54;
  const cmPer180 = cmPer360 / 2;

  const effectiveAdsSens = sens * adsMult;
  const adsDegPerCount = sens * VALORANT_YAW_DEG_PER_COUNT * (adsMult / 1.25);
  const adsCountsPer360 = 360 / Math.max(0.0001, adsDegPerCount);
  const adsCmPer360 = (adsCountsPer360 / dpi) * 2.54;

  const effectiveScopeSens = sens * scopeMult;
  const scope25DegPerCount = sens * VALORANT_YAW_DEG_PER_COUNT * (scopeMult / 2.5);
  const scope25xCountsPer360 = 360 / Math.max(0.0001, scope25DegPerCount);
  const scope25xCmPer360 = (scope25xCountsPer360 / dpi) * 2.54;

  const scope50DegPerCount = sens * VALORANT_YAW_DEG_PER_COUNT * (scopeMult / 5.0);
  const scope50xCountsPer360 = 360 / Math.max(0.0001, scope50DegPerCount);

  return {
    sensitivity: round(sens, 3),
    dpi,
    eDpi: Math.round(sens * dpi),
    degPerCount: round(degPerCount, 4),
    countsPer360: Math.round(countsPer360),
    countsPer180: Math.round(countsPer180),
    cmPer360: round(cmPer360, 1),
    cmPer180: round(cmPer180, 1),
    effectiveAdsSens: round(effectiveAdsSens, 3),
    adsCountsPer360: Math.round(adsCountsPer360),
    adsCmPer360: round(adsCmPer360, 1),
    effectiveScopeSens: round(effectiveScopeSens, 3),
    scope25xCountsPer360: Math.round(scope25xCountsPer360),
    scope25xCmPer360: round(scope25xCmPer360, 1),
    scope50xCountsPer360: Math.round(scope50xCountsPer360),
  };
}
