import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { getSettlements } from "@/lib/stats";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";

  const data = await getSettlements(session.storeId, period, scope.branchId);
  return NextResponse.json(data);
}
