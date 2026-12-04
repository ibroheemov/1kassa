import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MAIN_DRAWER_NAME } from "@/lib/drawers";

export const MAIN_BRANCH_NAME = "Asosiy filial";

/** The store's main branch, created on first use (stores made before branches existed are backfilled by a migration). */
export async function ensureMainBranch(storeId: string) {
  const existing = await prisma.branch.findFirst({ where: { storeId, isMain: true } });
  if (existing) return existing;
  const sameName = await prisma.branch.findFirst({ where: { storeId, name: MAIN_BRANCH_NAME } });
  if (sameName) return prisma.branch.update({ where: { id: sameName.id }, data: { isMain: true } });
  return prisma.branch.create({
    data: { storeId, name: MAIN_BRANCH_NAME, isMain: true, drawers: { create: { storeId, name: MAIN_DRAWER_NAME, isMain: true } } },
  });
}

/** Reads the optional location of a branch from a request body; `error` is set when a value is invalid. */
export function readBranchPlace(body: Record<string, unknown>) {
  const lat = body.lat == null || body.lat === "" ? null : Number(body.lat);
  const lng = body.lng == null || body.lng === "" ? null : Number(body.lng);
  const radius = body.radius == null || body.radius === "" ? 100 : Math.round(Number(body.radius));
  if ((lat == null) !== (lng == null)) return { error: "Joylashuvni to‘liq aniqlang" };
  if (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) return { error: "Joylashuv noto‘g‘ri" };
  if (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) return { error: "Joylashuv noto‘g‘ri" };
  if (!Number.isFinite(radius) || radius < 10 || radius > 100000)
    return { error: "Ruxsat doirasi 10 metrdan kam bo‘lmasin" };
  return { lat, lng, radius };
}

type BranchDb = Pick<Prisma.TransactionClient, "branch">;

/** Id of the store's main branch; creates it when missing. Works inside a transaction when given `tx`. */
export async function getMainBranchId(storeId: string, db: BranchDb = prisma): Promise<string> {
  const main = await db.branch.findFirst({ where: { storeId, isMain: true }, select: { id: true } });
  if (main) return main.id;
  return (await ensureMainBranch(storeId)).id;
}
