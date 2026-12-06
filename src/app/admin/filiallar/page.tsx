import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureMainBranch } from "@/lib/branches";
import { resolvePeriodRange } from "@/lib/stats";
import { getBranchReport } from "@/lib/branchReport";
import { FiliallarView } from "@/components/refine/FiliallarView";
import { BranchReportView } from "@/components/refine/filiallar/BranchReportView";
import type { BranchRow } from "@/components/refine/filiallar/types";

// New design -> Filiallar: the branches with their figures for the current month (admins), or just the list for
// other logins (the figures are admin only).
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

  if (session.role !== "ADMIN") return <FiliallarView branches={rows} />;
  const { start, end } = resolvePeriodRange("month", {});
  return <BranchReportView initial={await getBranchReport(session.storeId, start, end)} branches={rows} />;
}
