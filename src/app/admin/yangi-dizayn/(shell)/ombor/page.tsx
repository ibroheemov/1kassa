import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { prisma } from "@/lib/prisma";
import { getInventorySummary } from "@/lib/stats";
import { getUsdRate, syncUsdPrices } from "@/lib/usdRate";
import { OmborView } from "@/components/refine/OmborView";

export default async function NewDesignOmborPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  await syncUsdPrices(session.storeId);

  const [products, categories, summary, store] = await Promise.all([
    prisma.product.findMany({
      where: { storeId: session.storeId },
      orderBy: { name: "asc" },
      include: { category: true },
      omit: productImageOmit,
    })
      // The catalog is shared; stock is the active branch's count (the store total for "all branches").
      .then((rows) => withBranchStock(rows, scope.branchId))
      .then(withImageUrls),
    prisma.category.findMany({ where: { storeId: session.storeId }, orderBy: { name: "asc" } }),
    getInventorySummary(session.storeId, scope.branchId),
    prisma.store.findUnique({ where: { id: session.storeId } }),
  ]);
  const usdRateInfo = await getUsdRate(session.storeId);

  return (
    <OmborView
      initialProducts={products}
      categories={categories}
      totalCostValue={summary.totalCostValue}
      totalSaleValue={summary.totalSaleValue}
      usdRateInfo={usdRateInfo}
      usdRate={usdRateInfo?.rate ?? store?.usdRate}
    />
  );
}
