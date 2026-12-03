import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]/lock">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await prisma.inventoryAudit.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, locked: true, lockedById: true },
  });
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (audit.status !== "IN_PROGRESS") {
    return NextResponse.json({ error: "Faqat jarayondagi inventarizatsiyani bloklash mumkin" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const nextLocked = typeof body.locked === "boolean" ? body.locked : !audit.locked;

  if (audit.locked && !nextLocked && audit.lockedById !== scope.session.userId && scope.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Faqat bloklagan foydalanuvchi yoki administrator blokdan chiqarishi mumkin" }, { status: 403 });
  }

  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  await prisma.$transaction([
    prisma.inventoryAudit.update({
      where: { id: audit.id },
      data: {
        locked: nextLocked,
        lockedById: nextLocked ? scope.session.userId : null,
        lockedByName: nextLocked ? actorName : null,
      },
    }),
    prisma.inventoryAuditLog.create({
      data: {
        auditId: audit.id,
        userName: actorName,
        action: nextLocked ? "Inventarizatsiya bloklandi" : "Blokdan chiqarildi",
      },
    }),
  ]);

  return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
}
