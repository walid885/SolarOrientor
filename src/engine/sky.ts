import { horizonElevation } from './horizon';
import { DEG, sunPosition, sunVector } from './solarPosition';
import type { ClimateProfile, HorizonPoint, Location } from './types';
import { DAYS_IN_MONTH, REPRESENTATIVE_DAY } from './types';

/** Solar constant, W/m². */
export const SOLAR_CONSTANT = 1361;

/**
 * One simulated instant with the sun above the horizon. Everything here is
 * independent of panel orientation, so it is computed once per site and reused
 * for every orientation the optimiser or the user tries.
 */
export interface SkyStep {
  month: number; // 0–11
  solarHour: number; // local mean solar time, hours
  weightH: number; // hours this step represents over the whole typical year
  sx: number; // sun unit vector, East-North-Up
  sy: number;
  sz: number;
  azimuth: number;
  elevation: number;
  ghi: number; // W/m² global horizontal
  dni: number; // W/m² direct normal
  dhi: number; // W/m² diffuse horizontal
  /** Hay–Davies anisotropy index (share of diffuse that is circumsolar). */
  ai: number;
  tAir: number; // °C
  /** False when the sun is behind the site's skyline (beam + circumsolar blocked). */
  visible: boolean;
}

export interface SkyModel {
  location: Location;
  steps: SkyStep[];
  /** Mean daily GHI used per month, kWh/m²/day (after reconciling the climate data). */
  monthlyGhi: number[];
  stepMinutes: number;
}

export interface SkyOptions {
  stepMinutes?: number;
  /** Diurnal air-temperature half-amplitude, °C. */
  tempSwing?: number;
}

/**
 * Erbs et al. (1982) monthly-average daily diffuse fraction Hd/H from the monthly clearness
 * index Kt and the sunset hour angle (radians). Valid for 0.3 ≤ Kt ≤ 0.8; clamped outside.
 */
export function monthlyDiffuseFraction(kt: number, sunsetHourAngle: number): number {
  const k = Math.min(0.8, Math.max(0.3, kt));
  const f =
    sunsetHourAngle <= 81.4 * DEG
      ? 1.391 - 3.56 * k + 4.189 * k ** 2 - 2.137 * k ** 3
      : 1.311 - 3.022 * k + 3.427 * k ** 2 - 1.821 * k ** 3;
  return Math.min(1, Math.max(0.1, f));
}

/**
 * Collares-Pereira & Rabl (global, rt) and Liu & Jordan (diffuse, rd) ratios of hourly to daily
 * irradiation at hour angle w, for a day with sunset hour angle ws (both radians).
 */
export function hourlyRatios(w: number, ws: number): { rt: number; rd: number } {
  const c = Math.cos(w) - Math.cos(ws);
  if (c <= 0) return { rt: 0, rd: 0 };
  const denom = Math.sin(ws) - ws * Math.cos(ws);
  const a = 0.409 + 0.5016 * Math.sin(ws - Math.PI / 3);
  const b = 0.6609 - 0.4767 * Math.sin(ws - Math.PI / 3);
  const rd = ((Math.PI / 24) * c) / denom;
  return { rt: (a + b * Math.cos(w)) * rd, rd };
}

export function buildSky(
  location: Location,
  climate: ClimateProfile,
  horizon: HorizonPoint[] = [],
  opts: SkyOptions = {},
): SkyModel {
  const stepMinutes = opts.stepMinutes ?? 5;
  const tempSwing = opts.tempSwing ?? 5;
  const dtH = stepMinutes / 60;
  const { latitude: lat, longitude: lon } = location;
  const steps: SkyStep[] = [];
  const monthlyGhi: number[] = [];

  for (let m = 0; m < 12; m++) {
    // Local mean solar midnight of the representative day, as a UTC instant.
    const midnight = Date.UTC(2025, 0, REPRESENTATIVE_DAY[m]) - (lon / 15) * 3600000;
    const nSteps = Math.round(24 / dtH);
    const raw: { t: number; pos: ReturnType<typeof sunPosition>; cosZ: number; g0: number }[] = [];
    let h0 = 0; // extraterrestrial horizontal irradiation, Wh/m²/day
    let decl = 0;
    for (let k = 0; k < nSteps; k++) {
      const solarHour = (k + 0.5) * dtH; // mid-step sampling
      const pos = sunPosition(midnight + solarHour * 3600000, lat, lon);
      decl = pos.declination;
      if (pos.elevation <= 0) continue;
      const cosZ = Math.sin(pos.elevation * DEG);
      const g0 = SOLAR_CONSTANT * pos.distanceFactor * cosZ;
      raw.push({ t: solarHour, pos, cosZ, g0 });
      h0 += g0 * dtH;
    }

    // Target daily irradiation for this month (Wh/m²/day).
    let target: number;
    if (climate.ghi) target = climate.ghi[m] * 1000;
    else if (climate.kt) target = climate.kt[m] * h0;
    else target = 0.5 * h0;
    target = Math.min(target, 0.85 * h0); // cannot physically exceed ~85% of extraterrestrial
    monthlyGhi.push(target / 1000);
    if (raw.length === 0 || target <= 0) continue; // polar night

    // Daily diffuse share from the monthly correlation, then hour-by-hour profiles.
    const cosWs = -Math.tan(lat * DEG) * Math.tan(decl * DEG);
    const ws = cosWs <= -1 ? Math.PI : Math.acos(Math.min(1, cosWs));
    const kt = h0 > 0 ? target / h0 : 0;
    const targetDiffuse = target * monthlyDiffuseFraction(kt, ws);
    const ratios = raw.map((r) => hourlyRatios(r.pos.hourAngle * DEG, ws));
    // Normalise so the sampled day integrates exactly to the monthly values.
    const sumRt = ratios.reduce((a, x) => a + x.rt, 0) * dtH;
    const sumRd = ratios.reduce((a, x) => a + x.rd, 0) * dtH;
    const tMean = climate.tAir[m] ?? 20;
    raw.forEach((r, i) => {
      const { rt, rd } = ratios[i];
      let ghi = sumRt > 0 ? (target * rt) / sumRt : 0;
      let dhi = sumRd > 0 ? (targetDiffuse * rd) / sumRd : 0;
      // Refraction lets the sun be "up" just past the geometric sunset: keep it diffuse-only.
      if (rt === 0) ghi = dhi = 0;
      ghi = Math.min(ghi, 0.9 * r.g0 + dhi);
      dhi = Math.min(dhi, ghi);
      const dniMax = 0.9 * SOLAR_CONSTANT * r.pos.distanceFactor;
      const dni = r.cosZ > 0.0175 ? Math.min(dniMax, (ghi - dhi) / r.cosZ) : 0;
      const [sx, sy, sz] = sunVector(r.pos.elevation, r.pos.azimuth);
      steps.push({
        month: m,
        solarHour: r.t,
        weightH: dtH * DAYS_IN_MONTH[m],
        sx,
        sy,
        sz,
        azimuth: r.pos.azimuth,
        elevation: r.pos.elevation,
        ghi: dhi + dni * r.cosZ,
        dni,
        dhi,
        ai: Math.min(1, dni / (SOLAR_CONSTANT * r.pos.distanceFactor)),
        // Daily cycle: minimum near sunrise, maximum ~15:00 solar time.
        tAir: tMean + tempSwing * Math.cos((2 * Math.PI * (r.t - 15)) / 24),
        visible: r.pos.elevation > horizonElevation(horizon, r.pos.azimuth),
      });
    });
  }
  return { location, steps, monthlyGhi, stepMinutes };
}
