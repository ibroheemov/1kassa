import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { resolvePeriodRange } from "@/lib/stats";
import { getBranchReport } from "@/lib/branchReport";

/** Filiallar hisoboti: every branch's figures for a period, admin only. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const { start, end } = resolvePeriodRange(searchParams.get("period") ?? "today", {
    date: searchParams.get("date"),
    month: searchParams.get("month"),
    from: searchParams.get("from"),
    to: searchParams.get("to"),
  });
  return NextResponse.json(await getBranchReport(session.storeId, start, end));
}
