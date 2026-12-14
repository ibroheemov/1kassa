import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { createCashHandover } from "@/lib/cashHandover";
import { removalDrawer } from "@/lib/shift";
import { notifyPendingHandover } from "@/lib/ownerBot";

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
    include: { drawer: { select: { name: true } } },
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
  // The cash belongs to one drawer of one branch.
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  // The cash comes out of the drawer named in the request; who may name which is decided by removalDrawer.
  const work = await removalDrawer(scope.session, scope.branchId, typeof body.drawerId === "string" ? body.drawerId : null);
  if (!work.ok) return work.response;
  const result = await createCashHandover(scope.storeId, scope.branchId, work.drawerId, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  notifyPendingHandover(scope.storeId, result.handover).catch(() => {});
  return NextResponse.json({ handover: result.handover }, { status: 201 });
}
