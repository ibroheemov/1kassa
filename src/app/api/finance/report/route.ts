import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { getFinanceReport } from "@/lib/stats";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";

  const report = await getFinanceReport(session.storeId, period, scope.branchId);
  return NextResponse.json(report);
}
