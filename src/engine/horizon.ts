import type { HorizonPoint } from './types';

/** Blocked elevation (degrees) at a given azimuth, linearly interpolated around the full circle. */
export function horizonElevation(profile: HorizonPoint[], azimuth: number): number {
  if (profile.length === 0) return 0;
  if (profile.length === 1) return profile[0].elevation;
  const pts = [...profile].sort((a, b) => a.azimuth - b.azimuth);
  const az = ((azimuth % 360) + 360) % 360;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const span = (b.azimuth - a.azimuth + 360) % 360 || 360;
    const d = (az - a.azimuth + 360) % 360;
    if (d <= span) return a.elevation + ((b.elevation - a.elevation) * d) / span;
  }
  return 0;
}

/**
 * Parse "azimuth:elevation" pairs separated by commas, semicolons or new lines,
 * e.g. "90:5, 135:20, 180:12". Returns points sorted by azimuth.
 */
export function parseHorizon(text: string): HorizonPoint[] {
  const pts: HorizonPoint[] = [];
  for (const tok of text.split(/[,;\n]+/)) {
    const t = tok.trim();
    if (!t) continue;
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[:=/ ]\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) throw new Error(`Cannot read horizon point "${t}" — use azimuth:elevation`);
    const azimuth = ((Number(m[1]) % 360) + 360) % 360;
    const elevation = Number(m[2]);
    if (elevation < 0 || elevation > 90) throw new Error(`Elevation must be 0–90° in "${t}"`);
    pts.push({ azimuth, elevation });
  }
  return pts.sort((a, b) => a.azimuth - b.azimuth);
}

export function formatHorizon(profile: HorizonPoint[]): string {
  return profile.map((p) => `${round(p.azimuth)}:${round(p.elevation)}`).join(', ');
}

const round = (n: number) => Math.round(n * 10) / 10;
