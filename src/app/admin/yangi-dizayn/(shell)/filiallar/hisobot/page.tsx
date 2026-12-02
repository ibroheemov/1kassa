import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { resolvePeriodRange } from "@/lib/stats";
import { getBranchReport } from "@/lib/branchReport";
import { BranchReportView } from "@/components/refine/filiallar/BranchReportView";

// New design -> Filiallar -> Filiallar hisoboti. Admin only; opens on the current month.
export default async function NewDesignBranchReportPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "ADMIN") redirect("/admin/yangi-dizayn");

  const { start, end } = resolvePeriodRange("month", {});
  return <BranchReportView initial={await getBranchReport(session.storeId, start, end)} />;
}
