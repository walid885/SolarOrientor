import type { SkyModel } from './sky';
import { fixedScore } from './simulate';
import type { Constraints, Objective, Orientation, SystemSpec } from './types';

/** Which months count for an objective, accounting for the hemisphere. */
export function objectiveMonths(objective: Objective, latitude: number): boolean[] {
  if (objective === 'annual') return Array(12).fill(true);
  // Northern-hemisphere winter half-year: Oct–Mar.
  const nhWinter = [true, true, true, false, false, false, false, false, false, true, true, true];
  const wantWinter = (objective === 'winter') === latitude >= 0;
  return nhWinter.map((w) => (wantWinter ? w : !w));
}

const norm = (a: number) => ((a % 360) + 360) % 360;

/** True when azimuth lies in the allowed sector (handles sectors wrapping through North). */
export function azimuthAllowed(az: number, c: Pick<Constraints, 'azMin' | 'azMax'>): boolean {
  if (c.azMax - c.azMin >= 360) return true;
  const a = norm(az);
  const lo = norm(c.azMin);
  const hi = norm(c.azMax);
  return lo <= hi ? a >= lo && a <= hi : a >= lo || a <= hi;
}

function azimuthCandidates(c: Constraints, step: number): number[] {
  const out: number[] = [];
  const full = c.azMax - c.azMin >= 360;
  const span = full ? 360 : (norm(c.azMax) - norm(c.azMin) + 360) % 360 || 0;
  const n = full ? Math.round(360 / step) : Math.floor(span / step);
  for (let i = 0; i <= n; i++) {
    if (full && i === n) break;
    out.push(norm(c.azMin + i * step));
  }
  if (!full && !out.includes(norm(c.azMax))) out.push(norm(c.azMax));
  return out;
}

function tiltCandidates(c: Constraints, step: number): number[] {
  const out: number[] = [];
  for (let t = c.tiltMin; t < c.tiltMax; t += step) out.push(t);
  out.push(c.tiltMax);
  return out;
}

export interface OptimumResult extends Orientation {
  /** Objective value, kWh per kWp over the objective months. */
  score: number;
}

/**
 * Find the fixed orientation that maximises energy for the objective within the constraints:
 * a coarse 5° grid search followed by a 1° refinement around the best cell.
 */
export function optimize(sky: SkyModel, sys: SystemSpec, c: Constraints): OptimumResult {
  const mask = objectiveMonths(c.objective, sky.location.latitude);
  let best: OptimumResult = { tilt: c.tiltMin, azimuth: norm(c.azMin), score: -Infinity };
  const consider = (tilt: number, azimuth: number) => {
    if (tilt < c.tiltMin || tilt > c.tiltMax || !azimuthAllowed(azimuth, c)) return;
    const score = fixedScore(sky, { tilt, azimuth }, sys, mask);
    // Prefer the equator-facing azimuth on ties (e.g. a flat panel).
    if (score > best.score + 1e-9) best = { tilt, azimuth: norm(azimuth), score };
  };
  for (const t of tiltCandidates(c, 5)) for (const a of azimuthCandidates(c, 5)) consider(t, a);
  const { tilt: t0, azimuth: a0 } = best;
  for (let dt = -5; dt <= 5; dt++) for (let da = -5; da <= 5; da++) consider(t0 + dt, a0 + da);
  if (best.tilt === 0) best = { ...best, azimuth: sky.location.latitude >= 0 ? 180 : 0 };
  return best;
}

export interface Heatmap {
  tilts: number[];
  azimuths: number[];
  /** values[i][j] = objective score for tilts[i], azimuths[j], kWh/kWp. */
  values: number[][];
  max: number;
}

/** Objective score over a tilt × azimuth grid, for the "what if I point it there" map. */
export function heatmap(
  sky: SkyModel,
  sys: SystemSpec,
  objective: Objective,
  tiltStep = 3,
  azStep = 6,
): Heatmap {
  const mask = objectiveMonths(objective, sky.location.latitude);
  const tilts: number[] = [];
  for (let t = 0; t <= 90; t += tiltStep) tilts.push(t);
  const azimuths: number[] = [];
  for (let a = 0; a < 360; a += azStep) azimuths.push(a);
  let max = 0;
  const values = tilts.map((tilt) =>
    azimuths.map((azimuth) => {
      const v = fixedScore(sky, { tilt, azimuth }, sys, mask);
      if (v > max) max = v;
      return v;
    }),
  );
  return { tilts, azimuths, values, max };
}

/** Compass label for an azimuth, e.g. 180 → "S", 157 → "SSE". */
export function compassLabel(az: number): string {
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return names[Math.round(norm(az) / 22.5) % 16];
}
