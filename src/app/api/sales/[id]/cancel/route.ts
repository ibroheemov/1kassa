import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { SALE_CANCEL_CATEGORY } from "@/lib/stats";
import { changeStock } from "@/lib/stock";
import { getMainBranchId } from "@/lib/branches";
import { shiftBlock } from "@/lib/shift";
import { refundRowsFor, writeSaleRows } from "@/lib/saleLedger";

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/sales/[id]/cancel">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  // Only a sale of the branch being worked in (any branch in the admin's "all branches" view).
  const sale = await prisma.sale.findFirst({
    where: { id, storeId: session.storeId, ...(scope.branchId ? { branchId: scope.branchId } : {}) },
    include: { items: true, creditDebt: true, settlements: true },
  });
  if (!sale) return NextResponse.json({ error: "Savdo topilmadi" }, { status: 404 });
  if (sale.canceled) return NextResponse.json({ error: "Bu savdo allaqachon bekor qilingan" }, { status: 409 });
  const noShift = await shiftBlock(session, sale.branchId);
  if (noShift) return noShift;
  if (sale.creditDebt && sale.creditDebt.paidAmount > 0) {
    return NextResponse.json(
      { error: "Qisman to'langan nasiya savdosini bekor qilib bo'lmaydi" },
      { status: 409 }
    );
  }
  if (sale.settlements.some((s) => s.received)) {
    return NextResponse.json(
      { error: "Uchinchi tomondan to'lovi qabul qilingan savdoni bekor qilib bo'lmaydi" },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.sale.update({
      where: { id },
      data: { canceled: true, canceledAt: new Date() },
    });

    // Stock and the refund go back to the branch that made the sale.
    const branchId = sale.branchId ?? (await getMainBranchId(session.storeId, tx));
    for (const item of sale.items) {
      await changeStock(tx, { productId: item.productId, branchId, delta: item.qty });
    }

    if (sale.creditDebt) {
      await tx.creditLedger.delete({ where: { id: sale.creditDebt.id } });
    }

    if (sale.settlements.length) {
      await tx.thirdPartySettlement.deleteMany({ where: { saleId: sale.id } });
    }

    // Cash goes back out of the drawer, card money out of the card balance and a custom method (Click, Payme...) out
    // of its own: the sale's own rows are reversed one by one.
    const incoming = await tx.ledgerEntry.findMany({
      where: { saleId: sale.id, direction: "IN" },
      select: { method: true, amount: true },
    });
    await writeSaleRows(tx, refundRowsFor(incoming), {
      storeId: session.storeId,
      branchId,
      direction: "OUT",
      category: SALE_CANCEL_CATEGORY,
      note: `Savdo bekor qilindi: ${sale.id}`,
    });
  });

  return NextResponse.json({ ok: true });
}
