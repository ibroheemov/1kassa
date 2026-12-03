import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await getInventoryAuditDetail(scope.storeId, id);
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ audit });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await prisma.inventoryAudit.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, status: true, locked: true, lockedById: true },
  });
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (audit.status === "FINISHED") {
    return NextResponse.json({ error: "Yakunlangan inventarizatsiyani o‘chirib bo‘lmaydi" }, { status: 400 });
  }
  if (audit.locked && audit.lockedById !== scope.session.userId && scope.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Inventarizatsiya bloklangan" }, { status: 403 });
  }

  await prisma.inventoryAudit.delete({ where: { id: audit.id } });
  return NextResponse.json({ ok: true });
}
