import type { CellObject, WorkSheet } from "xlsx";

// Cells for the Excel files of Moliya -> Hisobot: numbers stay numbers and dates stay dates, so they can be added up,
// sorted and filtered.

export type Cell = string | CellObject;
export type Sheet = { name: string; widths: number[]; rows: Cell[][] };

const number = (v: number, z?: string): CellObject => ({ t: "n", v, ...(z ? { z } : {}) });
export const som = (value: number) => number(value, "#,##0");
export const usd = (value: number) => number(value, "#,##0.00");
export const percent = (value: number) => number(value, "0.0%");
export const count = (value: number) => number(value);
/** A real Excel date (days since 1900), the same in any time zone. */
export const day = (ymd: string) => number(Date.parse(ymd) / 86400000 + 25569, "dd\\.mm\\.yyyy");

/** Puts the sheets into one workbook, in order. */
export async function workbook(sheets: Sheet[]) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  for (const { name, widths, rows } of sheets) {
    const sheet: WorkSheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = widths.map((wch) => ({ wch }));
    // The longest name Excel takes.
    XLSX.utils.book_append_sheet(book, sheet, name.slice(0, 31));
  }
  return book;
}

export async function saveWorkbook(sheets: Sheet[], file: string) {
  const [XLSX, book] = await Promise.all([import("xlsx"), workbook(sheets)]);
  XLSX.writeFile(book, file);
}
