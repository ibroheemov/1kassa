import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { getTransferDetail } from "@/lib/transfers";
import { TransferDetailView } from "@/components/refine/ombor/TransferDetailView";

export default async function TransferDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const scope = await getScope();
  if (!scope) redirect("/login");
  if (scope.session.role !== "ADMIN") redirect("/admin/ombor");

  const { id } = await params;
  const transfer = await getTransferDetail(scope.storeId, id);
  if (!transfer) notFound();

  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: scope.storeId, hidden: false },
      select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true, stock: true },
      orderBy: { name: "asc" },
    }),
    transfer.fromBranch.id
  );

  return <TransferDetailView initialTransfer={transfer} fromBranchProducts={products} />;
}
