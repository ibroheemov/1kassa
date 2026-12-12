import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { LAYAWAY_PAYMENT_CATEGORY } from "@/lib/stats";
import { changeStock } from "@/lib/stock";
import { getMainBranchId } from "@/lib/branches";
import { workDrawer } from "@/lib/shift";
import { saleIncomeRows, writeSaleRows } from "@/lib/saleLedger";
import { refundShort } from "@/lib/cashHandover";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/layaway/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const order = await prisma.layawayOrder.findFirst({
    where: { id, storeId: session.storeId, ...branchWhere(scope) },
    include: { customer: true },
  });
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  const work = await workDrawer(session, order.branchId);
  if (!work.ok) return work.response;
  if (order.status === "DELIVERED" || order.status === "CANCELED") {
    return NextResponse.json({ error: "Bu buyurtmani bekor qilib bo'lmaydi" }, { status: 400 });
  }

  // Refund what the customer paid in, the way they paid it. Anything not paid by card (or without a payment
  // record) was cash.
  const payments = await prisma.layawayPayment.groupBy({ by: ["method"], where: { orderId: order.id }, _sum: { amount: true } });
  const card = payments.find((p) => p.method === "CARD")?._sum.amount ?? 0;
  const refund = { card, cash: order.paidAmount - card };
  if (order.paidAmount > 0) {
    const short = await refundShort(session.storeId, order.branchId, work.drawerId, refund.cash, refund.card);
    if (short) return NextResponse.json({ error: short }, { status: 409 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.layawayOrder.update({
      where: { id },
      data: { status: "CANCELED", canceledAt: new Date() },
    });

    // Release the reserved stock back to the warehouse.
    if (order.productId) {
      const branchId = order.branchId ?? (await getMainBranchId(session.storeId, tx));
      await changeStock(tx, { productId: order.productId, branchId, delta: order.qty });
    }

    // Refund whatever the customer had already paid in, the way they paid it: cash back out of the drawer, card
    // money out of the card balance.
    if (order.paidAmount > 0) {
      await writeSaleRows(tx, saleIncomeRows({ cash: refund.cash, card: refund.card, custom: 0 }), {
        storeId: session.storeId,
        branchId: order.branchId,
        drawerId: work.drawerId,
        direction: "OUT",
        category: LAYAWAY_PAYMENT_CATEGORY,
        note: `Xaqdorlik bekor qilindi, qaytarildi: ${order.customer.name} — ${order.productName}`,
      });
    }
  });

  return NextResponse.json({ ok: true });
}
