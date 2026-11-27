import { useEffect, useId, useState } from 'react';
import { nf, parseDe } from './format';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  decimals?: number;
  hint?: string;
  onChange: (v: number) => void;
}

/** Slider und Zahleneingabe (Komma oder Punkt) teilen sich denselben Wert. */
export function NumberField({ label, value, min, max, step, unit, decimals = 2, hint, onChange }: Props) {
  const id = useId();
  const [text, setText] = useState(nf(decimals).format(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(nf(decimals).format(value));
  }, [value, editing, decimals]);

  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  return (
    <div className="field">
      <label htmlFor={`${id}-n`} className="field-label">
        {label}
      </label>
      <div className="field-row">
        <input
          type="range"
          aria-label={`${label} (Regler)`}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          id={`${id}-n`}
          type="text"
          inputMode="decimal"
          className="num"
          value={text}
          onFocus={() => setEditing(true)}
          onChange={(e) => {
            setText(e.target.value);
            const n = parseDe(e.target.value);
            if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
          }}
          onBlur={(e) => {
            const n = parseDe(e.target.value);
            if (Number.isFinite(n)) onChange(clamp(n));
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        <span className="unit">{unit}</span>
      </div>
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}