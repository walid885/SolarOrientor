import { describe, expect, it } from 'vitest';
import {
  azimuthAllowed,
  buildSky,
  compassLabel,
  DEFAULT_CONSTRAINTS,
  DEFAULT_SYSTEM,
  evaluateDualAxis,
  evaluateFixed,
  evaluateSingleAxis,
  genericClimate,
  heatmap,
  horizonElevation,
  objectiveMonths,
  optimize,
  parseHorizon,
  parseMonthlyTable,
  parseNasaPower,
  sunPosition,
} from '..';

describe('sunPosition', () => {
  it('matches the NREL SPA reference case within 0.05°', () => {
    // Reda & Andreas (2004): 2003-10-17 12:30:30 MST (UTC-7), Golden CO.
    const t = Date.UTC(2003, 9, 17, 19, 30, 30);
    const p = sunPosition(t, 39.742476, -105.1786);
    expect(p.zenith).toBeCloseTo(50.11162, 1);
    expect(Math.abs(p.zenith - 50.11162)).toBeLessThan(0.05);
    expect(Math.abs(p.azimuth - 194.34024)).toBeLessThan(0.05);
  });

  it('puts the sun near the zenith at the equator on the March equinox at solar noon', () => {
    // Equation of time ≈ -7.5 min on 20 March → solar noon ≈ 12:07:30 UTC at lon 0.
    const p = sunPosition(Date.UTC(2025, 2, 20, 12, 7, 30), 0, 0);
    expect(p.elevation).toBeGreaterThan(89.5);
  });

  it('rises roughly in the east and sets in the west at the equinox', () => {
    const morning = sunPosition(Date.UTC(2025, 2, 20, 6, 30), 30, 0);
    const evening = sunPosition(Date.UTC(2025, 2, 20, 17, 30), 30, 0);
    expect(morning.azimuth).toBeGreaterThan(80);
    expect(morning.azimuth).toBeLessThan(110);
    expect(evening.azimuth).toBeGreaterThan(250);
    expect(evening.azimuth).toBeLessThan(280);
  });
});

describe('optimize', () => {
  const sys = DEFAULT_SYSTEM;

  it('faces South with a mid-latitude tilt in the northern hemisphere', () => {
    const sky = buildSky({ latitude: 45, longitude: 7 }, genericClimate());
    const o = optimize(sky, sys, DEFAULT_CONSTRAINTS);
    expect(Math.abs(o.azimuth - 180)).toBeLessThanOrEqual(3);
    expect(o.tilt).toBeGreaterThan(30);
    expect(o.tilt).toBeLessThan(45);
  });

  it('faces North in the southern hemisphere', () => {
    const sky = buildSky({ latitude: -33.9, longitude: 18.4 }, genericClimate());
    const o = optimize(sky, sys, DEFAULT_CONSTRAINTS);
    expect(Math.min(o.azimuth, 360 - o.azimuth)).toBeLessThanOrEqual(3);
  });

  it('tilts steeper for winter than for summer', () => {
    const sky = buildSky({ latitude: 40, longitude: 0 }, genericClimate());
    const w = optimize(sky, sys, { ...DEFAULT_CONSTRAINTS, objective: 'winter' });
    const s = optimize(sky, sys, { ...DEFAULT_CONSTRAINTS, objective: 'summer' });
    expect(w.tilt).toBeGreaterThan(s.tilt + 20);
  });

  it('turns away from a tall obstacle in the east', () => {
    const loc = { latitude: 40, longitude: 0 };
    const open = optimize(buildSky(loc, genericClimate()), sys, DEFAULT_CONSTRAINTS);
    const blocked = optimize(
      buildSky(loc, genericClimate(), parseHorizon('60:40, 150:40, 160:0, 300:0')),
      sys,
      DEFAULT_CONSTRAINTS,
    );
    expect(blocked.azimuth).toBeGreaterThan(open.azimuth + 5);
  });

  it('respects tilt and azimuth constraints, including sectors wrapping North', () => {
    const sky = buildSky({ latitude: 45, longitude: 7 }, genericClimate());
    const o = optimize(sky, sys, { ...DEFAULT_CONSTRAINTS, tiltMax: 15, azMin: 200, azMax: 260 });
    expect(o.tilt).toBeLessThanOrEqual(15);
    expect(o.azimuth).toBeGreaterThanOrEqual(200);
    expect(o.azimuth).toBeLessThanOrEqual(260);
    expect(azimuthAllowed(10, { azMin: 300, azMax: 40 })).toBe(true);
    expect(azimuthAllowed(180, { azMin: 300, azMax: 40 })).toBe(false);
  });

  it('heatmap maximum agrees with the optimiser', () => {
    const sky = buildSky({ latitude: 36.8, longitude: 10.2 }, genericClimate());
    const o = optimize(sky, sys, DEFAULT_CONSTRAINTS);
    const h = heatmap(sky, sys, 'annual');
    expect(o.score).toBeGreaterThanOrEqual(h.max - 1e-6);
    expect(o.score / h.max).toBeLessThan(1.01);
  });
});

describe('energy', () => {
  it('ranks dual-axis > single-axis > optimal fixed > vertical north wall', () => {
    const sky = buildSky({ latitude: 36.8, longitude: 10.2 }, genericClimate(0.6));
    const sys = DEFAULT_SYSTEM;
    const best = optimize(sky, sys, DEFAULT_CONSTRAINTS);
    const fixed = evaluateFixed(sky, best, sys).annual;
    const single = evaluateSingleAxis(sky, sys).annual;
    const dual = evaluateDualAxis(sky, sys).annual;
    const north = evaluateFixed(sky, { tilt: 90, azimuth: 0 }, sys).annual;
    expect(dual).toBeGreaterThan(single);
    expect(single).toBeGreaterThan(fixed);
    expect(fixed).toBeGreaterThan(north * 2);
  });

  it('reproduces the monthly GHI it was given on a horizontal plane', () => {
    const ghi = [2.5, 3.4, 4.6, 5.6, 6.6, 7.3, 7.4, 6.6, 5.2, 3.9, 2.8, 2.3];
    const climate = { source: 'manual' as const, label: 't', ghi, tAir: Array(12).fill(20) };
    const sky = buildSky({ latitude: 36.8, longitude: 10.2 }, climate);
    const res = evaluateFixed(sky, { tilt: 0, azimuth: 180 }, { ...DEFAULT_SYSTEM, albedo: 0 });
    const expected = ghi.reduce((a, v, m) => a + v * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m], 0);
    expect(Math.abs(res.poaAnnual - expected) / expected).toBeLessThan(0.02);
  });

  it('gives a plausible specific yield for a sunny Mediterranean site', () => {
    const ghi = [2.5, 3.4, 4.6, 5.6, 6.6, 7.3, 7.4, 6.6, 5.2, 3.9, 2.8, 2.3];
    const tAir = [11, 12, 14, 16, 20, 24, 27, 28, 25, 21, 16, 12];
    const sky = buildSky({ latitude: 36.8, longitude: 10.2 }, { source: 'manual', label: 't', ghi, tAir });
    const best = optimize(sky, DEFAULT_SYSTEM, DEFAULT_CONSTRAINTS);
    const y = evaluateFixed(sky, best, DEFAULT_SYSTEM).specificYield;
    // Published values for Tunis are ~1500–1700 kWh/kWp/yr.
    expect(y).toBeGreaterThan(1400);
    expect(y).toBeLessThan(1800);
  });
});

describe('inputs', () => {
  it('interpolates the horizon around North', () => {
    const h = parseHorizon('350:10, 10:20');
    expect(horizonElevation(h, 0)).toBeCloseTo(15);
    expect(horizonElevation(h, 180)).toBeCloseTo(15);
  });

  it('parses NASA POWER climatology JSON', () => {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const mk = (v: number) => Object.fromEntries([...months, 'ANN'].map((k) => [k, v]));
    const c = parseNasaPower({ properties: { parameter: { ALLSKY_SFC_SW_DWN: mk(4.2), T2M: mk(18) } } });
    expect(c.ghi).toHaveLength(12);
    expect(c.tAir[5]).toBe(18);
    expect(() => parseNasaPower({})).toThrow();
  });

  it('parses monthly tables in several shapes', () => {
    expect(parseMonthlyTable('1 2 3 4 5 6 7 6 5 4 3 2').ghi?.[6]).toBe(7);
    const rows = Array.from({ length: 12 }, (_, i) => `${i + 1},${(i % 6) + 1},${10 + i}`).join('\n');
    const c = parseMonthlyTable('# month,ghi,t\n' + rows);
    expect(c.ghi?.[0]).toBe(1);
    expect(c.tAir[11]).toBe(21);
  });

  it('labels compass directions and hemispheric objectives', () => {
    expect(compassLabel(180)).toBe('S');
    expect(compassLabel(157)).toBe('SSE');
    expect(compassLabel(359)).toBe('N');
    expect(objectiveMonths('winter', -30)[6]).toBe(true);
    expect(objectiveMonths('winter', 30)[0]).toBe(true);
  });
});

describe('real NASA POWER data', () => {
  it('gives a plausible orientation and yield for Paris', async () => {
    const json = (await import('./fixtures/nasa-power-paris.json')).default;
    const sky = buildSky({ latitude: 48.8566, longitude: 2.3522 }, parseNasaPower(json));
    const best = optimize(sky, DEFAULT_SYSTEM, DEFAULT_CONSTRAINTS);
    const y = evaluateFixed(sky, best, DEFAULT_SYSTEM).specificYield;
    // PVGIS for Paris: optimum ≈ 35–38° facing South. NASA POWER gives 1210 kWh/m²/yr GHI; with a
    // ~1.18 transposition gain and PR ≈ 0.80–0.83 the yield should land around 1050–1200 kWh/kWp.
    expect(best.tilt).toBeGreaterThanOrEqual(32);
    expect(best.tilt).toBeLessThanOrEqual(42);
    expect(Math.abs(best.azimuth - 180)).toBeLessThanOrEqual(5);
    expect(y).toBeGreaterThan(1000);
    expect(y).toBeLessThan(1200);
  });
});
