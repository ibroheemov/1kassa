import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getTransferDetail } from "@/lib/transfers";
import { lineTotal, roundQty } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { lineQty } from "@/lib/units";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/stock-transfers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { id } = await ctx.params;
  const transfer = await getTransferDetail(scope.storeId, id);
  if (!transfer) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ transfer });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/stock-transfers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { id } = await ctx.params;
  const existing = await prisma.stockTransfer.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, name: true, note: true, fromBranchId: true, toBranchId: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status !== "NEW") {
    return NextResponse.json({ error: "Faqat yangi transferni tahrirlash mumkin" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) || null : existing.note;

  if (Array.isArray(body.items)) {
    const rawItems = body.items as { productId?: unknown; qty?: unknown }[];
    const fractions = await fractionsOn(scope.storeId);
    const productIds = rawItems.map((line) => line.productId).filter((pid): pid is string => typeof pid === "string" && pid !== "");
    const products = productIds.length
      ? await prisma.product.findMany({
          where: { storeId: scope.storeId, id: { in: productIds } },
          select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));
    const merged = new Map<string, number>();
    for (const line of rawItems) {
      const product = typeof line.productId === "string" ? productMap.get(line.productId) : undefined;
      if (!product) continue;
      merged.set(product.id, roundQty((merged.get(product.id) ?? 0) + lineQty(line.qty, product.unit, fractions)));
    }
    const nextItems = [...merged.entries()]
      .map(([pid, qty]) => {
        const p = productMap.get(pid)!;
        return {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          unit: p.unit || "dona",
          qty,
          receivedQty: 0,
          costPrice: p.costPrice,
          salePrice: p.price,
        };
      });
    const totalAmount = nextItems.reduce((sum, i) => sum + lineTotal(i.salePrice, i.qty), 0);

    await prisma.$transaction(async (tx) => {
      await tx.stockTransferItem.deleteMany({ where: { transferId: existing.id } });
      await tx.stockTransfer.update({
        where: { id: existing.id },
        data: {
          name,
          note,
          totalAmount,
          items: nextItems.length ? { create: nextItems } : undefined,
        },
      });
    });
  } else {
    await prisma.stockTransfer.update({ where: { id: existing.id }, data: { name, note } });
  }

  return NextResponse.json({ transfer: await getTransferDetail(scope.storeId, existing.id) });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/stock-transfers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { id } = await ctx.params;
  const existing = await prisma.stockTransfer.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status !== "NEW" && existing.status !== "CANCELED") {
    return NextResponse.json({ error: "Faqat yangi yoki bekor qilingan transferni o‘chirish mumkin" }, { status: 400 });
  }

  await prisma.stockTransfer.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
