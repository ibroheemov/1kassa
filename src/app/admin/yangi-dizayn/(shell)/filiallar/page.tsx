import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureMainBranch } from "@/lib/branches";
import { FiliallarView } from "@/components/refine/FiliallarView";
import type { BranchRow } from "@/components/refine/filiallar/types";

export default async function NewDesignFiliallarPage() {
  const session = await getSession();
  if (!session) return null;

  await ensureMainBranch(session.storeId);
  const branches = await prisma.branch.findMany({
    where: { storeId: session.storeId },
    orderBy: [{ isMain: "desc" }, { name: "asc" }],
    include: { _count: { select: { employees: true } } },
  });

  const rows: BranchRow[] = branches.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    isMain: b.isMain,
    lat: b.lat,
    lng: b.lng,
    radius: b.radius,
    employeeCount: b._count.employees,
  }));

  return <FiliallarView branches={rows} />;
}
