import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await prisma.inventoryAudit.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, locked: true, lockedById: true },
  });
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (audit.status !== "IN_PROGRESS") {
    return NextResponse.json({ error: "Inventarizatsiya allaqachon yakunlangan yoki bekor qilingan" }, { status: 400 });
  }
  if (audit.locked && audit.lockedById !== scope.session.userId && scope.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Inventarizatsiya bloklangan" }, { status: 403 });
  }

  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  await prisma.$transaction([
    prisma.inventoryAudit.update({
      where: { id: audit.id },
      data: {
        status: "CANCELED",
        locked: false,
        finishedAt: new Date(),
        finishedById: scope.session.userId,
        finishedByName: actorName,
      },
    }),
    prisma.inventoryAuditLog.create({
      data: {
        auditId: audit.id,
        userName: actorName,
        action: "Inventarizatsiya bekor qilindi",
      },
    }),
  ]);

  return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
}
