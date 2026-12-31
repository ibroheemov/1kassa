import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getWriteOffDetail, isWriteOffReason } from "@/lib/writeOff";
import { roundQty } from "@/lib/qty";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/write-offs/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  const writeOff = await getWriteOffDetail(scope.storeId, id);
  if (!writeOff) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ writeOff });
}

type ItemInput = { productId?: unknown; qty?: unknown };

/** Edits a NEW write-off: name, reason, comment and (when given) the full list of lines. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/write-offs/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;

  const existing = await prisma.stockWriteOff.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, name: true, reason: true, comment: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status !== "NEW") {
    return NextResponse.json({ error: "Faqat yangi hujjatni tahrirlash mumkin" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 120) : existing.name;
  const reason = isWriteOffReason(body.reason) ? body.reason : existing.reason;
  const comment =
    typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) || null : existing.comment;

  // Lines: one per product, positive whole quantities.
  let lines: { productId: string; qty: number }[] | null = null;
  if (Array.isArray(body.items)) {
    const byProduct = new Map<string, number>();
    for (const raw of body.items as ItemInput[]) {
      const productId = typeof raw?.productId === "string" ? raw.productId : "";
      const qty = Math.floor(Number(raw?.qty));
      if (!productId || !Number.isFinite(qty) || qty <= 0) continue;
      byProduct.set(productId, roundQty((byProduct.get(productId) ?? 0) + qty));
    }
    lines = [...byProduct].map(([productId, qty]) => ({ productId, qty }));
  }

  await prisma.$transaction(async (tx) => {
    await tx.stockWriteOff.update({ where: { id: existing.id }, data: { name, reason, comment } });
    if (!lines) return;
    const products = await tx.product.findMany({
      where: { storeId: scope.storeId, id: { in: lines.map((l) => l.productId) } },
      select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    await tx.stockWriteOffItem.deleteMany({ where: { writeOffId: existing.id } });
    await tx.stockWriteOffItem.createMany({
      data: lines
        .filter((l) => byId.has(l.productId))
        .map((l) => {
          const p = byId.get(l.productId)!;
          return {
            writeOffId: existing.id,
            productId: p.id,
            name: p.name,
            sku: p.sku,
            unit: p.unit || "dona",
            qty: l.qty,
            costPrice: p.costPrice,
            salePrice: p.price,
          };
        }),
    });
  });

  const writeOff = await getWriteOffDetail(scope.storeId, existing.id);
  return NextResponse.json({ writeOff });
}

/** Deletes a write-off that never touched stock (NEW or CANCELED). */
export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/write-offs/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;

  const existing = await prisma.stockWriteOff.findFirst({ where: { id, storeId: scope.storeId }, select: { status: true } });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status === "COMPLETED") {
    return NextResponse.json({ error: "Yakunlangan hujjatni o‘chirib bo‘lmaydi" }, { status: 400 });
  }
  await prisma.stockWriteOff.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
