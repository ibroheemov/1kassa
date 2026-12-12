import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { drawerRows } from "./drawers";
import { formatSom } from "./format";

// Records that change a drawer's cash outside sales and expenses. Two kinds:
// - REMOVAL: cash is taken out; the balance drops by `cashAmount` once an admin approves.
// - SHIFT: a shortage or surplus found when a shift was opened or closed (lib/shift.ts). The cash stays; the
//   `difference` changes the balance once an admin approves it.

/** Who a drawer's very first opening count is "taken over" from: its difference is the starting float, not a loss. */
export const FIRST_COUNT_FROM = "Boshlang‘ich qoldiq";

export type HandoverResult<T> = { ok: true; handover: T } | { ok: false; status: number; error: string };

const PENDING_EXISTS = "Bu kassada tasdiqlanmagan topshirish bor. Avval uni tasdiqlang yoki rad eting.";
const BUSY = "Bir vaqtda boshqa amal bajarildi. Qayta urinib ko‘ring.";
const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/** The drawer's id and whether it is the branch's main one; throws when it is not a drawer of the branch. */
async function drawerOf(db: Prisma.TransactionClient, branchId: string, drawerId: string) {
  return db.drawer.findFirstOrThrow({ where: { id: drawerId, branchId }, select: { id: true, isMain: true } });
}

/** Cash that should be in one drawer now. */
export async function drawerCash(db: Prisma.TransactionClient, storeId: string, branchId: string, drawerId: string) {
  const drawer = await drawerOf(db, branchId, drawerId);
  const cash = { storeId, branchId, method: "CASH" as const, ...drawerRows(drawer) };
  const cashIn = await db.ledgerEntry.aggregate({ where: { ...cash, direction: "IN" }, _sum: { amount: true } });
  const cashOut = await db.ledgerEntry.aggregate({ where: { ...cash, direction: "OUT" }, _sum: { amount: true } });
  const handed = await db.cashHandover.aggregate({
    where: { storeId, branchId, drawerId, status: "APPROVED" },
    _sum: { cashAmount: true, difference: true },
  });
  const moved = await transferSums(db, storeId, branchId, drawerId, "APPROVED");
  return (
    (cashIn._sum.amount ?? 0) -
    (cashOut._sum.amount ?? 0) -
    (handed._sum.cashAmount ?? 0) +
    (handed._sum.difference ?? 0) +
    moved.in -
    moved.out
  );
}

/** Cash moved into and out of a drawer from the branch's other drawers. */
async function transferSums(
  db: Prisma.TransactionClient,
  storeId: string,
  branchId: string,
  drawerId: string,
  status: "PENDING" | "APPROVED",
) {
  const where = { storeId, branchId, status };
  const into = await db.cashTransfer.aggregate({ where: { ...where, toDrawerId: drawerId }, _sum: { amount: true } });
  const out = await db.cashTransfer.aggregate({ where: { ...where, fromDrawerId: drawerId }, _sum: { amount: true } });
  return { in: into._sum.amount ?? 0, out: out._sum.amount ?? 0 };
}

/**
 * Cash physically expected in a drawer: the book balance, with undecided records taken as already happened
 * (a requested removal or transfer has left the drawer and reached the other one; a counted shortage or surplus is
 * really there).
 */
export async function expectedDrawer(db: Prisma.TransactionClient, storeId: string, branchId: string, drawerId: string) {
  const book = await drawerCash(db, storeId, branchId, drawerId);
  const pending = await db.cashHandover.aggregate({
    where: { storeId, branchId, drawerId, status: "PENDING" },
    _sum: { cashAmount: true, difference: true },
  });
  const moving = await transferSums(db, storeId, branchId, drawerId, "PENDING");
  return book - (pending._sum.cashAmount ?? 0) + (pending._sum.difference ?? 0) + moving.in - moving.out;
}

/**
 * Cash that may be taken out of a drawer: the expected cash without transfers still waiting to be confirmed on the
 * way in, so money is not spent twice if such a transfer is rejected.
 */
export async function availableDrawer(db: Prisma.TransactionClient, storeId: string, branchId: string, drawerId: string) {
  const expected = await expectedDrawer(db, storeId, branchId, drawerId);
  return expected - (await transferSums(db, storeId, branchId, drawerId, "PENDING")).in;
}

/** Card money the branch holds: card income minus card payouts. */
export async function cardBalance(db: Prisma.TransactionClient, storeId: string, branchId: string) {
  const where = { storeId, branchId, method: "CARD" as const };
  const [cardIn, cardOut] = await Promise.all([
    db.ledgerEntry.aggregate({ where: { ...where, direction: "IN" }, _sum: { amount: true } }),
    db.ledgerEntry.aggregate({ where: { ...where, direction: "OUT" }, _sum: { amount: true } }),
  ]);
  return (cardIn._sum.amount ?? 0) - (cardOut._sum.amount ?? 0);
}

/**
 * The refusal when a refund would take more cash than the drawer holds, or more card money than the branch has;
 * null when it is fine. The till's cash and the card balance never go below zero (see lib/payout.ts).
 */
export async function refundShort(storeId: string, branchId: string, drawerId: string, cash: number, card = 0) {
  if (cash > 0) {
    const held = await availableDrawer(prisma, storeId, branchId, drawerId);
    if (cash > held) {
      // With several tills the usual cause is refunding from the wrong one.
      const several = (await prisma.drawer.count({ where: { branchId, active: true } })) > 1;
      return several
        ? "Bu kassada qaytarish uchun yetarli naqd pul yo‘q. Savdoni naqd pul tushgan kassadan bekor qiling."
        : `Kassada qaytarish uchun yetarli naqd pul yo‘q: ${formatSom(Math.max(0, held))} bor. Avval kassaga kirim qiling.`;
    }
  }
  if (card > 0) {
    const held = await cardBalance(prisma, storeId, branchId);
    if (card > held) {
      return `Kartada qaytarish uchun yetarli pul yo‘q: ${formatSom(Math.max(0, held))} bor. Avval kartaga kirim qiling.`;
    }
  }
  return null;
}

/** A concurrent request that touched the same rows makes a serializable transaction fail with P2034. */
export async function serializable<T>(
  work: (tx: Prisma.TransactionClient) => Promise<HandoverResult<T>>,
): Promise<HandoverResult<T>> {
  try {
    return await prisma.$transaction(work, SERIALIZABLE);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return fail(409, BUSY);
    throw error;
  }
}

export const wholeSom = (value: unknown) => {
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : null;
};

/** Staff of a store: sign-in accounts and employees. */
export async function storePeople(storeId: string) {
  const [users, employees] = await Promise.all([
    prisma.user.findMany({ where: { storeId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({ where: { storeId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const seen = new Set<string>();
  return [...users, ...employees].filter((p) => !seen.has(p.id) && seen.add(p.id));
}

async function resolvePerson(storeId: string, id: unknown, typed: unknown): Promise<{ id: string | null; name: string }> {
  if (typeof id === "string" && id) {
    const person = (await storePeople(storeId)).find((p) => p.id === id);
    if (person) return { id: person.id, name: person.name };
  }
  return { id: null, name: String(typed ?? "").trim() };
}

/** Takes cash out of a drawer (REMOVAL). Shift counts are made through lib/shift.ts. */
export async function createCashHandover(
  storeId: string,
  branchId: string,
  drawerId: string,
  body: Record<string, unknown>,
) {
  // A person picked from the staff list is checked against the store and named from the record, not from the request.
  const giver = await resolvePerson(storeId, body.handedOverById, body.handedOverBy);
  const receiver = await resolvePerson(storeId, body.receivedById, body.receivedBy);
  const handedOverBy = giver.name;
  const receivedBy = receiver.name;
  if (!handedOverBy || !receivedBy) return fail(400, "Topshiruvchi va qabul qiluvchini kiriting");
  if (body.kind === "SHIFT") return fail(400, "Smena “Yangi sotuv” sahifasida topshiriladi");

  const cashAmount = wholeSom(body.cashAmount) ?? 0;
  // The Old design's handover also records card and nasiya figures; they never change the cash balance.
  const cardAmount = wholeSom(body.cardAmount) ?? 0;
  const creditAmount = wholeSom(body.creditAmount) ?? 0;
  if (cashAmount <= 0) return fail(400, "Summani kiriting");

  return serializable(async (tx) => {
    // One undecided removal per drawer, so the same cash can't be taken out twice.
    const pending = await tx.cashHandover.findFirst({
      where: { storeId, branchId, drawerId, kind: "REMOVAL", status: "PENDING" },
      select: { id: true },
    });
    if (pending) return fail(409, PENDING_EXISTS);
    if (cashAmount > (await availableDrawer(tx, storeId, branchId, drawerId))) return fail(400, "Kassada buncha naqd pul yo‘q");

    const handover = await tx.cashHandover.create({
      data: {
        storeId,
        branchId,
        drawerId,
        handedOverBy,
        receivedBy,
        handedOverById: giver.id,
        receivedById: receiver.id,
        note: String(body.note ?? "").trim() || null,
        kind: "REMOVAL",
        cashAmount,
        cardAmount,
        creditAmount,
        totalAmount: cashAmount + cardAmount + creditAmount,
      },
    });
    return { ok: true as const, handover };
  });
}

/** `where` identifies the handover within the caller's store (and branch, when one is picked). */
export async function decideCashHandover(
  where: { id: string; storeId: string; branchId?: string },
  status: "APPROVED" | "REJECTED",
) {
  return serializable(async (tx) => {
    const handover = await tx.cashHandover.findFirst({ where });
    if (!handover) return fail(404, "Topilmadi");
    if (handover.status !== "PENDING") return fail(409, "Bu topshirish bo‘yicha qaror allaqachon qabul qilingan");
    // Cash may have been spent since the removal was requested.
    // (availableDrawer already subtracts this pending removal.)
    if (
      status === "APPROVED" &&
      handover.kind === "REMOVAL" &&
      (await availableDrawer(tx, handover.storeId, handover.branchId, handover.drawerId)) < 0
    ) {
      return fail(409, "Kassada buncha naqd pul qolmagan. Topshirishni rad eting.");
    }
    const updated = await tx.cashHandover.update({
      where: { id: handover.id },
      data: { status, decidedAt: new Date() },
    });
    return { ok: true as const, handover: updated };
  });
}
