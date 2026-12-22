import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { getSupplierOrderDetail } from "@/lib/supplierOrder";
import { SupplierOrderDetailView } from "@/components/refine/ombor/SupplierOrderDetailView";

export default async function SupplierOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const { id } = await params;
  const order = await getSupplierOrderDetail(scope.storeId, id);
  if (!order) notFound();

  const catalogProducts = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: scope.storeId, hidden: false },
      select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true, stock: true },
      orderBy: { name: "asc" },
    }),
    order.branchId
  );

  return <SupplierOrderDetailView initialOrder={order} catalogProducts={catalogProducts} />;
}
