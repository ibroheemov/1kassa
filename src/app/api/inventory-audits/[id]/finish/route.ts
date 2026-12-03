import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { setStock } from "@/lib/stock";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]/finish">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await prisma.inventoryAudit.findFirst({
    where: { id, storeId: scope.storeId },
    include: { items: true },
  });
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (audit.status !== "IN_PROGRESS") {
    return NextResponse.json({ error: "Inventarizatsiya allaqachon yakunlangan" }, { status: 400 });
  }
  if (audit.locked && audit.lockedById !== scope.session.userId && scope.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Inventarizatsiya bloklangan" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const applyToStock = body.applyToStock !== false;

  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  await prisma.$transaction(async (tx) => {
    if (applyToStock) {
      for (const item of audit.items) {
        if (!item.productId || item.isNew) continue;
        await setStock(tx, {
          productId: item.productId,
          branchId: audit.branchId,
          qty: item.countedQty,
        });
      }
    }

    await tx.inventoryAudit.update({
      where: { id: audit.id },
      data: {
        status: "FINISHED",
        locked: false,
        lockedById: null,
        lockedByName: null,
        appliedToStock: applyToStock,
        finishedAt: new Date(),
        finishedById: scope.session.userId,
        finishedByName: actorName,
      },
    });

    await tx.inventoryAuditLog.create({
      data: {
        auditId: audit.id,
        userName: actorName,
        action: "Inventarizatsiya yakunlandi",
        detail: applyToStock ? "Ombordagi qoldiqlar yangilandi" : "Faqat hisobot sifatida yakunlandi",
      },
    });
  });

  return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
}
