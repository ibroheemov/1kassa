// The extra reports of Moliya -> Hisobot. Each is loaded only when its tile is opened. Period reports take the page's
// date range; the others describe things as they are now. `branchId` null means all branches.

import { prisma } from "./prisma";
import { FIRST_COUNT_FROM } from "./cashHandover";
import { todayYmd, ymd } from "./debtBook";
import { previousRange, type DateRange } from "./dateRange";
import { listContracts } from "./installmentPlans";
import { getFinanceReport, isExpense, rangeInstants } from "./stats";
import { inStockWhere, withBranchStock } from "./stock";
import { WRITE_OFF_REASON_LABEL } from "./writeOff";
import { lineTotal, roundQty } from "./qty";
import { totalOf } from "./units";

const DAY = 86400000;
/** On the page long lists are cut to this many rows; totals always cover everything. */
const LIMIT = 100;

/** `full` lifts the limits on lists, for the Excel files. */
type Where = { storeId: string; branchId: string | null; full?: boolean };
const listed = <T>(at: Where, rows: T[], most = LIMIT) => (at.full ? rows : rows.slice(0, most));
const branchOf = ({ branchId }: Where) => (branchId ? { branchId } : {});

/** Sold lines of a period with what was really got for them: a receipt's discount is spread over its lines by value. */
async function soldLines(at: Where, range: DateRange) {
  const sales = await prisma.sale.findMany({
    where: { storeId: at.storeId, ...branchOf(at), canceled: false, createdAt: rangeInstants(range) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      total: true,
      createdAt: true,
      soldBy: { select: { name: true } },
      items: {
        select: { id: true, productId: true, name: true, qty: true, unit: true, price: true, costPrice: true, product: { select: { category: { select: { name: true } } } } },
      },
    },
  });
  return sales.flatMap((sale) => {
    const listed = sale.items.reduce((sum, i) => sum + lineTotal(i.price, i.qty), 0);
    const ratio = listed > 0 ? sale.total / listed : 1;
    return sale.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.name,
      category: i.product.category?.name ?? "Toifasiz",
      qty: i.qty,
      unit: i.unit,
      costPrice: i.costPrice,
      unitPrice: i.price * ratio,
      revenue: lineTotal(i.price, i.qty) * ratio,
      cost: lineTotal(i.costPrice, i.qty),
      date: ymd(sale.createdAt),
      seller: sale.soldBy?.name ?? null,
    }));
  });
}

async function compare(at: Where, range: DateRange) {
  const previous = previousRange(range);
  const figures = async (period: DateRange) => {
    const [report, sales] = await Promise.all([
      getFinanceReport(at.storeId, period, at.branchId),
      prisma.sale.aggregate({
        where: { storeId: at.storeId, ...branchOf(at), canceled: false, layawayOrderId: null, createdAt: rangeInstants(period) },
        _count: true,
        _sum: { total: true },
      }),
    ]);
    return {
      revenue: report.revenue,
      netProfit: report.netProfit,
      expense: report.expense,
      sales: sales._count,
      average: sales._count ? Math.round((sales._sum.total ?? 0) / sales._count) : 0,
    };
  };
  const [now, before] = await Promise.all([figures(range), figures(previous)]);
  return { previous, now, before };
}

async function money(at: Where) {
  const where = { storeId: at.storeId, ...branchOf(at) };
  const [ledger, handed, credits, debts, thirdParty, receipts, layaway] = await Promise.all([
    prisma.ledgerEntry.groupBy({ by: ["method", "direction"], where: { ...where, method: { in: ["CASH", "CARD"] } }, _sum: { amount: true } }),
    prisma.cashHandover.aggregate({ where: { ...where, status: "APPROVED" }, _sum: { cashAmount: true, difference: true } }),
    // Customers and their nasiya are shared by the store's branches.
    prisma.creditLedger.findMany({ where: { storeId: at.storeId }, select: { totalAmount: true, paidAmount: true } }),
    prisma.debtEntry.findMany({ where: { ...where, canceledAt: null }, select: { totalAmount: true, paidAmount: true } }),
    prisma.thirdPartySettlement.aggregate({ where: { ...where, received: false }, _sum: { amount: true } }),
    prisma.goodsReceipt.findMany({
      where: { ...where, paymentMethod: "CREDIT" },
      select: { supplierId: true, totalCost: true, paidAmount: true, currency: true, costUsd: true, paidUsd: true, supplier: { select: { name: true } } },
    }),
    prisma.layawayOrder.aggregate({ where: { ...where, status: "ACTIVE" }, _sum: { paidAmount: true } }),
  ]);
  const sum = (method: "CASH" | "CARD", direction: "IN" | "OUT") =>
    ledger.find((e) => e.method === method && e.direction === direction)?._sum.amount ?? 0;
  const left = (rows: { totalAmount: number; paidAmount: number }[]) => rows.reduce((s, r) => s + Math.max(0, r.totalAmount - r.paidAmount), 0);

  const suppliers = new Map<string, { name: string; som: number; usd: number }>();
  for (const r of receipts) {
    const som = Math.max(0, r.totalCost - r.paidAmount);
    const usd = r.currency === "usd" ? Math.max(0, (r.costUsd ?? 0) - r.paidUsd) : 0;
    if (!som && !usd) continue;
    const row = suppliers.get(r.supplierId) ?? { name: r.supplier.name, som: 0, usd: 0 };
    row.som += som;
    row.usd += usd;
    suppliers.set(r.supplierId, row);
  }
  const supplierRows = [...suppliers.values()].sort((a, b) => b.som - a.som);

  return {
    // The same running balances as Moliya -> Kirim/Chiqim.
    cash: sum("CASH", "IN") - sum("CASH", "OUT") - (handed._sum.cashAmount ?? 0) + (handed._sum.difference ?? 0),
    card: sum("CARD", "IN") - sum("CARD", "OUT"),
    installments: left(credits),
    debtBook: left(debts),
    thirdParty: thirdParty._sum.amount ?? 0,
    suppliersTotal: supplierRows.reduce((s, r) => s + r.som, 0),
    suppliersUsd: Math.round(supplierRows.reduce((s, r) => s + r.usd, 0) * 100) / 100,
    suppliers: listed(at, supplierRows),
    // Xaqdorlar: customers have paid for goods they have not received yet.
    prepaid: layaway._sum.paidAmount ?? 0,
  };
}

async function topProducts(at: Where, range: DateRange) {
  const products = new Map<string, { name: string; qty: number; unit: string; revenue: number; profit: number }>();
  for (const line of await soldLines(at, range)) {
    const row = products.get(line.productId) ?? { name: line.name, qty: 0, unit: line.unit, revenue: 0, profit: 0 };
    row.qty = roundQty(row.qty + line.qty);
    row.revenue += line.revenue;
    row.profit += line.revenue - line.cost;
    products.set(line.productId, row);
  }
  const rows = [...products.values()].map((r) => ({ ...r, revenue: Math.round(r.revenue), profit: Math.round(r.profit) }));
  return {
    count: rows.length,
    profit: rows.reduce((s, r) => s + r.profit, 0),
    sold: totalOf(rows),
    byProfit: listed(at, [...rows].sort((a, b) => b.profit - a.profit), 20),
    byQty: listed(at, [...rows].sort((a, b) => b.qty - a.qty || b.profit - a.profit), 20),
  };
}

async function categories(at: Where, range: DateRange) {
  const groups = new Map<string, { name: string; revenue: number; profit: number }>();
  for (const line of await soldLines(at, range)) {
    const row = groups.get(line.category) ?? { name: line.category, revenue: 0, profit: 0 };
    row.revenue += line.revenue;
    row.profit += line.revenue - line.cost;
    groups.set(line.category, row);
  }
  const rows = [...groups.values()]
    .map((r) => ({ name: r.name, revenue: Math.round(r.revenue), profit: Math.round(r.profit) }))
    .sort((a, b) => b.profit - a.profit);
  return { rows, revenue: rows.reduce((s, r) => s + r.revenue, 0), profit: rows.reduce((s, r) => s + r.profit, 0) };
}

async function belowCost(at: Where, range: DateRange) {
  // A product with no cost price cannot be told from a free one, so it is left out (the profit card warns about those).
  const lines = (await soldLines(at, range)).filter((l) => l.costPrice > 0 && l.unitPrice <= l.costPrice);
  const rows = lines.map((l) => ({
    id: l.id,
    name: l.name,
    date: l.date,
    seller: l.seller,
    qty: l.qty,
    unit: l.unit,
    price: Math.round(l.unitPrice),
    cost: l.costPrice,
    loss: Math.round(l.cost - l.revenue),
  }));
  return { count: rows.length, loss: rows.reduce((s, r) => s + r.loss, 0), rows: listed(at, rows) };
}

async function unsold(at: Where, days: number) {
  const since = new Date(Date.now() - days * DAY);
  const sold = await prisma.saleItem.findMany({
    where: { sale: { storeId: at.storeId, ...branchOf(at), canceled: false, createdAt: { gte: since } } },
    select: { productId: true },
    distinct: ["productId"],
  });
  // Products added within the window have not had the chance to sell for that long.
  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: at.storeId, hidden: false, ...inStockWhere(at.branchId), createdAt: { lt: since }, id: { notIn: sold.map((s) => s.productId) } },
      select: { id: true, name: true, unit: true, stock: true, costPrice: true },
    }),
    at.branchId,
  );
  const rows = products
    .map((p) => ({ id: p.id, name: p.name, unit: p.unit, qty: p.stock, value: lineTotal(p.costPrice, p.stock) }))
    .sort((a, b) => b.value - a.value || b.qty - a.qty);
  const shown = listed(at, rows);
  const last = await prisma.saleItem.findMany({
    where: { productId: { in: shown.map((r) => r.id) }, sale: { storeId: at.storeId, ...branchOf(at), canceled: false } },
    orderBy: { sale: { createdAt: "desc" } },
    distinct: ["productId"],
    select: { productId: true, sale: { select: { createdAt: true } } },
  });
  const lastSold = new Map(last.map((l) => [l.productId, ymd(l.sale.createdAt)]));
  return {
    days,
    count: rows.length,
    value: rows.reduce((s, r) => s + r.value, 0),
    rows: shown.map((r) => ({ ...r, lastSold: lastSold.get(r.id) ?? null })),
  };
}

async function runningOut(at: Where) {
  const now = Date.now();
  const items = await prisma.saleItem.findMany({
    where: { sale: { storeId: at.storeId, ...branchOf(at), canceled: false, createdAt: { gte: new Date(now - 90 * DAY) } } },
    select: { productId: true, qty: true, sale: { select: { createdAt: true } } },
  });
  // Only what has sold in the last 90 days: a product nobody buys is not "running out".
  const monthSales = new Map<string, number>();
  for (const i of items) {
    const recent = i.sale.createdAt.getTime() >= now - 30 * DAY;
    monthSales.set(i.productId, roundQty((monthSales.get(i.productId) ?? 0) + (recent ? i.qty : 0)));
  }
  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: at.storeId, hidden: false, id: { in: [...monthSales.keys()] } },
      select: { id: true, name: true, unit: true, stock: true, lowStockAt: true, createdAt: true },
    }),
    at.branchId,
  );
  const rows = products
    .map((p) => {
      const sold = monthSales.get(p.id) ?? 0;
      // A newer product sold its month's units in less than a month; a week is the least to judge a pace by.
      const window = Math.min(30, Math.max(7, Math.ceil((now - p.createdAt.getTime()) / DAY)));
      const daysLeft = p.stock <= 0 ? 0 : sold > 0 ? Math.floor(p.stock / (sold / window)) : null;
      return { id: p.id, name: p.name, unit: p.unit, qty: Math.max(0, p.stock), sold, daysLeft, low: p.stock <= p.lowStockAt };
    })
    .filter((r) => r.low || (r.daysLeft !== null && r.daysLeft <= 14))
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999) || b.sold - a.sold);
  return { count: rows.length, out: rows.filter((r) => r.qty === 0).length, rows: listed(at, rows) };
}

async function losses(at: Where, range: DateRange) {
  const period = rangeInstants(range);
  // The same rules as the profit card's "Yo‘qotishlar" (see getFinanceReport).
  const [writeOffs, differences] = await Promise.all([
    prisma.stockWriteOff.findMany({
      where: { storeId: at.storeId, ...branchOf(at), status: "COMPLETED", reason: { not: "REGRADE" }, completedAt: period },
      orderBy: { completedAt: "desc" },
      select: { id: true, name: true, reason: true, completedAt: true, createdAt: true, createdByName: true, items: { select: { qty: true, costPrice: true } } },
    }),
    prisma.cashHandover.findMany({
      where: { storeId: at.storeId, ...branchOf(at), kind: "SHIFT", status: "APPROVED", handedOverBy: { not: FIRST_COUNT_FROM }, createdAt: period, difference: { not: 0 } },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, difference: true, handedOverBy: true, drawer: { select: { name: true } } },
    }),
  ]);
  const goods = writeOffs.map((w) => ({
    id: w.id,
    name: w.name,
    reason: WRITE_OFF_REASON_LABEL[w.reason],
    by: w.createdByName,
    date: ymd(w.completedAt ?? w.createdAt),
    amount: w.items.reduce((s, i) => s + lineTotal(i.costPrice, i.qty), 0),
  }));
  const cash = differences.map((d) => ({ id: d.id, date: ymd(d.createdAt), by: d.handedOverBy, drawer: d.drawer.name, difference: d.difference }));
  return {
    goodsTotal: goods.reduce((s, g) => s + g.amount, 0),
    // Shortages less surpluses.
    cashTotal: -cash.reduce((s, c) => s + c.difference, 0),
    goods: listed(at, goods),
    cash: listed(at, cash),
  };
}

/** What the profit card's "Xarajat" is made of: by category with the entries of each, and by where it was paid from. */
async function expenses(at: Where, range: DateRange) {
  const previous = previousRange(range);
  const entriesOf = async (period: DateRange) =>
    (
      await prisma.ledgerEntry.findMany({
        where: { storeId: at.storeId, ...branchOf(at), direction: "OUT", createdAt: rangeInstants(period) },
        orderBy: { createdAt: "desc" },
        select: { id: true, direction: true, isPrincipal: true, amount: true, method: true, category: true, note: true, createdAt: true, branch: { select: { name: true } } },
      })
    ).filter(isExpense);
  const [entries, before, report] = await Promise.all([entriesOf(range), entriesOf(previous), getFinanceReport(at.storeId, range, at.branchId)]);

  const categories = new Map<string, { name: string | null; amount: number; entries: typeof entries }>();
  const methods = new Map<string, { method: string; amount: number; count: number }>();
  for (const e of entries) {
    const name = e.category?.trim() || null;
    const category = categories.get(name ?? "") ?? { name, amount: 0, entries: [] };
    category.amount += e.amount;
    category.entries.push(e);
    categories.set(name ?? "", category);
    const method = methods.get(e.method) ?? { method: e.method, amount: 0, count: 0 };
    method.amount += e.amount;
    method.count += 1;
    methods.set(e.method, method);
  }
  return {
    previous,
    total: entries.reduce((s, e) => s + e.amount, 0),
    before: before.reduce((s, e) => s + e.amount, 0),
    revenue: report.revenue,
    // `name` null: entered without a category.
    categories: [...categories.values()]
      .sort((a, b) => b.amount - a.amount)
      .map((c) => ({
        name: c.name,
        amount: c.amount,
        count: c.entries.length,
        entries: listed(at, c.entries).map((e) => ({
          id: e.id,
          date: ymd(e.createdAt),
          note: e.note?.trim() || null,
          method: e.method,
          amount: e.amount,
          // Only worth naming when several branches are added together.
          branch: at.branchId ? null : e.branch.name,
        })),
      })),
    methods: [...methods.values()].sort((a, b) => b.amount - a.amount),
  };
}

async function installments(at: Where, range: DateRange) {
  const period = rangeInstants(range);
  // Installments are the store's: customers pay at any branch (as on the Nasiya page).
  const [payments, down, { contracts }] = await Promise.all([
    prisma.creditPayment.aggregate({ where: { ledger: { storeId: at.storeId, plan: { isNot: null } }, createdAt: period }, _sum: { amount: true }, _count: true }),
    prisma.installmentPlan.aggregate({ where: { ledger: { storeId: at.storeId }, createdAt: period }, _sum: { downPayment: true }, _count: true }),
    listContracts(at.storeId),
  ]);
  const today = todayYmd();
  const late = contracts
    .filter((c) => c.overdue > 0)
    .map((c) => {
      const since = c.schedule.find((row) => row.state === "OVERDUE")?.date ?? today;
      return { id: c.id, name: c.customerName, phone: c.customerPhone, overdue: c.overdue, days: Math.round((Date.parse(today) - Date.parse(since)) / DAY) };
    })
    .sort((a, b) => b.days - a.days);
  return {
    monthly: payments._sum.amount ?? 0,
    monthlyCount: payments._count,
    down: down._sum.downPayment ?? 0,
    contracts: down._count,
    overdue: late.reduce((s, c) => s + c.overdue, 0),
    lateCount: late.length,
    late: listed(at, late),
  };
}

export const REPORTS = {
  compare: (at: Where, range: DateRange) => compare(at, range),
  money: (at: Where) => money(at),
  top: (at: Where, range: DateRange) => topProducts(at, range),
  categories: (at: Where, range: DateRange) => categories(at, range),
  "below-cost": (at: Where, range: DateRange) => belowCost(at, range),
  unsold: (at: Where, _range: DateRange, days: number) => unsold(at, days),
  "running-out": (at: Where) => runningOut(at),
  losses: (at: Where, range: DateRange) => losses(at, range),
  expenses: (at: Where, range: DateRange) => expenses(at, range),
  installments: (at: Where, range: DateRange) => installments(at, range),
} satisfies Record<string, (at: Where, range: DateRange, days: number) => Promise<unknown>>;

export type ReportKind = keyof typeof REPORTS;
export type ReportData<K extends ReportKind> = Awaited<ReturnType<(typeof REPORTS)[K]>>;
export const UNSOLD_DAYS = [30, 60, 90];
