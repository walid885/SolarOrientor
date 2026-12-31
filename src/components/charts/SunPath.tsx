import { useState, type PointerEvent } from 'react';
import { compassLabel, horizonElevation, type HorizonPoint, type SkyModel } from '../../engine';
import { C, fmt, Tooltip } from './kit';

interface Props {
  sky: SkyModel;
  horizon: HorizonPoint[];
}

const W = 480;
const H = 240;
const M = { l: 40, r: 10, t: 10, b: 28 };

/** Sun path for the solstices and equinox, with the site's skyline drawn over it. */
export function SunPath({ sky, horizon }: Props) {
  const [hover, setHover] = useState<{ az: number; el: number } | null>(null);
  const north = sky.location.latitude >= 0;
  const center = north ? 180 : 0; // keep the equator-facing direction in the middle
  const rel = (az: number) => ((az - center + 540) % 360) - 180; // -180..180
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const x = (az: number) => M.l + ((rel(az) + 180) / 360) * pw;
  const y = (el: number) => M.t + ph - (Math.max(0, el) / 90) * ph;

  const days = north
    ? [
        { m: 5, label: 'June', color: C.user },
        { m: 2, label: 'March / Sept.', color: C.third },
        { m: 11, label: 'December', color: C.opt },
      ]
    : [
        { m: 11, label: 'December', color: C.user },
        { m: 2, label: 'March / Sept.', color: C.third },
        { m: 5, label: 'June', color: C.opt },
      ];

  const paths = days.map((d) => {
    const pts = sky.steps.filter((s) => s.month === d.m);
    let dStr = '';
    let prev: number | null = null;
    for (const p of pts) {
      const r = rel(p.azimuth);
      const jump = prev === null || Math.abs(r - prev) > 90;
      dStr += `${jump ? 'M' : 'L'}${x(p.azimuth).toFixed(1)},${y(p.elevation).toFixed(1)} `;
      prev = r;
    }
    const top = pts.reduce((a, b) => (b.elevation > a.elevation ? b : a), pts[0]);
    return { ...d, d: dStr, top };
  });

  // Skyline polygon sampled every 2°, in display order.
  const sky2: string[] = [];
  for (let k = 0; k <= 180; k++) {
    const az = (center - 180 + k * 2 + 360) % 360;
    sky2.push(`${(M.l + (k * 2 * pw) / 360).toFixed(1)},${y(horizonElevation(horizon, az)).toFixed(1)}`);
  }
  const skylinePath = `M${M.l},${y(0)} L${sky2.join(' L')} L${W - M.r},${y(0)} Z`;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const sy = ((e.clientY - r.top) / r.height) * H;
    if (sx < M.l || sx > W - M.r || sy < M.t || sy > M.t + ph) return setHover(null);
    const az = (((sx - M.l) / pw) * 360 - 180 + center + 360) % 360;
    setHover({ az, el: ((M.t + ph - sy) / ph) * 90 });
  };

  return (
    <section className="card" aria-labelledby="sun-h">
      <div className="card-head">
        <h2 id="sun-h">Sun path &amp; obstacles</h2>
        <span className="sub">Grey = skyline that blocks direct sun</span>
      </div>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sun path through the year with skyline" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {[0, 15, 30, 45, 60, 75, 90].map((e) => (
            <g key={e}>
              <line x1={M.l} x2={W - M.r} y1={y(e)} y2={y(e)} stroke={e === 0 ? C.axis : C.grid} />
              <text x={M.l - 6} y={y(e) + 4} textAnchor="end">
                {e}°
              </text>
            </g>
          ))}
          {[-180, -135, -90, -45, 0, 45, 90, 135, 180].map((r) => {
            const az = (center + r + 360) % 360;
            return (
              <text key={r} x={M.l + ((r + 180) / 360) * pw} y={H - 8} textAnchor="middle">
                {compassLabel(az)}
              </text>
            );
          })}
          <path d={skylinePath} fill="var(--horizon)" fillOpacity={0.75} />
          {paths.map((p) => (
            <g key={p.label}>
              <path d={p.d} fill="none" stroke={p.color} strokeWidth={2} strokeLinejoin="round" />
              {p.top && (
                <text x={x(p.top.azimuth)} y={y(p.top.elevation) - 6} textAnchor="middle" style={{ fill: 'var(--text-primary)' }}>
                  {p.label} · {fmt(p.top.elevation)}°
                </text>
              )}
            </g>
          ))}
        </svg>
        {hover && (
          <Tooltip x={x(hover.az)} y={y(hover.el)} w={W} h={H}>
            {fmt(hover.az)}° ({compassLabel(hover.az)}) · {fmt(hover.el)}° up
            <br />
            Skyline here: {fmt(horizonElevation(horizon, hover.az))}°
          </Tooltip>
        )}
      </div>
    </section>
  );
}
