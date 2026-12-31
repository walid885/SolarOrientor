import { useEffect, useRef, useState } from 'react';
import {
  formatHorizon,
  genericClimate,
  MONTH_NAMES,
  parseHorizon,
  parseMonthlyTable,
  parseNasaPower,
  type ClimateProfile,
  type HorizonPoint,
  type Location,
} from '../engine';
import { fetchNasaClimate, readGps, type Project } from '../data/projects';
import { NumberField } from './NumberField';

interface Props {
  project: Project;
  online: boolean;
  /** Monthly GHI the model is currently using (derived from the generic sky if no data). */
  modelGhi: number[];
  onChange: (patch: Partial<Project>) => void;
}

export function SitePanel({ project, online, modelGhi, onChange }: Props) {
  return (
    <>
      <LocationCard location={project.location} onChange={(location) => onChange({ location })} />
      <ClimateCard
        climate={project.climate}
        location={project.location}
        online={online}
        modelGhi={modelGhi}
        onChange={(climate) => onChange({ climate })}
      />
      <HorizonCard horizon={project.horizon} onChange={(horizon) => onChange({ horizon })} />
    </>
  );
}

function LocationCard({ location, onChange }: { location: Location; onChange: (l: Location) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const useGps = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const p = await readGps();
      onChange({ latitude: p.latitude, longitude: p.longitude, altitude: p.altitude ?? location.altitude });
      setMsg({ ok: true, text: `GPS fix ±${Math.round(p.accuracy)} m` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card m-first" aria-labelledby="loc-h">
      <div className="card-head">
        <h2 id="loc-h">1 · Location</h2>
        <button className="primary" onClick={useGps} disabled={busy}>
          {busy ? 'Locating…' : '📍 Use GPS'}
        </button>
      </div>
      <div className="row">
        <NumberField
          label="Latitude °"
          value={location.latitude}
          min={-90}
          max={90}
          step={0.0001}
          onChange={(latitude) => onChange({ ...location, latitude })}
        />
        <NumberField
          label="Longitude °"
          value={location.longitude}
          min={-180}
          max={180}
          step={0.0001}
          onChange={(longitude) => onChange({ ...location, longitude })}
        />
      </div>
      {msg && <div className={msg.ok ? 'ok' : 'error'}>{msg.text}</div>}
      <div className="sub">North and East positive. GPS works without internet on phones and tablets.</div>
    </section>
  );
}

function ClimateCard({
  climate,
  location,
  online,
  modelGhi,
  onChange,
}: {
  climate: ClimateProfile;
  location: Location;
  online: boolean;
  modelGhi: number[];
  onChange: (c: ClimateProfile) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const download = async () => {
    setBusy(true);
    setErr(null);
    try {
      onChange(await fetchNasaClimate(location));
    } catch (e) {
      setErr(`Download failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
    setErr(null);
    try {
      const text = await file.text();
      let c: ClimateProfile;
      try {
        c = parseNasaPower(JSON.parse(text));
      } catch (jsonErr) {
        if (text.trim().startsWith('{')) throw jsonErr;
        c = parseMonthlyTable(text);
      }
      onChange({ ...c, label: `${c.label} — ${file.name}`, source: 'file' });
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  // The table always shows GHI (kWh/m²/day); for a generic sky, the values that sky implies.
  const ghi = climate.ghi ?? modelGhi;
  const setMonth = (key: 'ghi' | 'tAir', m: number, v: number) => {
    const next: ClimateProfile = {
      source: 'manual',
      label: 'Manual monthly values',
      ghi: [...ghi],
      tAir: [...climate.tAir],
    };
    next[key]![m] = v;
    onChange(next);
  };

  return (
    <section className="card" aria-labelledby="clim-h">
      <div className="card-head">
        <h2 id="clim-h">2 · Weather &amp; climate</h2>
      </div>
      <div className="sub">
        Using: <b style={{ color: 'var(--text-primary)' }}>{climate.label}</b>
        {climate.fetchedAt && <> · saved {new Date(climate.fetchedAt).toLocaleDateString()}</>}
      </div>
      {climate.source === 'generic' && (
        <div className="notice">
          No site weather loaded. The best orientation is still reliable (it follows the sun's geometry), but energy
          totals are only indicative. Load data below — once loaded it is stored and works offline.
        </div>
      )}
      <div className="row">
        <button onClick={download} disabled={!online || busy} title={online ? '' : 'Needs internet once'}>
          {busy ? 'Downloading…' : '⬇ NASA POWER data'}
        </button>
        <button onClick={() => fileRef.current?.click()}>📄 Import file</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.csv,.txt"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importFile(f);
            e.target.value = '';
          }}
        />
      </div>
      {!online && <div className="sub">Offline: import a file, type the values, or keep the generic sky.</div>}
      {err && <div className="error">{err}</div>}

      {climate.source === 'generic' && (
        <NumberField
          label="Generic sky clearness (0.3 cloudy – 0.7 desert)"
          value={climate.kt?.[0] ?? 0.5}
          min={0.2}
          max={0.8}
          step={0.05}
          onChange={(kt) => onChange(genericClimate(kt, climate.tAir[0]))}
        />
      )}

      <details>
        <summary>Monthly values (edit by hand)</summary>
        <div className="month-grid">
          <span />
          <span className="sub">GHI kWh/m²/day</span>
          <span className="sub">Air temp °C</span>
          {MONTH_NAMES.map((name, m) => (
            <MonthRow
              key={name}
              name={name}
              ghi={ghi[m]}
              t={climate.tAir[m]}
              onGhi={(v) => setMonth('ghi', m, v)}
              onT={(v) => setMonth('tAir', m, v)}
            />
          ))}
        </div>
        <div className="sub" style={{ marginTop: 6 }}>
          Files accepted: NASA POWER climatology JSON, or a CSV/text with 12 rows of “GHI[, temperature]”.
        </div>
        {climate.source !== 'generic' && (
          <button className="link" onClick={() => onChange(genericClimate())}>
            Reset to generic sky
          </button>
        )}
      </details>
    </section>
  );
}

function MonthRow(props: { name: string; ghi: number; t: number; onGhi: (v: number) => void; onT: (v: number) => void }) {
  return (
    <>
      <span>{props.name}</span>
      <input
        type="number"
        inputMode="decimal"
        step={0.1}
        min={0}
        max={15}
        aria-label={`${props.name} GHI`}
        placeholder="—"
        defaultValue={Number.isFinite(props.ghi) ? Number(props.ghi.toFixed(2)) : ''}
        key={`g${props.ghi}`}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== '' && v >= 0 && v <= 15 && v !== props.ghi) props.onGhi(v);
        }}
      />
      <input
        type="number"
        inputMode="decimal"
        step={0.5}
        aria-label={`${props.name} temperature`}
        defaultValue={Number(props.t.toFixed(1))}
        key={`t${props.t}`}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== '' && v > -60 && v < 60 && v !== props.t) props.onT(v);
        }}
      />
    </>
  );
}

function HorizonCard({ horizon, onChange }: { horizon: HorizonPoint[]; onChange: (h: HorizonPoint[]) => void }) {
  const [text, setText] = useState(formatHorizon(horizon));
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  // Points can also arrive from the phone's skyline capture: refresh unless the user is typing.
  useEffect(() => {
    if (!editing) setText(formatHorizon(horizon));
  }, [horizon, editing]);
  const apply = () => {
    try {
      const h = parseHorizon(text);
      setErr(null);
      onChange(h);
      setText(formatHorizon(h));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <section className="card" aria-labelledby="hz-h">
      <h2 id="hz-h">3 · Obstacles (skyline)</h2>
      <div className="sub">
        Buildings, trees or hills that hide the sun, as <code>azimuth:elevation</code> pairs in degrees (azimuth from
        North: 90 = East, 180 = South). Measure on site with a compass and an inclinometer app.
      </div>
      <textarea
        value={text}
        placeholder="e.g. 100:0, 120:25, 150:25, 160:0"
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          apply();
        }}
        aria-label="Horizon profile"
      />
      {err ? <div className="error">{err}</div> : <div className="sub">{horizon.length} skyline points · see the sun-path chart.</div>}
    </section>
  );
}
