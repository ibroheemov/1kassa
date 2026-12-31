import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getSupplierOrderDetail } from "@/lib/supplierOrder";
import { lineTotal } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { lineQty, normalizeUnit } from "@/lib/units";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/supplier-orders/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const order = await getSupplierOrderDetail(scope.storeId, id);
  if (!order) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ order });
}

type PatchItemInput = {
  id?: unknown;
  productId?: unknown;
  productName?: unknown;
  sku?: unknown;
  unit?: unknown;
  orderedQty?: unknown;
  costPrice?: unknown;
  costUsd?: unknown;
  salePrice?: unknown;
};

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/supplier-orders/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const existing = await prisma.supplierOrder.findFirst({
    where: { id, storeId: scope.storeId },
    include: { items: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.status === "CANCELED") {
    if (existing.status === "RECEIVED" || existing.status === "PARTIAL") {
      return NextResponse.json({ error: "Qabul qilingan buyurtmani bekor qilib bo‘lmaydi" }, { status: 400 });
    }
    await prisma.supplierOrder.update({ where: { id: existing.id }, data: { status: "CANCELED" } });
    return NextResponse.json({ order: await getSupplierOrderDetail(scope.storeId, existing.id) });
  }

  if (existing.status === "RECEIVED" || existing.status === "CANCELED") {
    return NextResponse.json({ error: "Yopilgan buyurtmani tahrirlab bo‘lmaydi" }, { status: 400 });
  }

  const currency = body.currency === "usd" ? "usd" : body.currency === "som" ? "som" : existing.currency;
  const usdRate =
    currency === "usd"
      ? Number(body.usdRate) > 0
        ? Math.round(Number(body.usdRate))
        : existing.usdRate
      : null;

  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) || null : existing.note;
  const expectedDate =
    body.expectedDate === null
      ? null
      : typeof body.expectedDate === "string" && body.expectedDate
        ? new Date(body.expectedDate.includes("T") ? body.expectedDate : `${body.expectedDate}T12:00:00`)
        : existing.expectedDate;

  const nextStatus =
    body.status === "ORDERED" && existing.status === "DRAFT"
      ? "ORDERED"
      : body.status === "DRAFT" && existing.status === "ORDERED"
        ? "DRAFT"
        : existing.status;

  if (Array.isArray(body.items)) {
    const fractions = await fractionsOn(scope.storeId);
    const rawItems = body.items as PatchItemInput[];
    const prevById = new Map(existing.items.map((item) => [item.id, item]));
    const productIds = rawItems
      .map((item) => (typeof item.productId === "string" ? item.productId : ""))
      .filter(Boolean);
    const validProducts = productIds.length
      ? await prisma.product.findMany({
          where: { storeId: scope.storeId, id: { in: productIds } },
          select: { id: true, sku: true, unit: true },
        })
      : [];
    const productMap = new Map(validProducts.map((p) => [p.id, p]));

    const nextItems = rawItems
      .map((raw) => {
        const productName = typeof raw.productName === "string" ? raw.productName.trim() : "";
        const prev = typeof raw.id === "string" ? prevById.get(raw.id) : undefined;
        if (!productName) return null;

        const pid = typeof raw.productId === "string" && productMap.has(raw.productId) ? raw.productId : null;
        const matchedProduct = pid ? productMap.get(pid) : undefined;
        const typedUnit = (typeof raw.unit === "string" && raw.unit.trim()) || matchedProduct?.unit || "dona";
        const unit = !fractions ? typedUnit : (matchedProduct?.unit ?? normalizeUnit(typedUnit));
        const orderedQty = Math.max(prev?.receivedQty ?? 0, lineQty(raw.orderedQty, unit, fractions));
        const costUsd = currency === "usd" ? Math.max(0, Number(raw.costUsd) || 0) : null;
        const costPrice =
          currency === "usd" && usdRate && costUsd != null
            ? Math.round(costUsd * usdRate)
            : Math.max(0, Math.round(Number(raw.costPrice) || 0));
        const salePrice = Math.max(0, Math.round(Number(raw.salePrice) || 0));

        return {
          productId: pid,
          productName,
          sku: (typeof raw.sku === "string" && raw.sku.trim()) || matchedProduct?.sku || null,
          unit,
          orderedQty,
          receivedQty: prev?.receivedQty ?? 0,
          costPrice,
          costUsd,
          salePrice,
          lineTotal: lineTotal(costPrice, orderedQty),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const totalCost = nextItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const totalUsd =
      currency === "usd"
        ? Math.round(nextItems.reduce((sum, i) => sum + (i.costUsd ?? 0) * i.orderedQty, 0) * 100) / 100
        : 0;

    await prisma.$transaction(async (tx) => {
      await tx.supplierOrderItem.deleteMany({ where: { orderId: existing.id } });
      await tx.supplierOrder.update({
        where: { id: existing.id },
        data: {
          name,
          note,
          expectedDate,
          currency,
          usdRate,
          status: nextStatus,
          totalCost,
          totalUsd,
          items: nextItems.length ? { create: nextItems } : undefined,
        },
      });
    });
  } else {
    await prisma.supplierOrder.update({
      where: { id: existing.id },
      data: { name, note, expectedDate, currency, usdRate, status: nextStatus },
    });
  }

  return NextResponse.json({ order: await getSupplierOrderDetail(scope.storeId, existing.id) });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/supplier-orders/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const existing = await prisma.supplierOrder.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status === "RECEIVED" || existing.status === "PARTIAL") {
    return NextResponse.json({ error: "Qabul qilingan buyurtmani o‘chirib bo‘lmaydi" }, { status: 400 });
  }

  await prisma.supplierOrder.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
