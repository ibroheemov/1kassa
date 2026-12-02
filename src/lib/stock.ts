import type { Prisma } from "@prisma/client";

// Stock lives per branch in BranchStock. Product.stock is kept as the store-wide total (the sum over branches),
// so every change goes through these helpers, which update both in the same transaction.

type StockDb = Pick<Prisma.TransactionClient, "branchStock" | "product">;

/** Adds `delta` units (negative to take away) of a product to one branch. */
export async function changeStock(
  db: StockDb,
  { productId, branchId, delta }: { productId: string; branchId: string; delta: number },
) {
  if (!delta) return;
  await db.branchStock.upsert({
    where: { branchId_productId: { branchId, productId } },
    create: { branchId, productId, qty: delta },
    update: { qty: { increment: delta } },
  });
  await db.product.update({ where: { id: productId }, data: { stock: { increment: delta } } });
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
  await changeStock(db, { productId, branchId, delta: qty - (row?.qty ?? 0) });
}

/** A branch's count of a product (0 when the branch never had it). */
export async function branchStockQty(db: Pick<Prisma.TransactionClient, "branchStock">, productId: string, branchId: string) {
  const row = await db.branchStock.findUnique({
    where: { branchId_productId: { branchId, productId } },
    select: { qty: true },
  });
  return row?.qty ?? 0;
}
