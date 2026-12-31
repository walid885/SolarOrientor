import { panelNormal } from './solarPosition';
import type { SkyModel, SkyStep } from './sky';
import type { Orientation, SystemSpec } from './types';

/** Plane-of-array irradiance components for one instant, W/m². */
export interface Poa {
  beam: number;
  skyDiffuse: number;
  ground: number;
  total: number;
  /** Irradiance that actually reaches the cells after reflection (IAM) losses. */
  effective: number;
  cosIncidence: number;
}

/** ASHRAE incidence-angle modifier for a glass-covered module (b0 = 0.05). */
function iam(cosT: number): number {
  if (cosT <= 0.05) return 0;
  return Math.max(0, 1 - 0.05 * (1 / cosT - 1));
}

/**
 * Transpose horizontal irradiance to a plane with unit normal (nx, ny, nz)
 * using the Hay–Davies sky model (isotropic + circumsolar) plus ground reflection.
 */
export function planeIrradiance(s: SkyStep, nx: number, ny: number, nz: number, albedo: number): Poa {
  const cosT = s.sx * nx + s.sy * ny + s.sz * nz;
  const cosTp = cosT > 0 ? cosT : 0;
  const vis = s.visible ? 1 : 0;
  const beam = s.dni * cosTp * vis;
  const rb = cosTp / Math.max(s.sz, 0.087); // cap at ~85° zenith
  const circum = s.dhi * s.ai * rb * vis;
  const iso = (s.dhi * (1 - s.ai) * (1 + nz)) / 2;
  const ground = (s.ghi * albedo * (1 - nz)) / 2;
  const skyDiffuse = circum + iso;
  const total = beam + skyDiffuse + ground;
  // Beam and circumsolar arrive from the sun's direction; diffuse/ground use a ~60° effective angle.
  const effective = (beam + circum) * iam(cosTp) + (iso + ground) * 0.95;
  return { beam, skyDiffuse, ground, total, effective, cosIncidence: cosT };
}

/** DC→AC output per kWp (kW/kWp) for a given effective irradiance and air temperature. */
export function powerPerKwp(effective: number, tAir: number, sys: SystemSpec): number {
  if (effective <= 0) return 0;
  const tCell = tAir + ((sys.noct - 20) / 800) * effective;
  const p = (effective / 1000) * (1 + sys.tempCoeff * (tCell - 25)) * (1 - sys.losses);
  return p > 0 ? p : 0;
}

export interface EnergyResult {
  /** Annual AC energy, kWh. */
  annual: number;
  /** AC energy per month, kWh. */
  monthly: number[];
  /** Annual plane-of-array irradiation, kWh/m². */
  poaAnnual: number;
  /** Specific yield, kWh/kWp/year. */
  specificYield: number;
  /** Fraction of annual beam irradiation lost to the skyline (0–1). */
  shadingLoss: number;
}

type NormalFn = (s: SkyStep) => [number, number, number];

function integrate(sky: SkyModel, sys: SystemSpec, normalOf: NormalFn): EnergyResult {
  const monthly = Array(12).fill(0);
  let poaAnnual = 0;
  let beamSeen = 0;
  let beamPossible = 0;
  for (const s of sky.steps) {
    const [nx, ny, nz] = normalOf(s);
    const poa = planeIrradiance(s, nx, ny, nz, sys.albedo);
    monthly[s.month] += powerPerKwp(poa.effective, s.tAir, sys) * sys.kwp * s.weightH;
    poaAnnual += (poa.total * s.weightH) / 1000;
    const cosT = s.sx * nx + s.sy * ny + s.sz * nz;
    if (cosT > 0) {
      beamPossible += s.dni * cosT * s.weightH;
      if (s.visible) beamSeen += s.dni * cosT * s.weightH;
    }
  }
  const annual = monthly.reduce((a, b) => a + b, 0);
  return {
    annual,
    monthly,
    poaAnnual,
    specificYield: sys.kwp > 0 ? annual / sys.kwp : 0,
    shadingLoss: beamPossible > 0 ? 1 - beamSeen / beamPossible : 0,
  };
}

/** Energy of a fixed panel. */
export function evaluateFixed(sky: SkyModel, o: Orientation, sys: SystemSpec): EnergyResult {
  const n = panelNormal(o.tilt, o.azimuth);
  return integrate(sky, sys, () => n);
}

/**
 * Fast objective for the optimiser: weighted energy per kWp of a fixed plane,
 * only over the months selected in `monthMask`.
 */
export function fixedScore(sky: SkyModel, o: Orientation, sys: SystemSpec, monthMask: boolean[]): number {
  const [nx, ny, nz] = panelNormal(o.tilt, o.azimuth);
  let e = 0;
  for (const s of sky.steps) {
    if (!monthMask[s.month]) continue;
    const poa = planeIrradiance(s, nx, ny, nz, sys.albedo);
    e += powerPerKwp(poa.effective, s.tAir, sys) * s.weightH;
  }
  return e;
}

/**
 * Horizontal single-axis tracker with its axis North–South (panels follow the sun East→West),
 * limited to ±maxAngle degrees of rotation. No backtracking.
 */
export function evaluateSingleAxis(sky: SkyModel, sys: SystemSpec, maxAngle = 60): EnergyResult {
  const lim = (maxAngle * Math.PI) / 180;
  return integrate(sky, sys, (s) => {
    let r = Math.atan2(s.sx, s.sz);
    r = Math.max(-lim, Math.min(lim, r));
    return [Math.sin(r), 0, Math.cos(r)];
  });
}

/** Ideal dual-axis tracker: the panel always faces the sun. */
export function evaluateDualAxis(sky: SkyModel, sys: SystemSpec): EnergyResult {
  return integrate(sky, sys, (s) => [s.sx, s.sy, s.sz]);
}

export interface DailyPoint {
  solarHour: number;
  /** AC power, kW. */
  power: number;
  /** Plane-of-array irradiance, W/m². */
  poa: number;
  elevation: number;
  azimuth: number;
  visible: boolean;
}

/** Power curve on the representative day of a month (local mean solar time). */
export function dailyCurve(sky: SkyModel, month: number, o: Orientation, sys: SystemSpec): DailyPoint[] {
  const [nx, ny, nz] = panelNormal(o.tilt, o.azimuth);
  return sky.steps
    .filter((s) => s.month === month)
    .map((s) => {
      const poa = planeIrradiance(s, nx, ny, nz, sys.albedo);
      return {
        solarHour: s.solarHour,
        power: powerPerKwp(poa.effective, s.tAir, sys) * sys.kwp,
        poa: poa.total,
        elevation: s.elevation,
        azimuth: s.azimuth,
        visible: s.visible,
      };
    });
}
