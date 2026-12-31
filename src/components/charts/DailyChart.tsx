import { useState, type PointerEvent } from 'react';
import { MONTH_NAMES, type DailyPoint } from '../../engine';
import { C, fmt, Legend, niceTicks, Swatch, Tooltip } from './kit';

interface Props {
  month: number;
  onMonth: (m: number) => void;
  optimum: DailyPoint[];
  user: DailyPoint[];
}

const W = 480;
const H = 220;
const M = { l: 44, r: 10, t: 10, b: 28 };

/** Power over the representative day of a month, in local solar time. */
export function DailyChart({ month, onMonth, optimum, user }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const ticks = niceTicks(Math.max(0.1, ...optimum.map((p) => p.power), ...user.map((p) => p.power)), 4);
  const yMax = ticks[ticks.length - 1];
  const x = (h: number) => M.l + (h / 24) * pw;
  const y = (v: number) => M.t + ph - (v / yMax) * ph;
  const path = (pts: DailyPoint[]) => {
    if (!pts.length) return '';
    const first = pts[0].solarHour;
    const last = pts[pts.length - 1].solarHour;
    return `M${x(first)},${y(0)} ` + pts.map((p) => `L${x(p.solarHour)},${y(p.power)}`).join(' ') + ` L${x(last)},${y(0)}`;
  };
  const kwh = (pts: DailyPoint[]) => pts.reduce((a, p, i) => a + p.power * (i ? p.solarHour - pts[i - 1].solarHour : 0), 0);
  const step = optimum.length > 1 ? optimum[1].solarHour - optimum[0].solarHour : 1 / 12;
  const sum = (pts: DailyPoint[]) => kwh(pts) + (pts.length ? pts[0].power * step : 0);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const h = (((e.clientX - r.left) / r.width) * W - M.l) / pw * 24;
    if (!optimum.length) return;
    let best = 0;
    optimum.forEach((p, i) => {
      if (Math.abs(p.solarHour - h) < Math.abs(optimum[best].solarHour - h)) best = i;
    });
    setHover(Math.abs(optimum[best].solarHour - h) < 1 ? best : null);
  };
  const hp = hover !== null ? optimum[hover] : null;
  const hu = hp ? user.find((p) => Math.abs(p.solarHour - hp.solarHour) < 1e-6) : null;
  const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;

  return (
    <section className="card" aria-labelledby="day-h">
      <div className="card-head">
        <h2 id="day-h">Daily power curve (kW)</h2>
        <select value={month} onChange={(e) => onMonth(Number(e.target.value))} aria-label="Month" style={{ width: 'auto' }}>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i}>
              Typical day in {m}
            </option>
          ))}
        </select>
      </div>
      <Legend
        items={[
          { label: `Best · ${fmt(sum(optimum), 1)} kWh/day`, color: C.opt },
          { label: `Yours · ${fmt(sum(user), 1)} kWh/day`, color: C.user },
        ]}
      />
      <div className="chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Power through a typical ${MONTH_NAMES[month]} day`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? C.axis : C.grid} />
              <text x={M.l - 6} y={y(t) + 4} textAnchor="end">
                {fmt(t, yMax < 2 ? 1 : 0)}
              </text>
            </g>
          ))}
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
            <text key={h} x={x(h)} y={H - 8} textAnchor="middle">
              {String(h).padStart(2, '0')}h
            </text>
          ))}
          <path d={path(optimum)} fill={C.opt} fillOpacity={0.12} stroke={C.opt} strokeWidth={2} strokeLinejoin="round" />
          <path d={path(user)} fill="none" stroke={C.user} strokeWidth={2} strokeLinejoin="round" />
          {hp && (
            <g>
              <line x1={x(hp.solarHour)} x2={x(hp.solarHour)} y1={M.t} y2={y(0)} stroke={C.axis} />
              <circle cx={x(hp.solarHour)} cy={y(hp.power)} r={4} fill={C.opt} stroke={C.surface} strokeWidth={2} />
              {hu && <circle cx={x(hu.solarHour)} cy={y(hu.power)} r={4} fill={C.user} stroke={C.surface} strokeWidth={2} />}
            </g>
          )}
        </svg>
        {hp && (
          <Tooltip x={x(hp.solarHour)} y={y(Math.max(hp.power, hu?.power ?? 0))} w={W} h={H}>
            <b>{hhmm(hp.solarHour)} solar time</b> · sun {fmt(hp.elevation)}° high{!hp.visible && ' (hidden)'}
            <br />
            <Swatch color={C.opt} />
            Best {fmt(hp.power, 2)} kW
            <br />
            {hu && (
              <>
                <Swatch color={C.user} />
                Yours {fmt(hu.power, 2)} kW
              </>
            )}
          </Tooltip>
        )}
      </div>
      <div className="sub">Local solar time: the sun is highest around 12:00 (±15 min over the year). Shown for a day of average weather.</div>
    </section>
  );
}
