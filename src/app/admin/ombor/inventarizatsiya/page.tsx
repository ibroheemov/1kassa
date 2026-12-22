import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CATEGORY_ORDER } from "@/lib/categories";
import { getScope } from "@/lib/scope";
import { listInventoryAudits } from "@/lib/inventoryAudit";
import { InventarizatsiyaListView } from "@/components/refine/ombor/InventarizatsiyaListView";

export default async function InventarizatsiyaPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const [audits, branches, categories] = await Promise.all([
    listInventoryAudits(scope.storeId, scope.branchId),
    prisma.branch.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
    prisma.category.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: CATEGORY_ORDER,
    }),
  ]);

  return (
    <InventarizatsiyaListView
      initialAudits={audits}
      branches={branches}
      categories={categories}
      activeBranchId={scope.branchId}
    />
  );
}
