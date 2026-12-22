import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CATEGORY_ORDER } from "@/lib/categories";
import { KategoriyalarView, type CategoryRow } from "@/components/refine/KategoriyalarView";

export default async function OmborKategoriyalarPage() {
  const session = await getSession();
  if (!session) return null;

  const [categories, totalProducts, uncategorized] = await Promise.all([
    prisma.category.findMany({
      where: { storeId: session.storeId },
      orderBy: CATEGORY_ORDER,
      include: { _count: { select: { products: { where: { hidden: false } } } } },
    }),
    prisma.product.count({ where: { storeId: session.storeId, hidden: false } }),
    prisma.product.count({ where: { storeId: session.storeId, categoryId: null, hidden: false } }),
  ]);

  const rows: CategoryRow[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    productCount: c._count.products,
    icon: c.icon,
    color: c.color,
    sortOrder: c.sortOrder,
    isPinned: c.isPinned,
  }));

  return <KategoriyalarView initialCategories={rows} totalProducts={totalProducts} uncategorized={uncategorized} />;
}
