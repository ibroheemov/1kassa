import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { listTransfers } from "@/lib/transfers";
import { TransfersView } from "@/components/refine/ombor/TransfersView";

export default async function NewDesignTransfersPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");
  if (scope.session.role !== "ADMIN") redirect("/admin/yangi-dizayn/ombor");

  const [transfers, branches] = await Promise.all([
    listTransfers(scope.storeId, scope.branchId),
    prisma.branch.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
  ]);
  const currentBranch = scope.branchId ? branches.find((b) => b.id === scope.branchId) : null;

  return (
    <TransfersView
      transfers={transfers}
      branches={branches}
      branchId={scope.branchId}
      branchName={currentBranch?.name ?? null}
    />
  );
}
