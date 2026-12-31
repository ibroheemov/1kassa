import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { changeStock } from "@/lib/stock";
import { defaultTransferName, listTransfers, parseTransferBody } from "@/lib/transfers";
import { lineTotal, roundQty } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { fitsUnit, lineQty, misfitMessage } from "@/lib/units";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  return NextResponse.json({ transfers: await listTransfers(scope.storeId, scope.branchId) });
}

class TransferError extends Error {}

type DraftItemInput = {
  productId?: unknown;
  sku?: unknown;
  name?: unknown;
  qty?: unknown;
};

// Creates either a multi-step draft transfer (`draft: true`, status NEW) or an immediate one-step transfer (COMPLETED).
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const fractions = await fractionsOn(scope.storeId);
  const rawBody = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  if (rawBody && rawBody.draft === true) {
    const fromBranchId = typeof rawBody.fromBranchId === "string" ? rawBody.fromBranchId : "";
    const toBranchId = typeof rawBody.toBranchId === "string" ? rawBody.toBranchId : "";
    if (!fromBranchId || !toBranchId) {
      return NextResponse.json({ error: "Jo‘natuvchi va qabul qiluvchi filiallarni tanlang" }, { status: 400 });
    }
    if (fromBranchId === toBranchId) {
      return NextResponse.json({ error: "Jo‘natuvchi va qabul qiluvchi filial bir xil bo‘lmasin" }, { status: 400 });
    }

    const [fromBranch, toBranch] = await Promise.all([
      prisma.branch.findFirst({ where: { id: fromBranchId, storeId: scope.storeId }, select: { id: true } }),
      prisma.branch.findFirst({ where: { id: toBranchId, storeId: scope.storeId }, select: { id: true } }),
    ]);
    if (!fromBranch || !toBranch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

    const name = (typeof rawBody.name === "string" ? rawBody.name.trim() : "") || defaultTransferName();
    const note = typeof rawBody.note === "string" && rawBody.note.trim() ? rawBody.note.trim().slice(0, 500) : null;
    const fromFile = Boolean(rawBody.fromFile);

    const rawItems = Array.isArray(rawBody.items) ? (rawBody.items as DraftItemInput[]) : [];
    const storeProducts = rawItems.length
      ? await prisma.product.findMany({
          where: { storeId: scope.storeId, hidden: false },
          select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true },
        })
      : [];
    const byId = new Map(storeProducts.map((p) => [p.id, p]));
    const bySku = new Map(storeProducts.map((p) => [p.sku.toLowerCase(), p]));

    const merged = new Map<
      string,
      { productId: string; name: string; sku: string; unit: string; qty: number; costPrice: number; salePrice: number }
    >();
    for (const line of rawItems) {
      const pid = typeof line.productId === "string" ? line.productId : "";
      const sku = typeof line.sku === "string" ? line.sku.trim() : "";
      const product = (pid ? byId.get(pid) : undefined) ?? (sku ? bySku.get(sku.toLowerCase()) : undefined);
      if (!product) continue;
      const qty = lineQty(line.qty, product.unit, fractions);
      const prev = merged.get(product.id);
      if (prev) prev.qty = roundQty(prev.qty + qty);
      else {
        merged.set(product.id, {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit || "dona",
          qty,
          costPrice: product.costPrice,
          salePrice: product.price,
        });
      }
    }

    const items = [...merged.values()];
    const totalAmount = items.reduce((sum, i) => sum + lineTotal(i.salePrice, i.qty), 0);

    const transfer = await prisma.stockTransfer.create({
      data: {
        storeId: scope.storeId,
        name,
        status: "NEW",
        fromFile,
        fromBranchId,
        toBranchId,
        totalAmount,
        note,
        createdById: session.userId,
        createdByName: actorName,
        items: items.length
          ? {
              create: items.map((i) => ({
                productId: i.productId,
                name: i.name,
                sku: i.sku,
                unit: i.unit,
                qty: i.qty,
                receivedQty: 0,
                costPrice: i.costPrice,
                salePrice: i.salePrice,
              })),
            }
          : undefined,
      },
      select: { id: true, number: true },
    });

    return NextResponse.json({ id: transfer.id, number: transfer.number }, { status: 201 });
  }

  // Immediate one-step transfer (from OmborTransferModal)
  const fromBranchId = scope.branchId;
  if (!fromBranchId) return NextResponse.json({ error: "Qaysi filialdan o‘tkazishni tanlang" }, { status: 400 });

  const parsed = parseTransferBody(rawBody);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { toBranchId, note, items } = parsed;

  if (toBranchId === fromBranchId) return NextResponse.json({ error: "Boshqa filialni tanlang" }, { status: 400 });
  const toBranch = await prisma.branch.findFirst({ where: { id: toBranchId, storeId: scope.storeId }, select: { id: true } });
  if (!toBranch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

  const products = await prisma.product.findMany({
    where: { storeId: scope.storeId, id: { in: items.map((item) => item.productId) } },
    select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));
  if (products.length !== items.length) return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 404 });
  for (const item of items) {
    const { name, unit } = productMap.get(item.productId)!;
    if (!fitsUnit(item.qty, unit, fractions)) return NextResponse.json({ error: `${name}: ${misfitMessage(unit, fractions)}` }, { status: 400 });
  }

  const now = new Date();
  const totalAmount = items.reduce((sum, item) => sum + lineTotal(productMap.get(item.productId)?.price ?? 0, item.qty), 0);

  try {
    const transfer = await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const p = productMap.get(item.productId)!;
        await changeStock(tx, { productId: item.productId, branchId: fromBranchId, delta: -item.qty });
        const left = await tx.branchStock.findUniqueOrThrow({
          where: { branchId_productId: { branchId: fromBranchId, productId: item.productId } },
          select: { qty: true },
        });
        if (left.qty < 0) {
          throw new TransferError(
            `${p.name}: bu filialda yetarli emas (${roundQty(left.qty + item.qty)} ${p.unit} bor)`
          );
        }
        await changeStock(tx, { productId: item.productId, branchId: toBranchId, delta: item.qty });
      }
      return tx.stockTransfer.create({
        data: {
          storeId: scope.storeId,
          name: defaultTransferName(now),
          status: "COMPLETED",
          fromBranchId,
          toBranchId,
          totalAmount,
          note,
          createdById: session.userId,
          createdByName: actorName,
          sentAt: now,
          receivedById: session.userId,
          receivedByName: actorName,
          receivedAt: now,
          items: {
            create: items.map((item) => {
              const p = productMap.get(item.productId)!;
              return {
                productId: item.productId,
                name: p.name,
                sku: p.sku,
                unit: p.unit || "dona",
                qty: item.qty,
                receivedQty: item.qty,
                costPrice: p.costPrice,
                salePrice: p.price,
              };
            }),
          },
        },
      });
    });
    return NextResponse.json({ id: transfer.id, number: transfer.number }, { status: 201 });
  } catch (error) {
    if (error instanceof TransferError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
