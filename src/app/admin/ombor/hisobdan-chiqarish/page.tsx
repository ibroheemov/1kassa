import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { listWriteOffs } from "@/lib/writeOff";
import { WriteOffsListView } from "@/components/refine/ombor/WriteOffsListView";

export default async function WriteOffsPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");
  if (scope.session.role !== "ADMIN") redirect("/admin/ombor");

  const [writeOffs, branches] = await Promise.all([
    listWriteOffs(scope.storeId, scope.branchId),
    prisma.branch.findMany({
      where: { storeId: scope.storeId },
      select: { id: true, name: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
  ]);

  return <WriteOffsListView initialWriteOffs={writeOffs} branches={branches} activeBranchId={scope.branchId} />;
}
