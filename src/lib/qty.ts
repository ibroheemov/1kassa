// Quantities: whole pieces, or up to 3 decimals of a kg, a metre and so on. They are ordinary numbers, so whatever is
// added up or taken away has to be rounded again (0.1 + 0.2). Money stays in whole so'm. No server imports.

const STEPS = 1000;
/** The most a quantity column takes. */
export const MAX_QTY = 2_147_483_647;

export function roundQty(qty: number) {
  // `+ 0` turns -0 into 0.
  return Math.round(qty * STEPS) / STEPS + 0;
}

/** What `qty` costs at `price` each, in whole so'm. The till, the server and the receipt must all count a line this way. */
export function lineTotal(price: number, qty: number) {
  if (Number.isInteger(qty)) return Math.round(price * qty) + 0;
  // Counted in thousandths: 1150 × 0.35 is 402.49999999999994 otherwise, and would round down.
  return Math.round((price * Math.round(qty * STEPS)) / STEPS) + 0;
}

export function sumQty(lines: { qty: number }[]) {
  return roundQty(lines.reduce((sum, line) => sum + line.qty, 0));
}

/** A sent quantity that is a whole number the database can keep. */
export function isWholeQty(qty: unknown): qty is number {
  return typeof qty === "number" && Number.isInteger(qty) && Math.abs(qty) <= MAX_QTY;
}

/**
 * What a quantity field keeps of what is typed: digits and one point ("2,5" becomes "2.5"). Where only whole ones are
 * allowed the point stays and nothing follows it: were it dropped, "3,5" would turn into 35.
 */
export function cleanQty(typed: string, decimals: boolean) {
  const text = typed.includes(".") ? typed.replace(/,/g, "") : typed.replace(",", ".");
  const [whole, ...rest] = text.replace(/[^\d.]/g, "").split(".");
  return rest.length > 0 ? `${whole || "0"}.${decimals ? rest.join("").slice(0, 3) : ""}` : whole;
}

/** A typed quantity, with a point or a comma before the decimals ("2,5"); null when it isn't one. */
export function parseQty(text: string): number | null {
  const typed = text.replace(/\s/g, "").replace(",", ".");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(typed)) return null;
  const qty = roundQty(Number(typed));
  return qty <= MAX_QTY ? qty : null;
}

/** 1234.5 → "1,234.5", grouped like formatNumber, which would drop the decimals. */
export function formatQty(qty: number) {
  const [whole, decimals] = Math.abs(roundQty(qty)).toString().split(".");
  return (roundQty(qty) < 0 ? "-" : "") + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (decimals ? `.${decimals}` : "");
}
