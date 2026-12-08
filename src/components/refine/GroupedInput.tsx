"use client";

import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

// Number input with a thousands separator ("3,400,000"). The state keeps the plain digits ("3400000"),
// so saving and the calculations are unchanged; only what the person sees is grouped.
export function groupDigits(raw: string) {
  const [int, dec] = raw.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return dec === undefined ? grouped : `${grouped}.${dec}`;
}

export function GroupedInput({
  value,
  onChange,
  decimal = false,
  autoFocus = false,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
  autoFocus?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // Put the caret back after the same number of digits, since grouping changes the text length.
  useLayoutEffect(() => {
    if (caret.current !== null && ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  function handle(event: React.ChangeEvent<HTMLInputElement>) {
    const typed = event.target.value;
    const pos = event.target.selectionStart ?? typed.length;
    const keep = decimal ? /[\d.]/ : /\d/;
    let clean = "";
    let digitsBefore = 0;
    for (let i = 0; i < typed.length; i++) {
      const ch = typed[i];
      if (!keep.test(ch)) continue;
      if (ch === "." && clean.includes(".")) continue;
      clean += ch;
      if (i < pos) digitsBefore++;
    }
    const shown = groupDigits(clean);
    let idx = 0;
    let seen = 0;
    while (idx < shown.length && seen < digitsBefore) {
      if (shown[idx] !== ",") seen++;
      idx++;
    }
    caret.current = idx;
    onChange(clean);
  }

  return (
    <input
      {...rest}
      ref={ref}
      autoFocus={autoFocus}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      value={groupDigits(value)}
      onChange={handle}
    />
  );
}
