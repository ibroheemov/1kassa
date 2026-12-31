import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { branchStockQty, changeStock } from "@/lib/stock";
import { workDrawer } from "@/lib/shift";
import { fractionsOn } from "@/lib/fractions";
import { fitsUnit, misfitMessage } from "@/lib/units";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const orders = await prisma.layawayOrder.findMany({
    where: { storeId: session.storeId, ...branchWhere(scope) },
    include: { customer: true, payments: { orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ orders });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  // The order and its reserved stock belong to the branch being worked in.
  const branchId = scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  const work = await workDrawer(session, branchId);
  if (!work.ok) return work.response;

  const body = await req.json();
  const customerId: string | undefined = body.customerId || undefined;
  const productId: string | undefined = body.productId || undefined;
  const productName: string = typeof body.productName === "string" ? body.productName.trim() : "";
  const fractions = await fractionsOn(session.storeId);
  const typedQty = Number(body.qty) || 1;
  const qty = fractions && typedQty > 0 ? typedQty : Math.max(1, typedQty);
  const totalCost = Math.round(Number(body.totalCost) || 0);
  const totalUsd = Number(body.totalUsd) > 0 ? Number(body.totalUsd) : null;
  const initialPayment = Math.max(0, Math.round(Number(body.initialPayment) || 0));
  const method = body.method === "CARD" ? "CARD" : "CASH";
  const note: string | null = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!customerId) return NextResponse.json({ error: "Mijozni tanlang" }, { status: 400 });
  if (!productName) return NextResponse.json({ error: "Mahsulot nomini kiriting" }, { status: 400 });
  if (!totalCost || totalCost <= 0) return NextResponse.json({ error: "Narxni kiriting" }, { status: 400 });
  if (initialPayment > totalCost) {
    return NextResponse.json({ error: "Boshlang'ich to'lov narxdan oshmasligi kerak" }, { status: 400 });
  }

  const customer = await prisma.customer.findFirst({ where: { id: customerId, storeId: session.storeId } });
  if (!customer) return NextResponse.json({ error: "Mijoz topilmadi" }, { status: 400 });

  let product = null;
  if (productId) {
    product = await prisma.product.findFirst({ where: { id: productId, storeId: session.storeId } });
    if (!product) return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 400 });
    if (!fitsUnit(qty, product.unit, fractions)) return NextResponse.json({ error: misfitMessage(product.unit, fractions) }, { status: 400 });
    const available = await branchStockQty(prisma, product.id, branchId);
    if (available < qty) {
      return NextResponse.json(
        { error: `Bu filialda yetarli mahsulot yo'q (${available} ${product.unit} qoldi)` },
        { status: 400 }
      );
    }
  } else if (!fitsUnit(qty, null, fractions)) {
    return NextResponse.json({ error: misfitMessage(null, fractions) }, { status: 400 });
  }

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.layawayOrder.create({
      data: {
        storeId: session.storeId,
        branchId,
        customerId,
        productId: product?.id,
        productName: product?.name ?? productName,
        qty,
        totalCost,
        totalUsd,
        note,
        status: initialPayment >= totalCost ? "COMPLETED" : "ACTIVE",
        paidAmount: 0,
      },
    });

    if (product) {
      await changeStock(tx, { productId: product.id, branchId, delta: -qty });
    }

    if (initialPayment > 0) {
      await tx.layawayPayment.create({ data: { orderId: created.id, amount: initialPayment, method, note } });
      await tx.layawayOrder.update({ where: { id: created.id }, data: { paidAmount: initialPayment } });
      await tx.ledgerEntry.create({
        data: {
          storeId: session.storeId,
          branchId,
          drawerId: work.drawerId,
          direction: "IN",
          amount: initialPayment,
          method,
          category: "Xaqdorlik to'lovi",
          note: `Xaqdorlik to'lovi: ${customer.name} — ${created.productName}`,
        },
      });
    }

    return created;
  });

  return NextResponse.json({ order }, { status: 201 });
}
