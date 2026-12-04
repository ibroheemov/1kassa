import { prisma } from "./prisma";
import type { SessionPayload } from "./auth";
import { availableDrawer, serializable, wholeSom } from "./cashHandover";
import { activeDrawers } from "./drawers";
import { sessionName } from "./shift";

// Cash moved between two drawers of a branch.
// - An administrator may send from any drawer; anyone else only from the drawer of a shift they opened.
// - The cashier of the receiving drawer's open shift confirms or rejects it; an administrator always may.
// - An administrator's own transfer into a drawer nobody else is working in needs no second step.

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

const openShifts = (storeId: string, branchId: string) =>
  prisma.shift.findMany({ where: { storeId, branchId, status: "OPEN" }, select: { drawerId: true, openedById: true } });

/** The drawers whose open shift this person opened. */
async function ownDrawerIds(session: SessionPayload, branchId: string) {
  const open = await openShifts(session.storeId, branchId);
  return new Set(open.filter((s) => s.openedById === session.userId).map((s) => s.drawerId));
}

/**
 * The branch's latest transfers and what this person may do. An employee sees only those touching the drawer of
 * their own shift. With no branch (an admin looking at all of them) the list is every branch's and read only.
 */
export async function listTransfers(session: SessionPayload, branchId: string | null) {
  const [mine, drawers] = branchId
    ? await Promise.all([ownDrawerIds(session, branchId), activeDrawers(branchId)])
    : [new Set<string>(), []];
  const admin = session.role === "ADMIN";
  const own = [...mine];
  const rows = await prisma.cashTransfer.findMany({
    where: {
      storeId: session.storeId,
      ...(branchId ? { branchId } : {}),
      ...(session.role === "EMPLOYEE" ? { OR: [{ fromDrawerId: { in: own } }, { toDrawerId: { in: own } }] } : {}),
    },
    // The ones still waiting first, so an old one is never pushed off the list.
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 50,
    include: { fromDrawer: { select: { name: true } }, toDrawer: { select: { name: true } } },
  });
  return {
    transfers: rows.map((row) => ({
      id: row.id,
      amount: row.amount,
      note: row.note,
      status: row.status,
      createdAt: row.createdAt,
      createdByName: row.createdByName,
      decidedByName: row.decidedByName,
      from: row.fromDrawer.name,
      to: row.toDrawer.name,
      incoming: mine.has(row.toDrawerId),
      canDecide: Boolean(branchId) && row.status === "PENDING" && (admin || mine.has(row.toDrawerId)),
    })),
    drawers: drawers.map(({ id, name }) => ({ id, name })),
    /** Where this person may send from. */
    sources: drawers.filter((d) => admin || mine.has(d.id)).map((d) => d.id) as string[],
  };
}

export async function createTransfer(session: SessionPayload, branchId: string, body: Record<string, unknown>) {
  const storeId = session.storeId;
  const drawers = await activeDrawers(branchId);
  const from = drawers.find((d) => d.id === body.fromDrawerId);
  const to = drawers.find((d) => d.id === body.toDrawerId);
  if (!from || !to) return fail(404, "Kassa topilmadi");
  if (from.id === to.id) return fail(400, "Boshqa kassani tanlang");
  const amount = wholeSom(body.amount) ?? 0;
  if (amount <= 0) return fail(400, "Summani kiriting");
  const note = String(body.note ?? "").trim() || null;
  const name = await sessionName(session);

  return serializable(async (tx) => {
    const open = await tx.shift.findMany({ where: { storeId, branchId, status: "OPEN" }, select: { drawerId: true, openedById: true } });
    const admin = session.role === "ADMIN";
    if (!admin && !open.some((s) => s.drawerId === from.id && s.openedById === session.userId)) {
      return fail(403, "Faqat o‘z smenangizdagi kassadan o‘tkaza olasiz");
    }
    if (amount > (await availableDrawer(tx, storeId, branchId, from.id))) return fail(400, "Kassada buncha naqd pul yo‘q");

    const receiver = open.find((s) => s.drawerId === to.id);
    const done = admin && (!receiver || receiver.openedById === session.userId);
    const transfer = await tx.cashTransfer.create({
      data: {
        storeId,
        branchId,
        fromDrawerId: from.id,
        toDrawerId: to.id,
        amount,
        note,
        createdById: session.userId,
        createdByName: name,
        ...(done ? { status: "APPROVED" as const, decidedByName: name, decidedAt: new Date() } : {}),
      },
    });
    return { ok: true as const, handover: transfer };
  });
}

export async function decideTransfer(session: SessionPayload, branchId: string, id: string, status: "APPROVED" | "REJECTED") {
  const storeId = session.storeId;
  const name = await sessionName(session);
  return serializable(async (tx) => {
    const transfer = await tx.cashTransfer.findFirst({ where: { id, storeId, branchId } });
    if (!transfer) return fail(404, "Topilmadi");
    if (session.role !== "ADMIN") {
      const shift = await tx.shift.findFirst({
        where: { storeId, branchId, status: "OPEN", drawerId: transfer.toDrawerId, openedById: session.userId },
        select: { id: true },
      });
      if (!shift) return fail(403, "O‘tkazmani qabul qiluvchi kassir yoki administrator tasdiqlaydi");
    }
    if (transfer.status !== "PENDING") return fail(409, "Bu o‘tkazma bo‘yicha qaror allaqachon qabul qilingan");
    // Cash may have been spent since the transfer was sent. (availableDrawer already subtracts it.)
    if (status === "APPROVED" && (await availableDrawer(tx, storeId, branchId, transfer.fromDrawerId)) < 0) {
      return fail(409, "Jo‘natuvchi kassada buncha naqd pul qolmagan. O‘tkazmani rad eting.");
    }
    const updated = await tx.cashTransfer.update({
      where: { id: transfer.id },
      data: { status, decidedByName: name, decidedAt: new Date() },
    });
    return { ok: true as const, handover: updated };
  });
}
