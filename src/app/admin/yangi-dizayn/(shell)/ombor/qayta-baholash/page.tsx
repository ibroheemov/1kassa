import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getUsdRate } from "@/lib/usdRate";
import { listRevaluations } from "@/lib/revaluation";
import { RevaluationsListView } from "@/components/refine/ombor/RevaluationsListView";

export default async function RevaluationsPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const [revaluations, branches, usdRateInfo] = await Promise.all([
    listRevaluations(scope.storeId, scope.branchId),
    prisma.branch.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
    getUsdRate(scope.storeId),
  ]);

  const users = [...new Set(revaluations.map((r) => r.createdByName))].sort();

  return (
    <RevaluationsListView
      initialRevaluations={revaluations}
      branches={branches}
      users={users}
      activeBranchId={scope.branchId}
      storeUsdRate={usdRateInfo?.rate ?? null}
    />
  );
}
