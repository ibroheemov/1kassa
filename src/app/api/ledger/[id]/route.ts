import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { ShortOfMoney, assertEditKeepsBalance, orShort, payoutMethod } from "@/lib/payout";
import { BALANCE_FIX_CATEGORY } from "@/lib/stats";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/ledger/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const existing = await prisma.ledgerEntry.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (existing.saleId) {
    return NextResponse.json(
      { error: "Savdoga bog'langan yozuvni bu yerda tahrirlab bo'lmaydi" },
      { status: 400 }
    );
  }

  // A correction is fixed with a new correction on the Naqd / Karta card, so the history stays readable.
  if (existing.category === BALANCE_FIX_CATEGORY) {
    return NextResponse.json({ error: "Qoldiq tuzatishini tahrirlab bo‘lmaydi: qoldiqni kartochkadan qayta tuzating" }, { status: 400 });
  }

  const body = await req.json();
  if (body.category === BALANCE_FIX_CATEGORY) {
    return NextResponse.json({ error: "Bu toifa faqat qoldiqni tuzatish uchun" }, { status: 400 });
  }
  const amount = Number(body.amount);
  if (!amount || amount <= 0) {
    return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  }

  const direction = body.direction === "OUT" ? "OUT" : "IN";
  // An expense may also be "Boshqa manba" (the owner's own money); an income is cash or card.
  const method = direction === "OUT" ? payoutMethod(body.method) : body.method === "CARD" ? "CARD" : "CASH";
  const entry = await orShort(
    prisma.$transaction(async (tx) => {
      const updated = await tx.ledgerEntry.update({
        where: { id },
        data: {
          direction,
          amount,
          method,
          category: body.category || null,
          isPrincipal: direction === "OUT" && body.isPrincipal === true,
          note: body.note || null,
        },
      });
      // The till's cash and the card balance never go below zero (lib/payout.ts).
      await assertEditKeepsBalance(tx, {
        storeId: session.storeId,
        branchId: existing.branchId,
        drawerId: existing.drawerId,
        before: existing,
        after: updated,
      });
      return updated;
    }),
  );
  if (entry instanceof ShortOfMoney) return NextResponse.json({ error: entry.message }, { status: 400 });

  return NextResponse.json({ entry });
}
