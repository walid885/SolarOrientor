import { useState } from 'react';
import { MONTH_NAMES } from '../../engine';
import { C, fmt, Legend, niceTicks, Swatch, Tooltip } from './kit';

interface Props {
  optimum: number[];
  user: number[];
}

const W = 480;
const H = 220;
const M = { l: 44, r: 8, t: 10, b: 24 };

/** Grouped monthly bars: best orientation vs the one being explored. */
export function MonthlyChart({ optimum, user }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const ticks = niceTicks(Math.max(...optimum, ...user, 1));
  const yMax = ticks[ticks.length - 1];
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const band = pw / 12;
  const barW = Math.min(18, (band - 10) / 2);
  const y = (v: number) => M.t + ph - (v / yMax) * ph;

  return (
    <section className="card" aria-labelledby="mon-h">
      <div className="card-head">
        <h2 id="mon-h">Monthly production (kWh)</h2>
        <button className="link" onClick={() => setShowTable(!showTable)}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      <Legend items={[{ label: 'Best orientation', color: C.opt }, { label: 'Your orientation', color: C.user }]} />
      {showTable ? (
        <div className="table-scroll">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th>Best</th>
                <th>Yours</th>
                <th>Difference</th>
              </tr>
            </thead>
            <tbody>
              {MONTH_NAMES.map((m, i) => (
                <tr key={m}>
                  <td>{m}</td>
                  <td>{fmt(optimum[i])}</td>
                  <td>{fmt(user[i])}</td>
                  <td>{fmt(user[i] - optimum[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly production, best versus your orientation">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? C.axis : C.grid} />
                <text x={M.l - 6} y={y(t) + 4} textAnchor="end">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {MONTH_NAMES.map((m, i) => {
              const cx = M.l + band * i + band / 2;
              return (
                <g key={m} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
                  <rect x={M.l + band * i} y={M.t} width={band} height={ph} fill={hover === i ? 'var(--surface-2)' : 'transparent'} />
                  <Bar x={cx - barW - 1} w={barW} y0={y(0)} y1={y(optimum[i])} color={C.opt} />
                  <Bar x={cx + 1} w={barW} y0={y(0)} y1={y(user[i])} color={C.user} />
                  <text x={cx} y={H - 6} textAnchor="middle">
                    {m}
                  </text>
                </g>
              );
            })}
          </svg>
          {hover !== null && (
            <Tooltip x={M.l + band * hover + band / 2} y={y(Math.max(optimum[hover], user[hover]))} w={W} h={H}>
              <b>{MONTH_NAMES[hover]}</b>
              <br />
              <Swatch color={C.opt} />
              Best {fmt(optimum[hover])} kWh
              <br />
              <Swatch color={C.user} />
              Yours {fmt(user[hover])} kWh
            </Tooltip>
          )}
        </div>
      )}
    </section>
  );
}

/** Bar anchored on the baseline with a 4px rounded data end. */
function Bar({ x, w, y0, y1, color }: { x: number; w: number; y0: number; y1: number; color: string }) {
  const h = Math.max(0, y0 - y1);
  if (h < 0.5) return null;
  const r = Math.min(4, h, w / 2);
  return (
    <path
      d={`M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`}
      fill={color}
    />
  );
}
