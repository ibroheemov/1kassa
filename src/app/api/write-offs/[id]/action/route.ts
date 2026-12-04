import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { branchStockQty, changeStock } from "@/lib/stock";
import { getWriteOffDetail } from "@/lib/writeOff";

class ActionError extends Error {}

/**
 * complete: takes every line off the branch's stock and closes the write-off (a line can't take more than the
 * branch holds). cancel: closes a NEW write-off without touching stock.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/write-offs/[id]/action">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: unknown };

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  try {
    await prisma.$transaction(async (tx) => {
      const writeOff = await tx.stockWriteOff.findFirst({
        where: { id, storeId: scope.storeId },
        include: { items: true },
      });
      if (!writeOff) throw new ActionError("Topilmadi");
      if (writeOff.status !== "NEW") throw new ActionError("Bu hujjat allaqachon yopilgan");

      if (body.action === "cancel") {
        await tx.stockWriteOff.update({ where: { id }, data: { status: "CANCELED" } });
        return;
      }
      if (body.action !== "complete") throw new ActionError("Noma’lum amal");
      if (writeOff.items.length === 0) throw new ActionError("Avval mahsulot qo‘shing");

      for (const item of writeOff.items) {
        if (!item.productId) continue;
        const have = await branchStockQty(tx, item.productId, writeOff.branchId);
        if (item.qty > have) throw new ActionError(`«${item.name}»: filialda faqat ${have} ${item.unit} bor`);
        await changeStock(tx, { productId: item.productId, branchId: writeOff.branchId, delta: -item.qty });
      }
      await tx.stockWriteOff.update({
        where: { id },
        data: { status: "COMPLETED", completedAt: new Date(), completedById: session.userId, completedByName: actorName },
      });
    });
  } catch (error) {
    if (error instanceof ActionError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }

  const writeOff = await getWriteOffDetail(scope.storeId, id);
  return NextResponse.json({ writeOff });
}
