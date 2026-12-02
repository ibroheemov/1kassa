import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { dueDateFromYmd, parseDebtBody } from "@/lib/debtBook";

// Qarz daftari: create a debt entry.
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  // Each branch keeps its own debt book.
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const parsed = parseDebtBody(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { dueDate, ...rest } = parsed.data;

  const entry = await prisma.debtEntry.create({
    data: { ...rest, storeId: session.storeId, branchId: scope.branchId, dueDate: dueDateFromYmd(dueDate) },
  });
  return NextResponse.json({ id: entry.id }, { status: 201 });
}
