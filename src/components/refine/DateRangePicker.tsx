"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { todayYmd } from "@/lib/debtBook";
import {
  MONTHS,
  WEEKDAYS,
  formatDay,
  parseDay,
  rangeLabel,
  rangePresets,
  sameRange,
  type DateRange,
} from "@/lib/dateRange";
import "./date-range.css";

// Refine Design System "DateRangePicker": quick ranges, two months side by side and manual entry, applied with
// "Qo‘llash". Days after today can't be picked: the figures it filters don't exist yet.

/** [year, month index] `offset` months from the given one. */
function shift(year: number, month: number, offset: number): [number, number] {
  const date = new Date(Date.UTC(year, month + offset, 1));
  return [date.getUTCFullYear(), date.getUTCMonth()];
}

const monthOf = (ymd: string): [number, number] => [Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1];

/** "Barcha vaqt": offered first when the page passes `allTime`, the range that covers everything it has. */
const ALL_TIME = "Barcha vaqt";

function presetsFor(today: string, allTime?: DateRange) {
  const presets = rangePresets(today);
  return allTime ? [{ label: ALL_TIME, range: allTime }, ...presets] : presets;
}

export function DateRangePicker({
  value,
  onChange,
  allTime,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  /** Adds a "Barcha vaqt" quick range: from the page's earliest record to today. */
  allTime?: DateRange;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const today = todayYmd();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div className="drp" ref={root}>
      <button
        type="button"
        className={`control control-soft control-lg drp-control${open ? " is-focus" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        <CalendarDays className="ic" size={20} aria-hidden="true" />
        <span>{allTime && sameRange(value, allTime) ? ALL_TIME : rangeLabel(value, today)}</span>
        <ChevronDown className="ic" size={16} aria-hidden="true" />
      </button>
      {/* Mounted only while open, so every opening starts from the applied range. */}
      {open && (
        <Panel
          value={value}
          today={today}
          allTime={allTime}
          onCancel={() => setOpen(false)}
          onApply={(range) => {
            onChange(range);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Panel({
  value,
  today,
  allTime,
  onCancel,
  onApply,
}: {
  value: DateRange;
  today: string;
  allTime?: DateRange;
  onCancel: () => void;
  onApply: (range: DateRange) => void;
}) {
  const [from, setFrom] = useState(value.from);
  // Null between the two clicks of a new range.
  const [to, setTo] = useState<string | null>(value.to);
  // The month on the right; the one before it is on the left.
  const [view, setView] = useState(() => monthOf(value.to));
  const draft: DateRange = { from, to: to ?? from };

  function show(range: DateRange) {
    setFrom(range.from);
    setTo(range.to);
    setView(monthOf(range.to));
  }

  function pick(day: string) {
    if (to !== null) {
      setFrom(day);
      setTo(null);
      return;
    }
    if (day < from) {
      setFrom(day);
      setTo(from);
    } else setTo(day);
  }

  return (
    <div className="cal drp-pop" role="dialog" aria-label="Davrni tanlang">
      <div className="drp-quick">
        <span className="menu-label">Tez tanlash</span>
        {presetsFor(today, allTime).map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={`menu-item${to !== null && sameRange(preset.range, draft) ? " is-active" : ""}`}
            onClick={() => show(preset.range)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="drp-months">
        {[-1, 0].map((offset) => {
          const [year, month] = shift(view[0], view[1], offset);
          return (
            <Month
              key={offset}
              year={year}
              month={month}
              today={today}
              range={draft}
              onPick={pick}
              onPrev={offset === -1 ? () => setView(shift(view[0], view[1], -1)) : undefined}
              onNext={offset === 0 ? () => setView(shift(view[0], view[1], 1)) : undefined}
              nextDisabled={`${view[0]}-${String(view[1] + 1).padStart(2, "0")}` >= today.slice(0, 7)}
            />
          );
        })}
      </div>

      <div className="drp-foot">
        <span className="drp-dates">
          {/* Keyed by the date, so picking on the calendar rewrites what was typed. */}
          <DayInput key={`from-${draft.from}`} label="Boshlanish sanasi" value={draft.from} today={today} onChange={(day) => show({ from: day, to: day > draft.to ? day : draft.to })} />
          <ArrowRight className="ic" size={16} aria-hidden="true" />
          <DayInput key={`to-${draft.to}`} label="Tugash sanasi" value={draft.to} today={today} onChange={(day) => show({ from: day < draft.from ? day : draft.from, to: day })} />
        </span>
        <span className="drp-acts">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Bekor qilish
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onApply(draft)}>
            Qo‘llash
          </button>
        </span>
      </div>
    </div>
  );
}

/** A date that can be typed as 19.11.2026; anything that is not a day up to today goes back to what it was. */
function DayInput({ label, value, today, onChange }: { label: string; value: string; today: string; onChange: (day: string) => void }) {
  const [text, setText] = useState(formatDay(value));

  function commit() {
    const day = parseDay(text);
    if (day && day <= today) {
      if (day !== value) onChange(day);
    } else setText(formatDay(value));
  }

  return (
    <span className="control control-sm drp-day">
      <input
        className="mono"
        inputMode="numeric"
        value={text}
        aria-label={label}
        placeholder="kk.oo.yyyy"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit();
        }}
      />
    </span>
  );
}

function Month({
  year,
  month,
  today,
  range,
  onPick,
  onPrev,
  onNext,
  nextDisabled,
}: {
  year: number;
  month: number;
  today: string;
  range: DateRange;
  onPick: (day: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  nextDisabled: boolean;
}) {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  return (
    <div className="drp-month">
      <div className="cal-h">
        {onPrev ? (
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Oldingi oy" onClick={onPrev}>
            <ChevronLeft className="ic" size={16} />
          </button>
        ) : (
          <span className="drp-gap" />
        )}
        <span>
          {MONTHS[month]} {year}
        </span>
        {onNext ? (
          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Keyingi oy" onClick={onNext} disabled={nextDisabled}>
            <ChevronRight className="ic" size={16} />
          </button>
        ) : (
          <span className="drp-gap" />
        )}
      </div>
      <div className="cal-g">
        {WEEKDAYS.map((day) => (
          <span key={day} className="wd">
            {day}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${prefix}-${String(i + 1).padStart(2, "0")}`;
          const edge = day === range.from || day === range.to;
          const inside = day > range.from && day < range.to;
          return (
            <button
              key={day}
              type="button"
              className={edge ? "sel" : inside ? "in" : day === today ? "today" : ""}
              aria-pressed={edge || inside}
              aria-label={formatDay(day)}
              disabled={day > today}
              onClick={() => onPick(day)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
