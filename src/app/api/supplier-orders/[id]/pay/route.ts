import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { actingDrawerId } from "@/lib/shift";
import { getScope } from "@/lib/scope";
import { SUPPLIER_PAYMENT_CATEGORY } from "@/lib/stats";
import { getSupplierOrderDetail } from "@/lib/supplierOrder";
import { ShortOfMoney, assertPayout, payoutMethod } from "@/lib/payout";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/supplier-orders/[id]/pay">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const order = await prisma.supplierOrder.findFirst({
    where: { id, storeId: scope.storeId },
    include: { supplier: { select: { name: true } } },
  });
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // Naqd / Karta come out of the till and card balance; "Boshqa manba" (EXTERNAL) is the owner's own money.
  const method = payoutMethod(body.method);
  let amount = Math.max(0, Math.round(Number(body.amount) || 0));
  if (amount <= 0) return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });

  const unpaidReceipts = await prisma.goodsReceipt.findMany({
    where: {
      storeId: scope.storeId,
      supplierOrderId: order.id,
      paymentMethod: "CREDIT",
    },
    orderBy: { createdAt: "asc" },
  });

  const payable = unpaidReceipts.filter((r) => r.totalCost - r.paidAmount > 0);
  const totalDue = payable.reduce((sum, r) => sum + (r.totalCost - r.paidAmount), 0);
  if (totalDue <= 0) return NextResponse.json({ error: "Bu buyurtmada to‘lanmagan qarz yo‘q" }, { status: 400 });
  if (amount > totalDue) amount = totalDue;

  const drawerId = await actingDrawerId(scope.session, order.branchId);
  const short = await prisma.$transaction(async (tx) => {
    await assertPayout(tx, { storeId: scope.storeId, branchId: order.branchId, drawerId, method, amount, otherSource: true });
    let remaining = amount;
    const allocations: { receiptId: string; amount: number }[] = [];
    for (const r of payable) {
      if (remaining <= 0) break;
      const due = r.totalCost - r.paidAmount;
      const pay = Math.min(due, remaining);
      const usdPay =
        r.currency === "usd" && r.usdRate && r.usdRate > 0 ? Math.round((pay / r.usdRate) * 100) / 100 : 0;
      await tx.goodsReceipt.update({
        where: { id: r.id },
        data: {
          paidAmount: { increment: pay },
          ...(usdPay > 0 ? { paidUsd: { increment: usdPay } } : {}),
        },
      });
      allocations.push({ receiptId: r.id, amount: pay });
      remaining -= pay;
    }

    const note = `Buyurtma to‘lovi (${order.name}) · ${order.supplier.name}`;
    await tx.ledgerEntry.create({
      data: {
        storeId: scope.storeId,
        branchId: order.branchId,
        drawerId,
        direction: "OUT",
        amount,
        method,
        category: SUPPLIER_PAYMENT_CATEGORY,
        note,
      },
    });
    await tx.supplierPayment.create({
      data: {
        storeId: scope.storeId,
        branchId: order.branchId,
        supplierId: order.supplierId,
        amount,
        method,
        note,
        receipts: { create: allocations },
      },
    });

    const refreshedReceipts = await tx.goodsReceipt.findMany({ where: { supplierOrderId: order.id } });
    const paidAmount = refreshedReceipts.reduce(
      (sum, r) => sum + (r.paymentMethod === "CREDIT" ? r.paidAmount : r.totalCost),
      0
    );
    const paymentStatus =
      paidAmount <= 0 ? "UNPAID" : paidAmount >= order.totalCost && order.status === "RECEIVED" ? "PAID" : "PARTIAL";

    await tx.supplierOrder.update({
      where: { id: order.id },
      data: { paidAmount, paymentStatus },
    });
  }).then(
    () => null,
    (error) => {
      if (error instanceof ShortOfMoney) return error;
      throw error;
    },
  );
  if (short) return NextResponse.json({ error: short.message }, { status: 400 });

  return NextResponse.json({ order: await getSupplierOrderDetail(scope.storeId, order.id) });
}
