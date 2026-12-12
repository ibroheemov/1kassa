// Calendar months as "YYYY-MM" for Xodimlar (attendance and pay). No server imports: the page and the APIs share it.
// Dates are server/browser-local, like the attendance dates.

import { MONTHS } from "./dateRange";

/** "YYYY-MM" of a date. */
export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** A valid "YYYY-MM" no later than this month, else this month. */
export function parseMonth(value: string | null | undefined, now = new Date()): string {
  const current = monthKey(now);
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return current;
  return value > current ? current : value;
}

/** First and last moment of a month (local midnight, end of its last day). */
export function monthBounds(month: string) {
  const [year, m] = month.split("-").map(Number);
  return { start: new Date(year, m - 1, 1), end: new Date(year, m, 0, 23, 59, 59, 999) };
}

/** The month `offset` months away. */
export function shiftMonth(month: string, offset: number) {
  const [year, m] = month.split("-").map(Number);
  return monthKey(new Date(year, m - 1 + offset, 1));
}

/** "Dekabr 2026". */
export function monthLabel(month: string) {
  const [year, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${year}`;
}
