"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import "./date-picker.css";

// Refine Design System "DatePicker": a field with a calendar icon and a mono date, opening a
// single-date calendar (prev/next month, Mo–Su, ringed today, "Today" and "Select" in the footer).

const MONTHS = [
  "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];
const WEEKDAYS = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function toYmd(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseYmd(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function formatLabel(value: string) {
  const date = parseYmd(value);
  return date ? `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}` : "";
}

type DatePickerProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Earliest selectable day (YYYY-MM-DD); earlier days are shown but disabled. */
  min?: string;
  placeholder?: string;
  className?: string;
};

export function DatePicker({ id, value, onChange, min, placeholder = "Sanani tanlang", className = "" }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Month on screen and the day picked inside the calendar (applied by "Tanlash").
  const initial = parseYmd(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());
  const [pending, setPending] = useState(value);

  const todayYmd = toYmd(new Date());

  function toggle() {
    if (!open) {
      const base = parseYmd(value) ?? new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
      setPending(value);
    }
    setOpen(!open);
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  // 6 weeks starting on the Monday on or before the 1st, like the design.
  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(viewYear, viewMonth, 1 - offset + index);
      return { date, ymd: toYmd(date), outside: date.getMonth() !== viewMonth };
    });
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function pickToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    if (!min || todayYmd >= min) setPending(todayYmd);
  }

  function apply() {
    if (!pending) return;
    onChange(pending);
    setOpen(false);
  }

  return (
    <div className={`dp ${className}`} ref={rootRef}>
      <button
        type="button"
        id={id}
        className={`control control-soft control-lg dp-control${open ? " is-focus" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
      >
        <CalendarDays className="ic" size={20} aria-hidden="true" />
        <span className={`dp-value mono${value ? "" : " is-empty"}`}>{value ? formatLabel(value) : placeholder}</span>
      </button>

      {open && (
        <div className="cal dp-pop" role="dialog" aria-label="Sanani tanlang">
          <div className="cal-h">
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Oldingi oy" onClick={() => shiftMonth(-1)}>
              <ChevronLeft className="ic" size={16} />
            </button>
            <span>
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Keyingi oy" onClick={() => shiftMonth(1)}>
              <ChevronRight className="ic" size={16} />
            </button>
          </div>

          <div className="cal-g">
            {WEEKDAYS.map((day) => (
              <span className="wd" key={day}>
                {day}
              </span>
            ))}
            {cells.map(({ date, ymd, outside }) => {
              const disabled = outside || (!!min && ymd < min);
              const classes = [
                outside ? "out" : "",
                !outside && ymd === todayYmd && ymd !== pending ? "today" : "",
                !outside && ymd === pending ? "sel" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  type="button"
                  key={ymd}
                  className={classes}
                  disabled={disabled}
                  aria-pressed={ymd === pending}
                  aria-label={formatLabel(ymd)}
                  onClick={() => setPending(ymd)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="dp-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={pickToday}>
              Bugun
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={apply} disabled={!pending}>
              Tanlash
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
