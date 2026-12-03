import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getUsdRate } from "@/lib/usdRate";
import { listSupplierOrders } from "@/lib/supplierOrder";
import { SupplierOrdersListView } from "@/components/refine/ombor/SupplierOrdersListView";

export default async function SupplierOrdersPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const [orders, suppliers, branches, usdRateInfo] = await Promise.all([
    listSupplierOrders(scope.storeId, scope.branchId),
    prisma.supplier.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true, markupPercent: true },
      orderBy: { name: "asc" },
    }),
    prisma.branch.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
    getUsdRate(scope.storeId),
  ]);

  return (
    <SupplierOrdersListView
      initialOrders={orders}
      suppliers={suppliers}
      branches={branches}
      activeBranchId={scope.branchId}
      storeUsdRate={usdRateInfo?.rate ?? null}
    />
  );
}
