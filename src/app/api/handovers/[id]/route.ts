import { NextRequest, NextResponse } from "next/server";
import { branchWhere, getScope } from "@/lib/scope";
import { decideCashHandover } from "@/lib/cashHandover";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/handovers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Faqat administrator tasdiqlashi yoki rad etishi mumkin" }, { status: 403 });
  }
  const { id } = await ctx.params;

  const body = await req.json().catch(() => ({}));
  if (body.status !== "APPROVED" && body.status !== "REJECTED") {
    return NextResponse.json({ error: "Noto'g'ri status" }, { status: 400 });
  }

  // A decision is final.
  const result = await decideCashHandover({ id, storeId: session.storeId, ...branchWhere(scope) }, body.status);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ handover: result.handover });
}
