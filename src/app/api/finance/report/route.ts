import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getFinanceReport } from "@/lib/stats";
import { isYmd } from "@/lib/installmentPlan";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  // `from` and `to` (YYYY-MM-DD, both included) win over a named `period`.
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if ((from || to) && !(isYmd(from) && isYmd(to) && from <= to)) {
    return NextResponse.json({ error: "Davr noto‘g‘ri" }, { status: 400 });
  }
  const period = from && to ? { from, to } : (searchParams.get("period") ?? "month");

  const [report, branch] = await Promise.all([
    getFinanceReport(session.storeId, period, scope.branchId),
    scope.branchId ? prisma.branch.findUnique({ where: { id: scope.branchId }, select: { name: true } }) : null,
  ]);
  // `branch` null: all branches together.
  return NextResponse.json({ ...report, branch: branch?.name ?? null });
}
