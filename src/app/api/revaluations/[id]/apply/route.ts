import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getRevaluationDetail } from "@/lib/revaluation";
import { lineTotal } from "@/lib/qty";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/revaluations/[id]/apply">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const rev = await prisma.productRevaluation.findFirst({
    where: { id, storeId: scope.storeId },
    include: { items: true },
  });
  if (!rev) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (rev.status !== "NEW") {
    return NextResponse.json({ error: "Qayta baholash allaqachon yakunlangan yoki bekor qilingan" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = body.action === "cancel" ? "cancel" : "apply";

  if (action === "cancel") {
    await prisma.productRevaluation.update({
      where: { id: rev.id },
      data: { status: "CANCELED" },
    });
    return NextResponse.json({ revaluation: await getRevaluationDetail(scope.storeId, rev.id) });
  }

  const selectedItems = rev.items.filter((i) => i.selected);
  if (selectedItems.length === 0) {
    return NextResponse.json({ error: "Qayta baholash uchun kamida bitta mahsulot tanlang" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  await prisma.$transaction(async (tx) => {
    const productIds = selectedItems.map((i) => i.productId);
    const products = await tx.product.findMany({
      where: { storeId: scope.storeId, id: { in: productIds } },
      select: { id: true, usdRate: true, costPrice: true, price: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of selectedItems) {
      const prod = productMap.get(item.productId);
      if (!prod) continue;

      if (rev.type === "SALE_PRICE" && item.newSalePrice != null) {
        await tx.product.update({
          where: { id: prod.id },
          data: {
            price: item.newSalePrice,
            ...(prod.usdRate ? { priceUsd: item.newSalePrice / prod.usdRate } : {}),
          },
        });
      } else if (rev.type === "COST_PRICE" && item.newCostPrice != null) {
        await tx.product.update({
          where: { id: prod.id },
          data: { costPrice: item.newCostPrice },
        });
      } else if (rev.type === "EXCHANGE_RATE") {
        const nextRate = item.newUsdRate ?? rev.newUsdRate;
        const nextPrice = item.newSalePrice ?? prod.price;
        const nextCost = item.newCostPrice ?? prod.costPrice;
        await tx.product.update({
          where: { id: prod.id },
          data: {
            ...(nextRate ? { usdRate: nextRate } : {}),
            price: nextPrice,
            costPrice: nextCost,
            ...(nextRate ? { priceUsd: nextPrice / nextRate } : {}),
          },
        });
      } else if (rev.type === "RETRO_COST_PRICE" && item.newCostPrice != null) {
        await tx.product.update({
          where: { id: prod.id },
          data: { costPrice: item.newCostPrice },
        });

        // Retrospectively recalculate past SaleItem costPrice & Sale.profit for affected sales.
        const affectedSaleItems = await tx.saleItem.findMany({
          where: {
            productId: prod.id,
            sale: { storeId: scope.storeId, ...(rev.branchId ? { branchId: rev.branchId } : {}) },
          },
          select: { id: true, saleId: true },
        });
        if (affectedSaleItems.length > 0) {
          await tx.saleItem.updateMany({
            where: { id: { in: affectedSaleItems.map((si) => si.id) } },
            data: { costPrice: item.newCostPrice },
          });
          const saleIds = [...new Set(affectedSaleItems.map((si) => si.saleId))];
          const sales = await tx.sale.findMany({
            where: { id: { in: saleIds } },
            include: { items: { select: { qty: true, costPrice: true } } },
          });
          for (const sale of sales) {
            const cogs = sale.items.reduce((sum, si) => sum + lineTotal(si.costPrice, si.qty), 0);
            await tx.sale.update({
              where: { id: sale.id },
              data: { profit: sale.total - cogs },
            });
          }
        }
      }
    }

    if (rev.type === "EXCHANGE_RATE" && rev.newUsdRate && !rev.branchId) {
      await tx.store.update({
        where: { id: scope.storeId },
        data: { usdRate: Math.round(rev.newUsdRate) },
      });
    }

    await tx.productRevaluation.update({
      where: { id: rev.id },
      data: {
        status: "COMPLETED",
        completedById: scope.session.userId,
        completedByName: actorName,
        completedAt: new Date(),
      },
    });
  });

  return NextResponse.json({ revaluation: await getRevaluationDetail(scope.storeId, rev.id) });
}
