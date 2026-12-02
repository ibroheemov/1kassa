import { prisma } from "./prisma";
import type { Scope } from "./scope";
import { canUseShift, findOpenShift, shiftRequired } from "./shift";

export type CurrentShift = {
  required: boolean;
  /** False while an admin is looking at all branches: a shift belongs to one. */
  hasBranch: boolean;
  shift: { id: string; openedByName: string; openedAt: string; usable: boolean; canClose: boolean } | null;
};

/** The Kassa screen's view of the branch's open shift. Deliberately without the expected cash: the count is blind. */
export async function currentShift(scope: Scope): Promise<CurrentShift> {
  const required = await shiftRequired(scope.storeId);
  if (!scope.branchId) return { required, hasBranch: false, shift: null };
  const shift = await findOpenShift(prisma, scope.storeId, scope.branchId);
  return {
    required,
    hasBranch: true,
    shift: shift && {
      id: shift.id,
      openedByName: shift.openedByName,
      openedAt: shift.openedAt.toISOString(),
      usable: canUseShift(scope.session, shift),
      canClose: scope.session.role === "ADMIN" || shift.openedById === scope.session.userId,
    },
  };
}
