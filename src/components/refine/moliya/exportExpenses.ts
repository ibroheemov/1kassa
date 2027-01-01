import type { CellObject } from "xlsx";
import type { DateRange } from "@/lib/dateRange";
import { tr } from "@/lib/i18n/runtime";
import type { ReportData } from "@/lib/reports";

type Cell = string | CellObject;

const som = (value: number): CellObject => ({ t: "n", v: value, z: "#,##0" });
const percent = (value: number): CellObject => ({ t: "n", v: value, z: "0.0%" });
const count = (value: number): CellObject => ({ t: "n", v: value });
/** A real Excel date (days since 1900), so the column sorts and filters as dates in any time zone. */
const day = (ymd: string): CellObject => ({ t: "n", v: Date.parse(ymd) / 86400000 + 25569, z: "dd\\.mm\\.yyyy" });

/** The Xarajat panel as a workbook: every entry on the first sheet, the totals by category and source on the second. */
export async function expensesBook(data: ReportData<"expenses">, paidFrom: (method: string) => string) {
  const XLSX = await import("xlsx");
  const category = (name: string | null) => name ?? tr("Toifasiz");
  const entries = data.categories
    .flatMap((c) => c.entries.map((e) => ({ ...e, category: category(c.name) })))
    .sort((a, b) => b.date.localeCompare(a.date));
  // Named only when all branches are shown together.
  const withBranch = entries.some((e) => e.branch);

  const list: Cell[][] = [
    [tr("Sana"), tr("Toifa"), tr("Izoh"), tr("Qayerdan to‘landi"), ...(withBranch ? [tr("Filial")] : []), tr("Summa (so‘m)")],
    ...entries.map((e) => [day(e.date), e.category, e.note ?? "", tr(paidFrom(e.method)), ...(withBranch ? [e.branch ?? ""] : []), som(e.amount)]),
    [tr("Jami"), "", "", "", ...(withBranch ? [""] : []), som(data.total)],
  ];
  const listSheet = XLSX.utils.aoa_to_sheet(list);
  listSheet["!cols"] = [12, 22, 44, 20, ...(withBranch ? [18] : []), 16].map((wch) => ({ wch }));

  const share = (amount: number) => percent(data.total ? amount / data.total : 0);
  const head = (title: string) => [tr(title), tr("Yozuvlar soni"), tr("Summa (so‘m)"), tr("Ulushi")];
  const total = [tr("Jami"), count(entries.length), som(data.total), share(data.total)];
  const totals: Cell[][] = [
    head("Toifa"),
    ...data.categories.map((c) => [category(c.name), count(c.count), som(c.amount), share(c.amount)]),
    total,
    [],
    head("Qayerdan to‘landi"),
    ...data.methods.map((m) => [tr(paidFrom(m.method)), count(m.count), som(m.amount), share(m.amount)]),
    total,
  ];
  const totalsSheet = XLSX.utils.aoa_to_sheet(totals);
  totalsSheet["!cols"] = [26, 16, 16, 10].map((wch) => ({ wch }));

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, listSheet, tr("Xarajatlar"));
  XLSX.utils.book_append_sheet(book, totalsSheet, tr("Xulosa"));
  return book;
}

export async function exportExpenses(data: ReportData<"expenses">, period: DateRange, paidFrom: (method: string) => string) {
  const [XLSX, book] = await Promise.all([import("xlsx"), expensesBook(data, paidFrom)]);
  XLSX.writeFile(book, `xarajatlar-${period.from}_${period.to}.xlsx`);
}
