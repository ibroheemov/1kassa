import { prisma } from "./prisma";
import { resolveFeatures } from "./features";

/** Whether the store counts goods in decimals: its “Kasr miqdorlar” switch. */
export async function fractionsOn(storeId: string) {
  const store = await prisma.store.findUnique({ where: { id: storeId }, select: { features: true } });
  return resolveFeatures(store?.features).fractionalQty;
}
