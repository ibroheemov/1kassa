import { prisma } from "./prisma";

// Online orders (storefront and Telegram bot) show every branch's products. An order is handled by a branch that
// has the goods:
//   1. one branch that can fill the whole order, the main branch first;
//   2. otherwise the order is split, each line going to the first branch (main first) that has enough of it,
//      else to the branch with the most of it;
//   3. a line no branch has at all goes to the main branch.

export type RoutedLine = { productId: string; qty: number };
export type RoutedGroup<T extends RoutedLine> = { branchId: string; branchName: string; items: T[] };

/** Splits order lines by the branch that should handle them, in branch order (main first). */
export async function routeOrderItems<T extends RoutedLine>(storeId: string, items: T[]): Promise<RoutedGroup<T>[]> {
  const branches = await prisma.branch.findMany({
    where: { storeId },
    select: { id: true, name: true, isMain: true },
    orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
  });
  if (branches.length === 0) throw new Error("Do'konda filial yo'q");
  if (branches.length === 1) return [{ branchId: branches[0].id, branchName: branches[0].name, items }];

  const rows = await prisma.branchStock.findMany({
    where: { branchId: { in: branches.map((b) => b.id) }, productId: { in: items.map((i) => i.productId) } },
    select: { branchId: true, productId: true, qty: true },
  });
  const stock = new Map(rows.map((row) => [`${row.branchId}:${row.productId}`, row.qty]));
  const qtyIn = (branchId: string, productId: string) => stock.get(`${branchId}:${productId}`) ?? 0;

  const whole = branches.find((branch) => items.every((item) => qtyIn(branch.id, item.productId) >= item.qty));
  if (whole) return [{ branchId: whole.id, branchName: whole.name, items }];

  const byBranch = new Map<string, T[]>();
  for (const item of items) {
    const enough = branches.find((branch) => qtyIn(branch.id, item.productId) >= item.qty);
    const most = branches.reduce((best, branch) =>
      qtyIn(branch.id, item.productId) > qtyIn(best.id, item.productId) ? branch : best
    );
    const target = enough ?? most; // `most` is the main branch when nobody has any.
    byBranch.set(target.id, [...(byBranch.get(target.id) ?? []), item]);
  }
  return branches
    .filter((branch) => byBranch.has(branch.id))
    .map((branch) => ({ branchId: branch.id, branchName: branch.name, items: byBranch.get(branch.id)! }));
}
