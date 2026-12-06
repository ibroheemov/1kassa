import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { BuyurtmalarView } from "@/components/refine/BuyurtmalarView";

export default async function NewDesignBuyurtmalarPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  if (!session) return null;

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
  if (!resolveFeatures(store?.features).customerOrders) redirect("/admin/mijozlar");

  // ?tab=yetkazish opens the delivery list (linked from the delivery reminders).
  const { tab } = await searchParams;
  return <BuyurtmalarView initialSection={tab === "yetkazish" ? "yetkazish" : "buyurtmalar"} />;
}
