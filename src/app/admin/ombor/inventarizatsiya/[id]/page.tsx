import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";
import { InventarizatsiyaDetailView } from "@/components/refine/ombor/InventarizatsiyaDetailView";

export default async function InventarizatsiyaDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const { id } = await params;
  const { tab } = await searchParams;

  const audit = await getInventoryAuditDetail(scope.storeId, id);
  if (!audit) notFound();

  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: scope.storeId, hidden: false },
      select: { id: true, name: true, sku: true, unit: true, stock: true },
      orderBy: { name: "asc" },
    }),
    audit.branchId
  );

  const initialMode =
    tab === "result" ? "result" : tab === "scan" ? "scan" : audit.status === "IN_PROGRESS" ? "scan" : "result";

  return (
    <InventarizatsiyaDetailView
      initialAudit={audit}
      initialMode={initialMode}
      catalogProducts={products}
      currentUserId={scope.session.userId}
      isAdmin={scope.session.role === "ADMIN"}
    />
  );
}
