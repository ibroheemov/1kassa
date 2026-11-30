import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// Turns a product's discount on or off without touching anything else on the product
// (the full PATCH replaces every field, so it is the wrong tool for a one-field change).
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/products/[id]/discount">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const body = await req.json().catch(() => ({}));
  const product = await prisma.product.findFirst({
    where: { id, storeId: session.storeId },
    select: { id: true, price: true },
  });
  if (!product) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const onSale = Boolean(body.onSale);
  const salePrice = Math.round(Number(body.salePrice));
  if (onSale && (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= product.price)) {
    return NextResponse.json({ error: "Chegirmali narx sotish narxidan kam bo‘lishi kerak" }, { status: 400 });
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      onSale,
      salePrice: onSale ? salePrice : null,
      // A hand-set price is the new truth: drop the dollar base so syncUsdPrices re-derives it.
      salePriceUsd: null,
    },
    select: { id: true, onSale: true, salePrice: true },
  });
  return NextResponse.json({ product: updated });
}
