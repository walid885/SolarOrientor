import { useMemo, useState } from 'react';
import {
  angleDiff,
  compassLabel,
  magneticDeclination,
  magneticToTrue,
  panelFromScreenNormal,
  sightFromTopEdge,
  type HorizonPoint,
  type Location,
  type Orientation,
} from '../engine';
import { fmt } from './charts/kit';
import { CompassView, SideView } from './Results';
import { useDeviceOrientation } from './useDeviceOrientation';

interface Props {
  location: Location;
  recommended: Orientation;
  horizon: HorizonPoint[];
  onUseOrientation: (o: Orientation) => void;
  onHorizon: (h: HorizonPoint[]) => void;
}

type Mode = 'panel' | 'skyline';

/** Tolerances for "on target": what an installer can realistically adjust on a mount. */
const TILT_TOL = 2;
const AZ_TOL = 5;

/**
 * Use the phone as an inclinometer + compass:
 *  - Panel: lay the phone on the module, screen up → live tilt / true azimuth vs the recommendation.
 *  - Skyline: aim the top edge at the top of an obstacle → add an azimuth:elevation point.
 */
export function MeasurePanel({ location, recommended, horizon, onUseOrientation, onHorizon }: Props) {
  const [active, setActive] = useState(false);
  const [mode, setMode] = useState<Mode>('panel');
  const [held, setHeld] = useState<Orientation | null>(null);
  const [lastAdded, setLastAdded] = useState<HorizonPoint | null>(null);
  const { status, sample } = useDeviceOrientation(active);
  const declination = useMemo(() => magneticDeclination(location.latitude, location.longitude), [location.latitude, location.longitude]);

  const panel = sample ? panelFromScreenNormal(sample.screen) : null;
  const live: Orientation | null =
    panel && sample
      ? { tilt: Math.round(panel.tilt), azimuth: Math.round(magneticToTrue(panel.azimuth, declination)) % 360 }
      : null;
  const shown = held ?? live;
  const sight = sample ? sightFromTopEdge(sample.top) : null;
  const sightTrue = sight && { azimuth: magneticToTrue(sight.azimuth, declination), elevation: sight.elevation };
  const compassOk = sample?.absolute ?? false;
  const azOk = compassOk && (panel?.azimuthReliable ?? false);

  const addPoint = () => {
    if (!sightTrue) return;
    const p = { azimuth: Math.round(sightTrue.azimuth), elevation: Math.max(0, Math.round(sightTrue.elevation)) };
    // Replace a point within 2° of azimuth, keep the list sorted.
    const next = [...horizon.filter((h) => Math.abs(angleDiff(h.azimuth, p.azimuth)) > 2), p].sort((a, b) => a.azimuth - b.azimuth);
    onHorizon(next);
    setLastAdded(p);
  };

  return (
    <section className="card m-second" aria-labelledby="meas-h">
      <div className="card-head">
        <h2 id="meas-h">Measure with this phone</h2>
        <button className={active ? undefined : 'primary'} onClick={() => { setActive(!active); setHeld(null); }}>
          {active ? 'Stop sensors' : '📱 Start measuring'}
        </button>
      </div>

      {!active && (
        <div className="sub">
          Check an installed panel against the recommendation, or record obstacles for the skyline — no internet needed.
          Magnetic declination here is <b>{fmt(declination, 1)}° {declination >= 0 ? 'E' : 'W'}</b> (WMM2025), applied automatically.
        </div>
      )}

      {active && (
        <>
          <div className="seg" role="group" aria-label="Measurement mode">
            <button aria-pressed={mode === 'panel'} onClick={() => setMode('panel')}>Panel orientation</button>
            <button aria-pressed={mode === 'skyline'} onClick={() => setMode('skyline')}>Skyline obstacles</button>
          </div>

          {status === 'waiting' && <div className="sub">Waiting for the sensors…</div>}
          {status === 'unavailable' && (
            <div className="error">No orientation sensor found. Use the Android app or a phone browser (desktops have no sensors).</div>
          )}
          {status === 'live' && !compassOk && (
            <div className="notice">Compass not available on this device: tilt is measured, but the facing direction is not.</div>
          )}

          {status === 'live' && mode === 'panel' && shown && panel && (
            <>
              <div className="sub">Lay the phone flat on the panel, <b>screen facing up</b>. Keep it away from metal rails if you can.</div>
              {panel.upsideDown && !held && <div className="notice">The screen is facing down — turn the phone over.</div>}
              <div className="explorer">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="hero">
                    <div>
                      <div className="hero-figure">{shown.tilt}° <small>tilt</small></div>
                      <div className="sub">{held ? 'held' : 'live'}</div>
                    </div>
                    <div>
                      <div className="hero-figure">
                        {azOk || held ? <>{shown.azimuth}° <small>{compassLabel(shown.azimuth)}</small></> : '—'}
                      </div>
                      <div className="sub">{panel.azimuthReliable ? 'true azimuth' : 'too flat for a direction'}</div>
                    </div>
                  </div>
                  <Guidance current={shown} target={recommended} azimuthKnown={azOk || !!held} />
                  <div className="row">
                    <button onClick={() => setHeld(held ? null : live)}>{held ? 'Release' : '⏸ Hold reading'}</button>
                    <button className="primary" onClick={() => onUseOrientation(shown)} disabled={!azOk && !held}>
                      Use as my orientation
                    </button>
                  </div>
                </div>
                <div className="drawings">
                  <CompassView orientation={shown} optimum={recommended} />
                  <SideView tilt={shown.tilt} optimumTilt={recommended.tilt} />
                </div>
              </div>
              <div className="sub">
                Compass reading off? Move away from steel and wave the phone in a figure-8 to calibrate it.
              </div>
            </>
          )}

          {status === 'live' && mode === 'skyline' && sightTrue && (
            <>
              <div className="sub">
                Stand where the panels will be. Aim the phone's <b>top edge</b> at the top of a building, tree or hill and tap
                <i> Add point</i>. Sweep across the sky facing the sun's side; add a 0° point where the sky is clear.
              </div>
              <div className="hero">
                <div>
                  <div className="hero-figure">{fmt(sightTrue.azimuth)}° <small>{compassLabel(sightTrue.azimuth)}</small></div>
                  <div className="sub">aiming at (true azimuth)</div>
                </div>
                <div>
                  <div className="hero-figure">{fmt(Math.max(0, sightTrue.elevation))}° <small>up</small></div>
                  <div className="sub">obstacle height angle</div>
                </div>
                <button className="primary" onClick={addPoint} disabled={!compassOk}>＋ Add point</button>
              </div>
              <div className="sub">
                {horizon.length} skyline points. They appear in step 3 and on the sun-path chart.{' '}
                {lastAdded && (
                  <button
                    className="link"
                    onClick={() => {
                      onHorizon(horizon.filter((h) => h !== lastAdded && !(h.azimuth === lastAdded.azimuth && h.elevation === lastAdded.elevation)));
                      setLastAdded(null);
                    }}
                  >
                    Undo {lastAdded.azimuth}:{lastAdded.elevation}
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function Guidance({ current, target, azimuthKnown }: { current: Orientation; target: Orientation; azimuthKnown: boolean }) {
  const dTilt = target.tilt - current.tilt;
  const dAz = angleDiff(current.azimuth, target.azimuth);
  const tiltOk = Math.abs(dTilt) <= TILT_TOL;
  const azOk = Math.abs(dAz) <= AZ_TOL;
  const line = (ok: boolean, text: string) => (
    <div style={{ color: ok ? 'var(--status-good)' : 'var(--text-primary)', fontWeight: 600 }}>
      {ok ? '✓ ' : '→ '}
      {text}
    </div>
  );
  return (
    <div>
      {line(tiltOk, tiltOk ? `Tilt on target (${target.tilt}°)` : `Make it ${fmt(Math.abs(dTilt))}° ${dTilt > 0 ? 'steeper' : 'flatter'} (target ${target.tilt}°)`)}
      {azimuthKnown &&
        line(
          azOk,
          azOk
            ? `Direction on target (${target.azimuth}° ${compassLabel(target.azimuth)})`
            : `Turn ${fmt(Math.abs(dAz))}° ${dAz > 0 ? 'clockwise' : 'anticlockwise'} seen from above (target ${target.azimuth}° ${compassLabel(target.azimuth)})`,
        )}
    </div>
  );
}
