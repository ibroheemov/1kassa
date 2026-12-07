import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { Prisma, Shift } from "@prisma/client";
import { prisma } from "./prisma";
import type { SessionPayload } from "./auth";
import { FIRST_COUNT_FROM, expectedDrawer, serializable, wholeSom } from "./cashHandover";
import { resolveFeatures } from "./features";
import { DRAWER_COOKIE, activeDrawers, drawerRows, mainDrawerId } from "./drawers";

// Cashier shifts. A shift is opened by counting a drawer and closed by counting it again. One open shift per drawer
// (a branch has one or more drawers). A count that differs from the expected cash creates a pending SHIFT record
// for an admin to approve.

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/**
 * Whether selling needs an open shift: the store's setting, and always in a branch with several drawers, since only
 * a shift says which drawer takes a sale.
 */
export async function shiftRequired(storeId: string, branchId?: string | null) {
  const store = await prisma.store.findUnique({ where: { id: storeId }, select: { features: true } });
  if (resolveFeatures(store?.features).requireShift) return true;
  return branchId ? (await prisma.drawer.count({ where: { branchId, active: true } })) > 1 : false;
}

export function findOpenShift(db: Prisma.TransactionClient, storeId: string, branchId: string, drawerId?: string) {
  return db.shift.findFirst({
    where: { storeId, branchId, status: "OPEN", ...(drawerId ? { drawerId } : {}) },
    orderBy: { openedAt: "desc" },
  });
}

/** An employee works only in a shift they opened; admins and store users may work in any open shift of the branch. */
export function canUseShift(session: SessionPayload, shift: Pick<Shift, "openedById">) {
  return session.role !== "EMPLOYEE" || shift.openedById === session.userId;
}

/**
 * The shift a person works in among the branch's open ones: an employee's own; for anyone else the shift of the
 * drawer they picked, else their own, else the only open one. `ambiguous` is true when several are open and nothing
 * says which.
 */
export function chooseShift(session: SessionPayload, open: Shift[], pickedDrawerId?: string | null) {
  const own = open.find((shift) => shift.openedById === session.userId) ?? null;
  if (session.role === "EMPLOYEE") return { shift: own, ambiguous: false };
  const picked = pickedDrawerId ? open.find((shift) => shift.drawerId === pickedDrawerId) : undefined;
  const shift = picked ?? own ?? (open.length === 1 ? open[0] : null);
  return { shift, ambiguous: !shift && open.length > 1 };
}

export type WorkDrawer = { ok: true; drawerId: string; shift: Shift | null } | { ok: false; response: NextResponse };

const refuse = (status: number, error: string) => ({
  ok: false as const,
  response: NextResponse.json({ error }, { status }),
});

/**
 * The drawer a request that moves money works in, and the shift behind it; the refusal to return when the request
 * may not work at all.
 * - An employee works in the shift they opened.
 * - Anyone else works in the drawer they picked (`pick`, else a cookie), else their own open shift, else the branch's only open
 *   shift. With several shifts open and no pick there is nothing to guess from, so they are asked to pick.
 * - With no shift to work in, a store that requires shifts refuses; otherwise the picked or main drawer takes it.
 */
export async function workDrawer(
  session: SessionPayload,
  branchId: string,
  pick?: string | null,
): Promise<WorkDrawer> {
  const storeId = session.storeId;
  const required = await shiftRequired(storeId, branchId);
  const open = await prisma.shift.findMany({ where: { storeId, branchId, status: "OPEN" }, orderBy: { openedAt: "asc" } });
  const picked = session.role === "EMPLOYEE" ? undefined : pick || (await cookies()).get(DRAWER_COOKIE)?.value;
  const { shift, ambiguous } = chooseShift(session, open, picked);
  if (shift) return { ok: true, drawerId: shift.drawerId, shift };
  if (ambiguous) return refuse(409, "Bir nechta kassada smena ochiq. Qaysi kassada ishlashni tanlang");
  if (required) return refuse(409, "Avval Kassada smena oching");

  // No shift to work in and none required: the picked drawer takes it, else the main one.
  const pickedDrawer = picked
    ? await prisma.drawer.findFirst({ where: { id: picked, branchId, active: true }, select: { id: true } })
    : null;
  return { ok: true, drawerId: pickedDrawer?.id ?? (await mainDrawerId(storeId, branchId)), shift: null };
}

/**
 * The drawer for cash that needs no shift (an income, a supplier payment, payroll): the shift's drawer when there is
 * one to work in, else the picked drawer or the branch's main one.
 */
export async function actingDrawerId(session: SessionPayload, branchId: string) {
  const work = await workDrawer(session, branchId);
  if (work.ok) return work.drawerId;
  const picked = (await cookies()).get(DRAWER_COOKIE)?.value;
  const drawer = picked
    ? await prisma.drawer.findFirst({ where: { id: picked, branchId, active: true }, select: { id: true } })
    : null;
  return drawer?.id ?? (await mainDrawerId(session.storeId, branchId));
}

/**
 * The drawer cash is taken out of. An administrator may take it from any active drawer, with or without a shift.
 * Anyone else needs a drawer they can work in (workDrawer). A drawer named in the request is the one charged, or the
 * request is refused: it is never swapped for another.
 */
export async function removalDrawer(
  session: SessionPayload,
  branchId: string,
  pick?: string | null,
): Promise<{ ok: true; drawerId: string } | { ok: false; response: NextResponse }> {
  if (session.role === "ADMIN") {
    if (!pick) return { ok: true, drawerId: await actingDrawerId(session, branchId) };
    const drawer = await prisma.drawer.findFirst({
      where: { id: pick, storeId: session.storeId, branchId, active: true },
      select: { id: true },
    });
    return drawer ? { ok: true, drawerId: drawer.id } : refuse(404, "Kassa topilmadi");
  }
  const work = await workDrawer(session, branchId, pick);
  if (work.ok && pick && work.drawerId !== pick) return refuse(409, "Bu kassadan pul olish uchun unda smena ochiq bo‘lishi kerak");
  return work;
}

/**
 * Guard for actions that move money (sales, payments, refunds, cash expenses): the refusal to return when the
 * store requires a shift and there is no usable one in the branch, else null. Callers that also need the drawer
 * use workDrawer.
 */
export async function shiftBlock(session: SessionPayload, branchId: string | null) {
  if (!branchId) {
    if (!(await shiftRequired(session.storeId))) return null;
    return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  }
  const work = await workDrawer(session, branchId);
  return work.ok ? null : work.response;
}

export async function sessionName(session: SessionPayload) {
  const person =
    session.role === "EMPLOYEE"
      ? await prisma.employee.findFirst({
          where: { id: session.employeeId, storeId: session.storeId },
          select: { name: true },
        })
      : await prisma.user.findFirst({
          where: { id: session.userId, storeId: session.storeId },
          select: { name: true },
        });
  return person?.name ?? "Noma’lum";
}

export async function openShift(session: SessionPayload, branchId: string, body: Record<string, unknown>) {
  const counted = wholeSom(body.countedCash);
  if (counted === null) return fail(400, "Sanalgan naqd pulni kiriting");
  const storeId = session.storeId;
  const name = await sessionName(session);

  // The drawer to count: the one picked, or the branch's only one.
  const drawers = await activeDrawers(branchId);
  const requested = typeof body.drawerId === "string" ? body.drawerId : "";
  const drawer = requested ? drawers.find((d) => d.id === requested) : drawers.length === 1 ? drawers[0] : undefined;
  if (!drawer) return fail(400, requested ? "Kassa topilmadi" : "Qaysi kassani ochasiz? Kassani tanlang");

  return serializable(async (tx) => {
    const open = await findOpenShift(tx, storeId, branchId, drawer.id);
    if (open) return fail(409, `Bu kassada ${open.openedByName} ochgan smena bor`);
    // One shift at a time per person, so their sales always have a drawer.
    const mine = await tx.shift.findFirst({ where: { storeId, branchId, status: "OPEN", openedById: session.userId } });
    if (mine) return fail(409, "Sizda ochiq smena bor. Avval uni yoping");

    const expected = await expectedDrawer(tx, storeId, branchId, drawer.id);
    const previous = await tx.shift.findFirst({
      where: { storeId, branchId, drawerId: drawer.id },
      orderBy: { openedAt: "desc" },
    });
    const shift = await tx.shift.create({
      data: {
        storeId,
        branchId,
        drawerId: drawer.id,
        openedById: session.userId,
        openedByName: name,
        openingExpected: expected,
        openingCounted: counted,
      },
    });
    const difference = counted - expected;
    if (difference !== 0) {
      await tx.cashHandover.create({
        data: differenceRecord(shift, {
          from: previous?.closedByName ?? FIRST_COUNT_FROM,
          to: name,
          expected,
          counted,
          note: "Smena ochilishi",
        }),
      });
    }
    return { ok: true as const, handover: { shift, difference } };
  });
}

/** Closes with a count; `force` (admin only) closes a forgotten shift without one. */
export async function closeShift(
  session: SessionPayload,
  branchId: string | null,
  shiftId: string,
  body: Record<string, unknown>,
) {
  const force = body.force === true;
  if (force && session.role !== "ADMIN") return fail(403, "Smenani majburan faqat administrator yopadi");
  const counted = wholeSom(body.countedCash);
  if (!force && counted === null) return fail(400, "Sanalgan naqd pulni kiriting");
  const storeId = session.storeId;
  const name = await sessionName(session);

  return serializable(async (tx) => {
    const shift = await tx.shift.findFirst({ where: { id: shiftId, storeId, ...(branchId ? { branchId } : {}) } });
    if (!shift) return fail(404, "Smena topilmadi");
    if (shift.status !== "OPEN") return fail(409, "Bu smena allaqachon yopilgan");
    if (session.role !== "ADMIN" && shift.openedById !== session.userId) {
      return fail(403, "Smenani uni ochgan kassir yoki administrator yopadi");
    }

    const expected = await expectedDrawer(tx, storeId, shift.branchId, shift.drawerId);
    const difference = force ? 0 : counted! - expected;
    const closed = await tx.shift.update({
      where: { id: shift.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedByName: name,
        closingExpected: expected,
        closingCounted: force ? null : counted,
        forceClosed: force,
        note: String(body.note ?? "").trim() || null,
      },
    });
    if (difference !== 0) {
      await tx.cashHandover.create({
        data: differenceRecord(shift, {
          from: shift.openedByName,
          to: name,
          expected,
          counted: counted!,
          note: "Smena yopilishi",
        }),
      });
    }
    return { ok: true as const, handover: { shift: closed, difference } };
  });
}

function differenceRecord(
  shift: Shift,
  d: { from: string; to: string; expected: number; counted: number; note: string },
): Prisma.CashHandoverUncheckedCreateInput {
  return {
    storeId: shift.storeId,
    branchId: shift.branchId,
    drawerId: shift.drawerId,
    shiftId: shift.id,
    kind: "SHIFT",
    handedOverBy: d.from,
    receivedBy: d.to,
    note: d.note,
    expectedCash: d.expected,
    countedCash: d.counted,
    difference: d.counted - d.expected,
    totalAmount: d.counted,
  };
}

/** What passed through the shift's drawer while it ran (one shift per drawer, so the window is exact). */
export async function shiftTotals(shift: Shift) {
  const drawer = await prisma.drawer.findUniqueOrThrow({ where: { id: shift.drawerId }, select: { id: true, isMain: true } });
  const window = { gte: shift.openedAt, ...(shift.closedAt ? { lte: shift.closedAt } : {}) };
  const where = { storeId: shift.storeId, branchId: shift.branchId, createdAt: window, ...drawerRows(drawer) };
  const [sales, ledger] = await Promise.all([
    prisma.sale.aggregate({ where: { ...where, canceled: false }, _count: { _all: true }, _sum: { total: true } }),
    prisma.ledgerEntry.groupBy({ by: ["method", "direction"], where, _sum: { amount: true } }),
  ]);
  const sum = (method: string, direction: string) =>
    ledger.find((row) => row.method === method && row.direction === direction)?._sum.amount ?? 0;
  return {
    sales: sales._count._all,
    salesTotal: sales._sum.total ?? 0,
    cashIn: sum("CASH", "IN"),
    cashOut: sum("CASH", "OUT"),
    cardIn: sum("CARD", "IN"),
  };
}
