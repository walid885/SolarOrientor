import type { ClimateProfile } from './types';

const KEYS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * Fallback when no site data is available: the same clearness index all year.
 * Kt≈0.5 is a middle-of-the-road value; real sites range ~0.3 (cloudy) to ~0.7 (desert).
 * The orientation result is still physically meaningful (it follows the sun geometry),
 * but energy totals are only indicative until real climate data is loaded.
 */
export function genericClimate(kt = 0.5, tAir = 20): ClimateProfile {
  return {
    source: 'generic',
    label: `Generic sky (clearness ${kt.toFixed(2)})`,
    kt: Array(12).fill(kt),
    tAir: Array(12).fill(tAir),
  };
}

/**
 * Parse a NASA POWER climatology JSON response
 * (https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,T2M&community=RE&...)
 * The same JSON can be downloaded on any connected machine and imported offline as a file.
 */
export function parseNasaPower(json: unknown): ClimateProfile {
  const param = (json as { properties?: { parameter?: Record<string, Record<string, number>> } })?.properties
    ?.parameter;
  const ghiRaw = param?.ALLSKY_SFC_SW_DWN;
  if (!ghiRaw) throw new Error('Not a NASA POWER climatology file (missing ALLSKY_SFC_SW_DWN).');
  const ghi = KEYS.map((k) => ghiRaw[k]);
  if (ghi.some((v) => typeof v !== 'number' || !(v >= 0) || v > 15))
    throw new Error('NASA POWER file has missing or invalid monthly irradiation values.');
  const tRaw = param?.T2M;
  const tAir = KEYS.map((k) => (tRaw && typeof tRaw[k] === 'number' && tRaw[k] > -90 ? tRaw[k] : 20));
  return { source: 'nasa-power', label: 'NASA POWER climatology', ghi, tAir };
}

export function nasaPowerUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    parameters: 'ALLSKY_SFC_SW_DWN,T2M',
    community: 'RE',
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    format: 'JSON',
  });
  return `https://power.larc.nasa.gov/api/temporal/climatology/point?${q}`;
}

/**
 * Parse a simple CSV / text table: 12 rows (or one row of 12 values) of monthly GHI in
 * kWh/m²/day, optionally followed by a temperature column. Lines starting with # are ignored.
 */
export function parseMonthlyTable(text: string): ClimateProfile {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/[,;\t ]+/).map(Number).filter((n) => Number.isFinite(n)))
    .filter((r) => r.length > 0);
  let ghi: number[];
  let tAir: number[] = Array(12).fill(20);
  if (rows.length === 1 && rows[0].length >= 12) {
    ghi = rows[0].slice(0, 12);
  } else if (rows.length >= 12) {
    const r = rows.slice(-12);
    // Accept "month, ghi[, temp]" or "ghi[, temp]".
    const off = r.every((x, i) => x[0] === i + 1 && x.length >= 2) ? 1 : 0;
    ghi = r.map((x) => x[off]);
    if (r.every((x) => x.length > off + 1)) tAir = r.map((x) => x[off + 1]);
  } else {
    throw new Error('Expected 12 monthly values (kWh/m²/day).');
  }
  if (ghi.some((v) => !(v >= 0) || v > 15)) throw new Error('Monthly GHI values must be between 0 and 15 kWh/m²/day.');
  return { source: 'file', label: 'Imported monthly table', ghi, tAir };
}
