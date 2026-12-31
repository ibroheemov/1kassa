import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { defaultOrderName, listSupplierOrders } from "@/lib/supplierOrder";
import { lineTotal } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { lineQty, normalizeUnit } from "@/lib/units";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const orders = await listSupplierOrders(scope.storeId, scope.branchId);
  return NextResponse.json({ orders });
}

type RawOrderItem = {
  productId?: unknown;
  productName?: unknown;
  sku?: unknown;
  unit?: unknown;
  orderedQty?: unknown;
  costPrice?: unknown;
  costUsd?: unknown;
  salePrice?: unknown;
};

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const supplierId = typeof body.supplierId === "string" ? body.supplierId : "";
  if (!supplierId) return NextResponse.json({ error: "Yetkazib beruvchini tanlang" }, { status: 400 });

  const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, storeId: scope.storeId } });
  if (!supplier) return NextResponse.json({ error: "Yetkazib beruvchi topilmadi" }, { status: 404 });

  const requestedBranchId = typeof body.branchId === "string" && body.branchId ? body.branchId : null;
  const branchId = session.role === "ADMIN" ? (requestedBranchId ?? scope.branchId ?? scope.mainBranchId) : scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Filialni tanlang" }, { status: 400 });

  const branch = await prisma.branch.findFirst({ where: { id: branchId, storeId: scope.storeId }, select: { id: true } });
  if (!branch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

  const currency = body.currency === "usd" ? "usd" : "som";
  const usdRate = currency === "usd" && Number(body.usdRate) > 0 ? Math.round(Number(body.usdRate)) : null;
  const expectedDate =
    typeof body.expectedDate === "string" && body.expectedDate
      ? new Date(body.expectedDate.includes("T") ? body.expectedDate : `${body.expectedDate}T12:00:00`)
      : null;
  if (expectedDate && Number.isNaN(expectedDate.getTime())) {
    return NextResponse.json({ error: "Qabul qilish sanasi noto‘g‘ri" }, { status: 400 });
  }

  const name = (typeof body.name === "string" ? body.name.trim() : "") || defaultOrderName();
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 1000) : null;
  const fromFile = Boolean(body.fromFile);

  const fractions = await fractionsOn(scope.storeId);
  const rawItems = Array.isArray(body.items) ? (body.items as RawOrderItem[]) : [];
  const storeProducts = rawItems.length
    ? await prisma.product.findMany({
        where: { storeId: scope.storeId },
        select: { id: true, name: true, sku: true, unit: true, costPrice: true, price: true },
      })
    : [];
  const byId = new Map(storeProducts.map((p) => [p.id, p]));
  const bySku = new Map(storeProducts.map((p) => [p.sku.toLowerCase(), p]));

  const preparedItems = rawItems
    .map((raw) => {
      const pid = typeof raw.productId === "string" ? raw.productId : "";
      const skuRaw = typeof raw.sku === "string" ? raw.sku.trim() : "";
      const matched = (pid ? byId.get(pid) : undefined) ?? (skuRaw ? bySku.get(skuRaw.toLowerCase()) : undefined);
      const productName = (typeof raw.productName === "string" ? raw.productName.trim() : "") || matched?.name || "";
      if (!productName) return null;
      // Goods from the catalog are counted in their own unit; others in the one typed or found in the file.
      const typedUnit = (typeof raw.unit === "string" && raw.unit.trim()) || matched?.unit || "dona";
      const unit = !fractions ? typedUnit : (matched?.unit ?? normalizeUnit(typedUnit));
      const orderedQty = lineQty(raw.orderedQty, unit, fractions);

      const costUsd = currency === "usd" ? Math.max(0, Number(raw.costUsd) || 0) : null;
      const unitCostSom =
        currency === "usd" && usdRate && costUsd != null
          ? Math.round(costUsd * usdRate)
          : Math.max(0, Math.round(Number(raw.costPrice) || matched?.costPrice || 0));
      const salePrice = Math.max(0, Math.round(Number(raw.salePrice) || matched?.price || 0));

      return {
        productId: matched?.id ?? null,
        productName,
        sku: skuRaw || matched?.sku || null,
        unit,
        orderedQty,
        receivedQty: 0,
        costPrice: unitCostSom,
        costUsd,
        salePrice,
        lineTotal: lineTotal(unitCostSom, orderedQty),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const totalCost = preparedItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const totalUsd =
    currency === "usd"
      ? Math.round(preparedItems.reduce((sum, i) => sum + (i.costUsd ?? 0) * i.orderedQty, 0) * 100) / 100
      : 0;

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  const order = await prisma.supplierOrder.create({
    data: {
      name,
      storeId: scope.storeId,
      branchId: branch.id,
      supplierId: supplier.id,
      status: body.status === "ORDERED" ? "ORDERED" : "DRAFT",
      currency,
      usdRate,
      expectedDate,
      note,
      fromFile,
      totalCost,
      totalUsd,
      createdById: session.userId,
      createdByName: actorName,
      items: preparedItems.length ? { create: preparedItems } : undefined,
    },
    select: { id: true, number: true },
  });

  return NextResponse.json({ id: order.id, number: order.number }, { status: 201 });
}
