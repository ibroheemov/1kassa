import { prisma } from "./prisma";

/** Whether any third-party payment of the store is still waiting to arrive. */
export async function hasPendingSettlements(storeId: string) {
  return Boolean(await prisma.thirdPartySettlement.findFirst({ where: { storeId, received: false }, select: { id: true } }));
}
