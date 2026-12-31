/** For XLSX.read. Without `raw` the library reads the text of a CSV itself, and makes 37 of "3,7". */
export const SHEET_OPTIONS = { type: "array", raw: true } as const;

/**
 * A number from a spreadsheet cell, which may be text: "12 500 so'm", "3,7", "1,200", "1.234,50"; 0 when it isn't one.
 * A lone comma before exactly three digits groups thousands, as in "1,200"; otherwise it starts the decimals.
 */
export function sheetNumber(cell: unknown): number {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : 0;
  // Excel writes a long number to CSV as "1,5E+05".
  if (/^\s*-?\d+([.,]\d+)?e[+-]?\d+\s*$/i.test(String(cell))) return Number(String(cell).replace(",", "."));
  let text = String(cell ?? "").replace(/[^\d.,-]/g, "").replace(/[.,]+$/, "");
  const comma = text.lastIndexOf(",");
  const point = text.lastIndexOf(".");
  if (comma >= 0 && point >= 0) {
    // Both: the later one starts the decimals.
    text = comma > point ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  } else if (/^-?[1-9]\d{0,2}(,\d{3})+$/.test(text) || /^-?[1-9]\d{0,2}(\.\d{3}){2,}$/.test(text)) {
    text = text.replace(/[.,]/g, "");
  } else {
    text = text.replace(",", ".");
  }
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}
