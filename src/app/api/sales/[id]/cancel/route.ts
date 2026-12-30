import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { SALE_CANCEL_CATEGORY } from "@/lib/stats";
import { changeStock } from "@/lib/stock";
import { getMainBranchId } from "@/lib/branches";
import { sessionName, workDrawer } from "@/lib/shift";
import { refundRowsFor, writeSaleRows } from "@/lib/saleLedger";
import { refundShort } from "@/lib/cashHandover";

class PaidMeanwhile extends Error {}

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/sales/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  // Only a sale of the branch being worked in (any branch in the admin's "all branches" view).
  const sale = await prisma.sale.findFirst({
    where: { id, storeId: session.storeId, ...(scope.branchId ? { branchId: scope.branchId } : {}) },
    include: { items: true, creditDebt: true, debtEntry: true, settlements: true },
  });
  if (!sale) return NextResponse.json({ error: "Savdo topilmadi" }, { status: 404 });
  if (sale.canceled) return NextResponse.json({ error: "Bu savdo allaqachon bekor qilingan" }, { status: 409 });
  // The refund comes out of the drawer the cashier works in, which may not be the one that took the sale.
  const work = await workDrawer(session, sale.branchId);
  if (!work.ok) return work.response;
  if (sale.creditDebt && sale.creditDebt.paidAmount > 0) {
    return NextResponse.json(
      { error: "Qisman to'langan nasiya savdosini bekor qilib bo'lmaydi" },
      { status: 409 }
    );
  }
  if (sale.debtEntry && sale.debtEntry.paidAmount > 0) {
    return NextResponse.json({ error: "Qarzi qisman to‘langan savdoni bekor qilib bo‘lmaydi" }, { status: 409 });
  }
  if (sale.settlements.some((s) => s.received)) {
    return NextResponse.json(
      { error: "Uchinchi tomondan to'lovi qabul qilingan savdoni bekor qilib bo'lmaydi" },
      { status: 409 }
    );
  }

  const refunds = refundRowsFor(
    await prisma.ledgerEntry.findMany({ where: { saleId: sale.id, direction: "IN" }, select: { method: true, amount: true } }),
  );
  const short = await refundShort(
    session.storeId,
    sale.branchId,
    work.drawerId,
    refunds.filter((r) => r.method === "CASH").reduce((sum, r) => sum + r.amount, 0),
    refunds.filter((r) => r.method === "CARD").reduce((sum, r) => sum + r.amount, 0),
  );
  if (short) return NextResponse.json({ error: short }, { status: 409 });

  const cancelerName = await sessionName(session);
  const canceled = await prisma.$transaction(async (tx) => {
    await tx.sale.update({
      where: { id },
      data: { canceled: true, canceledAt: new Date() },
    });

    // Nothing is left to look into once the goods and the money are back.
    await tx.saleIssue.updateMany({
      where: { saleId: sale.id, resolvedAt: null },
      data: { resolvedAt: new Date(), resolvedByName: cancelerName },
    });

    // Stock and the refund go back to the branch that made the sale.
    const branchId = sale.branchId ?? (await getMainBranchId(session.storeId, tx));
    for (const item of sale.items) {
      await changeStock(tx, { productId: item.productId, branchId, delta: item.qty });
    }
    // Goods that came back are in the shop again, so a hidden product must show.
    await tx.product.updateMany({ where: { id: { in: sale.items.map((i) => i.productId) }, hidden: true }, data: { hidden: false } });

    if (sale.creditDebt) {
      // Only while nothing has been paid: a payment arriving at this very moment must not be deleted with it.
      const gone = await tx.creditLedger.deleteMany({ where: { id: sale.creditDebt.id, paidAmount: 0 } });
      if (!gone.count) throw new PaidMeanwhile();
    }

    if (sale.debtEntry && !sale.debtEntry.canceledAt) {
      // Stays in Qarz daftari as canceled; again only while nothing has been paid.
      const gone = await tx.debtEntry.updateMany({ where: { id: sale.debtEntry.id, paidAmount: 0 }, data: { canceledAt: new Date() } });
      if (!gone.count) throw new PaidMeanwhile();
    }

    if (sale.settlements.length) {
      await tx.thirdPartySettlement.deleteMany({ where: { saleId: sale.id } });
    }

    // Cash goes back out of the drawer, card money out of the card balance and a custom method (Click, Payme...) out
    // of its own: the sale's own rows are reversed one by one.
    await writeSaleRows(tx, refunds, {
      storeId: session.storeId,
      branchId,
      drawerId: work.drawerId,
      direction: "OUT",
      category: SALE_CANCEL_CATEGORY,
      note: `Savdo bekor qilindi: ${sale.id}`,
    });
    return true;
  }).catch((error) => {
    if (error instanceof PaidMeanwhile) return false;
    throw error;
  });
  if (!canceled) return NextResponse.json({ error: "Qarzi qisman to‘langan savdoni bekor qilib bo‘lmaydi" }, { status: 409 });

  return NextResponse.json({ ok: true });
}
