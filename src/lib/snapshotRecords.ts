import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { cardBalance, drawerCash, expectedDrawer } from "./cashHandover";
import type { RecordsAnswer } from "./copyParts";
import { todayYmd, ymd } from "./debtBook";
import { DAYS_KEPT, ROWS_KEPT, type CustomerDebt, type DeviceRecords, type RecordName, type SavedCash, type SavedContract, type SavedDebt, type SavedEntry, type SavedSale } from "./deviceRecords";
import type { Features } from "./features";
import { receiptNumber, resolveMethodLabel } from "./receipt";
import { saleRowInclude, toSaleRow } from "./salesList";
import type { Scope } from "./scope";

// What a till keeps for the pages other than the sale screen (lib/deviceRecords.ts). The device can be lost or shared:
// no profit, no cost prices, no notes about people.

const DAY_MS = 86_400_000;
/** How long something paid off stays on the device. */
const SETTLED_DAYS = 30;

export const hashOf = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);

const payment = (p: { amount: number; createdAt: Date }) => ({ amount: p.amount, date: ymd(p.createdAt) });

/** What each customer still owes, counted as on the Mijozlar page (lib/customerRows.ts); who owes nothing is left out. */
async function customerDebts(storeId: string): Promise<CustomerDebt[]> {
  const select = { customerId: true, totalAmount: true, paidAmount: true, dueDate: true } as const;
  const [credits, entries] = await Promise.all([
    prisma.creditLedger.findMany({ where: { storeId, paidAmount: { lt: prisma.creditLedger.fields.totalAmount } }, select }),
    prisma.debtEntry.findMany({
      where: { storeId, canceledAt: null, customerId: { not: null }, paidAmount: { lt: prisma.debtEntry.fields.totalAmount } },
      select,
    }),
  ]);
  const byCustomer = new Map<string, CustomerDebt>();
  for (const row of [...credits, ...entries]) {
    const id = row.customerId!;
    const debt = row.totalAmount - row.paidAmount;
    const due = ymd(row.dueDate);
    const known = byCustomer.get(id);
    byCustomer.set(id, known ? { id, debt: known.debt + debt, due: due < known.due ? due : known.due } : { id, debt, due });
  }
  // Always in the same order, or an unchanged list would look changed.
  return [...byCustomer.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Contracts are shared by the store's branches, as on the Nasiya page. */
async function contracts(storeId: string): Promise<SavedContract[]> {
  const rows = await prisma.creditLedger.findMany({
    where: {
      storeId,
      plan: { isNot: null },
      OR: [
        { paidAmount: { lt: prisma.creditLedger.fields.totalAmount } },
        { payments: { some: { createdAt: { gte: new Date(Date.now() - SETTLED_DAYS * DAY_MS) } } } },
      ],
    },
    select: {
      id: true, saleId: true, totalAmount: true, paidAmount: true, createdAt: true,
      customer: { select: { name: true, phone: true } },
      sale: { select: { items: { select: { name: true, qty: true, unit: true }, orderBy: { id: "asc" } } } },
      plan: { select: { downPayment: true, dues: { select: { seq: true, dueDate: true, amount: true }, orderBy: { seq: "asc" } } } },
      payments: { select: { amount: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    number: receiptNumber(row.saleId ?? row.id),
    customer: row.customer.name,
    phone: row.customer.phone,
    items: row.sale?.items ?? [],
    total: row.plan!.downPayment + row.totalAmount,
    downPayment: row.plan!.downPayment,
    financed: row.totalAmount,
    paid: row.paidAmount,
    dues: row.plan!.dues.map((d) => ({ seq: d.seq, date: ymd(d.dueDate), amount: d.amount })),
    payments: row.payments.map(payment),
    date: ymd(row.createdAt),
  }));
}

async function debtBook(storeId: string, branchId: string): Promise<SavedDebt[]> {
  const rows = await prisma.debtEntry.findMany({
    where: {
      storeId,
      branchId,
      canceledAt: null,
      OR: [
        { paidAmount: { lt: prisma.debtEntry.fields.totalAmount } },
        { payments: { some: { createdAt: { gte: new Date(Date.now() - SETTLED_DAYS * DAY_MS) } } } },
      ],
    },
    select: {
      id: true, debtorName: true, phone: true, item: true, totalAmount: true, paidAmount: true, dueDate: true, createdAt: true, saleId: true,
      payments: { select: { amount: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    debtor: row.debtorName,
    phone: row.phone,
    item: row.item,
    total: row.totalAmount,
    paid: row.paidAmount,
    due: ymd(row.dueDate),
    date: ymd(row.createdAt),
    receipt: row.saleId ? receiptNumber(row.saleId) : null,
    payments: row.payments.map(payment),
  }));
}

async function sales(where: { storeId: string; branchId: string; createdAt: { gte: Date; lt?: Date } }, take?: number): Promise<SavedSale[]> {
  const rows = await prisma.sale.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take, include: saleRowInclude });
  return rows.map((sale) => {
    const row: SavedSale & { profit?: number | null } = toSaleRow(sale, false);
    delete row.profit;
    return row;
  });
}

async function cash(storeId: string, branchId: string): Promise<SavedCash> {
  const [drawers, shifts, card] = await Promise.all([
    prisma.drawer.findMany({ where: { storeId, branchId }, orderBy: [{ isMain: "desc" }, { createdAt: "asc" }, { id: "asc" }] }),
    prisma.shift.findMany({
      where: { storeId, branchId, OR: [{ status: "OPEN" }, { openedAt: { gte: new Date(Date.now() - DAYS_KEPT * DAY_MS) } }] },
      orderBy: [{ openedAt: "desc" }, { id: "asc" }],
      take: 200,
      include: { drawer: { select: { name: true } } },
    }),
    cardBalance(prisma, storeId, branchId),
  ]);
  const sums = await Promise.all(drawers.map((d) => drawerCash(prisma, storeId, branchId, d.id)));
  const working = drawers.filter((d) => d.active);
  const expected = await Promise.all(working.map((d) => expectedDrawer(prisma, storeId, branchId, d.id)));
  return {
    cash: sums.reduce((sum, value) => sum + value, 0),
    card,
    drawers: working.map((d, i) => {
      const open = shifts.find((s) => s.status === "OPEN" && s.drawerId === d.id);
      return { id: d.id, name: d.name, expected: expected[i], openedBy: open?.openedByName ?? null, openedAt: open?.openedAt.toISOString() ?? null };
    }),
    shifts: shifts.map((s) => ({
      id: s.id,
      drawer: s.drawer.name,
      openedBy: s.openedByName,
      openedAt: s.openedAt.toISOString(),
      openingCounted: s.openingCounted,
      openingDifference: s.openingCounted - s.openingExpected,
      closedBy: s.closedByName,
      closedAt: s.closedAt?.toISOString() ?? null,
      closingCounted: s.closingCounted,
      closingDifference: s.closingCounted === null ? 0 : s.closingCounted - (s.closingExpected ?? 0),
    })),
  };
}

async function book(where: Prisma.LedgerEntryWhereInput, take?: number): Promise<SavedEntry[]> {
  const rows = await prisma.ledgerEntry.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take,
    include: { sale: { select: { canceled: true, customAmounts: true, customer: { select: { name: true } } } } },
  });
  return rows.map((row) => ({
    id: row.id,
    at: row.createdAt.toISOString(),
    in: row.direction === "IN",
    amount: row.amount,
    method: resolveMethodLabel(row.method, row.sale?.customAmounts),
    // Named as on the Kirim/Chiqim page (moliya/shared.tsx).
    title: row.sale ? `Sotuv${row.sale.customer ? ` · ${row.sale.customer.name}` : ""}` : (row.category ?? (row.direction === "IN" ? "Kirim" : "Chiqim")),
    note: row.note,
    canceled: row.sale?.canceled ?? false,
  }));
}

/** Everything of this the person may see offline. Employees only have the sale screen, so nothing goes to their device. */
export async function snapshotRecords(
  { session, storeId, branchId }: Scope,
  features: Features,
  known: Partial<Record<string, string>>,
): Promise<RecordsAnswer> {
  if (session.role === "EMPLOYEE" || !branchId) return {};
  const today = new Date(`${todayYmd()}T00:00:00+05:00`);
  const before = { storeId, branchId, createdAt: { gte: new Date(today.getTime() - (DAYS_KEPT - 1) * DAY_MS), lt: today } };

  const answer = <N extends RecordName>(name: N, data: DeviceRecords[N], hash = hashOf(data)) =>
    known[name] === hash ? { hash } : { hash, data };

  // Reading a month of sales each time to find it unchanged is too much: what can change them shows in these.
  const salesBefore = async () => {
    const sums = await prisma.sale.aggregate({
      where: before,
      _count: { _all: true },
      _sum: { total: true },
      _max: { canceledAt: true, syncedAt: true },
    });
    const hash = hashOf([before.createdAt, branchId, sums]);
    return known.salesBefore === hash ? { hash } : { hash, data: await sales(before, ROWS_KEPT) };
  };

  const bookBefore = async () => {
    const { gte, lt } = before.createdAt;
    // A row can be edited, and nothing on it says when, so all of them are looked at, in the database.
    const [rows] = await prisma.$queryRaw<{ sum: string | null }[]>`
      select md5(string_agg(concat_ws('|', id, direction, amount, method, category, "isPrincipal", note), ',' order by id)) as sum
      from "LedgerEntry" where "branchId" = ${branchId} and "createdAt" >= ${gte.toISOString()}::timestamptz at time zone 'UTC'
        and "createdAt" < ${lt.toISOString()}::timestamptz at time zone 'UTC'`;
    // Cancelling a sale marks its rows.
    const canceled = await prisma.sale.aggregate({ where: { storeId, branchId }, _max: { canceledAt: true } });
    const hash = hashOf([before.createdAt, branchId, rows.sum, canceled]);
    return known.bookBefore === hash ? { hash } : { hash, data: await book(before, ROWS_KEPT) };
  };

  const [debts, plans, debtRows, salesToday, earlier, money, bookToday, bookEarlier] = await Promise.all([
    customerDebts(storeId),
    contracts(storeId),
    features.debtBook ? debtBook(storeId, branchId) : null,
    sales({ storeId, branchId, createdAt: { gte: today } }),
    salesBefore(),
    cash(storeId, branchId),
    book({ storeId, branchId, createdAt: { gte: today } }),
    bookBefore(),
  ]);
  return {
    debts: answer("debts", debts),
    contracts: answer("contracts", plans),
    ...(debtRows ? { debtBook: answer("debtBook", debtRows) } : {}),
    salesToday: answer("salesToday", salesToday),
    salesBefore: earlier,
    cash: answer("cash", money),
    bookToday: answer("bookToday", bookToday),
    bookBefore: bookEarlier,
  };
}
