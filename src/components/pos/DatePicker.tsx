"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import "./date-picker.css";

// Refine Design System "DatePicker": a field with a calendar icon and a mono date, opening a
// single-date calendar (prev/next month, Mo–Su, ringed today, "Today" in the footer). Clicking a day sets it.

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
  /** Latest selectable day (YYYY-MM-DD). */
  max?: string;
  placeholder?: string;
  className?: string;
  /** For a field inside a scrolling panel: the calendar floats over the page instead of being clipped by the panel. */
  floating?: boolean;
};

export function DatePicker({ id, value, onChange, min, max, placeholder = "Sanani tanlang", className = "", floating = false }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // Month on screen.
  const initial = parseYmd(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  const todayYmd = toYmd(new Date());

  function toggle() {
    if (!open) {
      const base = parseYmd(value) ?? new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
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

  // A floating calendar is placed against the field: below it, or above when there is no room, and it follows scrolling.
  useLayoutEffect(() => {
    if (!open || !floating) return;
    function place() {
      const field = rootRef.current?.getBoundingClientRect();
      const pop = popRef.current;
      if (!field || !pop) return;
      const gap = 8;
      const height = pop.offsetHeight;
      const below = field.bottom + gap;
      const top = below + height <= window.innerHeight - gap ? below : Math.max(gap, field.top - gap - height);
      pop.style.top = `${top}px`;
      pop.style.left = `${Math.max(gap, Math.min(field.left, window.innerWidth - pop.offsetWidth - gap))}px`;
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, floating, viewMonth]);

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

  // A click on a day is the choice: it is set and the calendar closes.
  function pick(day: string) {
    onChange(day);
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
        <div ref={popRef} className={`cal dp-pop${floating ? " is-floating" : ""}`} role="dialog" aria-label="Sanani tanlang">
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
              const disabled = outside || (!!min && ymd < min) || (!!max && ymd > max);
              const classes = [
                outside ? "out" : "",
                !outside && ymd === todayYmd && ymd !== value ? "today" : "",
                !outside && ymd === value ? "sel" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  type="button"
                  key={ymd}
                  className={classes}
                  disabled={disabled}
                  aria-pressed={ymd === value}
                  aria-label={formatLabel(ymd)}
                  onClick={() => pick(ymd)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="dp-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => pick(todayYmd)} disabled={!!min && todayYmd < min}>
              Bugun
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
