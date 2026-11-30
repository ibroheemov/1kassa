// Manual thousand-grouping instead of Intl.NumberFormat: Node's ICU data for
// "uz-UZ" can differ from the browser's, which causes SSR/client hydration
// mismatches. This is deterministic on both sides.
export function formatNumber(amount: number) {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const digits = Math.abs(rounded).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + grouped;
}

export function formatSom(amount: number) {
  return formatNumber(amount) + " so'm";
}

/**
 * Whole numbers as usual; from one million up a short suffix: "M" for millions, "B" for billions.
 * 1,720,000 → "1.72M", 15,505,800,000 → "15.51B", 999,999 stays "999,999".
 */
export function formatCompact(amount: number) {
  const abs = Math.abs(amount);
  if (abs < 1_000_000) return formatNumber(amount);
  const [divisor, suffix] = abs >= 1_000_000_000 ? [1_000_000_000, "B"] : [1_000_000, "M"];
  let value = Math.round((abs / divisor) * 100) / 100;
  let unit = suffix;
  // 999.999M rounds up to 1000M: show it as 1B instead.
  if (unit === "M" && value >= 1000) {
    value = Math.round((abs / 1_000_000_000) * 100) / 100;
    unit = "B";
  }
  const [whole, fraction] = value.toString().split(".");
  return `${amount < 0 ? "-" : ""}${formatNumber(Number(whole))}${fraction ? "." + fraction : ""}${unit}`;
}

export function formatUsd(somAmount: number, usdRate: number) {
  return `$${(somAmount / usdRate).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

export function formatDate(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function formatDateTime(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function daysBetween(a: Date, b: Date) {
  const ms = a.getTime() - b.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}
