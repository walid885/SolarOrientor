import { useEffect, useRef, useState } from 'react';
import { deviceAxes, smoothVec, type Vec3 } from '../engine';

export type SensorStatus = 'off' | 'waiting' | 'live' | 'unavailable';

export interface OrientationSample {
  /** Smoothed screen normal, East-North-Up (North = magnetic when absolute). */
  screen: Vec3;
  /** Smoothed top-edge direction, East-North-Up. */
  top: Vec3;
  /** True when alpha is referenced to magnetic North (compass usable). */
  absolute: boolean;
}

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number };

/**
 * Live phone orientation from the browser / WebView DeviceOrientation API.
 * Android Chrome & WebView fire `deviceorientationabsolute` (compass-referenced). Readings are
 * smoothed as vectors and pushed to React at ~10 Hz to keep rendering cheap.
 */
export function useDeviceOrientation(enabled: boolean): { status: SensorStatus; sample: OrientationSample | null } {
  const [status, setStatus] = useState<SensorStatus>('off');
  const [sample, setSample] = useState<OrientationSample | null>(null);
  const latest = useRef<OrientationSample | null>(null);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setStatus('unavailable');
      return;
    }
    setStatus('waiting');
    latest.current = null;
    const hasAbsoluteEvent = 'ondeviceorientationabsolute' in window;

    const onEvent = (e: OrientationEvt) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
      // When the absolute stream exists, ignore the relative one (its alpha drifts).
      if (hasAbsoluteEvent && e.type === 'deviceorientation') return;
      const { screen, top } = deviceAxes(e.alpha, e.beta, e.gamma);
      const prev = latest.current;
      latest.current = {
        screen: smoothVec(prev?.screen ?? null, screen),
        top: smoothVec(prev?.top ?? null, top),
        absolute,
      };
    };

    // iOS 13+ needs an explicit permission request from a user gesture (harmless elsewhere).
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    DOE.requestPermission?.().catch(() => setStatus('unavailable'));

    const type = hasAbsoluteEvent ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(type, onEvent as EventListener);
    const tick = setInterval(() => {
      if (latest.current) {
        setStatus('live');
        setSample(latest.current);
      }
    }, 100);
    // Desktops expose the API but never fire it.
    const timeout = setTimeout(() => {
      if (!latest.current) setStatus('unavailable');
    }, 2500);

    return () => {
      window.removeEventListener(type, onEvent as EventListener);
      clearInterval(tick);
      clearTimeout(timeout);
    };
  }, [enabled]);

  return { status, sample };
}
