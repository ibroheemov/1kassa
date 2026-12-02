import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { getSellerItemBreakdown } from "@/lib/stats";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";
  const employeeIdParam = searchParams.get("employeeId");
  const employeeId = !employeeIdParam || employeeIdParam === "null" ? null : employeeIdParam;

  const data = await getSellerItemBreakdown(session.storeId, period, employeeId, scope.branchId);
  return NextResponse.json(data);
}
