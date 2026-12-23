import { prisma } from "./prisma";
import { searchProducts } from "./productSearch";

/** Ids of the store's sellable products that match `query`, best first (see productSearch.ts). */
export async function matchingProductIds(storeId: string, query: string): Promise<string[]> {
  const all = await prisma.product.findMany({
    where: { storeId, hidden: false },
    select: { id: true, name: true, sku: true },
  });
  return searchProducts(all, query).map((p) => p.id);
}
