/** Shared data types for the SolarOrientor engine. Plain JSON-serialisable objects. */

export interface Location {
  latitude: number; // degrees, North positive
  longitude: number; // degrees, East positive
  altitude?: number; // metres (informational for now)
}

/** One point of the skyline seen from the installation site. */
export interface HorizonPoint {
  azimuth: number; // degrees from North
  elevation: number; // degrees above horizontal that is blocked
}

export type ClimateSource = 'generic' | 'manual' | 'nasa-power' | 'file';

/**
 * Monthly climate of the site. Twelve values each, January first.
 * `ghi` (mean daily global horizontal irradiation, kWh/m²/day) wins over `kt`
 * (monthly mean clearness index) when both are present.
 */
export interface ClimateProfile {
  source: ClimateSource;
  label: string;
  ghi?: number[];
  kt?: number[];
  /** Mean air temperature, °C. */
  tAir: number[];
  fetchedAt?: string;
}

export interface SystemSpec {
  /** Peak power of the array, kWp (DC at STC). */
  kwp: number;
  /** Lumped system losses (wiring, inverter, soiling, mismatch), 0–1. */
  losses: number;
  /** Power temperature coefficient, 1/°C (e.g. -0.004). */
  tempCoeff: number;
  /** Nominal operating cell temperature, °C. */
  noct: number;
  /** Ground reflectance 0–1 (grass ~0.2, concrete ~0.3, fresh snow ~0.8). */
  albedo: number;
}

export type Objective = 'annual' | 'winter' | 'summer';

export interface Constraints {
  tiltMin: number;
  tiltMax: number;
  /** Allowed azimuth sector. If azMin > azMax the sector wraps through North. */
  azMin: number;
  azMax: number;
  objective: Objective;
}

export interface Orientation {
  tilt: number;
  azimuth: number;
}

export const DEFAULT_SYSTEM: SystemSpec = {
  kwp: 5,
  losses: 0.14,
  tempCoeff: -0.004,
  noct: 45,
  albedo: 0.2,
};

export const DEFAULT_CONSTRAINTS: Constraints = {
  tiltMin: 0,
  tiltMax: 90,
  azMin: 0,
  azMax: 360,
  objective: 'annual',
};

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Klein's recommended "average day" of each month (day of year). */
export const REPRESENTATIVE_DAY = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344];
