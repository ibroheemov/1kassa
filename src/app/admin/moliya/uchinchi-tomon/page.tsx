import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { SettlementsView } from "@/components/refine/moliya/SettlementsView";

// New design -> Moliya -> Uchinchi tomon to‘lovlari. The data comes from /api/finance, which follows the active branch.
export default async function NewDesignMoliyaSettlementsViewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
  if (!resolveFeatures(store?.features).thirdParty) redirect("/admin/moliya");
  return <SettlementsView />;
}
