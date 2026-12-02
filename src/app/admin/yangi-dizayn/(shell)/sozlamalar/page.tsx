import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { SozlamalarView } from "@/components/refine/SozlamalarView";

export default async function NewDesignSozlamalarPage() {
  const session = await getSession();
  if (!session) return null;
  // Switching features on and off is for the store's administrator only.
  if (session.role !== "ADMIN") redirect("/admin/yangi-dizayn");

  const [store, user] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } }),
  ]);
  return (
    <SozlamalarView
      initialFeatures={resolveFeatures(store?.features)}
      loginPhone={user?.phone ?? null}
      storeSlug={store?.slug ?? ""}
    />
  );
}
