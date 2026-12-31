// The arithmetic of a store's own installment contracts. No server imports: the till's preview, the pages and the
// API all use the same numbers. Dates are calendar days (YYYY-MM-DD).

import { installmentUnitPrice } from "./installment";
import { lineTotal } from "./qty";

export type Due = { seq: number; date: string; amount: number };
export type DueState = "PAID" | "PARTIAL" | "OVERDUE" | "TODAY" | "UPCOMING";
export type DueRow = Due & { paid: number; state: DueState };

/** The same day of the month `months` later; the month's last day when it is shorter (31 Jan -> 28 Feb -> 31 Mar). */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}

/** A real calendar day written as YYYY-MM-DD. */
export function isYmd(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Equal monthly parts in whole so'm; what doesn't divide goes into the last one. */
export function buildSchedule(financed: number, months: number, firstDate: string): Due[] {
  const part = Math.floor(financed / months);
  return Array.from({ length: months }, (_, i) => ({
    seq: i + 1,
    date: addMonths(firstDate, i),
    amount: i === months - 1 ? financed - part * (months - 1) : part,
  }));
}

/** Each month's state when `paid` has come in so far, covering the oldest month first. */
export function scheduleRows(dues: Due[], paid: number, today: string): DueRow[] {
  let left = paid;
  return [...dues]
    .sort((a, b) => a.seq - b.seq)
    .map((due) => {
      const covered = Math.min(due.amount, Math.max(0, left));
      left -= covered;
      const state: DueState =
        covered >= due.amount
          ? "PAID"
          : due.date < today
            ? "OVERDUE"
            : due.date === today
              ? "TODAY"
              : covered > 0
                ? "PARTIAL"
                : "UPCOMING";
      return { ...due, paid: covered, state };
    });
}

export type InstallmentLine = { unitPrice: number; qty: number; markups: unknown };

/**
 * What an installment of `months` costs: each unit price raised by its product's markup, then the discount.
 * A `markupPercent` typed at the sale replaces every product's own.
 */
export function installmentTotals(lines: InstallmentLine[], months: number, discount: number, markupPercent?: number) {
  const base = lines.reduce((sum, l) => sum + lineTotal(l.unitPrice, l.qty), 0) - discount;
  const total = lines.reduce((sum, l) => sum + lineTotal(installmentUnitPrice(l.unitPrice, markupPercent === undefined ? l.markups : { [months]: markupPercent }, months), l.qty), 0) - discount;
  return { base, total };
}
