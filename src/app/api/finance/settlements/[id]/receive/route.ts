import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { actingDrawerId } from "@/lib/shift";
import { branchWhere, getScope } from "@/lib/scope";
import { THIRD_PARTY_SETTLEMENT_CATEGORY } from "@/lib/stats";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/finance/settlements/[id]/receive">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const body = await req.json();
  const method: "CASH" | "CARD" = body.method === "CARD" ? "CARD" : "CASH";

  // What actually arrived; the company may keep a fee, so it can differ from what was expected.
  const typed = body.amount === undefined ? null : Number(body.amount);
  if (typed !== null && !(Number.isInteger(typed) && typed > 0 && typed <= 2_147_483_647)) {
    return NextResponse.json({ error: "Summa noto‘g‘ri" }, { status: 400 });
  }

  const settlement = await prisma.thirdPartySettlement.findFirst({ where: { id, storeId: session.storeId, ...branchWhere(scope) } });
  if (!settlement) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (settlement.received) {
    return NextResponse.json({ error: "Bu to'lov allaqachon qabul qilingan" }, { status: 409 });
  }

  const amount = typed ?? settlement.amount;

  // A part payment: the rest stays pending and what arrived gets a received row of its own.
  const keepRest = amount < settlement.amount;

  const saved = await prisma.$transaction(async (tx) => {
    // Matching on the amount too, so two payments arriving at once can't both be taken from the same balance.
    const claimed = await tx.thirdPartySettlement.updateMany({
      where: { id, received: false, amount: settlement.amount },
      data: keepRest
        ? { amount: settlement.amount - amount }
        : { received: true, receivedAt: new Date(), receivedMethod: method, receivedAmount: amount },
    });
    if (!claimed.count) return false;

    if (keepRest) {
      await tx.thirdPartySettlement.create({
        data: {
          storeId: settlement.storeId,
          branchId: settlement.branchId,
          saleId: settlement.saleId,
          methodName: settlement.methodName,
          expectedDate: settlement.expectedDate,
          note: settlement.note,
          amount,
          received: true,
          receivedAt: new Date(),
          receivedMethod: method,
          receivedAmount: amount,
        },
      });
    }

    await tx.ledgerEntry.create({
      data: {
        storeId: session.storeId,
        // The money joins the cash book of the branch that made the sale.
        branchId: settlement.branchId,
        drawerId: await actingDrawerId(session, settlement.branchId),
        direction: "IN",
        amount,
        method,
        category: THIRD_PARTY_SETTLEMENT_CATEGORY,
        note: `${settlement.methodName}: uchinchi tomon to'lovi (savdo ${settlement.saleId})`,
      },
    });
    return true;
  });
  if (!saved) return NextResponse.json({ error: "Bu to'lov hozirgina o‘zgardi, sahifani yangilang" }, { status: 409 });

  return NextResponse.json({ ok: true });
}
