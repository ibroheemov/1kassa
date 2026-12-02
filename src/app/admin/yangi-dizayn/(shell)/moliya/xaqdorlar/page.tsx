import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { inStockWhere, withBranchStock } from "@/lib/stock";
import { XaqdorlarView } from "@/components/refine/moliya/XaqdorlarView";

// New design -> Moliya -> Xaqdorlar. Customers are shared by the store; products are the ones in stock in the
// active branch, with its counts (a new order reserves that branch's stock).
export default async function NewDesignXaqdorlarPage() {
  const scope = await getScope();
  if (!scope) redirect("/login");

  const [customers, products] = await Promise.all([
    prisma.customer.findMany({
      where: { storeId: scope.storeId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true },
    }),
    prisma.product
      .findMany({
        where: { storeId: scope.storeId, ...inStockWhere(scope.branchId) },
        orderBy: { name: "asc" },
        select: { id: true, name: true, price: true, stock: true, unit: true },
      })
      .then((rows) => withBranchStock(rows, scope.branchId)),
  ]);
  return <XaqdorlarView customers={customers} products={products} />;
}
