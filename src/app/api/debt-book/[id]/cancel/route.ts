import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";

// Qarz daftari: cancel a debt entry. It moves to "Bekor qilingan" and no longer counts in the totals;
// its payment history is kept.
export async function POST(_req: Request, ctx: RouteContext<"/api/debt-book/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const { id } = await ctx.params;

  const entry = await prisma.debtEntry.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!entry) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (entry.canceledAt) return NextResponse.json({ ok: true });
  if (entry.saleId) {
    return NextResponse.json({ error: "Bu qarz savdodan. Uni bekor qilish uchun Sotuvlarda savdoni bekor qiling" }, { status: 409 });
  }

  await prisma.debtEntry.update({ where: { id }, data: { canceledAt: new Date() } });
  return NextResponse.json({ ok: true });
}
