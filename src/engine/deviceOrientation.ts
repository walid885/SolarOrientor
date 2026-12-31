import { DEG, RAD } from './solarPosition';

/**
 * Turning phone sensor angles into panel / sighting directions.
 *
 * Input is the W3C DeviceOrientation triple (alpha, beta, gamma), in degrees, where
 * R = Rz(alpha)·Rx(beta)·Ry(gamma) maps device axes to an East-North-Up earth frame.
 * Device axes: x = right edge, y = top edge, z = out of the screen.
 * With an "absolute" event, alpha is referenced to *magnetic* North; add the magnetic
 * declination (see magnetic.ts) to get true-North azimuths.
 */

export type Vec3 = [number, number, number];

/** Device z axis (out of the screen) and y axis (top edge) expressed in East-North-Up. */
export function deviceAxes(alpha: number, beta: number, gamma: number): { screen: Vec3; top: Vec3 } {
  const a = alpha * DEG;
  const b = beta * DEG;
  const g = gamma * DEG;
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  return {
    screen: [cg * sa * sb + ca * sg, sa * sg - ca * cg * sb, cb * cg],
    top: [-cb * sa, ca * cb, sb],
  };
}

export interface PanelReading {
  /** Tilt from horizontal, degrees (0 flat, 90 vertical). */
  tilt: number;
  /** Direction the panel faces, degrees clockwise from the sensor's North reference. */
  azimuth: number;
  /** False when the panel is too flat for the facing direction to mean anything. */
  azimuthReliable: boolean;
  /** True if the screen faces the ground (phone upside down on the panel). */
  upsideDown: boolean;
}

/**
 * Orientation of a panel with the phone lying flat on it, **screen facing up** (away from the
 * panel). The panel normal is then the screen normal, whichever way the phone is rotated on it.
 */
export function panelFromScreenNormal(screen: Vec3): PanelReading {
  const [x, y, z] = normalize(screen);
  const tilt = Math.acos(Math.max(-1, Math.min(1, Math.abs(z)))) * RAD;
  const sign = z < 0 ? -1 : 1; // if upside down, report the face pointing away from the screen
  return {
    tilt,
    azimuth: norm360(Math.atan2(sign * x, sign * y) * RAD),
    azimuthReliable: tilt >= 3,
    upsideDown: z < 0,
  };
}

/** Where the phone's top edge points: azimuth and elevation, for sighting skyline obstacles. */
export function sightFromTopEdge(top: Vec3): { azimuth: number; elevation: number } {
  const [x, y, z] = normalize(top);
  return { azimuth: norm360(Math.atan2(x, y) * RAD), elevation: Math.asin(Math.max(-1, Math.min(1, z))) * RAD };
}

/** Exponential smoothing of a direction vector (avoids the 359°→0° jump of averaging angles). */
export function smoothVec(prev: Vec3 | null, next: Vec3, k = 0.15): Vec3 {
  if (!prev) return next;
  return normalize([prev[0] + k * (next[0] - prev[0]), prev[1] + k * (next[1] - prev[1]), prev[2] + k * (next[2] - prev[2])]);
}

/** Signed smallest angle from `from` to `to`, degrees in (-180, 180]; positive = clockwise. */
export function angleDiff(from: number, to: number): number {
  const d = norm360(to - from);
  return d > 180 ? d - 360 : d;
}

function normalize(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

const norm360 = (a: number) => ((a % 360) + 360) % 360;
