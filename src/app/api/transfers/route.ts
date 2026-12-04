import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { createTransfer, listTransfers } from "@/lib/cashTransfer";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  return NextResponse.json(await listTransfers(scope.session, scope.branchId));
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const result = await createTransfer(scope.session, scope.branchId, await req.json().catch(() => ({})));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  // Only the id and status: an employee must not learn anything about a drawer's cash.
  return NextResponse.json({ id: result.handover.id, status: result.handover.status }, { status: 201 });
}
