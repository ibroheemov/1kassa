import { NextRequest, NextResponse } from "next/server";
import { ShortOfMoney, assertPayout, orShort } from "@/lib/payout";
import { prisma } from "@/lib/prisma";
import { actingDrawerId } from "@/lib/shift";
import { getScope } from "@/lib/scope";
import { changeStock } from "@/lib/stock";
import { SUPPLIER_PAYMENT_CATEGORY } from "@/lib/stats";
import { getSupplierOrderDetail } from "@/lib/supplierOrder";
import { lineTotal, roundQty } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { roundToUnit } from "@/lib/units";

type ReceiveLineInput = {
  itemId?: unknown;
  qty?: unknown;
  costPrice?: unknown;
  costUsd?: unknown;
  salePrice?: unknown;
};

export async function POST(req: NextRequest, ctx: RouteContext<"/api/supplier-orders/[id]/receive">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const order = await prisma.supplierOrder.findFirst({
    where: { id, storeId: scope.storeId },
    include: { supplier: { select: { name: true } }, items: true },
  });
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (order.status === "RECEIVED" || order.status === "CANCELED") {
    return NextResponse.json({ error: "Bu buyurtmani qabul qilib bo‘lmaydi" }, { status: 400 });
  }
  if (order.items.length === 0) {
    return NextResponse.json({ error: "Buyurtmada mahsulotlar yo‘q" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const paymentMethod = ["CASH", "CARD", "CREDIT"].includes(String(body.paymentMethod))
    ? (body.paymentMethod as "CASH" | "CARD" | "CREDIT")
    : "CREDIT";
  const updateProductPrices = Boolean(body.updateProductPrices);
  const usdRate = Number(body.usdRate) > 0 ? Math.round(Number(body.usdRate)) : order.usdRate;

  const rawLines = Array.isArray(body.items) ? (body.items as ReceiveLineInput[]) : [];
  const itemById = new Map(order.items.map((item) => [item.id, item]));

  const fractions = await fractionsOn(scope.storeId);
  // The stock is kept in the product's unit of today, which may have changed since the order was written.
  const productUnits = new Map(
    (await prisma.product.findMany({
      where: { storeId: scope.storeId, id: { in: order.items.flatMap((item) => item.productId ?? []) } },
      select: { id: true, unit: true },
    })).map((p) => [p.id, p.unit])
  );

  const toReceive = rawLines
    .map((line) => {
      const itemId = typeof line.itemId === "string" ? line.itemId : "";
      const item = itemById.get(itemId);
      if (!item) return null;
      const qty = roundToUnit(line.qty, productUnits.get(item.productId ?? "") ?? item.unit, fractions);
      if (qty <= 0) return null;
      const costUsd = order.currency === "usd" ? Math.max(0, Number(line.costUsd ?? item.costUsd ?? 0)) : null;
      const unitCostSom =
        order.currency === "usd" && usdRate && costUsd != null
          ? Math.round(costUsd * usdRate)
          : Math.max(0, Math.round(Number(line.costPrice ?? item.costPrice) || 0));
      const salePrice = Math.max(0, Math.round(Number(line.salePrice ?? item.salePrice) || 0));
      return { item, qty, unitCostSom, costUsd, salePrice };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (toReceive.length === 0) {
    return NextResponse.json({ error: "Qabul qilinadigan miqdorni kiriting" }, { status: 400 });
  }

  const done = await orShort(prisma.$transaction(async (tx) => {
    let totalReceivedSom = 0;

    for (const line of toReceive) {
      const nextReceivedQty = roundQty(line.item.receivedQty + line.qty);
      const nextOrderedQty = Math.max(line.item.orderedQty, nextReceivedQty);
      const orderedTotal = lineTotal(line.unitCostSom, nextOrderedQty);
      const receiptSom = lineTotal(line.unitCostSom, line.qty);
      const receiptUsd = order.currency === "usd" && line.costUsd != null ? Math.round(line.costUsd * line.qty * 100) / 100 : null;
      totalReceivedSom += receiptSom;

      await tx.supplierOrderItem.update({
        where: { id: line.item.id },
        data: {
          orderedQty: nextOrderedQty,
          receivedQty: nextReceivedQty,
          costPrice: line.unitCostSom,
          costUsd: line.costUsd,
          salePrice: line.salePrice,
          lineTotal: orderedTotal,
        },
      });

      await tx.goodsReceipt.create({
        data: {
          storeId: scope.storeId,
          branchId: order.branchId,
          supplierId: order.supplierId,
          supplierOrderId: order.id,
          productId: line.item.productId,
          productName: line.item.productName,
          qty: line.qty,
          totalCost: receiptSom,
          currency: order.currency,
          costUsd: receiptUsd,
          usdRate: order.currency === "usd" ? usdRate : null,
          paymentMethod,
          paidAmount: paymentMethod === "CREDIT" ? 0 : receiptSom,
          paidUsd: paymentMethod === "CREDIT" ? 0 : (receiptUsd ?? 0),
        },
      });

      if (line.item.productId) {
        await changeStock(tx, { productId: line.item.productId, branchId: order.branchId, delta: line.qty });
        await tx.product.update({ where: { id: line.item.productId }, data: { supplierId: order.supplierId } });
        if (updateProductPrices && (line.unitCostSom > 0 || line.salePrice > 0)) {
          await tx.product.update({
            where: { id: line.item.productId },
            data: {
              ...(line.unitCostSom > 0 ? { costPrice: line.unitCostSom } : {}),
              ...(line.salePrice > 0 ? { price: line.salePrice } : {}),
            },
          });
        }
      }
    }

    if (paymentMethod !== "CREDIT" && totalReceivedSom > 0) {
      const drawerId = await actingDrawerId(scope.session, order.branchId);
      await assertPayout(tx, {
        storeId: scope.storeId,
        branchId: order.branchId,
        drawerId,
        method: paymentMethod,
        amount: totalReceivedSom,
      });
      await tx.ledgerEntry.create({
        data: {
          storeId: scope.storeId,
          branchId: order.branchId,
          drawerId,
          direction: "OUT",
          amount: totalReceivedSom,
          method: paymentMethod,
          category: SUPPLIER_PAYMENT_CATEGORY,
          note: `Buyurtma qabul qilish (${order.name}) · ${order.supplier.name}`,
        },
      });
    }

    const refreshedItems = await tx.supplierOrderItem.findMany({ where: { orderId: order.id } });
    const refreshedReceipts = await tx.goodsReceipt.findMany({ where: { supplierOrderId: order.id } });
    const allReceived = refreshedItems.every((i) => i.receivedQty >= i.orderedQty);
    const totalCost = refreshedItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const totalUsd =
      order.currency === "usd"
        ? Math.round(refreshedItems.reduce((sum, i) => sum + (i.costUsd ?? 0) * i.orderedQty, 0) * 100) / 100
        : 0;
    const paidAmount = refreshedReceipts.reduce(
      (sum, r) => sum + (r.paymentMethod === "CREDIT" ? r.paidAmount : r.totalCost),
      0
    );

    const paymentStatus =
      paidAmount <= 0 ? "UNPAID" : paidAmount >= totalCost && allReceived ? "PAID" : "PARTIAL";

    await tx.supplierOrder.update({
      where: { id: order.id },
      data: {
        status: allReceived ? "RECEIVED" : "PARTIAL",
        paymentStatus,
        usdRate,
        totalCost,
        totalUsd,
        paidAmount,
        receivedAt: new Date(),
      },
    });
  }));
  if (done instanceof ShortOfMoney) return NextResponse.json({ error: done.message }, { status: 400 });

  return NextResponse.json({ order: await getSupplierOrderDetail(scope.storeId, order.id) });
}
