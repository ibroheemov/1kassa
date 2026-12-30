import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { inStockWhere, withBranchStock } from "@/lib/stock";
import { prisma } from "@/lib/prisma";
import { posSettings } from "@/lib/posSettings";
import { syncUsdPrices } from "@/lib/usdRate";
import { PosView } from "@/components/pos/PosView";
import { ShiftGate } from "@/components/shift/ShiftGate";
import { currentShift } from "@/lib/shiftView";

export default async function NewDesignKassaPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  await syncUsdPrices(session.storeId);

  const [products, customers, settings] = await Promise.all([
    // Products in stock in this branch, with this branch's counts.
    prisma.product
      .findMany({
        where: { storeId: session.storeId, hidden: false, ...inStockWhere(scope.branchId) },
        orderBy: { name: "asc" },
        take: 24,
        include: { category: true },
        omit: productImageOmit,
      })
      .then((rows) => withBranchStock(rows, scope.branchId))
      .then(withImageUrls),
    prisma.customer.findMany({ where: { storeId: session.storeId }, orderBy: { name: "asc" } }),
    posSettings(scope),
  ]);

  const shift = await currentShift(scope);

  return (
    <ShiftGate
      initial={shift}
      owner={{ storeId: session.storeId, branchId: scope.branchId, userId: session.userId, role: session.role }}
      sellsOffline={settings.features.offlineSales}
    >
      <PosView initialProducts={products} customers={customers} {...settings} />
    </ShiftGate>
  );
}
