// Employee working days, as ISO weekday numbers: 1 = Monday ... 7 = Sunday.

export const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/** Short Uzbek names, Monday first. */
export const WEEKDAY_LABELS: Record<number, string> = {
  1: "Du",
  2: "Se",
  3: "Chor",
  4: "Pay",
  5: "Ju",
  6: "Sha",
  7: "Yak",
};

/** Full names, for accessible labels. */
export const WEEKDAY_NAMES: Record<number, string> = {
  1: "Dushanba",
  2: "Seshanba",
  3: "Chorshanba",
  4: "Payshanba",
  5: "Juma",
  6: "Shanba",
  7: "Yakshanba",
};

/** Valid, unique, sorted ISO weekdays from untrusted input; null when it is not an array or has no valid day. */
export function normalizeWorkDays(input: unknown): number[] | null {
  if (!Array.isArray(input)) return null;
  const days = [...new Set(input.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort(
    (a, b) => a - b,
  );
  return days.length ? days : null;
}

/** ISO weekday (1-7) of a date in local time. */
export function isoWeekday(date: Date): number {
  return date.getDay() === 0 ? 7 : date.getDay();
}
