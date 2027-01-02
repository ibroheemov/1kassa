import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { isYmd } from "@/lib/installmentPlan";
import { REPORTS, UNSOLD_DAYS, type ReportKind } from "@/lib/reports";

/** One of Moliya -> Hisobot's extra reports. `from`/`to` are the page's period; `days` is for the unsold-stock one,
 * `full=1` lists every row instead of the first ones (the Excel files). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/finance/reports/[kind]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const { kind } = await ctx.params;
  if (!Object.hasOwn(REPORTS, kind)) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (!isYmd(from) || !isYmd(to) || from > to) return NextResponse.json({ error: "Davr noto‘g‘ri" }, { status: 400 });
  const days = Number(searchParams.get("days") ?? 60);
  if (!UNSOLD_DAYS.includes(days)) return NextResponse.json({ error: "Davr noto‘g‘ri" }, { status: 400 });

  const at = { storeId: scope.storeId, branchId: scope.branchId, full: searchParams.get("full") === "1" };
  return NextResponse.json(await REPORTS[kind as ReportKind](at, { from, to }, days));
}
