import type { DateRange } from "@/lib/dateRange";
import { tr } from "@/lib/i18n/runtime";
import type { ReportData } from "@/lib/reports";
import { type Cell, type Sheet, count, day, percent, saveWorkbook, som } from "./sheetCells";

/** The Xarajat panel as two sheets: every entry, then the totals by category and source. */
export function expenseSheets(data: ReportData<"expenses">, paidFrom: (method: string) => string): [Sheet, Sheet] {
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
  return [
    { name: tr("Xarajatlar"), widths: [12, 22, 44, 20, ...(withBranch ? [18] : []), 16], rows: list },
    { name: tr("Xarajat xulosasi"), widths: [26, 16, 16, 10], rows: totals },
  ];
}

export async function exportExpenses(data: ReportData<"expenses">, period: DateRange, paidFrom: (method: string) => string) {
  await saveWorkbook(expenseSheets(data, paidFrom), `xarajatlar-${period.from}_${period.to}.xlsx`);
}
