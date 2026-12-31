import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { roundQty } from "./qty";

// Stock lives per branch in BranchStock. Product.stock is kept as the store-wide total (the sum over branches),
// so every change goes through these helpers, which update both in the same transaction.

type StockDb = Pick<Prisma.TransactionClient, "branchStock" | "product">;

/** Adds `delta` units (negative to take away) of a product to one branch. */
export async function changeStock(
  db: StockDb,
  { productId, branchId, delta }: { productId: string; branchId: string; delta: number },
) {
  if (!delta) return;
  const row = await db.branchStock.upsert({
    where: { branchId_productId: { branchId, productId } },
    create: { branchId, productId, qty: delta },
    update: { qty: { increment: delta } },
    select: { id: true, qty: true },
  });
  const product = await db.product.update({
    where: { id: productId },
    data: { stock: { increment: delta } },
    select: { stock: true },
  });
  // Adding decimals leaves a trace (0.1 + 0.2 = 0.30000000000000004). Both rows are ours until the transaction ends.
  if (row.qty !== roundQty(row.qty)) await db.branchStock.update({ where: { id: row.id }, data: { qty: roundQty(row.qty) } });
  if (product.stock !== roundQty(product.stock)) {
    await db.product.update({ where: { id: productId }, data: { stock: roundQty(product.stock) } });
  }
}

/** Sets a branch's count of a product to `qty` (e.g. a hand-edited stock field or an import). */
export async function setStock(
  db: StockDb,
  { productId, branchId, qty }: { productId: string; branchId: string; qty: number },
) {
  const row = await db.branchStock.findUnique({
    where: { branchId_productId: { branchId, productId } },
    select: { qty: true },
  });
  await changeStock(db, { productId, branchId, delta: roundQty(qty - (row?.qty ?? 0)) });
}

/** A branch's count of a product (0 when the branch never had it). */
export async function branchStockQty(db: Pick<Prisma.TransactionClient, "branchStock">, productId: string, branchId: string) {
  const row = await db.branchStock.findUnique({
    where: { branchId_productId: { branchId, productId } },
    select: { qty: true },
  });
  return row?.qty ?? 0;
}

/** Whether a branch (other than `exceptBranchId`) holds part of one, so the product can't move to a unit counted whole. */
export async function hasFractionalStock(db: Pick<Prisma.TransactionClient, "branchStock">, productId: string, exceptBranchId?: string | null) {
  const rows = await db.branchStock.findMany({
    where: { productId, ...(exceptBranchId ? { branchId: { not: exceptBranchId } } : {}) },
    select: { qty: true },
  });
  return rows.some((row) => !Number.isInteger(row.qty));
}

/**
 * Swaps each product's `stock` (the store-wide total) for one branch's count. With no branch (an admin's
 * "all branches" view) the totals are kept.
 */
export async function withBranchStock<T extends { id: string; stock: number }>(products: T[], branchId: string | null): Promise<T[]> {
  if (!branchId || products.length === 0) return products;
  const rows = await prisma.branchStock.findMany({
    where: { branchId, productId: { in: products.map((p) => p.id) } },
    select: { productId: true, qty: true },
  });
  const qty = new Map(rows.map((row) => [row.productId, row.qty]));
  return products.map((p) => ({ ...p, stock: qty.get(p.id) ?? 0 }));
}

/** Product filter: in stock in the branch, or anywhere in the store when no branch is picked. */
export function inStockWhere(branchId: string | null): Prisma.ProductWhereInput {
  return branchId ? { branchStock: { some: { branchId, qty: { gt: 0 } } } } : { stock: { gt: 0 } };
}
