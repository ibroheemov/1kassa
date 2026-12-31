import { NextRequest, NextResponse } from "next/server";
import { ShortOfMoney, assertPayout, orShort } from "@/lib/payout";
import { prisma } from "@/lib/prisma";
import { SUPPLIER_PAYMENT_CATEGORY } from "@/lib/stats";
import { changeStock } from "@/lib/stock";
import { actingDrawerId } from "@/lib/shift";
import { branchWhere, getScope } from "@/lib/scope";
import { fractionsOn } from "@/lib/fractions";
import { fitsUnit, misfitMessage } from "@/lib/units";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const supplierId = searchParams.get("supplierId") ?? undefined;

  const receipts = await prisma.goodsReceipt.findMany({
    where: { storeId: session.storeId, ...branchWhere(scope), ...(supplierId ? { supplierId } : {}) },
    orderBy: { createdAt: "desc" },
    include: { supplier: true },
    take: 100,
  });

  return NextResponse.json({ receipts });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  // Received goods go into the branch being worked in.
  const branchId = scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Tovar kirimi uchun avval filialni tanlang" }, { status: 400 });

  const body = await req.json();
  const supplierId = String(body.supplierId ?? "");
  const productName = String(body.productName ?? "").trim();
  const fractions = await fractionsOn(session.storeId);
  const typedQty = Number(body.qty) || 0;
  const qty = fractions && typedQty > 0 ? typedQty : Math.max(1, typedQty);
  const totalCost = Math.max(0, Number(body.totalCost) || 0);
  const paymentMethod = ["CASH", "CARD", "CREDIT"].includes(body.paymentMethod) ? body.paymentMethod : "CASH";
  const currency = body.currency === "usd" ? "usd" : "som";
  const costUsd = currency === "usd" && Number(body.costUsd) > 0 ? Number(body.costUsd) : null;
  const usdRate = currency === "usd" && Number(body.usdRate) > 0 ? Math.round(Number(body.usdRate)) : null;

  if (!supplierId || !productName || !qty || !totalCost) {
    return NextResponse.json({ error: "Barcha maydonlarni to'ldiring" }, { status: 400 });
  }

  const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, storeId: session.storeId } });
  if (!supplier) return NextResponse.json({ error: "Yetkazib beruvchi topilmadi" }, { status: 404 });

  const productId = body.productId || undefined;
  // Goods that aren't in the catalog have no unit.
  let unit: string | null = null;
  if (productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, storeId: session.storeId } });
    if (!product) return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 404 });
    unit = product.unit;
  }
  if (!fitsUnit(qty, unit, fractions)) return NextResponse.json({ error: misfitMessage(unit, fractions) }, { status: 400 });

  const drawerId = await actingDrawerId(session, branchId);
  const receipt = await orShort(prisma.$transaction(async (tx) => {
    if (paymentMethod !== "CREDIT") {
      await assertPayout(tx, { storeId: session.storeId, branchId, drawerId, method: paymentMethod, amount: totalCost });
    }
    const created = await tx.goodsReceipt.create({
      data: {
        storeId: session.storeId,
        branchId,
        supplierId,
        productId: productId || null,
        productName,
        qty,
        totalCost,
        currency,
        costUsd,
        usdRate,
        paymentMethod,
        paidAmount: paymentMethod === "CREDIT" ? 0 : totalCost,
      },
    });

    if (productId) {
      await changeStock(tx, { productId, branchId, delta: qty });
      await tx.product.update({ where: { id: productId }, data: { supplierId } });
    }

    if (paymentMethod !== "CREDIT") {
      await tx.ledgerEntry.create({
        data: {
          storeId: session.storeId,
          branchId,
          drawerId,
          direction: "OUT",
          amount: totalCost,
          method: paymentMethod,
          category: SUPPLIER_PAYMENT_CATEGORY,
          note: `Tovar kirimi: ${productName} · ${supplier.name}`,
        },
      });
    }

    return created;
  }));
  if (receipt instanceof ShortOfMoney) return NextResponse.json({ error: receipt.message }, { status: 400 });

  return NextResponse.json({ receipt }, { status: 201 });
}
