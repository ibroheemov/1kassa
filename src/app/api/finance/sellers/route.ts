import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { getSellerSummary } from "@/lib/stats";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") ?? "month";

  const [summary, adminUser] = await Promise.all([
    getSellerSummary(session.storeId, period, scope.branchId),
    prisma.user.findFirst({ where: { storeId: session.storeId } }),
  ]);

  const rows = summary.rows.map((r) =>
    r.id === null ? { ...r, name: adminUser ? `${adminUser.name} (admin)` : "Admin" } : r
  );

  return NextResponse.json({ rows, totals: summary.totals });
}
