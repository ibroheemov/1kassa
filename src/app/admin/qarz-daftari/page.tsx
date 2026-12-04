import { redirect } from "next/navigation";
import { branchWhere, getScope } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import { todayYmd, toDebtRow } from "@/lib/debtBook";
import { resolveFeatures } from "@/lib/features";
import { QarzDaftariView } from "@/components/refine/QarzDaftariView";

export default async function NewDesignQarzDaftariPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;
  if (session.role === "EMPLOYEE") redirect("/admin");

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
  if (!resolveFeatures(store?.features).debtBook) redirect("/admin");

  const entries = await prisma.debtEntry.findMany({
    // The branch's own debt book (every branch's in the admin's "all branches" view).
    where: { storeId: session.storeId, ...branchWhere(scope) },
    include: { payments: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "asc" },
  });

  const today = todayYmd();
  return <QarzDaftariView rows={entries.map((entry) => toDebtRow(entry, today))} />;
}
