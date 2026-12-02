import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";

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

  return NextResponse.json({ handovers, stats });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  // The cash is handed over from one branch's till.
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json();
  const handedOverBy = String(body.handedOverBy ?? "").trim();
  const receivedBy = String(body.receivedBy ?? "").trim();
  if (!handedOverBy || !receivedBy) {
    return NextResponse.json({ error: "Topshiruvchi va qabul qiluvchini kiriting" }, { status: 400 });
  }

  const cashAmount = Math.max(0, Number(body.cashAmount) || 0);
  const cardAmount = Math.max(0, Number(body.cardAmount) || 0);
  const creditAmount = Math.max(0, Number(body.creditAmount) || 0);
  const totalAmount = cashAmount + cardAmount + creditAmount;

  if (totalAmount <= 0) {
    return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  }

  const handover = await prisma.cashHandover.create({
    data: {
      storeId: session.storeId,
      branchId: scope.branchId,
      handedOverBy,
      receivedBy,
      note: body.note || null,
      cashAmount,
      cardAmount,
      creditAmount,
      totalAmount,
    },
  });

  return NextResponse.json({ handover }, { status: 201 });
}
