import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { changeStock } from "@/lib/stock";
import { getTransferDetail } from "@/lib/transfers";
import { roundQty } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { roundToUnit, qtyText } from "@/lib/units";

class TransferActionError extends Error {}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/stock-transfers/[id]/action">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";

  const transfer = await prisma.stockTransfer.findFirst({
    where: { id, storeId: scope.storeId },
    include: { items: true },
  });
  if (!transfer) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  try {
    if (action === "send") {
      if (transfer.status !== "NEW") throw new TransferActionError("Faqat yangi transferni jo‘natish mumkin");
      if (transfer.items.length === 0) throw new TransferActionError("Kamida bitta mahsulot qo‘shing");

      await prisma.$transaction(async (tx) => {
        for (const item of transfer.items) {
          if (!item.productId) continue;
          await changeStock(tx, { productId: item.productId, branchId: transfer.fromBranchId, delta: -item.qty });
          const left = await tx.branchStock.findUniqueOrThrow({
            where: { branchId_productId: { branchId: transfer.fromBranchId, productId: item.productId } },
            select: { qty: true },
          });
          if (left.qty < 0) {
            throw new TransferActionError(
              `${item.name}: jo‘natuvchi filialda yetarli emas (${qtyText(roundQty(left.qty + item.qty), item.unit)} bor)`
            );
          }
        }
        await tx.stockTransfer.update({
          where: { id: transfer.id },
          data: { status: "PENDING", sentAt: new Date() },
        });
      });
    } else if (action === "verify") {
      if (transfer.status !== "PENDING") {
        throw new TransferActionError("Faqat kutilayotgan transferni tekshirishga olish mumkin");
      }
      await prisma.stockTransfer.update({
        where: { id: transfer.id },
        data: { status: "VERIFYING" },
      });
    } else if (action === "receive") {
      if (transfer.status !== "PENDING" && transfer.status !== "VERIFYING") {
        throw new TransferActionError("Bu transferni qabul qilib bo‘lmaydi");
      }
      const fractions = await fractionsOn(scope.storeId);
      const unitOf = new Map(transfer.items.map((item) => [item.id, item.unit]));
      const receivedMap = new Map<string, number>();
      if (Array.isArray(body.items)) {
        for (const row of body.items as { itemId?: unknown; receivedQty?: unknown }[]) {
          if (typeof row.itemId === "string") {
            receivedMap.set(row.itemId, Math.max(0, roundToUnit(row.receivedQty, unitOf.get(row.itemId) ?? "dona", fractions)));
          }
        }
      }

      await prisma.$transaction(async (tx) => {
        for (const item of transfer.items) {
          const recQty = receivedMap.has(item.id) ? Math.min(item.qty, receivedMap.get(item.id)!) : item.qty;
          await tx.stockTransferItem.update({
            where: { id: item.id },
            data: { receivedQty: recQty },
          });
          if (item.productId) {
            if (recQty > 0) {
              await changeStock(tx, { productId: item.productId, branchId: transfer.toBranchId, delta: recQty });
            }
            const unreceived = roundQty(item.qty - recQty);
            if (unreceived > 0) {
              await changeStock(tx, { productId: item.productId, branchId: transfer.fromBranchId, delta: unreceived });
            }
          }
        }
        await tx.stockTransfer.update({
          where: { id: transfer.id },
          data: {
            status: "COMPLETED",
            receivedById: scope.session.userId,
            receivedByName: actorName,
            receivedAt: new Date(),
          },
        });
      });
    } else if (action === "cancel") {
      if (transfer.status === "COMPLETED" || transfer.status === "CANCELED") {
        throw new TransferActionError("Yakunlangan yoki bekor qilingan transferni bekor qilib bo‘lmaydi");
      }
      await prisma.$transaction(async (tx) => {
        if (transfer.status === "PENDING" || transfer.status === "VERIFYING") {
          for (const item of transfer.items) {
            if (!item.productId) continue;
            await changeStock(tx, { productId: item.productId, branchId: transfer.fromBranchId, delta: item.qty });
          }
        }
        await tx.stockTransfer.update({
          where: { id: transfer.id },
          data: { status: "CANCELED" },
        });
      });
    } else {
      throw new TransferActionError("Noto‘g‘ri amal");
    }

    return NextResponse.json({ transfer: await getTransferDetail(scope.storeId, transfer.id) });
  } catch (err) {
    if (err instanceof TransferActionError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
