import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { listTransfers } from "@/lib/transfers";
import { TransfersView } from "@/components/refine/ombor/TransfersView";

export default async function NewDesignTransfersPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");
  if (scope.session.role !== "ADMIN") redirect("/admin/yangi-dizayn/ombor");

  const [transfers, branch] = await Promise.all([
    listTransfers(scope.storeId, scope.branchId),
    scope.branchId ? prisma.branch.findUnique({ where: { id: scope.branchId }, select: { name: true } }) : null,
  ]);
  return <TransfersView transfers={transfers} branchId={scope.branchId} branchName={branch?.name ?? null} />;
}
