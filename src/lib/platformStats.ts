import { prisma } from "./prisma";

export type StoreRow = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  suspendedAt: Date | null;
  owner: { name: string; phone: string | null } | null;
  branches: number;
  staff: number;
  products: number;
  salesThisMonth: number;
  lastSaleAt: Date | null;
  /** Bytes of product and employee photos kept in the database (the bulk of a store's size). */
  photoBytes: number;
  subscription: { free: boolean; paidUntil: Date } | null;
};

/** One row per store for the platform admin's store list (and its detail page with `storeId`). */
export async function platformStoreRows(storeId?: string): Promise<StoreRow[]> {
  const where = storeId ? { id: storeId } : {};
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [stores, sales, lastSales, photos] = await Promise.all([
    prisma.store.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        suspendedAt: true,
        subscription: { select: { free: true, paidUntil: true } },
        users: { where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, take: 1, select: { name: true, phone: true } },
        _count: { select: { branches: true, users: true, employees: true, products: true } },
      },
    }),
    prisma.sale.groupBy({
      by: ["storeId"],
      where: { ...(storeId ? { storeId } : {}), canceled: false, createdAt: { gte: monthStart } },
      _sum: { total: true },
    }),
    prisma.sale.groupBy({ by: ["storeId"], where: storeId ? { storeId } : {}, _max: { createdAt: true } }),
    prisma.$queryRaw<{ storeId: string; bytes: bigint }[]>`
      SELECT "storeId", SUM(bytes)::bigint AS bytes FROM (
        SELECT "storeId", COALESCE(octet_length("imageUrl"), 0) + COALESCE(octet_length("images"::text), 0) AS bytes FROM "Product"
        UNION ALL
        SELECT "storeId", COALESCE(octet_length("photoUrl"), 0) FROM "Employee"
      ) t
      GROUP BY "storeId"`,
  ]);

  const salesBy = new Map(sales.map((s) => [s.storeId, s._sum.total ?? 0]));
  const lastBy = new Map(lastSales.map((s) => [s.storeId, s._max.createdAt]));
  const photosBy = new Map(photos.map((p) => [p.storeId, Number(p.bytes)]));

  return stores.map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    createdAt: s.createdAt,
    suspendedAt: s.suspendedAt,
    owner: s.users[0] ?? null,
    branches: s._count.branches,
    staff: s._count.users + s._count.employees,
    products: s._count.products,
    salesThisMonth: salesBy.get(s.id) ?? 0,
    lastSaleAt: lastBy.get(s.id) ?? null,
    photoBytes: photosBy.get(s.id) ?? 0,
    subscription: s.subscription,
  }));
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
