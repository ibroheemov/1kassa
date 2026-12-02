import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { closeShift } from "@/lib/shift";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/shifts/[id]/close">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const result = await closeShift(scope.session, scope.branchId, id, await req.json().catch(() => ({})));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ difference: result.handover.difference });
}
