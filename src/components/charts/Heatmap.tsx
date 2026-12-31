import { useState, type PointerEvent } from 'react';
import { compassLabel, type Heatmap as HeatmapData, type Orientation } from '../../engine';
import { C, fmt, Tooltip } from './kit';
import { useDarkMode } from '../useDarkMode';

interface Props {
  data: HeatmapData;
  optimum: Orientation;
  user: Orientation;
  onPick: (o: Orientation) => void;
}

const W = 900;
const H = 380;
const M = { l: 40, r: 8, t: 8, b: 30 };

// Bands of "% of the best possible": discrete steps read better on site than a smooth ramp.
const BANDS = [0, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 0.98];
// Blue sequential ramp, steps 100,200,300,350,400,450,550,600,700.
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#519ced', '#338ced', '#257de0', '#1b64be', '#1757ac', '#0e3d7e'];

function band(ratio: number): number {
  let i = 0;
  while (i + 1 < BANDS.length && ratio >= BANDS[i + 1]) i++;
  return i;
}

/** Tilt × azimuth map of production relative to the best orientation. Click to try a cell. */
export function Heatmap({ data, optimum, user, onPick }: Props) {
  const dark = useDarkMode();
  const ramp = dark ? [...RAMP].reverse() : RAMP;
  const [hover, setHover] = useState<Orientation | null>(null);
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const azStep = data.azimuths[1] - data.azimuths[0];
  const tStep = data.tilts[1] - data.tilts[0];
  const x = (az: number) => M.l + (az / 360) * pw;
  const y = (t: number) => M.t + ph - (t / 90) * ph;
  const cw = (azStep / 360) * pw;
  const ch = (tStep / 90) * ph;

  const toOrientation = (e: PointerEvent<SVGSVGElement>): Orientation | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const sy = ((e.clientY - r.top) / r.height) * H;
    if (sx < M.l || sx > W - M.r || sy < M.t || sy > H - M.b) return null;
    return {
      azimuth: Math.round((((sx - M.l) / pw) * 360) % 360),
      tilt: Math.round(Math.max(0, Math.min(90, ((M.t + ph - sy) / ph) * 90))),
    };
  };
  const valueAt = (o: Orientation) => {
    const i = Math.min(data.tilts.length - 1, Math.round(o.tilt / tStep));
    const j = Math.round(o.azimuth / azStep) % data.azimuths.length;
    return data.values[i][j] / data.max;
  };

  return (
    <section className="card" aria-labelledby="heat-h">
      <div className="card-head">
        <h2 id="heat-h">Every direction at a glance</h2>
        <span className="sub">% of the best possible · click to try an orientation</span>
      </div>
      <div className="legend" aria-label="Colour scale">
        {BANDS.map((b, i) => (
          <span key={b}>
            <span className="swatch" style={{ background: ramp[i] }} />
            {i === 0 ? '<50%' : `≥${Math.round(b * 100)}%`}
          </span>
        ))}
      </div>
      <div className="chart-wrap heat">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Production for every tilt and azimuth"
          style={{ cursor: 'crosshair', touchAction: 'none' }}
          onPointerMove={(e) => {
            setHover(toOrientation(e));
            if (e.buttons === 1) {
              const o = toOrientation(e);
              if (o) onPick(o);
            }
          }}
          onPointerDown={(e) => {
            const o = toOrientation(e);
            if (o) onPick(o);
          }}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <clipPath id="heat-clip">
              <rect x={M.l} y={M.t} width={pw} height={ph} />
            </clipPath>
          </defs>
          <g clipPath="url(#heat-clip)">
            {data.tilts.map((t, i) =>
              [...data.azimuths, 360].map((a, j) => (
                <rect
                  key={`${i}-${j}`}
                  x={x(a - azStep / 2)}
                  y={y(t + tStep / 2)}
                  width={cw + 0.5}
                  height={ch + 0.5}
                  fill={ramp[band(data.values[i][j % data.azimuths.length] / data.max)]}
                />
              )),
            )}
          </g>
          {[0, 15, 30, 45, 60, 75, 90].map((t) => (
            <text key={t} x={M.l - 6} y={y(t) + 4} textAnchor="end">
              {t}°
            </text>
          ))}
          <text x={10} y={M.t + ph / 2} transform={`rotate(-90 10 ${M.t + ph / 2})`} textAnchor="middle">
            Tilt
          </text>
          {[0, 45, 90, 135, 180, 225, 270, 315, 360].map((a) => (
            <text key={a} x={x(a)} y={H - 10} textAnchor="middle">
              {compassLabel(a)} {a}°
            </text>
          ))}
          {/* Best orientation: ring in primary ink */}
          <circle cx={x(optimum.azimuth)} cy={y(optimum.tilt)} r={7} fill="none" stroke={C.surface} strokeWidth={4} />
          <circle cx={x(optimum.azimuth)} cy={y(optimum.tilt)} r={7} fill="none" stroke="var(--text-primary)" strokeWidth={2} />
          <text x={x(optimum.azimuth) + 11} y={y(optimum.tilt) - 8} style={{ fill: 'var(--text-primary)', fontWeight: 600 }}>
            Best
          </text>
          {/* User's orientation */}
          <circle cx={x(user.azimuth)} cy={y(user.tilt)} r={6} fill={C.user} stroke={C.surface} strokeWidth={2} />
        </svg>
        {hover && (
          <Tooltip x={x(hover.azimuth)} y={y(hover.tilt)} w={W} h={H}>
            Tilt <b>{hover.tilt}°</b> · facing <b>{hover.azimuth}°</b> ({compassLabel(hover.azimuth)})
            <br />
            {fmt(valueAt(hover) * 100)}% of best
          </Tooltip>
        )}
      </div>
      <div className="legend">
        <span>
          <span className="swatch" style={{ border: '2px solid var(--text-primary)', borderRadius: 99 }} />
          Best orientation
        </span>
        <span>
          <span className="swatch" style={{ background: C.user, borderRadius: 99 }} />
          Your orientation
        </span>
      </div>
    </section>
  );
}
