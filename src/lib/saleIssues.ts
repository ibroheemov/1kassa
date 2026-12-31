import type { Prisma, SaleIssueKind } from "@prisma/client";
import { prisma } from "./prisma";
import { branchWhere, type Scope } from "./scope";
import { saleRowInclude, toSaleRow, type SaleListRow } from "./salesList";

// Sales made offline that an admin should look at (the flags are set in lib/lateSale.ts). A sale is dealt with as a
// whole, however many flags it has.

export type FlaggedSale = {
  sale: SaleListRow;
  branchName: string | null;
  drawerName: string | null;
  cashAmount: number;
  issues: {
    id: string;
    kind: SaleIssueKind;
    productName: string | null;
    qty: number | null;
    unit: string | null;
    /** The product's stock in that branch now. */
    stockNow: number | null;
  }[];
};

export type FlaggedSales = { sales: FlaggedSale[]; total: number };

const AT_ONCE = 50;

const flaggedWhere = (scope: Scope): Prisma.SaleWhereInput => ({
  storeId: scope.storeId,
  ...branchWhere(scope),
  issues: { some: { resolvedAt: null } },
});

/** Sales waiting to be looked at in the scope's branch, or in all of them in the "all branches" view. */
export const countFlaggedSales = (scope: Scope) => prisma.sale.count({ where: flaggedWhere(scope) });

/** The same sales, the latest first. */
export async function flaggedSales(scope: Scope): Promise<FlaggedSales> {
  const [rows, total, branches] = await Promise.all([
    prisma.sale.findMany({
      where: flaggedWhere(scope),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: AT_ONCE,
      include: {
        ...saleRowInclude,
        branch: { select: { name: true } },
        drawer: { select: { name: true } },
        issues: { where: { resolvedAt: null }, orderBy: { id: "asc" }, include: { product: { select: { name: true, unit: true } } } },
      },
    }),
    countFlaggedSales(scope),
    prisma.branch.count({ where: { storeId: scope.storeId } }),
  ]);

  const stocks = await prisma.branchStock.findMany({
    where: {
      branchId: { in: [...new Set(rows.flatMap((r) => r.issues.map((i) => i.branchId)))] },
      productId: { in: [...new Set(rows.flatMap((r) => r.issues.flatMap((i) => i.productId ?? [])))] },
    },
    select: { branchId: true, productId: true, qty: true },
  });
  const stockOf = new Map(stocks.map((s) => [`${s.branchId}|${s.productId}`, s.qty]));

  return {
    total,
    sales: rows.map((row) => ({
      sale: toSaleRow(row, true),
      branchName: branches > 1 ? (row.branch?.name ?? null) : null,
      drawerName: row.drawer?.name ?? null,
      cashAmount: row.cashAmount,
      issues: row.issues.map((issue) => ({
        id: issue.id,
        kind: issue.kind,
        productName: issue.product?.name ?? null,
        qty: issue.qty,
        unit: issue.product?.unit ?? null,
        stockNow: issue.productId ? (stockOf.get(`${issue.branchId}|${issue.productId}`) ?? 0) : null,
      })),
    })),
  };
}

/** Marks a sale's flags as dealt with, or takes that back. False when there is no such flagged sale in the scope. */
export async function settleFlags(scope: Scope, saleId: string, resolved: boolean, by: string) {
  const sale = await prisma.sale.findFirst({
    // A cancelled sale's flags are settled for good.
    where: { id: saleId, storeId: scope.storeId, ...branchWhere(scope), issues: { some: {} }, ...(resolved ? {} : { canceled: false }) },
    select: { id: true },
  });
  if (!sale) return false;
  await prisma.saleIssue.updateMany({
    // Someone may have settled them a moment earlier: their name stays.
    where: { saleId, storeId: scope.storeId, ...(resolved ? { resolvedAt: null } : {}) },
    data: resolved ? { resolvedAt: new Date(), resolvedByName: by } : { resolvedAt: null, resolvedByName: null },
  });
  return true;
}
