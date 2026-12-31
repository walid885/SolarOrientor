import { describe, expect, it } from 'vitest';
import {
  angleDiff,
  deviceAxes,
  magneticDeclination,
  magneticToTrue,
  panelFromScreenNormal,
  sightFromTopEdge,
  smoothVec,
} from '..';

describe('phone as a measuring tool', () => {
  it('reads a flat phone as a flat panel', () => {
    const r = panelFromScreenNormal(deviceAxes(37, 0, 0).screen);
    expect(r.tilt).toBeCloseTo(0);
    expect(r.azimuthReliable).toBe(false);
  });

  it('reads a South-facing 30° panel with the top edge pointing up-slope (North)', () => {
    // alpha 0 = top edge to North; beta 30 lifts the top edge.
    const r = panelFromScreenNormal(deviceAxes(0, 30, 0).screen);
    expect(r.tilt).toBeCloseTo(30);
    expect(r.azimuth).toBeCloseTo(180);
    expect(r.upsideDown).toBe(false);
  });

  it('gives the same panel whichever way the phone is turned on it', () => {
    // Same South-facing 30° plane, phone rotated 90° on it: top edge points East along the slope's
    // contour, and the right edge points down-slope (South). Positive gamma lowers the right edge.
    const r = panelFromScreenNormal(deviceAxes(270, 0, 30).screen);
    expect(r.tilt).toBeCloseTo(30);
    expect(r.azimuth).toBeCloseTo(180, 0);
  });

  it('follows the W3C compass convention (heading = 360 − alpha)', () => {
    const s = sightFromTopEdge(deviceAxes(90, 0, 0).top);
    expect(s.azimuth).toBeCloseTo(270);
    expect(s.elevation).toBeCloseTo(0);
  });

  it('measures the elevation of an obstacle sighted along the top edge', () => {
    const s = sightFromTopEdge(deviceAxes(315, 25, 0).top); // facing 45° (NE), raised 25°
    expect(s.azimuth).toBeCloseTo(45);
    expect(s.elevation).toBeCloseTo(25);
  });

  it('smooths across North without jumping', () => {
    const v = smoothVec(deviceAxes(359, 30, 0).screen, deviceAxes(1, 30, 0).screen, 0.5);
    const az = panelFromScreenNormal(v).azimuth;
    expect(Math.abs(angleDiff(180, az))).toBeLessThan(2);
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(10, 350)).toBe(-20);
  });
});

describe('magnetic declination (WMM2025, offline)', () => {
  const when = new Date('2026-06-01T00:00:00Z');
  it('is small and East in Paris, ~13° West in New York, ~13° East in Sydney', () => {
    const paris = magneticDeclination(48.86, 2.35, when);
    const ny = magneticDeclination(40.71, -74.01, when);
    const sydney = magneticDeclination(-33.87, 151.21, when);
    expect(paris).toBeGreaterThan(0.5);
    expect(paris).toBeLessThan(3.5);
    expect(ny).toBeGreaterThan(-14.5);
    expect(ny).toBeLessThan(-11.5);
    expect(sydney).toBeGreaterThan(11.5);
    expect(sydney).toBeLessThan(14.5);
  });

  it('converts magnetic to true azimuth', () => {
    expect(magneticToTrue(355, 10)).toBeCloseTo(5);
    expect(magneticToTrue(180, -12.5)).toBeCloseTo(167.5);
  });
});
