// Reads @CardXabarBot notifications (UZCARD / HUMO card alerts). An incoming transfer looks like:
//
//   🟢 Perevod na kartu
//   ➕ 5 450.00 UZS
//   💳 ***3522
//   📍 NBU P2P HUMO UZCARD, UZ
//   🕓 27.11.26 17:32
//   💵 12 619.00 UZS
//
// Only money coming in (a "➕" amount in UZS) is a payment; spending ("➖"), other currencies and anything else are
// ignored. Amounts become whole so'm (tiyin dropped); the time is Tashkent time (UTC+5, no daylight saving).

export type CardCredit = {
  amount: number;
  cardLastFour: string;
  occurredAt: Date;
  place: string | null;
  balanceAfter: number | null;
};

/** "12 619.00" or "12 619,00" or "12619" -> 12619 (whole so'm). */
function parseSum(text: string): number | null {
  const clean = text.replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.floor(Number(clean));
}

/** "27.11.26 17:32" (Tashkent) -> Date. */
function parseTime(text: string): Date | null {
  const m = text.match(/(\d{2})\.(\d{2})\.(\d{2,4})\s+(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const [, dd, mm, yy, hh, min] = m;
  const year = yy.length === 2 ? 2000 + Number(yy) : Number(yy);
  const date = new Date(Date.UTC(year, Number(mm) - 1, Number(dd), Number(hh) - 5, Number(min)));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The incoming transfer in a notification, or null when the message is not one (spending, a balance query...). */
export function parseCardXabar(text: string): CardCredit | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const amountLine = lines.find((line) => line.startsWith("➕"));
  if (!amountLine || !/UZS\s*$/i.test(amountLine)) return null;
  const amount = parseSum(amountLine.replace(/^➕/, "").replace(/UZS\s*$/i, ""));

  const cardMatch = lines.find((line) => line.startsWith("💳"))?.match(/(\d{4})\s*$/);
  const timeLine = lines.find((line) => line.startsWith("🕓"));
  const occurredAt = timeLine ? parseTime(timeLine) : null;
  if (amount === null || amount <= 0 || !cardMatch || !occurredAt) return null;

  const placeLine = lines.find((line) => line.startsWith("📍"));
  const balanceLine = lines.find((line) => line.startsWith("💵"));
  return {
    amount,
    cardLastFour: cardMatch[1],
    occurredAt,
    place: placeLine ? placeLine.replace(/^📍\s*/, "") : null,
    balanceAfter: balanceLine ? parseSum(balanceLine.replace(/^💵/, "").replace(/UZS\s*$/i, "")) : null,
  };
}
