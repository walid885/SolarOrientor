import type { ReactNode } from 'react';

/** "Nice" axis ticks from 0 (or min) to at least max. */
export function niceTicks(max: number, count = 5, min = 0): number[] {
  const span = Math.max(max - min, 1e-9);
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.999; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

export const fmt = (v: number, digits = 0) =>
  v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Tooltip positioned in percent of the chart's viewBox so it tracks the responsive SVG. */
export function Tooltip({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) {
  const left = Math.min(88, Math.max(12, (x / w) * 100));
  return (
    <div className="tooltip" style={{ left: `${left}%`, top: `${(y / h) * 100}%` }} role="status">
      {children}
    </div>
  );
}

export function Swatch({ color }: { color: string }) {
  return <span className="swatch" style={{ background: color }} />;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <Swatch color={i.color} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export const C = {
  opt: 'var(--series-1)',
  user: 'var(--series-2)',
  third: 'var(--series-3)',
  grid: 'var(--grid)',
  axis: 'var(--axis)',
  surface: 'var(--surface-1)',
  text: 'var(--text-secondary)',
};
