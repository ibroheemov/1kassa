import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { storeFeatures } from "@/lib/features";
import { hasPendingSettlements } from "@/lib/thirdParty";
import { SettlementsView } from "@/components/refine/moliya/SettlementsView";

// New design -> Moliya -> Uchinchi tomon to‘lovlari. The data comes from /api/finance, which follows the active branch.
export default async function NewDesignMoliyaSettlementsViewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // Hidden until the store switches this on in Sozlamalar, unless it has deferred methods or money still to come.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true, deferredPaymentMethods: true } });
  if (!storeFeatures(store?.features, store?.deferredPaymentMethods, await hasPendingSettlements(session.storeId)).thirdParty) redirect("/admin/moliya");
  return <SettlementsView />;
}
