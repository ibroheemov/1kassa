import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { getCustomerRows } from "@/lib/customerRows";
import { getLoyaltyProgram } from "@/lib/loyaltyProgram";
import { SodiqlikView } from "@/components/refine/mijozlar/SodiqlikView";

export default async function NewDesignSodiqlikPage() {
  const session = await getSession();
  if (!session) return null;

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
  if (!resolveFeatures(store?.features).loyalty) redirect("/admin/yangi-dizayn/mijozlar");

  const [rows, loyalty] = await Promise.all([getCustomerRows(session.storeId), getLoyaltyProgram(session.storeId)]);
  const customers = rows.map(({ id, name, phone, totalSpent, ordersCount }) => ({ id, name, phone, totalSpent, ordersCount }));

  return <SodiqlikView customers={customers} enabled={loyalty.enabled} saved={loyalty.saved} tiers={loyalty.tiers} />;
}
