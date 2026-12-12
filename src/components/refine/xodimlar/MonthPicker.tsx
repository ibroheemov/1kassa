"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthKey, monthLabel, shiftMonth } from "@/lib/month";

/** Steps through calendar months ("‹ Dekabr 2026 ›"); never past the current one, since pay isn't earned yet. */
export function MonthPicker({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const current = monthKey(new Date());
  const isCurrent = value >= current;
  return (
    <div className="control control-soft control-lg xd-month" role="group" aria-label="Oy">
      <button type="button" className="xd-month-step" onClick={() => onChange(shiftMonth(value, -1))} aria-label="Oldingi oy">
        <ChevronLeft className="ic" size={20} />
      </button>
      <span className="xd-month-label">
        {isCurrent ? "Shu oy · " : ""}
        {monthLabel(value)}
      </span>
      <button
        type="button"
        className="xd-month-step"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={isCurrent}
        aria-label="Keyingi oy"
      >
        <ChevronRight className="ic" size={20} />
      </button>
    </div>
  );
}
