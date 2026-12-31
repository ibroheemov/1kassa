import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { resolvePeriodRange } from "./stats";
import { roundQty } from "./qty";
import { totalOf, type QtyTotal } from "./units";

export type SalesStatusFilter = "all" | "active" | "canceled";
/** DEBT is not a stored payment method: it is a sale made on debt into Qarz daftari (stored as CREDIT or MIXED). */
export type SalesMethodFilter = "all" | "CASH" | "CARD" | "CREDIT" | "DEBT" | "MIXED" | "CUSTOM";

export type SalesQuery = {
  period: string;
  date?: string | null;
  month?: string | null;
  from?: string | null;
  to?: string | null;
  q?: string;
  status?: SalesStatusFilter;
  method?: SalesMethodFilter;
  page?: number;
  pageSize?: number;
};

export type SaleListRow = {
  id: string;
  createdAt: string;
  customerName: string | null;
  soldByName: string | null;
  paymentMethod: string;
  customAmounts: Record<string, number> | null;
  total: number;
  discountAmount: number;
  /** Only filled in for users who may see profit (not employees). */
  profit: number | null;
  canceled: boolean;
  /** Set on a sale made offline: when it reached the server. */
  syncedAt: string | null;
  items: { name: string; qty: number; unit?: string; price: number }[];
};

export type SalesListResult = {
  rows: SaleListRow[];
  page: number;
  pageSize: number;
  totalRows: number;
  summary: {
    totalSales: number;
    totalProfit: number | null;
    receipts: number;
    itemsSold: QtyTotal;
    discountTotal: number;
    canceledCount: number;
    payments: { cash: number; card: number; credit: number };
  };
};

const METHODS: SalesMethodFilter[] = ["CASH", "CARD", "CREDIT", "DEBT", "MIXED", "CUSTOM"];

export function parseSalesQuery(params: URLSearchParams): SalesQuery {
  const status = params.get("status");
  const method = params.get("method");
  return {
    period: params.get("period") ?? "today",
    date: params.get("date"),
    month: params.get("month"),
    from: params.get("from"),
    to: params.get("to"),
    q: params.get("q") ?? "",
    status: status === "active" || status === "canceled" ? status : "all",
    method: METHODS.includes(method as SalesMethodFilter) ? (method as SalesMethodFilter) : "all",
    page: Math.max(1, Number(params.get("page")) || 1),
    pageSize: Math.min(100, Math.max(5, Number(params.get("pageSize")) || 20)),
  };
}

/** What a sale must be read with to make a list row of it. */
export const saleRowInclude = {
  items: true,
  customer: { select: { name: true } },
  soldBy: { select: { name: true } },
  creditDebt: { select: { id: true } },
  debtEntry: { select: { id: true } },
} satisfies Prisma.SaleInclude;

export function toSaleRow(sale: Prisma.SaleGetPayload<{ include: typeof saleRowInclude }>, canSeeProfit: boolean): SaleListRow {
  return {
    id: sale.id,
    createdAt: sale.createdAt.toISOString(),
    customerName: sale.customer?.name ?? null,
    soldByName: sale.soldBy?.name ?? null,
    paymentMethod: sale.debtEntry ? "DEBT" : sale.creditDebt ? "CREDIT" : sale.paymentMethod,
    customAmounts: (sale.customAmounts as Record<string, number> | null) ?? null,
    total: sale.total,
    discountAmount: sale.discountAmount,
    profit: canSeeProfit ? sale.profit : null,
    canceled: sale.canceled,
    syncedAt: sale.syncedAt?.toISOString() ?? null,
    items: sale.items.map((item) => ({ name: item.name, qty: item.qty, unit: item.unit, price: item.price })),
  };
}

/** Sales of one branch, or of the whole store when `branchId` is null (an admin's "all branches" view). */
export async function getSalesList(
  storeId: string,
  query: SalesQuery,
  canSeeProfit: boolean,
  branchId: string | null,
): Promise<SalesListResult> {
  const { start, end } = resolvePeriodRange(query.period, {
    date: query.date,
    month: query.month,
    from: query.from,
    to: query.to,
  });
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const q = (query.q ?? "").trim().replace(/^#/, "");

  const base: Prisma.SaleWhereInput = { storeId, ...(branchId ? { branchId } : {}), createdAt: { gte: start, lte: end } };
  // A sale on credit with a down payment is stored as MIXED (cash or card plus credit), and one on debt as CREDIT or
  // MIXED. They are listed and filtered by the kind of credit instead: "Nasiya" for a contract, "Qarzga" for a debt in
  // Qarz daftari. That, not the split, is what the seller cares about.
  if (query.method === "CREDIT") {
    base.AND = [{ OR: [{ paymentMethod: "CREDIT" }, { creditDebt: { isNot: null } }] }, { debtEntry: { is: null } }];
  } else if (query.method === "DEBT") base.AND = [{ debtEntry: { isNot: null } }];
  else if (query.method === "MIXED") base.AND = [{ paymentMethod: "MIXED", creditDebt: { is: null }, debtEntry: { is: null } }];
  else if (query.method && query.method !== "all") base.paymentMethod = query.method;
  if (q) {
    base.OR = [
      { customer: { name: { contains: q, mode: "insensitive" } } },
      { customer: { phone: { contains: q } } },
      { soldBy: { name: { contains: q, mode: "insensitive" } } },
      { items: { some: { name: { contains: q, mode: "insensitive" } } } },
      { id: { endsWith: q.toLowerCase() } },
    ];
  }

  const listWhere: Prisma.SaleWhereInput = { ...base };
  if (query.status === "active") listWhere.canceled = false;
  if (query.status === "canceled") listWhere.canceled = true;

  // KPI figures never count canceled receipts, whatever the list shows.
  const activeWhere: Prisma.SaleWhereInput = { ...base, canceled: false };

  const [rows, totalRows, aggregate, byUnit, canceledCount] = await Promise.all([
    prisma.sale.findMany({
      where: listWhere,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: saleRowInclude,
    }),
    prisma.sale.count({ where: listWhere }),
    prisma.sale.aggregate({
      where: activeWhere,
      _sum: { total: true, profit: true, discountAmount: true, cashAmount: true, cardAmount: true, creditAmount: true },
      _count: { _all: true },
    }),
    prisma.saleItem.groupBy({ by: ["unit"], where: { sale: activeWhere }, _sum: { qty: true } }),
    prisma.sale.count({ where: { ...base, canceled: true } }),
  ]);

  const itemsSold = totalOf(byUnit.map((row) => ({ qty: roundQty(row._sum.qty ?? 0), unit: row.unit })));
  // Mixed units are shown as how many products were sold.
  if (itemsSold.unit === null) {
    itemsSold.kinds = (await prisma.saleItem.groupBy({ by: ["productId"], where: { sale: activeWhere } })).length;
  }

  return {
    rows: rows.map((sale) => toSaleRow(sale, canSeeProfit)),
    page,
    pageSize,
    totalRows,
    summary: {
      totalSales: aggregate._sum.total ?? 0,
      totalProfit: canSeeProfit ? aggregate._sum.profit ?? 0 : null,
      receipts: aggregate._count._all,
      itemsSold,
      discountTotal: aggregate._sum.discountAmount ?? 0,
      canceledCount,
      payments: {
        cash: aggregate._sum.cashAmount ?? 0,
        card: aggregate._sum.cardAmount ?? 0,
        credit: aggregate._sum.creditAmount ?? 0,
      },
    },
  };
}
