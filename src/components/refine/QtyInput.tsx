"use client";

import { createContext, useContext, useState, type InputHTMLAttributes } from "react";
import { cleanQty, parseQty } from "@/lib/qty";
import { allowsFractions } from "@/lib/units";

const FractionsContext = createContext(false);
/** Set by the shell from the store's “Kasr miqdorlar” switch. */
export const FractionsProvider = FractionsContext.Provider;
export const useFractions = () => useContext(FractionsContext);

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode">;

/**
 * A quantity kept as text. In a store without decimals it is the plain number field it always was. `unit` decides
 * whether decimals can be typed; null (a line with no unit) allows them.
 */
export function QtyInput({ value, onChange, unit, ...rest }: { value: string; onChange: (value: string) => void; unit: string | null } & Rest) {
  const fractions = useFractions();
  if (!fractions) {
    return <input {...rest} type="number" inputMode="numeric" value={value} onChange={(event) => onChange(event.target.value)} />;
  }
  const decimals = unit === null || allowsFractions(unit);
  return (
    <input
      {...rest}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      value={value}
      onChange={(event) => onChange(cleanQty(event.target.value, decimals))}
    />
  );
}

/** The same for a line kept as a number, which is never below `min` or empty: what is half typed stays in the field. */
export function QtyNumberInput({
  value,
  onChange,
  unit,
  min = 0,
  onBlur,
  ...rest
}: { value: number; onChange: (value: number) => void; unit: string; min?: number } & Omit<Rest, "min">) {
  const fractions = useFractions();
  const [draft, setDraft] = useState<string | null>(null);
  if (!fractions) {
    const least = Math.max(1, min);
    return (
      <input
        {...rest}
        onBlur={onBlur}
        type="number"
        inputMode="numeric"
        min={least}
        value={value}
        onChange={(event) => onChange(Math.max(least, Math.round(Number(event.target.value) || 1)))}
      />
    );
  }
  return (
    <QtyInput
      {...rest}
      unit={unit}
      value={draft ?? String(value)}
      onChange={(text) => {
        setDraft(text);
        const qty = parseQty(text);
        if (qty) onChange(Math.max(min, qty));
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
