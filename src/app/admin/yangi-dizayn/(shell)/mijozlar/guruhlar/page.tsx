import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { resolveFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { getSegments } from "@/lib/customerRows";
import { GuruhlarView } from "@/components/refine/mijozlar/GuruhlarView";

export default async function NewDesignGuruhlarPage() {
  const session = await getSession();
  if (!session) return null;

  // Hidden until the store switches this feature on in Sozlamalar.
  const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { features: true } });
  if (!resolveFeatures(store?.features).customerGroups) redirect("/admin/yangi-dizayn/mijozlar");

  const [segments, totalCustomers] = await Promise.all([
    getSegments(session.storeId),
    prisma.customer.count({ where: { storeId: session.storeId } }),
  ]);

  return <GuruhlarView groups={segments.groups} tags={segments.tags} totalCustomers={totalCustomers} />;
}
