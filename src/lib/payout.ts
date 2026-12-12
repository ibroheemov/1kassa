import type { Prisma } from "@prisma/client";
import { availableDrawer, cardBalance } from "./cashHandover";

export { cardBalance };
import { formatSom } from "./format";

// Money going out of the business. The till's cash (Naqd) and the card balance (Karta) can never go below zero:
// a payout from either may take only what is there. Money the owner pays from elsewhere (his own pocket, another
// account) is method EXTERNAL ("Boshqa manba"): it is still an expense in the books and reports, but it leaves the
// Naqd and Karta balances alone, since they only ever count CASH and CARD rows.

export type PayoutMethod = "CASH" | "CARD" | "EXTERNAL";

/** Reads a payout method from a request body: CARD, EXTERNAL ("Boshqa manba"), or CASH by default. */
export function payoutMethod(value: unknown): PayoutMethod {
  return value === "CARD" ? "CARD" : value === "EXTERNAL" ? "EXTERNAL" : "CASH";
}

/** Thrown inside a transaction when a payout would take more than the till or the card holds; rolls it back. */
export class ShortOfMoney extends Error {}

/**
 * Stops a payout that would make the drawer's cash or the branch's card balance negative, by throwing ShortOfMoney
 * with the message to show. `otherSource` says whether the form offers "Boshqa manba", so the message can point to it.
 */
export async function assertPayout(
  db: Prisma.TransactionClient,
  p: {
    storeId: string;
    branchId: string;
    drawerId: string;
    method: string;
    amount: number;
    otherSource?: boolean;
  },
) {
  if (p.amount <= 0 || (p.method !== "CASH" && p.method !== "CARD")) return;
  const card = p.method === "CARD";
  const held = card
    ? await cardBalance(db, p.storeId, p.branchId)
    : await availableDrawer(db, p.storeId, p.branchId, p.drawerId);
  if (p.amount <= held) return;
  const where = card ? "Kartada" : "Kassada";
  const fix = p.otherSource
    ? "Pul boshqa joydan (masalan, o‘z cho‘ntagingizdan) berilgan bo‘lsa, “Boshqa manba”ni tanlang."
    : "Avval kassaga kirim qiling yoki boshqa to‘lov turini tanlang.";
  throw new ShortOfMoney(`${where} yetarli pul yo‘q: ${formatSom(Math.max(0, held))} bor. ${fix}`);
}

/** Runs a transaction that may call assertPayout: its result, or the ShortOfMoney that stopped it. */
export async function orShort<T>(work: Promise<T>): Promise<T | ShortOfMoney> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof ShortOfMoney) return error;
    throw error;
  }
}

type Row = { direction: "IN" | "OUT"; method: string; amount: number };

/** How much a ledger row adds to (or, negative, takes from) one balance: Naqd ("CASH") or Karta ("CARD"). */
const effect = (row: Row, method: "CASH" | "CARD") =>
  row.method !== method ? 0 : row.direction === "IN" ? row.amount : -row.amount;

/**
 * After an edit of a ledger row has been written (in the same transaction): when the edit lowered the Naqd or Karta
 * balance, that balance must still be zero or more. Throws ShortOfMoney otherwise, so the edit rolls back.
 * An edit that doesn't lower a balance is always allowed, even while an old one is still below zero.
 */
export async function assertEditKeepsBalance(
  db: Prisma.TransactionClient,
  p: { storeId: string; branchId: string; drawerId: string | null; before: Row; after: Row },
) {
  for (const method of ["CASH", "CARD"] as const) {
    if (effect(p.after, method) >= effect(p.before, method)) continue;
    const drawerId =
      p.drawerId ??
      (await db.drawer.findFirst({ where: { branchId: p.branchId, isMain: true }, select: { id: true } }))?.id;
    const held =
      method === "CARD"
        ? await cardBalance(db, p.storeId, p.branchId)
        : drawerId
          ? await availableDrawer(db, p.storeId, p.branchId, drawerId)
          : 0;
    if (held < 0) {
      const where = method === "CARD" ? "Kartada" : "Kassada";
      throw new ShortOfMoney(
        `${where} yetarli pul yo‘q: bu o‘zgarish qoldiqni ${formatSom(-held)} ga minusga tushiradi. ` +
          "Pul boshqa joydan berilgan bo‘lsa, “Boshqa manba”ni tanlang.",
      );
    }
  }
}
