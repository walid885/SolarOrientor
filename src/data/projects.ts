import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  DEFAULT_CONSTRAINTS,
  DEFAULT_SYSTEM,
  genericClimate,
  nasaPowerUrl,
  parseNasaPower,
  type ClimateProfile,
  type Constraints,
  type HorizonPoint,
  type Location,
  type Orientation,
  type SystemSpec,
} from '../engine';

/** One installation site being studied. Stored on the device only. */
export interface Project {
  id: string;
  name: string;
  location: Location;
  climate: ClimateProfile;
  horizon: HorizonPoint[];
  system: SystemSpec;
  constraints: Constraints;
  /** The orientation currently being explored by the user. */
  orientation: Orientation;
  updatedAt: string;
}

const KEY = 'solarorientor.projects.v1';
const CURRENT = 'solarorientor.current.v1';

export function newProject(name = 'New site'): Project {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name,
    location: { latitude: 36.8065, longitude: 10.1815 },
    climate: genericClimate(),
    horizon: [],
    system: { ...DEFAULT_SYSTEM },
    constraints: { ...DEFAULT_CONSTRAINTS },
    orientation: { tilt: 30, azimuth: 180 },
    updatedAt: new Date().toISOString(),
  };
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Project[]) : [];
    return Array.isArray(list) && list.length ? list : [newProject('Site 1')];
  } catch {
    return [newProject('Site 1')];
  }
}

export function saveProjects(list: Project[]): void {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function loadCurrentId(): string | null {
  return localStorage.getItem(CURRENT);
}

export function saveCurrentId(id: string): void {
  localStorage.setItem(CURRENT, id);
}

/**
 * Optional, online only: download long-term monthly climate for the site from NASA POWER.
 * The result is stored inside the project, so it keeps working offline afterwards.
 */
export async function fetchNasaClimate(loc: Location, signal?: AbortSignal): Promise<ClimateProfile> {
  const res = await fetch(nasaPowerUrl(loc.latitude, loc.longitude), { signal });
  if (!res.ok) throw new Error(`NASA POWER returned HTTP ${res.status}`);
  const profile = parseNasaPower(await res.json());
  return {
    ...profile,
    label: `NASA POWER (${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)})`,
    fetchedAt: new Date().toISOString(),
  };
}

export const isNativeApp = () => Capacitor.isNativePlatform();

/** Read the device position from GPS. Works without internet on phones (GPS receiver). */
export async function readGps(): Promise<Location & { accuracy: number }> {
  if (isNativeApp()) return readNativeGps();
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This device has no geolocation support.'));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          altitude: p.coords.altitude ?? undefined,
          accuracy: p.coords.accuracy,
        }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'Location permission denied. Allow location access or type the coordinates.'
              : e.code === e.TIMEOUT
                ? 'GPS timed out — move to open sky and try again, or type the coordinates.'
                : 'Position unavailable. Type the coordinates instead.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
    );
  });
}

/** Android/iOS: native GPS through Capacitor, with the runtime permission prompt. */
async function readNativeGps(): Promise<Location & { accuracy: number }> {
  let perm = await Geolocation.checkPermissions();
  if (perm.location !== 'granted') perm = await Geolocation.requestPermissions({ permissions: ['location'] });
  if (perm.location !== 'granted') throw new Error('Location permission denied. Allow it in Android settings or type the coordinates.');
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 60000, maximumAge: 0 });
    return {
      latitude: p.coords.latitude,
      longitude: p.coords.longitude,
      altitude: p.coords.altitude ?? undefined,
      accuracy: p.coords.accuracy,
    };
  } catch (e) {
    const msg = (e as Error).message || '';
    throw new Error(
      /disabled|location services/i.test(msg)
        ? 'Location is turned off. Enable it in the quick settings, then try again.'
        : 'No GPS fix yet — stand in open sky and try again (first fix can take a minute offline).',
    );
  }
}
