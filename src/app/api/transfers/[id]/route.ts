import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { decideTransfer } from "@/lib/cashTransfer";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/transfers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  const { id } = await ctx.params;

  const body = await req.json().catch(() => ({}));
  if (body.status !== "APPROVED" && body.status !== "REJECTED") {
    return NextResponse.json({ error: "Noto'g'ri status" }, { status: 400 });
  }

  // A decision is final.
  const result = await decideTransfer(scope.session, scope.branchId, id, body.status);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ status: result.handover.status });
}
