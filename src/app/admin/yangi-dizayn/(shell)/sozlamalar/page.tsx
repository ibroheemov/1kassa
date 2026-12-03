import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { SozlamalarView } from "@/components/refine/SozlamalarView";
import { monthlyAmount, storeBilling } from "@/lib/billing";

export default async function NewDesignSozlamalarPage() {
  const session = await getSession();
  if (!session) return null;
  // Switching features on and off is for the store's administrator only.
  if (session.role !== "ADMIN") redirect("/admin/yangi-dizayn");

  const [store, user, billing, branches, cards] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } }),
    storeBilling(session.storeId),
    prisma.branch.count({ where: { storeId: session.storeId } }),
    prisma.paymentCard.count({ where: { active: true } }),
  ]);
  return (
    <SozlamalarView
      initialFeatures={resolveFeatures(store?.features)}
      loginPhone={user?.phone ?? null}
      storeSlug={store?.slug ?? ""}
      subscription={{
        state: billing.state,
        paidUntil: billing.paidUntil,
        readOnlyFrom: billing.readOnlyFrom,
        branches,
        monthly: monthlyAmount(branches, billing.settings),
        monthlyPrice: billing.settings.monthlyPrice,
        extraBranchPrice: billing.settings.extraBranchPrice,
        canPay: cards > 0,
        unpaid: billing.unpaid.map((i) => ({ id: i.id, periodStart: i.periodStart, periodEnd: i.periodEnd, amount: i.amount, branches: i.branches })),
      }}
    />
  );
}
