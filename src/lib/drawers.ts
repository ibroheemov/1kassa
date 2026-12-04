import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

// Cash drawers (tills). A branch has one main drawer and may have more; each has its own cash, shifts and cash
// removals. Stock and the cash book stay per branch: only cash is split by drawer.
//
// A cash-book row with no drawer (old rows, and cash paid or taken with no cashier behind it, like a supplier
// payment) counts toward the branch's main drawer, so the drawers always add up to the branch's cash.

export const MAIN_DRAWER_NAME = "Asosiy kassa";
export const DRAWER_COOKIE = "savdo_drawer";

type DrawerDb = Pick<Prisma.TransactionClient, "drawer">;

/** Id of the branch's main drawer; creates it when missing (a branch made before drawers existed has one from the migration). */
export async function mainDrawerId(storeId: string, branchId: string, db: DrawerDb = prisma): Promise<string> {
  const main = await db.drawer.findFirst({ where: { branchId, isMain: true }, select: { id: true } });
  if (main) return main.id;
  const created = await db.drawer.create({
    data: { storeId, branchId, name: MAIN_DRAWER_NAME, isMain: true },
    select: { id: true },
  });
  return created.id;
}

/** The branch's drawers that can still be worked in, main first. */
export function activeDrawers(branchId: string, db: DrawerDb = prisma) {
  return db.drawer.findMany({
    where: { branchId, active: true },
    orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true, isMain: true },
  });
}

/** Rows (cash book or sales) that belong to a drawer: its own, plus the unassigned ones when it is the main one. */
export function drawerRows(drawer: { id: string; isMain: boolean }) {
  return { OR: drawer.isMain ? [{ drawerId: drawer.id }, { drawerId: null }] : [{ drawerId: drawer.id }] };
}
