import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { prisma } from "@/lib/prisma";
import { CATEGORY_ORDER } from "@/lib/categories";
import { getInventorySummary } from "@/lib/stats";
import { getUsdRate, syncUsdPrices } from "@/lib/usdRate";
import { OmborView } from "@/components/refine/OmborView";
import { resolveFeatures } from "@/lib/features";

export default async function NewDesignOmborPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  await syncUsdPrices(session.storeId);

  const [products, categories, summary, store] = await Promise.all([
    prisma.product.findMany({
      where: { storeId: session.storeId, hidden: false },
      orderBy: { name: "asc" },
      include: { category: true, supplier: { select: { name: true } } },
      omit: productImageOmit,
    })
      // The catalog is shared; stock is the active branch's count (the store total for "all branches").
      .then((rows) => withBranchStock(rows, scope.branchId))
      .then(withImageUrls),
    prisma.category.findMany({ where: { storeId: session.storeId }, orderBy: CATEGORY_ORDER }),
    getInventorySummary(session.storeId, scope.branchId),
    prisma.store.findUnique({ where: { id: session.storeId } }),
  ]);
  const usdRateInfo = await getUsdRate(session.storeId);

  // Admins working in one branch can move its stock to the store's other branches.
  const branches =
    session.role === "ADMIN" && scope.branchId
      ? await prisma.branch.findMany({
          where: { storeId: session.storeId },
          select: { id: true, name: true },
          orderBy: [{ isMain: "desc" }, { name: "asc" }],
        })
      : [];
  const fromBranch = branches.find((branch) => branch.id === scope.branchId);
  const transfer =
    fromBranch && branches.length > 1
      ? { fromBranch, branches: branches.filter((branch) => branch.id !== fromBranch.id) }
      : undefined;

  return (
    <OmborView
      initialProducts={products}
      categories={categories}
      totalCostValue={summary.totalCostValue}
      totalSaleValue={summary.totalSaleValue}
      usdRateInfo={usdRateInfo}
      usdRate={usdRateInfo?.rate ?? store?.usdRate}
      transfer={transfer}
      installments={resolveFeatures(store?.features).installments}
    />
  );
}
