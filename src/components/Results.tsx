import { compassLabel, type ClimateProfile, type EnergyResult, type Orientation, type OptimumResult } from '../engine';
import { C, fmt } from './charts/kit';

/** Below this tilt rain no longer washes the modules; installers usually keep ≥10°. */
const SELF_CLEANING_TILT = 10;

interface RecommendationProps {
  optimum: OptimumResult;
  energy: EnergyResult;
  minTiltEnergy: EnergyResult | null;
  climate: ClimateProfile;
  objectiveLabel: string;
  onApply: () => void;
}

export function Recommendation({ optimum, energy, minTiltEnergy, climate, objectiveLabel, onApply }: RecommendationProps) {
  return (
    <section className="card m-second" aria-labelledby="rec-h">
      <div className="card-head">
        <h2 id="rec-h">Recommended orientation</h2>
        <span className="sub">Best for: {objectiveLabel}</span>
      </div>
      <div className="hero">
        <div>
          <div className="hero-figure">
            {optimum.tilt}° <small>tilt</small>
          </div>
          <div className="sub">from horizontal</div>
        </div>
        <div>
          <div className="hero-figure">
            {optimum.azimuth}° <small>{compassLabel(optimum.azimuth)}</small>
          </div>
          <div className="sub">azimuth from true North</div>
        </div>
        <div className="stats">
          <Stat value={`${fmt(energy.annual)} kWh`} label="per year" />
          <Stat value={`${fmt(energy.specificYield)}`} label="kWh per kWp" />
          <Stat value={`${fmt(energy.poaAnnual)}`} label="kWh/m² on the panel" />
          {energy.shadingLoss > 0.005 && <Stat value={`${fmt(energy.shadingLoss * 100, 1)}%`} label="direct sun lost to obstacles" />}
        </div>
        <button className="primary" onClick={onApply}>
          Use this orientation
        </button>
      </div>
      {minTiltEnergy && (
        <div className="notice">
          A tilt below {SELF_CLEANING_TILT}° lets dust and water stay on the glass. Tilting to {SELF_CLEANING_TILT}° costs only{' '}
          {fmt(Math.max(0, (1 - minTiltEnergy.annual / energy.annual) * 100), 1)}% of the yearly energy and keeps the panels
          cleaner.
        </div>
      )}
      {climate.source === 'generic' && (
        <div className="sub">Energy figures use a generic sky. Load site weather (step 2) for accurate totals.</div>
      )}
      <div className="sub">
        Azimuth is from <b>true</b> North. A magnetic compass differs by the local magnetic declination — correct for it on site.
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

interface ExplorerProps {
  orientation: Orientation;
  optimum: Orientation;
  energy: EnergyResult;
  optimumEnergy: EnergyResult;
  onChange: (o: Orientation) => void;
}

export function Explorer({ orientation, optimum, energy, optimumEnergy, onChange }: ExplorerProps) {
  const pct = optimumEnergy.annual > 0 ? (energy.annual / optimumEnergy.annual) * 100 : 0;
  const nudge = (d: Partial<Orientation>) => onChange({ ...orientation, ...d });
  return (
    <section className="card" aria-labelledby="exp-h">
      <div className="card-head">
        <h2 id="exp-h">Try an orientation</h2>
        <span className="sub">Move the sliders and see how the panel performs</span>
      </div>
      <div className="explorer">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SliderRow label="Tilt" unit="°" min={0} max={90} value={orientation.tilt} onChange={(tilt) => nudge({ tilt })} />
          <SliderRow
            label={`Azimuth ${compassLabel(orientation.azimuth)}`}
            unit="°"
            min={0}
            max={359}
            value={orientation.azimuth}
            onChange={(azimuth) => nudge({ azimuth })}
          />
          <div className="stats">
            <div className="stat">
              <b>{fmt(energy.annual)} kWh</b>
              <span>per year</span>
            </div>
            <div className="stat">
              <b style={{ color: pct >= 95 ? 'var(--status-good)' : undefined }}>{fmt(pct, 1)}%</b>
              <span>of the best</span>
            </div>
            <div className="stat">
              <b>{fmt(energy.annual - optimumEnergy.annual)} kWh</b>
              <span>vs best</span>
            </div>
          </div>
        </div>
        <div className="drawings">
          <CompassView orientation={orientation} optimum={optimum} />
          <SideView tilt={orientation.tilt} optimumTilt={optimum.tilt} />
        </div>
      </div>
    </section>
  );
}

function SliderRow(props: { label: string; unit: string; min: number; max: number; value: number; onChange: (v: number) => void }) {
  return (
    <div className="slider-row">
      <span className="sub">{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        value={props.value}
        aria-label={props.label}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <input
        type="number"
        min={props.min}
        max={props.max}
        value={props.value}
        aria-label={`${props.label} value`}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== '' && v >= props.min && v <= props.max) props.onChange(v);
        }}
      />
    </div>
  );
}

/** Top view: which way the panel faces. */
export function CompassView({ orientation, optimum }: { orientation: Orientation; optimum: Orientation }) {
  const r = 70;
  const arrow = (az: number, len: number) => {
    const a = (az * Math.PI) / 180;
    return { x: 100 + Math.sin(a) * len, y: 100 - Math.cos(a) * len };
  };
  const u = arrow(orientation.azimuth, r - 8);
  const o = arrow(optimum.azimuth, r - 8);
  // Panel drawn as a rectangle perpendicular to the facing direction.
  const depth = 30 * Math.cos((orientation.tilt * Math.PI) / 180) + 4;
  return (
    <svg viewBox="0 0 200 215" role="img" aria-label={`Panel faces ${orientation.azimuth} degrees`}>
      <circle cx={100} cy={100} r={r} fill="none" stroke={C.axis} />
      {['N', 'E', 'S', 'W'].map((d, i) => {
        const p = arrow(i * 90, r + 14);
        return (
          <text key={d} x={p.x} y={p.y + 4} textAnchor="middle" fontSize={13} fontWeight={d === 'N' ? 700 : 400} fill="var(--text-secondary)">
            {d}
          </text>
        );
      })}
      <line x1={100} y1={100} x2={o.x} y2={o.y} stroke={C.opt} strokeWidth={2} strokeDasharray="4 3" />
      <g transform={`rotate(${orientation.azimuth} 100 100)`}>
        <rect x={70} y={100 - depth / 2} width={60} height={depth} rx={2} fill={C.user} fillOpacity={0.25} stroke={C.user} strokeWidth={2} />
      </g>
      <line x1={100} y1={100} x2={u.x} y2={u.y} stroke={C.user} strokeWidth={2.5} markerEnd="url(#arrowhead)" />
      <defs>
        <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill={C.user} />
        </marker>
      </defs>
      <text x={100} y={212} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
        Top view · dashed = best
      </text>
    </svg>
  );
}

/** Side view: how steep the panel is. */
export function SideView({ tilt, optimumTilt }: { tilt: number; optimumTilt: number }) {
  const len = 110;
  const x0 = 40;
  const y0 = 150;
  const end = (t: number) => ({ x: x0 + Math.cos((t * Math.PI) / 180) * len, y: y0 - Math.sin((t * Math.PI) / 180) * len });
  const u = end(tilt);
  const o = end(optimumTilt);
  const arcR = 34;
  const a = end(tilt);
  const arcEnd = { x: x0 + ((a.x - x0) / len) * arcR, y: y0 + ((a.y - y0) / len) * arcR };
  return (
    <svg viewBox="0 0 200 215" role="img" aria-label={`Panel tilted ${tilt} degrees`}>
      <line x1={10} y1={y0} x2={190} y2={y0} stroke={C.axis} strokeWidth={2} />
      <line x1={x0} y1={y0} x2={o.x} y2={o.y} stroke={C.opt} strokeWidth={2} strokeDasharray="4 3" />
      <line x1={x0} y1={y0} x2={u.x} y2={u.y} stroke={C.user} strokeWidth={6} strokeLinecap="round" />
      <path d={`M${x0 + arcR},${y0} A${arcR},${arcR} 0 0 0 ${arcEnd.x},${arcEnd.y}`} fill="none" stroke="var(--text-secondary)" />
      <text x={x0 + arcR + 6} y={y0 - 6} fontSize={13} fill="var(--text-primary)">
        {tilt}°
      </text>
      <text x={100} y={212} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
        Side view · dashed = best
      </text>
    </svg>
  );
}

export interface ComparisonRow {
  label: string;
  detail: string;
  energy: EnergyResult;
  highlight?: boolean;
}

export function Comparison({ rows, reference }: { rows: ComparisonRow[]; reference: number }) {
  return (
    <section className="card" aria-labelledby="cmp-h">
      <h2 id="cmp-h">Compare mounting options</h2>
      <div className="table-scroll">
        <table className="data">
          <thead>
            <tr>
              <th>Option</th>
              <th>kWh / year</th>
              <th>kWh / kWp</th>
              <th>vs best fixed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className={r.highlight ? 'highlight' : undefined}>
                <td>
                  {r.label}
                  <div className="sub">{r.detail}</div>
                </td>
                <td>{fmt(r.energy.annual)}</td>
                <td>{fmt(r.energy.specificYield)}</td>
                <td>{reference > 0 ? `${r.energy.annual >= reference ? '+' : ''}${fmt((r.energy.annual / reference - 1) * 100, 1)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sub">Trackers ignore row-to-row shading and backtracking; use them as an upper bound.</div>
    </section>
  );
}
