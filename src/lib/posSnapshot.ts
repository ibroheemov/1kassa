import { prisma } from "./prisma";
import { storeIsReadOnly } from "./billing";
import type { Scope } from "./scope";
import { posSettings } from "./posSettings";
import { currentShift } from "./shiftView";
import { workDrawer } from "./shift";
import { hashOf } from "./snapshotRecords";
import { withBranchStock } from "./stock";
import { syncUsdPrices } from "./usdRate";
import { PART_NAMES, partOf, type CopyContent, type PartHashes } from "./copyParts";
import type { DeviceCopy } from "./deviceCopy";

/**
 * What a till keeps on the device to go on selling without the server, or null when it may not: the store has not
 * switched offline sales on, or an admin is looking at all branches. The device can be lost or shared, so cost prices
 * and anything about a customer beyond name and phone stay out.
 */
export async function posSnapshot(scope: Scope): Promise<(DeviceCopy & { parts: PartHashes }) | null> {
  const { session, storeId, branchId } = scope;
  if (!branchId) return null;
  const settings = await posSettings(scope);
  if (!settings.features.offlineSales) return null;

  await syncUsdPrices(storeId);
  const [products, categories, customers, shift, work, store, readOnly] = await Promise.all([
    prisma.product
      .findMany({
        where: { storeId, hidden: false },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: {
          id: true, name: true, sku: true, categoryId: true, unit: true, price: true, onSale: true, salePrice: true,
          stock: true, lowStockAt: true,
        },
      })
      .then((rows) => withBranchStock(rows, branchId)),
    prisma.category.findMany({
      where: { storeId, products: { some: { hidden: false } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.customer.findMany({ where: { storeId }, orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } }),
    currentShift(scope),
    workDrawer(session, branchId),
    prisma.store.findUnique({ where: { id: storeId }, select: { primaryColor: true } }),
    storeIsReadOnly(storeId),
  ]);

  const content: CopyContent = {
    owner: { storeId, branchId, userId: session.userId, role: session.role },
    products,
    categories,
    customers,
    settings,
    primaryColor: store?.primaryColor ?? null,
    readOnly,
    shift,
    drawerId: work.ok ? work.drawerId : null,
  };
  const parts = Object.fromEntries(PART_NAMES.map((part) => [part, hashOf(partOf(content, part))])) as PartHashes;
  return { ...content, hash: hashOf(content), parts, takenAt: new Date().toISOString() };
}
