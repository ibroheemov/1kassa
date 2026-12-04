import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { defaultWriteOffName, isWriteOffReason, listWriteOffs } from "@/lib/writeOff";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const writeOffs = await listWriteOffs(scope.storeId, scope.branchId);
  return NextResponse.json({ writeOffs });
}

/** Starts a NEW write-off in a branch; products are added on its page. */
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const branchId = typeof body.branchId === "string" && body.branchId ? body.branchId : scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Filialni tanlang" }, { status: 400 });
  const branch = await prisma.branch.findFirst({ where: { id: branchId, storeId: scope.storeId }, select: { id: true } });
  if (!branch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

  const name = (typeof body.name === "string" ? body.name.trim().slice(0, 120) : "") || defaultWriteOffName();
  const reason = isWriteOffReason(body.reason) ? body.reason : "DAMAGED";
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) || null : null;

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });

  const created = await prisma.stockWriteOff.create({
    data: {
      name,
      reason,
      comment,
      storeId: scope.storeId,
      branchId: branch.id,
      createdById: session.userId,
      createdByName: user?.name ?? "Admin",
    },
    select: { id: true },
  });
  return NextResponse.json({ id: created.id }, { status: 201 });
}
