import { useEffect, useState } from 'react';

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  /** Multiply for display (e.g. 100 to show a 0–1 fraction as %). */
  scale?: number;
  digits?: number;
}

/** Numeric input that lets the user type freely and only commits valid, in-range numbers. */
export function NumberField({ label, value, onChange, min, max, step = 1, hint, scale = 1, digits = 4 }: Props) {
  const show = (v: number) => String(Number((v * scale).toFixed(digits)));
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = Number(text);
  const invalid = text.trim() === '' || !Number.isFinite(n) || (min !== undefined && n < min) || (max !== undefined && n > max);
  return (
    <label className="field">
      {label}
      <input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        aria-invalid={invalid}
        style={invalid ? { borderColor: 'var(--status-critical)' } : undefined}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          const ok =
            e.target.value.trim() !== '' && Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max);
          if (ok) onChange(v / scale);
        }}
        onBlur={() => setText(show(value))}
      />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}
