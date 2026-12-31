import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  azimuthAllowed,
  buildSky,
  compassLabel,
  dailyCurve,
  evaluateDualAxis,
  evaluateFixed,
  evaluateSingleAxis,
  heatmap,
  MONTH_NAMES,
  optimize,
  type Orientation,
} from './engine';
import { loadCurrentId, loadProjects, newProject, saveCurrentId, saveProjects, type Project } from './data/projects';
import { SitePanel } from './components/SitePanel';
import { SystemPanel } from './components/SystemPanel';
import { Comparison, Explorer, Recommendation, type ComparisonRow } from './components/Results';
import { Heatmap } from './components/charts/Heatmap';
import { MonthlyChart } from './components/charts/MonthlyChart';
import { DailyChart } from './components/charts/DailyChart';
import { SunPath } from './components/charts/SunPath';
import { MeasurePanel } from './components/MeasurePanel';

const OBJECTIVE_LABEL = { annual: 'whole year', winter: 'winter months', summer: 'summer months' } as const;

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [currentId, setCurrentId] = useState<string>(() => {
    const id = loadCurrentId();
    return projects.some((p) => p.id === id) ? id! : projects[0].id;
  });
  const [month, setMonth] = useState(5);
  const online = useOnline();
  const project = projects.find((p) => p.id === currentId) ?? projects[0];

  useEffect(() => saveProjects(projects), [projects]);
  useEffect(() => saveCurrentId(currentId), [currentId]);

  const update = (patch: Partial<Project>) =>
    setProjects((list) => list.map((p) => (p.id === project.id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)));
  const setOrientation = (o: Orientation) =>
    update({ orientation: { tilt: Math.round(o.tilt), azimuth: ((Math.round(o.azimuth) % 360) + 360) % 360 } });

  // Heavy work (sky, optimiser, heatmap) follows a deferred copy so typing stays responsive.
  const site = useDeferredValue(project);
  const { location, climate, horizon, system, constraints } = site;
  const sky = useMemo(() => buildSky(location, climate, horizon), [location, climate, horizon]);
  const optimum = useMemo(() => optimize(sky, system, constraints), [sky, system, constraints]);
  const optimumEnergy = useMemo(() => evaluateFixed(sky, optimum, system), [sky, optimum, system]);
  const heat = useMemo(() => heatmap(sky, system, constraints.objective), [sky, system, constraints.objective]);
  const trackers = useMemo(
    () => ({ single: evaluateSingleAxis(sky, system), dual: evaluateDualAxis(sky, system) }),
    [sky, system],
  );
  const minTiltEnergy = useMemo(() => {
    const o = { tilt: 10, azimuth: optimum.azimuth };
    if (optimum.tilt >= 10 || constraints.tiltMax < 10 || !azimuthAllowed(o.azimuth, constraints)) return null;
    return evaluateFixed(sky, o, system);
  }, [sky, optimum, system, constraints]);

  // Light work follows the live orientation so the sliders feel instant.
  const userEnergy = useMemo(() => evaluateFixed(sky, project.orientation, system), [sky, project.orientation, system]);
  const dailyOpt = useMemo(() => dailyCurve(sky, month, optimum, system), [sky, month, optimum, system]);
  const dailyUser = useMemo(() => dailyCurve(sky, month, project.orientation, system), [sky, month, project.orientation, system]);

  const equator = location.latitude >= 0 ? 180 : 0;
  const flat = useMemo(() => evaluateFixed(sky, { tilt: 0, azimuth: equator }, system), [sky, equator, system]);
  const wall = useMemo(() => evaluateFixed(sky, { tilt: 90, azimuth: equator }, system), [sky, equator, system]);
  const rows: ComparisonRow[] = [
    { label: 'Best fixed', detail: `${optimum.tilt}° · ${optimum.azimuth}° ${compassLabel(optimum.azimuth)}`, energy: optimumEnergy, highlight: true },
    {
      label: 'Your orientation',
      detail: `${project.orientation.tilt}° · ${project.orientation.azimuth}° ${compassLabel(project.orientation.azimuth)}`,
      energy: userEnergy,
    },
    { label: 'Flat', detail: '0° (horizontal)', energy: flat },
    {
      label: 'Vertical wall',
      detail: `90° facing ${compassLabel(equator)}`,
      energy: wall,
    },
    { label: 'Single-axis tracker', detail: 'N–S axis, ±60°', energy: trackers.single },
    { label: 'Dual-axis tracker', detail: 'always faces the sun', energy: trackers.dual },
  ];

  const addProject = () => {
    const p = newProject(`Site ${projects.length + 1}`);
    p.location = { ...project.location };
    setProjects([...projects, p]);
    setCurrentId(p.id);
  };
  const deleteProject = () => {
    if (!confirm(`Delete "${project.name}"? This cannot be undone.`)) return;
    const rest = projects.filter((p) => p.id !== project.id);
    const next = rest.length ? rest : [newProject('Site 1')];
    setProjects(next);
    setCurrentId(next[0].id);
  };

  const exportCsv = () => {
    const lines = [
      `# SolarOrientor expected production — ${project.name}`,
      `# location,${location.latitude},${location.longitude}`,
      `# climate,${climate.label}`,
      `# system_kwp,${system.kwp},losses,${system.losses}`,
      `# best_orientation,tilt ${optimum.tilt},azimuth ${optimum.azimuth}`,
      `# your_orientation,tilt ${project.orientation.tilt},azimuth ${project.orientation.azimuth}`,
      'month,ghi_kwh_m2_day,best_kwh,yours_kwh',
      ...MONTH_NAMES.map(
        (m, i) => `${m},${sky.monthlyGhi[i].toFixed(2)},${optimumEnergy.monthly[i].toFixed(1)},${userEnergy.monthly[i].toFixed(1)}`,
      ),
      `Year,,${optimumEnergy.annual.toFixed(0)},${userEnergy.annual.toFixed(0)}`,
    ];
    download(`${slug(project.name)}-expected.csv`, lines.join('\n'), 'text/csv');
  };
  const exportJson = () => download(`${slug(project.name)}.solarorientor.json`, JSON.stringify(project, null, 2), 'application/json');

  return (
    <>
      <header className="app-header">
        <div className="brand">
          <img src="/icon.svg" alt="" />
          SolarOrientor
        </div>
        <select value={project.id} onChange={(e) => setCurrentId(e.target.value)} aria-label="Site" style={{ width: 'auto', maxWidth: 200 }}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={project.name}
          aria-label="Site name"
          onChange={(e) => update({ name: e.target.value })}
          style={{ width: 160 }}
        />
        <button onClick={addProject}>+ New site</button>
        <button onClick={deleteProject}>Delete</button>
        <span className="header-spacer" />
        <button onClick={exportCsv}>Export CSV</button>
        <button onClick={exportJson}>Export project</button>
        <span className={`badge ${online ? 'online' : 'offline'}`}>{online ? 'Online' : 'Offline — all features work'}</span>
      </header>

      <main className="layout">
        <div className="inputs">
          <SitePanel project={project} online={online} modelGhi={sky.monthlyGhi} onChange={update} />
          <SystemPanel
            system={project.system}
            constraints={project.constraints}
            onSystem={(system) => update({ system })}
            onConstraints={(constraints) => update({ constraints })}
          />
        </div>
        <div className="results">
          <Recommendation
            optimum={optimum}
            energy={optimumEnergy}
            minTiltEnergy={minTiltEnergy}
            climate={climate}
            objectiveLabel={OBJECTIVE_LABEL[constraints.objective]}
            onApply={() => setOrientation(optimum)}
          />
          <Explorer
            orientation={project.orientation}
            optimum={optimum}
            energy={userEnergy}
            optimumEnergy={optimumEnergy}
            onChange={setOrientation}
          />
          <MeasurePanel
            location={project.location}
            recommended={optimum}
            horizon={project.horizon}
            onUseOrientation={setOrientation}
            onHorizon={(h) => update({ horizon: h })}
          />
          <Heatmap data={heat} optimum={optimum} user={project.orientation} onPick={setOrientation} />
          <div className="grid-2">
            <MonthlyChart optimum={optimumEnergy.monthly} user={userEnergy.monthly} />
            <DailyChart month={month} onMonth={setMonth} optimum={dailyOpt} user={dailyUser} />
          </div>
          <div className="grid-2">
            <SunPath sky={sky} horizon={horizon} />
            <Comparison rows={rows} reference={optimumEnergy.annual} />
          </div>
        </div>
      </main>
      <footer className="footer">
        Typical-year simulation · solar position NOAA · diffuse Erbs/Collares-Pereira–Rabl · sky Hay–Davies. Everything runs on this
        device; data is stored locally.
      </footer>
    </>
  );
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site';
