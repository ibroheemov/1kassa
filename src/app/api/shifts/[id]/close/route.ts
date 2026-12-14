import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { closeShift } from "@/lib/shift";
import { notifyPendingHandover } from "@/lib/ownerBot";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/shifts/[id]/close">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const result = await closeShift(scope.session, scope.branchId, id, await req.json().catch(() => ({})));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  if (result.handover.difference !== 0) {
    const pending = await prisma.cashHandover.findFirst({
      where: { shiftId: result.handover.shift.id, status: "PENDING" },
    });
    if (pending) notifyPendingHandover(scope.storeId, pending).catch(() => {});
  }
  return NextResponse.json({ difference: result.handover.difference });
}
