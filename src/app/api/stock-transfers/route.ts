import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { changeStock } from "@/lib/stock";
import { listTransfers, parseTransferBody } from "@/lib/transfers";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  return NextResponse.json({ transfers: await listTransfers(scope.storeId, scope.branchId) });
}

class TransferError extends Error {}

// Moves stock from the branch being worked in to another branch of the store, in one step.
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const fromBranchId = scope.branchId;
  if (!fromBranchId) return NextResponse.json({ error: "Qaysi filialdan o‘tkazishni tanlang" }, { status: 400 });

  const parsed = parseTransferBody(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { toBranchId, note, items } = parsed;

  if (toBranchId === fromBranchId) return NextResponse.json({ error: "Boshqa filialni tanlang" }, { status: 400 });
  const toBranch = await prisma.branch.findFirst({ where: { id: toBranchId, storeId: scope.storeId }, select: { id: true } });
  if (!toBranch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

  const products = await prisma.product.findMany({
    where: { storeId: scope.storeId, id: { in: items.map((item) => item.productId) } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  if (products.length !== items.length) return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 404 });

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      for (const item of items) {
        await changeStock(tx, { productId: item.productId, branchId: fromBranchId, delta: -item.qty });
        // Checked after taking the stock, inside the transaction, so two transfers at once can't both pass.
        const left = await tx.branchStock.findUniqueOrThrow({
          where: { branchId_productId: { branchId: fromBranchId, productId: item.productId } },
          select: { qty: true },
        });
        if (left.qty < 0) {
          throw new TransferError(
            `${nameOf.get(item.productId)}: bu filialda yetarli emas (${left.qty + item.qty} dona bor)`
          );
        }
        await changeStock(tx, { productId: item.productId, branchId: toBranchId, delta: item.qty });
      }
      return tx.stockTransfer.create({
        data: {
          storeId: scope.storeId,
          fromBranchId,
          toBranchId,
          note,
          createdById: session.userId,
          createdByName: user?.name ?? "Admin",
          items: { create: items.map((item) => ({ productId: item.productId, name: nameOf.get(item.productId)!, qty: item.qty })) },
        },
      });
    });
    return NextResponse.json({ id: transfer.id, number: transfer.number }, { status: 201 });
  } catch (error) {
    if (error instanceof TransferError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
