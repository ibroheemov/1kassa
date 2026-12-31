"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Loader2 } from "lucide-react";
import { avClass, initials, readError } from "../mijozlar/shared";
import "../sotuvlar.css";
import "../yetkazib.css";
import "./xodimlar.css";

export { avClass, initials, readError };

export type SalaryType = "MONTHLY" | "DAILY" | "HOURLY";

export function salaryUnit(type: string) {
  return type === "DAILY" ? "kun" : type === "HOURLY" ? "soat" : "oy";
}

export function Avatar({
  id,
  name,
  photoUrl,
  size = "sm",
}: {
  id: string;
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md";
}) {
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt="" className={`xd-photo xd-photo-${size}`} />;
  }
  return <span className={`av av-${size} ${avClass(id)}`}>{initials(name)}</span>;
}

export type HeroTone = "primary" | "secondary" | "info" | "brand" | "danger";

/** Gradient stat card, same as the hero cards on Sotuvlar and Yetkazib beruvchilar. */
export function Hero({
  tone,
  label,
  value,
  unit,
  foot,
  action,
}: {
  tone: HeroTone;
  label: string;
  value: ReactNode;
  unit?: string;
  foot?: ReactNode;
  /** A small button in the card's top-right corner (e.g. edit the balance). */
  action?: ReactNode;
}) {
  return (
    <div className={`card kpi sv-kpi sv-hero sv-hero-${tone}`}>
      {action && <div className="sv-hero-action">{action}</div>}
      <div className="sv-kpi-body">
        <span className="kpi-label">{label}</span>
        <span className="kpi-val">
          {value}
          {unit && <small>{unit}</small>}
        </span>
        {foot && <span className="kpi-foot">{foot}</span>}
      </div>
    </div>
  );
}

// The four Xodimlar hero card gradients (sotuvlar.css .sv-hero-primary / -info / -secondary / -brand), first to last.
const HERO_ICON_COLORS = [
  ["#4F8CFF", "#1744B5"],
  ["#5CC6FF", "#0A58A6"],
  ["#B692FF", "#5E34C2"],
  ["#FF6B9B", "#C70F4B"],
] as const;

/** Show/hide toggle icon for the hero cards: the four cards fanned out while shown, stacked while hidden. */
export function HeroCardsIcon({ open, size = 24 }: { open: boolean; size?: number }) {
  const id = useId();
  const angles = open ? [-27, -9, 9, 27] : [-12, -4, 4, 12];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" className="xd-cards-ic">
      <defs>
        {HERO_ICON_COLORS.map(([from, to], i) => (
          <linearGradient key={i} id={`${id}-${i}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        ))}
      </defs>
      {angles.map((angle, i) => (
        <rect
          key={i}
          x="7.5"
          y="5"
          width="9"
          height="13"
          rx="2"
          fill={`url(#${id}-${i})`}
          style={{ transform: `rotate(${angle}deg)` }}
        />
      ))}
    </svg>
  );
}

/** Small segmented switch (period filters). */
export function PeriodSwitch<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  options: [T, string][];
  ariaLabel: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map(([key, label]) => (
        <button
          type="button"
          key={key}
          role="radio"
          aria-checked={value === key}
          className={value === key ? "is-active" : ""}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Compact select for filter bars. */
export function FilterSelect({
  value,
  onChange,
  ariaLabel,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="control control-soft control-lg xd-select rfm-select">
      <select aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown className="ic" size={14} />
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

/** 24-hour "HH:MM" picker ("" = not set). <input type="time"> follows the browser locale and often shows AM/PM. */
export function TimeSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [h = "", m = ""] = value ? value.split(":") : [];
  function update(nextH: string, nextM: string) {
    if (!nextH && !nextM) return onChange("");
    onChange(`${nextH || "00"}:${nextM || "00"}`);
  }
  return (
    <div className="xd-time" role="group" aria-label={label}>
      <span className="control rfm-select">
        <select aria-label={`${label}: soat`} value={h} onChange={(event) => update(event.target.value, m)}>
          <option value="">--</option>
          {HOURS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <ChevronDown className="ic" size={16} />
      </span>
      <b>:</b>
      <span className="control rfm-select">
        <select aria-label={`${label}: daqiqa`} value={m} onChange={(event) => update(h, event.target.value)}>
          <option value="">--</option>
          {MINUTES.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <ChevronDown className="ic" size={16} />
      </span>
    </div>
  );
}

/**
 * Keeps only what can still become a valid 24-hour "HHMM": the first hour digit 3-9 gets a leading 0, an hour above 23
 * is refused, a minute above 59 is refused, and at most four digits are kept.
 */
function sanitizeTimeDigits(raw: string): string {
  let out = "";
  for (const ch of raw.replace(/\D/g, "")) {
    if (out.length >= 4) break;
    if (out.length === 0) out = ch > "2" ? `0${ch}` : ch;
    else if (out.length === 1) {
      if (out[0] === "2" && ch > "3") continue;
      out += ch;
    } else if (out.length === 2) {
      if (ch > "5") continue;
      out += ch;
    } else out += ch;
  }
  return out;
}

function showTime(digits: string) {
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/** Typed 24-hour time ("HH:MM", "" = not set). Hours above 23 and minutes above 59 can't be entered. */
export function TimeInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [text, setText] = useState(value);

  function handle(raw: string) {
    const digits = sanitizeTimeDigits(raw);
    const shown = showTime(digits);
    setText(shown);
    // The parent only ever sees a complete time or nothing.
    onChange(digits.length === 4 ? shown : "");
  }

  // Leaving the field completes a partial time: "09" -> "09:00", "09:3" -> "09:30".
  function finish() {
    const digits = sanitizeTimeDigits(text);
    if (digits.length === 2 || digits.length === 3) handle(digits.padEnd(4, "0"));
    else if (digits.length < 2) handle("");
  }

  return (
    <span className="control">
      <input
        className="mono"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="09:00"
        maxLength={5}
        aria-label={label}
        value={text}
        onChange={(event) => handle(event.target.value)}
        onBlur={finish}
      />
    </span>
  );
}

export function Loading() {
  return (
    <div className="empty">
      <Loader2 className="ic xd-spin" size={24} />
    </div>
  );
}

/** GET helper: `loading` is true until the response for the current url has arrived; `reload()` refetches in place. */
export function useApi<T>(url: string) {
  const [state, setState] = useState<{ url: string; data: T | null; error: string }>({
    url: "",
    data: null,
    error: "",
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setState({ url, data, error: "" });
      })
      .catch(() => {
        if (!cancelled) setState({ url, data: null, error: "Ma’lumotlarni yuklab bo‘lmadi" });
      });
    return () => {
      cancelled = true;
    };
  }, [url, tick]);

  const ready = state.url === url;
  return {
    data: ready ? state.data : null,
    loading: !ready,
    error: ready ? state.error : "",
    reload: () => setTick((t) => t + 1),
  };
}

export function localDateKey(value: Date | string) {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function hhmm(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const lines = rows.map((row) => row.map(csvCell).join(","));
  const blob = new Blob(["\ufeff" + [header.map(csvCell).join(","), ...lines].join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const PAGE_SIZES = [10, 20, 50];

/** Client-side paging for a list that is already filtered. */
export function usePaged<T>(items: T[]) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, totalPages);
  return {
    rows: items.slice((current - 1) * pageSize, current * pageSize),
    total: items.length,
    page: current,
    setPage,
    pageSize,
    setPageSize: (size: number) => {
      setPageSize(size);
      setPage(1);
    },
    totalPages,
    rangeStart: items.length === 0 ? 0 : (current - 1) * pageSize + 1,
    rangeEnd: Math.min(items.length, current * pageSize),
  };
}

type Paged = ReturnType<typeof usePaged>;

/** Table footer: range + pager on the left, export + rows-per-page on the right (same as Yetkazib beruvchilar). */
export function TableFoot({ paged, noun, onExport }: { paged: Paged; noun: string; onExport?: () => void }) {
  if (paged.total === 0) return null;
  const pages: number[] = [];
  for (let p = Math.max(1, paged.page - 2); p <= Math.min(paged.totalPages, paged.page + 2); p++) pages.push(p);
  return (
    <div className="sv-foot">
      <div className="yb-foot-start">
        <span className="t-caption">
          {paged.rangeStart}–{paged.rangeEnd} / {paged.total} ta {noun}
        </span>
        {paged.totalPages > 1 && (
          <div className="pager" role="navigation" aria-label="Sahifalar">
            <button
              type="button"
              disabled={paged.page <= 1}
              onClick={() => paged.setPage(paged.page - 1)}
              aria-label="Oldingi sahifa"
            >
              <ChevronLeft className="ic" size={16} />
            </button>
            {pages.map((p) => (
              <button
                type="button"
                key={p}
                className={p === paged.page ? "is-active" : ""}
                aria-current={p === paged.page ? "page" : undefined}
                onClick={() => paged.setPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              disabled={paged.page >= paged.totalPages}
              onClick={() => paged.setPage(paged.page + 1)}
              aria-label="Keyingi sahifa"
            >
              <ChevronRight className="ic" size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="yb-foot-end">
        {onExport && (
          <button type="button" className="btn btn-outline" onClick={onExport}>
            <Download className="ic" size={16} />
            Yuklab olish
          </button>
        )}
        <div className="control control-soft yb-size">
          <select
            aria-label="Sahifadagi qatorlar soni"
            value={paged.pageSize}
            onChange={(event) => paged.setPageSize(Number(event.target.value))}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} qator
              </option>
            ))}
          </select>
          <ChevronDown className="ic" size={14} />
        </div>
      </div>
    </div>
  );
}


/**
 * Show/hide state of a page's summary cards, remembered on this device under `key`. `ref` goes on the cards' wrapper:
 * it is marked ready after the first paint, so a page that opens with the cards hidden doesn't play the collapse.
 */
export function useKpiToggle(key: string) {
  const event = `${key}:change`;
  const hidden = useSyncExternalStore(
    (onChange) => {
      window.addEventListener(event, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(event, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => localStorage.getItem(key) === "1",
    () => false,
  );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => ref.current?.setAttribute("data-ready", ""));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const setHidden = (next: boolean) => {
    localStorage.setItem(key, next ? "1" : "0");
    window.dispatchEvent(new Event(event));
  };
  return { hidden, setHidden, ref };
}
