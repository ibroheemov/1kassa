import { todayYmd } from "@/lib/debtBook";
import type { DateRange } from "@/lib/dateRange";
import { tr } from "@/lib/i18n/runtime";
import type { ReportData, ReportKind } from "@/lib/reports";
import type { getFinanceReport } from "@/lib/stats";
import { totalCells } from "@/lib/units";
import { readError } from "../xodimlar/shared";
import { expenseSheets } from "./exportExpenses";
import { type Cell, type Sheet, count, day, percent, saveWorkbook, som, usd } from "./sheetCells";

// The whole Hisobot page as one Excel file: the profit card and payment methods first, then a sheet per report.

type Summary = Awaited<ReturnType<typeof getFinanceReport>> & { branch: string | null };
export type FullReport = { summary: Summary } & { [K in ReportKind]: ReportData<K> };

const UNSOLD_FOR = 60;
const KINDS: ReportKind[] = ["compare", "money", "top", "categories", "below-cost", "unsold", "running-out", "losses", "expenses", "installments"];

const head = (...names: string[]) => names.map((name) => tr(name));
const share = (value: number, of: number): Cell => (of > 0 ? percent(value / of) : "");

function summarySheet({ summary: s, compare: { now, before, previous } }: FullReport, period: DateRange): Sheet {
  const compared = (label: string, value: number, old: number, cell: (value: number) => Cell): Cell[] => [
    tr(label),
    cell(value),
    cell(old),
    cell(value - old),
    old ? percent((value - old) / Math.abs(old)) : "",
  ];
  const paid = s.paymentBreakdown.reduce((sum, p) => sum + p.amount, 0);
  return {
    name: tr("Xulosa"),
    widths: [34, 20, 20, 18, 12],
    rows: [
      [tr("Filial"), s.branch ?? tr("Barcha filiallar")],
      ["", ...head("Boshlanishi", "Tugashi")],
      [tr("Tanlangan davr"), day(period.from), day(period.to)],
      [tr("Oldingi davr"), day(previous.from), day(previous.to)],
      [],
      head("Ko‘rsatkich", "Tanlangan davr", "Oldingi davr", "Farqi", "Farqi, %"),
      compared("Tushum", now.revenue, before.revenue, som),
      [tr("Sotilgan tovar tannarxi"), som(s.cogs)],
      compared("Xarajat", now.expense, before.expense, som),
      [tr("Hisobdan chiqarilgan tovar"), som(s.writtenOff)],
      [tr("Kassa kamomadi"), som(s.cashShortage)],
      compared("Sof foyda", now.netProfit, before.netProfit, som),
      [tr("Marja"), share(s.netProfit, s.revenue)],
      compared("Sotuvlar soni", now.sales, before.sales, count),
      compared("O‘rtacha chek", now.average, before.average, som),
      [],
      head("To‘lov usullari", "Summa (so‘m)", "Ulushi"),
      ...[...s.paymentBreakdown].sort((a, b) => b.amount - a.amount).map((p) => [tr(p.method), som(p.amount), share(p.amount, paid)]),
      [tr("Jami"), som(paid), share(paid, paid)],
      [],
      // These don't follow the chosen period.
      [tr("Hozirgi holat"), day(todayYmd())],
      [tr("Pul holati, kechikkan nasiyalar, sotilmayotgan va tugab qolayotgan tovarlar shu kungi holatni ko‘rsatadi.")],
    ],
  };
}

function moneySheet({ money: m }: FullReport): Sheet {
  const total = (value: number): Cell[] => [tr("Jami"), som(value)];
  return {
    name: tr("Pul holati"),
    widths: [36, 18, 18],
    rows: [
      head("Kassa va kartadagi pul", "Summa (so‘m)"),
      [tr("Naqd"), som(m.cash)],
      [tr("Karta"), som(m.card)],
      total(m.cash + m.card),
      [],
      head("Sizga berishlari kerak", "Summa (so‘m)"),
      [tr("Nasiya (barcha filiallar)"), som(m.installments)],
      [tr("Qarz daftari"), som(m.debtBook)],
      [tr("Hamkor to‘lov tizimlari"), som(m.thirdParty)],
      total(m.installments + m.debtBook + m.thirdParty),
      [],
      head("Siz berishingiz kerak", "Summa (so‘m)", "Shundan dollarda ($)"),
      ...m.suppliers.map((s) => [s.name, som(s.som), s.usd ? usd(s.usd) : ""]),
      [tr("Xaqdorlar"), som(m.prepaid)],
      total(m.suppliersTotal + m.prepaid),
    ],
  };
}

function installmentSheet({ installments: i }: FullReport): Sheet {
  return {
    name: tr("Nasiya"),
    widths: [32, 20, 18, 16],
    rows: [
      head("Shu davrda yig‘ildi", "Soni", "Summa (so‘m)"),
      [tr("Oylik to‘lovlar"), count(i.monthlyCount), som(i.monthly)],
      [tr("Boshlang‘ich to‘lovlar"), count(i.contracts), som(i.down)],
      [tr("Jami"), "", som(i.monthly + i.down)],
      [],
      head("Hozir kechikkanlar", "Telefon", "Kechikkan summa (so‘m)", "Necha kun"),
      ...i.late.map((c) => [c.name, c.phone ?? "", som(c.overdue), count(c.days)]),
      [tr("Jami"), "", som(i.overdue)],
    ],
  };
}

function lossSheet({ losses: l }: FullReport): Sheet {
  return {
    name: tr("Yo‘qotishlar"),
    widths: [12, 34, 24, 22, 18],
    rows: [
      head("Sana", "Hisobdan chiqarilgan tovar", "Sabab", "Kim", "Summa (so‘m)"),
      ...l.goods.map((g) => [day(g.date), g.name, tr(g.reason), g.by, som(g.amount)]),
      [tr("Jami"), "", "", "", som(l.goodsTotal)],
      [],
      // Here as the count found it: minus is a shortage.
      head("Sana", "Kassa farqlari", "", "Kim", "Farqi (so‘m)"),
      ...l.cash.map((c) => [day(c.date), c.drawer, tr(c.difference < 0 ? "Kam chiqdi" : "Ortiq chiqdi"), c.by, som(c.difference)]),
      // Not `-cashTotal`, which would show "-0".
      [tr("Jami"), "", "", "", som(0 - l.cashTotal)],
    ],
  };
}

export function reportSheets(all: FullReport, period: DateRange, paidFrom: (method: string) => string): Sheet[] {
  const { summary, top, categories, unsold } = all;
  const cheap = all["below-cost"];
  const low = all["running-out"];
  const [sold, soldUnit] = totalCells(top.sold);
  return [
    summarySheet(all, period),
    ...expenseSheets(all.expenses, paidFrom),
    {
      name: tr("Mahsulotlar"),
      widths: [44, 12, 10, 18, 18, 10],
      rows: [
        head("Mahsulot", "Sotilgan", "Birlik", "Tushum (so‘m)", "Foyda (so‘m)", "Marja"),
        ...top.byProfit.map((r) => [r.name, count(r.qty), tr(r.unit), som(r.revenue), som(r.profit), share(r.profit, r.revenue)]),
        [tr("Jami"), count(sold), tr(soldUnit), som(top.byProfit.reduce((sum, r) => sum + r.revenue, 0)), som(top.profit)],
      ],
    },
    {
      name: tr("Toifalar bo‘yicha foyda"),
      widths: [32, 18, 18, 10],
      rows: [
        head("Toifa", "Tushum (so‘m)", "Foyda (so‘m)", "Marja"),
        ...categories.rows.map((r) => [r.name, som(r.revenue), som(r.profit), share(r.profit, r.revenue)]),
        [tr("Jami"), som(categories.revenue), som(categories.profit), share(categories.profit, categories.revenue)],
      ],
    },
    {
      name: tr("Tannarxdan arzon savdolar"),
      widths: [12, 44, 22, 10, 10, 16, 16, 16],
      rows: [
        head("Sana", "Mahsulot", "Sotuvchi", "Soni", "Birlik", "Narxi (so‘m)", "Tannarx (so‘m)", "Zarar (so‘m)"),
        ...cheap.rows.map((r) => [day(r.date), r.name, r.seller ?? "", count(r.qty), tr(r.unit), som(r.price), som(r.cost), som(r.loss)]),
        [tr("Jami"), "", "", "", "", "", "", som(cheap.loss)],
      ],
    },
    // Only when there are any: what the warning on the profit card lists.
    ...(summary.uncosted.length
      ? [
          {
            name: tr("Tannarxi kiritilmagan"),
            widths: [44, 12, 10, 18],
            rows: [
              head("Mahsulot", "Sotilgan", "Birlik", "Tushum (so‘m)"),
              ...summary.uncosted.map((p) => [p.name, count(p.qty), tr(p.unit), som(p.amount)]),
              [tr("Jami"), "", "", som(summary.uncosted.reduce((sum, p) => sum + p.amount, 0))],
            ],
          },
        ]
      : []),
    moneySheet(all),
    installmentSheet(all),
    lossSheet(all),
    {
      name: tr("Sotilmayotgan tovarlar"),
      widths: [44, 12, 10, 18, 16],
      rows: [
        head("Mahsulot", "Qoldiq", "Birlik", "Tannarx bo‘yicha (so‘m)", "Oxirgi savdo"),
        ...unsold.rows.map((r) => [r.name, count(r.qty), tr(r.unit), som(r.value), r.lastSold ? day(r.lastSold) : tr("Hali sotilmagan")]),
        [tr("Jami"), "", "", som(unsold.value)],
        [],
        [tr(`${unsold.days} kundan beri sotilmagan mahsulotlar.`)],
      ],
    },
    {
      name: tr("Tugab qolayotgan tovarlar"),
      widths: [44, 12, 10, 22, 20],
      rows: [
        head("Mahsulot", "Qoldiq", "Birlik", "30 kunda sotilgan", "Necha kunga yetadi"),
        ...low.rows.map((r) => [r.name, count(r.qty), tr(r.unit), count(r.sold), r.daysLeft === null ? "" : count(r.daysLeft)]),
      ],
    },
  ];
}

async function read(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function exportReport(period: DateRange, paidFrom: (method: string) => string) {
  const dates = `from=${period.from}&to=${period.to}`;
  const all: Record<string, unknown> = { summary: await read(`/api/finance/report?${dates}`) };
  // A few at a time: each goes through the period's sales, and the tills are selling meanwhile.
  for (let i = 0; i < KINDS.length; i += 3) {
    await Promise.all(
      KINDS.slice(i, i + 3).map(async (kind) => {
        all[kind] = await read(`/api/finance/reports/${kind}?${dates}&days=${UNSOLD_FOR}&full=1`);
      }),
    );
  }
  await saveWorkbook(reportSheets(all as FullReport, period, paidFrom), `hisobot-${period.from}_${period.to}.xlsx`);
}
