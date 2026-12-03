import { prisma } from "./prisma";
import { slugProblem } from "./storeSlug";

/**
 * The store whose public address is /<slug>, or null. Public pages and APIs find their store only this way:
 * an unknown slug gets "not found", never a default store.
 */
export async function findStoreBySlug(slug: string) {
  if (slugProblem(slug) === "shape" || slug.length > 64) return null;
  const store = await prisma.store.findUnique({ where: { slug } });
  // A suspended store's public pages and APIs are closed, the same as an unknown one.
  return store && !store.suspendedAt ? store : null;
}
