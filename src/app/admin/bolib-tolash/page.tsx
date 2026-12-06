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

  const store = await prisma.store.findUnique({ where: { id: scope.storeId }, select: { name: true, phone: true, features: true } });
  // Switched off, no new contracts are made, but the existing ones are still paid here.
  const canCreate = resolveFeatures(store?.features).installments;

  const [{ contracts, summary }, customers] = await Promise.all([
    listContracts(scope.storeId),
    prisma.customer.findMany({ where: { storeId: scope.storeId }, orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } }),
  ]);
  return (
    <BolibTolashView
      contracts={contracts}
      summary={summary}
      customers={customers}
      canCreate={canCreate}
      store={{ name: store?.name ?? "", phone: store?.phone ?? null }}
    />
  );
}
