import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getRevaluationDetail, type RevaluationTypeValue } from "@/lib/revaluation";

const VALID_TYPES = new Set<RevaluationTypeValue>([
  "EXCHANGE_RATE",
  "SALE_PRICE",
  "COST_PRICE",
  "RETRO_COST_PRICE",
]);

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/revaluations/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const revaluation = await getRevaluationDetail(scope.storeId, id);
  if (!revaluation) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ revaluation });
}

type PatchItemInput = {
  id: string;
  newCostPrice?: number | null;
  newSalePrice?: number | null;
  newUsdRate?: number | null;
  selected?: boolean;
};

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/revaluations/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const existing = await prisma.productRevaluation.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, name: true, type: true, comment: true, newUsdRate: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status !== "NEW") {
    return NextResponse.json({ error: "Faqat yangi qayta baholashni tahrirlash mumkin" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name;
  const type = VALID_TYPES.has(body.type as RevaluationTypeValue) ? (body.type as RevaluationTypeValue) : existing.type;
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) || null : existing.comment;
  const newUsdRate =
    body.newUsdRate === null
      ? null
      : Number(body.newUsdRate) > 0
        ? Number(body.newUsdRate)
        : existing.newUsdRate;

  await prisma.$transaction(async (tx) => {
    await tx.productRevaluation.update({
      where: { id: existing.id },
      data: { name, type, comment, newUsdRate },
    });

    if (Array.isArray(body.items)) {
      for (const patch of body.items as PatchItemInput[]) {
        if (!patch || typeof patch.id !== "string") continue;
        const newCostPrice =
          patch.newCostPrice === null
            ? null
            : patch.newCostPrice != null
              ? Math.max(0, Math.round(Number(patch.newCostPrice)))
              : undefined;
        const newSalePrice =
          patch.newSalePrice === null
            ? null
            : patch.newSalePrice != null
              ? Math.max(0, Math.round(Number(patch.newSalePrice)))
              : undefined;
        const itemRate =
          patch.newUsdRate === null
            ? null
            : patch.newUsdRate != null && Number(patch.newUsdRate) > 0
              ? Number(patch.newUsdRate)
              : undefined;

        await tx.productRevaluationItem.updateMany({
          where: { id: patch.id, revaluationId: existing.id },
          data: {
            ...(newCostPrice !== undefined ? { newCostPrice } : {}),
            ...(newSalePrice !== undefined ? { newSalePrice } : {}),
            ...(itemRate !== undefined ? { newUsdRate: itemRate } : {}),
            ...(typeof patch.selected === "boolean" ? { selected: patch.selected } : {}),
          },
        });
      }
    }
  });

  return NextResponse.json({ revaluation: await getRevaluationDetail(scope.storeId, existing.id) });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/revaluations/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const existing = await prisma.productRevaluation.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true },
  });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.status === "COMPLETED") {
    return NextResponse.json({ error: "Yakunlangan qayta baholashni o‘chirib bo‘lmaydi" }, { status: 400 });
  }

  await prisma.productRevaluation.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
