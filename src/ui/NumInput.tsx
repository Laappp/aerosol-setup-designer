import { useEffect, useState } from 'react';

/** Number field that keeps what the user is typing and reports only valid values. */
export function NumInput({
  value,
  onChange,
  min,
  step,
  placeholder,
  allowEmpty,
  list,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  step?: number;
  placeholder?: string;
  allowEmpty?: boolean;
  list?: string;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));

  useEffect(() => {
    setText((cur) => {
      const parsed = cur.trim() === '' ? null : parseFloat(cur);
      return parsed === value ? cur : value === null ? '' : String(value);
    });
  }, [value]);

  return (
    <input
      type="number"
      value={text}
      min={min}
      step={step ?? 'any'}
      placeholder={placeholder}
      list={list}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === '') {
          if (allowEmpty) onChange(null);
          return;
        }
        const v = parseFloat(t);
        if (Number.isFinite(v) && (min === undefined || v >= min)) onChange(v);
      }}
    />
  );
}
