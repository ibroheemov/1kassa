import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { openShift, shiftTotals } from "@/lib/shift";
import { notifyPendingHandover } from "@/lib/ownerBot";

/** Shift history with what happened in each, for the admin's Moliya page. */
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  const shifts = await prisma.shift.findMany({
    where: { storeId: scope.storeId, ...branchWhere(scope) },
    orderBy: { openedAt: "desc" },
    take: 30,
    include: { differences: { select: { difference: true, status: true } }, drawer: { select: { name: true } } },
  });
  const rows = await Promise.all(shifts.map(async (shift) => ({ ...shift, totals: await shiftTotals(shift) })));
  return NextResponse.json({ shifts: rows, canForceClose: scope.session.role === "ADMIN" });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const result = await openShift(scope.session, scope.branchId, await req.json().catch(() => ({})));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  if (result.handover.difference !== 0) {
    const pending = await prisma.cashHandover.findFirst({
      where: { shiftId: result.handover.shift.id, status: "PENDING" },
    });
    if (pending) notifyPendingHandover(scope.storeId, pending).catch(() => {});
  }
  // Only the difference goes back: the cashier counted without seeing the expected figure.
  return NextResponse.json({ id: result.handover.shift.id, difference: result.handover.difference }, { status: 201 });
}
