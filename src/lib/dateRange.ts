// Date ranges for the shared DateRangePicker. No server imports: the picker, the pages and the APIs use the same
// rules. A range is two calendar days (YYYY-MM-DD, both included) in the store's time zone.

export type DateRange = { from: string; to: string };

export const MONTHS = [
  "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];
export const WEEKDAYS = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** `days` after `ymd` (negative: before). */
export function addDays(ymd: string, days: number) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

/** "19.11.2026" */
export const formatDay = (ymd: string) => ymd.split("-").reverse().join(".");

/** A typed "19.11.2026" (or "19/11/2026") as YYYY-MM-DD; null when it is not a real day. */
export function parseDay(text: string): string | null {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text.trim());
  if (!match) return null;
  const ymd = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  const date = new Date(`${ymd}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && iso(date) === ymd ? ymd : null;
}

/** The month `offset` months from the one `today` is in; it never runs past today. */
export function monthRange(today: string, offset: number): DateRange {
  const [year, month] = today.split("-").map(Number);
  const from = iso(new Date(Date.UTC(year, month - 1 + offset, 1)));
  const end = iso(new Date(Date.UTC(year, month + offset, 0)));
  return { from, to: end > today ? today : end };
}

/** "Noyabr", with the year when it is not today's. */
function monthName(ymd: string, today: string) {
  const name = MONTHS[Number(ymd.slice(5, 7)) - 1];
  return ymd.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${ymd.slice(0, 4)}`;
}

/** The ready ranges, this month and the last one first, each with its name ("Shu oy · Dekabr"). */
export function rangePresets(today: string): { label: string; range: DateRange }[] {
  const yesterday = addDays(today, -1);
  const thisMonth = monthRange(today, 0);
  const lastMonth = monthRange(today, -1);
  return [
    { label: `Shu oy · ${monthName(thisMonth.from, today)}`, range: thisMonth },
    { label: `O‘tgan oy · ${monthName(lastMonth.from, today)}`, range: lastMonth },
    { label: "Bugun", range: { from: today, to: today } },
    { label: "Kecha", range: { from: yesterday, to: yesterday } },
    { label: "Oxirgi 7 kun", range: { from: addDays(today, -6), to: today } },
    { label: "Oxirgi 30 kun", range: { from: addDays(today, -29), to: today } },
  ];
}

export const sameRange = (a: DateRange, b: DateRange) => a.from === b.from && a.to === b.to;

/** What the picker shows for a range: a month with its name, a preset's label, or the two dates. */
export function rangeLabel(range: DateRange, today: string) {
  const [year, month] = range.from.split("-").map(Number);
  const [nowYear, nowMonth] = today.split("-").map(Number);
  const offset = (year - nowYear) * 12 + (month - nowMonth);
  if (offset <= 0 && sameRange(range, monthRange(today, offset))) {
    const name = `${MONTHS[month - 1]} ${year}`;
    return offset === 0 ? `Shu oy · ${name}` : offset === -1 ? `O‘tgan oy · ${name}` : name;
  }
  const preset = rangePresets(today).find((p) => sameRange(p.range, range));
  if (preset) return preset.label;
  return range.from === range.to ? formatDay(range.from) : `${formatDay(range.from)} – ${formatDay(range.to)}`;
}

/**
 * The period a range is compared with. A month, or the month so far, goes against the same days of the month before;
 * anything else against as many days right before it.
 */
export function previousRange({ from, to }: DateRange): DateRange {
  const [year, month] = from.split("-").map(Number);
  if (from.endsWith("-01") && from !== to && from.slice(0, 7) === to.slice(0, 7)) {
    const start = iso(new Date(Date.UTC(year, month - 2, 1)));
    const lastDay = addDays(from, -1);
    if (addDays(to, 1).endsWith("-01")) return { from: start, to: lastDay };
    const sameDay = `${start.slice(0, 7)}-${to.slice(8)}`;
    return { from: start, to: sameDay > lastDay ? lastDay : sameDay };
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return { from: addDays(from, -days), to: addDays(from, -1) };
}
