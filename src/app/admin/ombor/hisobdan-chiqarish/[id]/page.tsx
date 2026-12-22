import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { getWriteOffDetail } from "@/lib/writeOff";
import { WriteOffDetailView } from "@/components/refine/ombor/WriteOffDetailView";

export default async function WriteOffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const scope = await getScope();
  if (!scope) redirect("/login");
  if (scope.session.role !== "ADMIN") redirect("/admin/ombor");

  const { id } = await params;
  const writeOff = await getWriteOffDetail(scope.storeId, id);
  if (!writeOff) notFound();

  // The write-off's own branch: its stock is what can be taken off.
  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: scope.storeId, hidden: false },
      select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true, stock: true },
      orderBy: { name: "asc" },
    }),
    writeOff.branchId,
  );

  return <WriteOffDetailView initialWriteOff={writeOff} branchProducts={products} />;
}
