import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { dueDateFromYmd, parseDebtBody } from "@/lib/debtBook";
import { formatSom } from "@/lib/format";

// Qarz daftari: edit a debt entry (name, phone, what was taken, total, due date, note).
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/debt-book/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const { id } = await ctx.params;

  const entry = await prisma.debtEntry.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!entry) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (entry.canceledAt) return NextResponse.json({ error: "Bekor qilingan yozuvni tahrirlab bo'lmaydi" }, { status: 400 });

  const body = await req.json().catch(() => null);
  // A sale's debt keeps the sale's own name, goods and amount, whatever is sent.
  const parsed = parseDebtBody(
    entry.saleId && body ? { ...body, debtorName: entry.debtorName, phone: entry.phone, item: entry.item, totalAmount: entry.totalAmount } : body,
  );
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { dueDate, ...rest } = parsed.data;

  if (rest.totalAmount < entry.paidAmount) {
    return NextResponse.json(
      { error: `Jami summa to'langan summadan (${formatSom(entry.paidAmount)}) kam bo'lmasligi kerak` },
      { status: 400 }
    );
  }

  await prisma.debtEntry.update({ where: { id }, data: { ...rest, dueDate: dueDateFromYmd(dueDate) } });
  return NextResponse.json({ ok: true });
}
