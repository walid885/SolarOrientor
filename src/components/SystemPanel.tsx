import type { Constraints, Objective, SystemSpec } from '../engine';
import { NumberField } from './NumberField';

interface Props {
  system: SystemSpec;
  constraints: Constraints;
  onSystem: (s: SystemSpec) => void;
  onConstraints: (c: Constraints) => void;
}

const OBJECTIVES: { id: Objective; label: string }[] = [
  { id: 'annual', label: 'Whole year' },
  { id: 'winter', label: 'Winter' },
  { id: 'summer', label: 'Summer' },
];

export function SystemPanel({ system, constraints, onSystem, onConstraints }: Props) {
  const c = constraints;
  return (
    <>
      <section className="card" aria-labelledby="cons-h">
        <h2 id="cons-h">4 · Installation constraints</h2>
        <div className="field">
          <span className="sub">Maximise production for</span>
          <div className="seg" role="group" aria-label="Objective">
            {OBJECTIVES.map((o) => (
              <button key={o.id} aria-pressed={c.objective === o.id} onClick={() => onConstraints({ ...c, objective: o.id })}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <NumberField label="Tilt min °" value={c.tiltMin} min={0} max={c.tiltMax} onChange={(tiltMin) => onConstraints({ ...c, tiltMin })} />
          <NumberField label="Tilt max °" value={c.tiltMax} min={c.tiltMin} max={90} onChange={(tiltMax) => onConstraints({ ...c, tiltMax })} />
        </div>
        <div className="row">
          <NumberField label="Azimuth from °" value={c.azMin} min={0} max={360} onChange={(azMin) => onConstraints({ ...c, azMin })} />
          <NumberField label="Azimuth to °" value={c.azMax} min={0} max={360} onChange={(azMax) => onConstraints({ ...c, azMax })} />
        </div>
        <div className="sub">
          Example: a roof facing 200° with a 25° pitch → tilt 25–25, azimuth 200–200. Use 0–360 for a free-standing
          mount. A sector like 300 → 60 wraps through North.
        </div>
      </section>

      <section className="card" aria-labelledby="sys-h">
        <h2 id="sys-h">5 · PV system</h2>
        <div className="row">
          <NumberField label="Peak power kWp" value={system.kwp} min={0.1} max={100000} step={0.1} onChange={(kwp) => onSystem({ ...system, kwp })} />
          <NumberField
            label="System losses %"
            value={system.losses}
            scale={100}
            digits={1}
            min={0}
            max={50}
            onChange={(losses) => onSystem({ ...system, losses })}
          />
        </div>
        <div className="row">
          <NumberField
            label="Temp. coeff. %/°C"
            value={system.tempCoeff}
            scale={100}
            digits={2}
            step={0.01}
            min={-1}
            max={0}
            onChange={(tempCoeff) => onSystem({ ...system, tempCoeff })}
          />
          <NumberField label="NOCT °C" value={system.noct} min={30} max={60} onChange={(noct) => onSystem({ ...system, noct })} />
        </div>
        <NumberField
          label="Ground albedo"
          value={system.albedo}
          min={0}
          max={1}
          step={0.05}
          hint="Grass 0.2 · concrete 0.3 · white roof 0.6 · snow 0.8"
          onChange={(albedo) => onSystem({ ...system, albedo })}
        />
      </section>
    </>
  );
}
