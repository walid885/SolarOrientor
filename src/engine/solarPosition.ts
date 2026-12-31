/**
 * Solar position from the NOAA solar calculator algorithm (Meeus-based).
 * Accuracy ~0.01° for years 1800–2100, which is far better than needed for
 * panel orientation. Pure math: no network, no timezone database.
 *
 * Conventions used throughout the engine:
 *  - azimuth in degrees clockwise from true North (90 = East, 180 = South)
 *  - elevation in degrees above the horizon (refraction-corrected)
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export interface SunPosition {
  /** Degrees above the horizon, corrected for atmospheric refraction. */
  elevation: number;
  /** Degrees clockwise from true North. */
  azimuth: number;
  /** 90 - elevation, degrees. */
  zenith: number;
  /** Declination of the sun, degrees. */
  declination: number;
  /** Earth–sun distance correction factor (1/R²), ~0.967–1.034. */
  distanceFactor: number;
  /** Hour angle in degrees (0 at true solar noon, negative in the morning). */
  hourAngle: number;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * @param timeMs  UTC timestamp in milliseconds (as from Date.UTC / Date.getTime)
 * @param lat     latitude in degrees, North positive
 * @param lon     longitude in degrees, East positive
 */
export function sunPosition(timeMs: number, lat: number, lon: number): SunPosition {
  const jd = timeMs / 86400000 + 2440587.5;
  const jc = (jd - 2451545) / 36525;

  const L0 = mod(280.46646 + jc * (36000.76983 + jc * 0.0003032), 360);
  const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const Mr = M * DEG;
  const C =
    Math.sin(Mr) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(2 * Mr) * (0.019993 - 0.000101 * jc) +
    Math.sin(3 * Mr) * 0.000289;
  const trueLong = L0 + C;
  const trueAnom = M + C;
  const R = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(trueAnom * DEG));
  const omega = (125.04 - 1934.136 * jc) * DEG;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega);
  const meanObliq = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliq = (meanObliq + 0.00256 * Math.cos(omega)) * DEG;
  const decl = Math.asin(Math.sin(obliq) * Math.sin(appLong * DEG));

  const y = Math.tan(obliq / 2) ** 2;
  const L0r = L0 * DEG;
  const eqTimeMin =
    4 *
    RAD *
    (y * Math.sin(2 * L0r) -
      2 * e * Math.sin(Mr) +
      4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) -
      0.5 * y * y * Math.sin(4 * L0r) -
      1.25 * e * e * Math.sin(2 * Mr));

  const minutesUtc = mod(timeMs, 86400000) / 60000;
  const trueSolarTime = mod(minutesUtc + eqTimeMin + 4 * lon, 1440);
  const hourAngle = (trueSolarTime / 4 < 0 ? trueSolarTime / 4 + 180 : trueSolarTime / 4 - 180) * DEG;

  const latR = lat * DEG;
  const cosZ = Math.min(
    1,
    Math.max(-1, Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(hourAngle)),
  );
  const zenithGeo = Math.acos(cosZ) * RAD;
  const elevGeo = 90 - zenithGeo;

  // Azimuth measured from South (westward positive), then shifted to North-based.
  const azimuth = mod(
    Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) * RAD +
      180,
    360,
  );

  const elevation = elevGeo + refraction(elevGeo);
  return {
    elevation,
    azimuth,
    zenith: 90 - elevation,
    declination: decl * RAD,
    distanceFactor: 1 / (R * R),
    hourAngle: hourAngle * RAD,
  };
}

/** Atmospheric refraction correction in degrees (NOAA approximation). */
function refraction(elev: number): number {
  if (elev > 85) return 0;
  const te = Math.tan(elev * DEG);
  let arcsec: number;
  if (elev > 5) arcsec = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (elev > -0.575)
    arcsec = 1735 + elev * (-518.2 + elev * (103.4 + elev * (-12.79 + elev * 0.711)));
  else arcsec = -20.774 / te;
  return arcsec / 3600;
}

/** Unit vector pointing to the sun in a local East-North-Up frame. */
export function sunVector(elevationDeg: number, azimuthDeg: number): [number, number, number] {
  const el = elevationDeg * DEG;
  const az = azimuthDeg * DEG;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
}

/** Unit normal of a panel tilted `tilt` degrees from horizontal, facing `azimuth`. */
export function panelNormal(tiltDeg: number, azimuthDeg: number): [number, number, number] {
  const t = tiltDeg * DEG;
  const a = azimuthDeg * DEG;
  return [Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)];
}
