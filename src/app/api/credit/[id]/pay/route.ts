import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { workDrawer } from "@/lib/shift";
import { payCredit } from "@/lib/creditPayment";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/credit/[id]/pay">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;
  // Customers' nasiya is shared by the store; the money goes into the cash book of the branch that takes it.
  if (!scope.branchId) return NextResponse.json({ error: "To‘lov uchun avval filialni tanlang" }, { status: 400 });
  const work = await workDrawer(session, scope.branchId);
  if (!work.ok) return work.response;

  const body = await req.json().catch(() => ({}));
  const employeeId: string | undefined = body.employeeId || undefined;
  if (employeeId) {
    const employee = await prisma.employee.findFirst({ where: { id: employeeId, storeId: session.storeId } });
    if (!employee) return NextResponse.json({ error: "Xodim topilmadi" }, { status: 400 });
  }

  const result = await payCredit({
    storeId: session.storeId,
    branchId: scope.branchId,
    drawerId: work.drawerId,
    ledgerId: id,
    amount: Number(body.amount),
    // How the customer paid: card money goes to the card balance, not the drawer.
    method: body.method === "CARD" ? "CARD" : "CASH",
    employeeId,
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim() : undefined,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  return NextResponse.json({ ok: true });
}
