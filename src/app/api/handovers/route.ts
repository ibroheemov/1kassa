import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { createCashHandover } from "@/lib/cashHandover";
import { shiftBlock } from "@/lib/shift";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get("take") ?? 50);

  const handovers = await prisma.cashHandover.findMany({
    where: { storeId: session.storeId, ...branchWhere(scope) },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  const stats = {
    total: handovers.length,
    pending: handovers.filter((h) => h.status === "PENDING").length,
    approved: handovers.filter((h) => h.status === "APPROVED").length,
    rejected: handovers.filter((h) => h.status === "REJECTED").length,
  };

  // Only an admin may approve or reject (enforced in [id]/route.ts); the screen uses this to show the buttons.
  return NextResponse.json({ handovers, stats, canDecide: session.role === "ADMIN" });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  // The cash belongs to one branch's till.
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  const noShift = await shiftBlock(scope.session, scope.branchId);
  if (noShift) return noShift;

  const body = await req.json().catch(() => ({}));
  const result = await createCashHandover(scope.storeId, scope.branchId, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ handover: result.handover }, { status: 201 });
}
