import type { Prisma } from "@prisma/client";

// A sale's money goes into the cash book one row per method, so the drawer (CASH) and the card balance (CARD)
// stay right when a customer pays part in cash and part by card. A row labelled MIXED would be skipped by both.

type Row = { method: "CASH" | "CARD" | "CUSTOM"; amount: number };

/** The rows a sale puts into the book: its cash, its card part and any instant custom method (Click, Payme...). */
export function saleIncomeRows(parts: { cash: number; card: number; custom: number }): Row[] {
  const rows: Row[] = [
    { method: "CASH", amount: parts.cash },
    { method: "CARD", amount: parts.card },
    { method: "CUSTOM", amount: parts.custom },
  ];
  return rows.filter((row) => row.amount > 0);
}

/** The rows that give a canceled sale's money back: whatever it took in, per method, so nothing stays counted. */
export function refundRowsFor(incoming: { method: string; amount: number }[]): Row[] {
  const rows = incoming.filter(
    (row): row is Row => (row.method === "CASH" || row.method === "CARD" || row.method === "CUSTOM") && row.amount > 0,
  );
  return rows;
}

/** Writes one book row per method, in the same transaction as the sale (or its cancellation). `base.drawerId` is the drawer that took (or gave back) the money. */
export async function writeSaleRows(
  tx: Prisma.TransactionClient,
  rows: Row[],
  base: Omit<Prisma.LedgerEntryUncheckedCreateInput, "amount" | "method">,
) {
  for (const row of rows) {
    await tx.ledgerEntry.create({ data: { ...base, amount: row.amount, method: row.method } });
  }
}
