import { NextResponse } from "next/server";
import type { Prisma, SaleIssueKind } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import type { Scope } from "./scope";
import { branchStockQty, changeStock } from "./stock";
import { mainDrawerId } from "./drawers";
import { shiftRequired } from "./shift";
import { saleIncomeRows, writeSaleRows } from "./saleLedger";
import { isSaleId } from "./saleRepeat";
import { lineTotal, roundQty, sumQty } from "./qty";

// Sales made while the till was offline, sent once the server can be reached again. They are cash and card only.

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** How far a till's clock may run ahead of the server's. */
const CLOCK_AHEAD_MS = 5 * 60 * 1000;
/** Money columns are 32-bit. */
const MAX_SOM = 2_000_000_000;

const som = z.number().int().min(0).max(MAX_SOM);

// The goods have left the shop, so decimals are taken whatever the unit and the store's switch say by now.
const soldQty = z.number().positive().max(1_000_000).refine((qty) => roundQty(qty) === qty);

export const lateSaleInput = z.strictObject({
  id: z.string().refine(isSaleId),
  /** When it was sold, by the till's clock. */
  soldAt: z.iso.datetime(),
  /** Who was signed in at the till, and where: kept with the sale, since it may be sent much later. */
  userId: z.string().min(1),
  branchId: z.string().min(1),
  drawerId: z.string().min(1),
  shiftId: z.string().min(1).nullish(),
  /** The seller picked at the till; an employee always sells as themselves. */
  employeeId: z.string().min(1).nullish(),
  customerId: z.string().min(1).nullish(),
  items: z
    .array(z.strictObject({ productId: z.string().min(1), qty: soldQty, unitPrice: som }))
    .min(1)
    .max(500),
  discountAmount: som.default(0),
  cashAmount: som,
  cardAmount: som,
});

export type LateSale = z.infer<typeof lateSaleInput>;

type Issue = { kind: SaleIssueKind; productId?: string; qty?: number };

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status });

const lineKeys = (lines: { productId: string; qty: number; price: number }[]) =>
  lines.map((l) => `${l.productId}|${l.qty}|${l.price}`).sort().join();

/**
 * The answer for a sale that is already saved, or null. What was sold is compared, not the request: the till may have
 * tried the ordinary way first and lost the answer. A sale cancelled since is still a sale that arrived.
 */
export async function repeatedLateSale(storeId: string, input: LateSale) {
  const sale = await prisma.sale.findUnique({
    where: { id: input.id },
    select: {
      storeId: true,
      cashAmount: true,
      cardAmount: true,
      discountAmount: true,
      items: { select: { productId: true, qty: true, price: true } },
      issues: { select: { kind: true, productId: true, qty: true }, orderBy: { id: "asc" } },
    },
  });
  if (!sale) return null;
  if (sale.storeId !== storeId) return refuse(409, "Savdo raqami noto'g'ri");
  const same =
    sale.cashAmount === input.cashAmount &&
    sale.cardAmount === input.cardAmount &&
    sale.discountAmount === input.discountAmount &&
    lineKeys(sale.items) === lineKeys(input.items.map((i) => ({ ...i, price: i.unitPrice })));
  if (!same) {
    return NextResponse.json({ error: "Bu raqam bilan boshqa savdo saqlangan", saved: true }, { status: 409 });
  }
  return NextResponse.json({ ok: true, saleId: input.id, issues: sale.issues });
}

export async function saveLateSale(scope: Scope, input: LateSale) {
  const { session, storeId } = scope;
  const isAdmin = session.role === "ADMIN";
  const { branchId } = input;

  const now = new Date();
  const sold = new Date(input.soldAt);
  if (sold.getTime() > now.getTime() + CLOCK_AHEAD_MS) return refuse(400, "Savdo vaqti kelajakda. Qurilma soatini tekshiring");
  if (sold.getTime() < now.getTime() - MAX_AGE_MS) return refuse(400, "Savdo 30 kundan eski, uni qabul qilib bo'lmaydi");
  const soldAt = sold > now ? now : sold;

  // Someone else's sales are sent by an admin only, or they would go under the wrong name.
  if (!isAdmin && input.userId !== session.userId) {
    return refuse(403, "Bu savdoni uni qilgan xodim yoki administrator yuborishi kerak");
  }

  const [branch, drawer, shift] = await Promise.all([
    prisma.branch.findFirst({ where: { id: branchId, storeId }, select: { id: true } }),
    prisma.drawer.findFirst({ where: { id: input.drawerId, storeId, branchId }, select: { id: true, active: true } }),
    input.shiftId
      ? prisma.shift.findFirst({ where: { id: input.shiftId, storeId, branchId, drawerId: input.drawerId } })
      : null,
  ]);
  if (!branch) return refuse(404, "Filial topilmadi");
  if (!drawer) return refuse(404, "Kassa topilmadi");
  if (input.shiftId && !shift) return refuse(404, "Smena topilmadi");
  if (session.role === "EMPLOYEE" && shift && shift.openedById !== session.userId) {
    return refuse(403, "Bu smena boshqa xodimniki");
  }
  // Staff moved to another branch since can still send what they sold in their own shift there.
  if (!isAdmin && branchId !== scope.branchId && shift?.openedById !== session.userId) {
    return refuse(403, "Bu savdo boshqa filialniki. Uni administrator yuborishi kerak");
  }

  const productIds = [...new Set(input.items.map((i) => i.productId))].sort();
  const employeeId = session.role === "EMPLOYEE" ? session.employeeId : input.employeeId;
  const [products, seller, customer, needsShift] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: productIds }, storeId }, select: { id: true, name: true, unit: true, costPrice: true } }),
    // Switched off since is fine: they were selling at the time.
    employeeId ? prisma.employee.findFirst({ where: { id: employeeId, storeId }, select: { id: true } }) : null,
    input.customerId ? prisma.customer.findFirst({ where: { id: input.customerId, storeId }, select: { id: true } }) : null,
    shiftRequired(storeId, branchId),
  ]);
  const productById = new Map(products.map((p) => [p.id, p]));
  if (products.length !== productIds.length) return refuse(409, "Savdodagi mahsulot o'chirib yuborilgan");

  const { cashAmount, cardAmount, discountAmount } = input;
  const subtotal = input.items.reduce((sum, i) => sum + lineTotal(i.unitPrice, i.qty), 0);
  const total = subtotal - discountAmount;
  if (total < 0 || total > MAX_SOM) return refuse(400, "Savdo summasi noto'g'ri");
  if (cashAmount + cardAmount !== total) return refuse(400, "To'lov summalari jami summaga teng emas");
  const cost = input.items.reduce((sum, i) => sum + lineTotal(productById.get(i.productId)!.costPrice, i.qty), 0);

  const issues = await prisma.$transaction(async (tx) => {
    const found: Issue[] = [];
    const drawerId = drawer.active ? drawer.id : await mainDrawerId(storeId, branchId, tx);
    if (!drawer.active) found.push({ kind: "DRAWER_CLOSED" });
    if (await missedByShift(tx, { shiftId: shift?.id, drawerId, soldAt, needsShift })) found.push({ kind: "SHIFT" });

    await tx.sale.create({
      data: {
        id: input.id,
        storeId,
        branchId,
        drawerId,
        // Deleted since: left empty, as it would be on a sale saved before they were deleted.
        customerId: customer?.id,
        soldById: seller?.id,
        total,
        discountAmount,
        profit: total - cost,
        paymentMethod: cashAmount && cardAmount ? "MIXED" : cardAmount ? "CARD" : "CASH",
        cashAmount,
        cardAmount,
        createdAt: soldAt,
        syncedAt: now,
        items: {
          create: input.items.map((i) => {
            const product = productById.get(i.productId)!;
            return { productId: i.productId, name: product.name, qty: i.qty, unit: product.unit, price: i.unitPrice, costPrice: product.costPrice };
          }),
        },
      },
    });

    // In id order, so two sales of the same goods arriving together can't block each other.
    for (const productId of productIds) {
      const qty = sumQty(input.items.filter((i) => i.productId === productId));
      await changeStock(tx, { productId, branchId, delta: -qty });
      // Read after the change: the row is ours until the end, so sales arriving together each see their own shortage.
      const left = await branchStockQty(tx, productId, branchId);
      if (left < 0) found.push({ kind: "OVERSOLD", productId, qty: Math.min(qty, -left) });
      const counted = await tx.inventoryAuditItem.findFirst({
        where: { productId, isNew: false, audit: { branchId, appliedToStock: true, finishedAt: { gt: soldAt } } },
        select: { id: true },
      });
      if (counted) found.push({ kind: "STOCK_COUNTED", productId, qty });
    }

    await writeSaleRows(tx, saleIncomeRows({ cash: cashAmount, card: cardAmount, custom: 0 }), {
      storeId,
      branchId,
      drawerId,
      saleId: input.id,
      direction: "IN",
      createdAt: soldAt,
    });
    for (const issue of found) await tx.saleIssue.create({ data: { ...issue, storeId, branchId, saleId: input.id } });
    return found;
  });

  return NextResponse.json({
    ok: true,
    saleId: input.id,
    issues: issues.map((i) => ({ kind: i.kind, productId: i.productId ?? null, qty: i.qty ?? null })),
  });
}

/** Whether the drawer was counted without this sale's cash in the books, or no shift stood behind it. */
async function missedByShift(
  tx: Prisma.TransactionClient,
  { shiftId, drawerId, soldAt, needsShift }: { shiftId?: string; drawerId: string; soldAt: Date; needsShift: boolean },
) {
  if (shiftId) {
    // Writing the row (unchanged) makes a close running at this moment either finish first or start over with this sale.
    const open = await tx.shift.updateMany({ where: { id: shiftId, status: "OPEN" }, data: { status: "OPEN" } });
    return open.count === 0;
  }
  if (needsShift) return true;
  const counted = await tx.shift.findFirst({
    where: { drawerId, OR: [{ openedAt: { gt: soldAt } }, { closedAt: { gt: soldAt } }] },
    select: { id: true },
  });
  return counted !== null;
}
