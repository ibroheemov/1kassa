import { redirect } from "next/navigation";
import { getScope } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { listContracts } from "@/lib/installmentPlans";
import { BolibTolashView } from "@/components/refine/BolibTolashView";

export default async function InstallmentsPage() {
  const scope = await getScope();
  if (!scope) return null;
  if (scope.session.role === "EMPLOYEE") redirect("/admin");

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: scope.storeId }, select: { name: true, phone: true, features: true } });
  if (!resolveFeatures(store?.features).installments) redirect("/admin");

  const { contracts, summary } = await listContracts(scope.storeId);
  return <BolibTolashView contracts={contracts} summary={summary} store={{ name: store?.name ?? "", phone: store?.phone ?? null }} />;
}
