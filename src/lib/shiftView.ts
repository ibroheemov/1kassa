import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { Scope } from "./scope";
import { DRAWER_COOKIE, activeDrawers } from "./drawers";
import { chooseShift, shiftRequired } from "./shift";

export type DrawerStatus = {
  id: string;
  name: string;
  isMain: boolean;
  /** The shift open on this drawer, if any. */
  shift: { id: string; openedByName: string; openedAt: string } | null;
};

export type CurrentShift = {
  required: boolean;
  /** False while an admin is looking at all branches: a shift belongs to one. */
  hasBranch: boolean;
  /** The branch's drawers and who has each one open. */
  drawers: DrawerStatus[];
  /** The shift this person works in (their own; for staff the picked drawer's, or the only open one). */
  shift: { id: string; openedByName: string; openedAt: string; drawerId: string; drawerName: string; usable: boolean; canClose: boolean } | null;
  /** Several shifts are open and nothing says which one this person works in: they pick a drawer. */
  needsPick: boolean;
  /** Staff (not employees) may switch between the open drawers. */
  canPick: boolean;
};

/** The Kassa screen's view of the branch's drawers and the shift being worked in. Deliberately without the expected cash: the count is blind. */
export async function currentShift(scope: Scope): Promise<CurrentShift> {
  const required = await shiftRequired(scope.storeId, scope.branchId);
  if (!scope.branchId) return { required, hasBranch: false, drawers: [], shift: null, needsPick: false, canPick: false };

  const [drawers, open] = await Promise.all([
    activeDrawers(scope.branchId),
    prisma.shift.findMany({
      where: { storeId: scope.storeId, branchId: scope.branchId, status: "OPEN" },
      orderBy: { openedAt: "asc" },
    }),
  ]);
  const picked = scope.session.role === "EMPLOYEE" ? null : ((await cookies()).get(DRAWER_COOKIE)?.value ?? null);
  const { shift, ambiguous } = chooseShift(scope.session, open, picked);
  const nameOf = (id: string) => drawers.find((d) => d.id === id)?.name ?? "";

  return {
    required,
    hasBranch: true,
    drawers: drawers.map((drawer) => {
      const s = open.find((x) => x.drawerId === drawer.id);
      return { ...drawer, shift: s ? { id: s.id, openedByName: s.openedByName, openedAt: s.openedAt.toISOString() } : null };
    }),
    shift: shift && {
      id: shift.id,
      openedByName: shift.openedByName,
      openedAt: shift.openedAt.toISOString(),
      drawerId: shift.drawerId,
      drawerName: nameOf(shift.drawerId),
      usable: true,
      canClose: scope.session.role === "ADMIN" || shift.openedById === scope.session.userId,
    },
    needsPick: ambiguous,
    canPick: scope.session.role !== "EMPLOYEE",
  };
}
