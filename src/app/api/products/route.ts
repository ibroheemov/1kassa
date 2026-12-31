import { productImageOmit, resolveSubmittedImages, withImageUrls } from "@/lib/productImageUrls";
import { NextRequest, NextResponse } from "next/server";
import { ShortOfMoney, assertPayout, orShort } from "@/lib/payout";
import { prisma } from "@/lib/prisma";
import { SUPPLIER_PAYMENT_CATEGORY } from "@/lib/stats";
import { syncUsdPrices } from "@/lib/usdRate";
import { installmentMarkupsForStorage } from "@/lib/installment";
import { changeStock, withBranchStock } from "@/lib/stock";
import { actingDrawerId } from "@/lib/shift";
import { getScope } from "@/lib/scope";
import { generateBarcode } from "@/lib/barcode";
import { matchingProductIds } from "@/lib/productSearchDb";
import { lineTotal } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { fitsUnit, misfitMessage, normalizeUnit } from "@/lib/units";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const status = searchParams.get("status") ?? "all";
  const categoryId = searchParams.get("categoryId") ?? undefined;
  const take = Number(searchParams.get("take") ?? 24);

  const ids = q ? await matchingProductIds(session.storeId, q) : [];
  const rank = new Map(ids.map((id, i) => [id, i]));

  const where = {
    storeId: session.storeId,
    hidden: false,
    ...(categoryId ? { categoryId } : {}),
    ...(q ? { id: { in: ids } } : {}),
  };

  await syncUsdPrices(session.storeId);
  // The catalog is shared; `stock` is the count in the branch being worked in (the total for "all branches").
  let products = await withImageUrls(
    await withBranchStock(
      await prisma.product.findMany({
        where,
        orderBy: { name: "asc" },
        // Search results are cut after ranking, below.
        take: status === "all" && !q ? take : undefined,
        include: { category: true },
        omit: productImageOmit,
      }),
      scope.branchId
    )
  );

  if (q) products.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  if (q && status === "all") products = products.slice(0, take);
  if (status === "low") products = products.filter((p) => p.stock > 0 && p.stock <= p.lowStockAt).slice(0, take);
  if (status === "out") products = products.filter((p) => p.stock <= 0).slice(0, take);
  if (status === "available") products = products.filter((p) => p.stock > 0).slice(0, take);
  if (status === "discount") products = products.filter((p) => p.onSale).slice(0, take);

  const total = await prisma.product.count({ where });

  return NextResponse.json({ products, total });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  // The product joins the shared catalog; its starting stock goes into the branch being worked in.
  const branchId = scope.branchId;

  const body = await req.json();
  if (!body.name || body.price == null) {
    return NextResponse.json({ error: "Nomi va narxini kiriting" }, { status: 400 });
  }
  // The barcode is optional on the client; a caller that omits it still needs a real, unique code (Kassa and the
  // barcode scanner look products up by it), so one is generated here rather than rejecting the request.
  const sku = (typeof body.sku === "string" && body.sku.trim()) || generateBarcode();

  const existing = await prisma.product.findFirst({
    where: { storeId: session.storeId, sku },
  });
  if (existing) {
    return NextResponse.json({ error: "Bu SKU allaqachon mavjud" }, { status: 409 });
  }

  const images = resolveSubmittedImages(
    Array.isArray(body.images) ? body.images.filter((u: unknown) => typeof u === "string") : [],
    null
  );
  const supplierId: string | undefined = body.supplierId || undefined;
  const intakeQty = Number(body.stock ?? 0);
  const lowStockAt = Number(body.lowStockAt ?? 3);
  const fractions = await fractionsOn(session.storeId);
  const typedUnit = (typeof body.unit === "string" && body.unit) || "dona";
  const unit = fractions ? normalizeUnit(typedUnit) : typedUnit;
  if (!fitsUnit(intakeQty, unit, fractions) || !fitsUnit(lowStockAt, unit, fractions)) {
    return NextResponse.json({ error: misfitMessage(unit, fractions) }, { status: 400 });
  }
  if (intakeQty > 0 && !branchId) {
    return NextResponse.json({ error: "Qoldiq kiritish uchun avval filialni tanlang" }, { status: 400 });
  }
  const costPrice = Number(body.costPrice ?? 0);
  const paymentMethod = ["CASH", "CARD", "CREDIT"].includes(body.paymentMethod) ? body.paymentMethod : "CASH";
  const currency = body.currency === "usd" ? "usd" : "som";
  const costUsdPerUnit = currency === "usd" && Number(body.costUsd) > 0 ? Number(body.costUsd) : null;
  const usdRate = currency === "usd" && Number(body.usdRate) > 0 ? Math.round(Number(body.usdRate)) : null;
  // Dollar-priced products keep their prices in sync with the CBU rate.
  const productUsdRate = currency === "usd" && Number(body.usdRate) > 0 ? Number(body.usdRate) : null;

  let supplier = null;
  if (supplierId) {
    supplier = await prisma.supplier.findFirst({ where: { id: supplierId, storeId: session.storeId } });
    if (!supplier) return NextResponse.json({ error: "Yetkazib beruvchi topilmadi" }, { status: 404 });
  }

  const product = await orShort(prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        storeId: session.storeId,
        name: body.name,
        sku,
        price: Number(body.price),
        costPrice,
        stock: 0,
        lowStockAt,
        categoryId: body.categoryId || null,
        imageUrl: images[0] ?? body.imageUrl ?? null,
        // The first photo already lives in imageUrl; only keep the list when there are several.
        images: images.length > 1 ? images : undefined,
        unit,
        barcodePrice: body.barcodePrice ? Number(body.barcodePrice) : null,
        wholesalePrice: body.wholesalePrice ? Number(body.wholesalePrice) : null,
        supplierId: supplier?.id ?? null,
        onSale: Boolean(body.onSale),
        salePrice: body.onSale && body.salePrice ? Number(body.salePrice) : null,
        usdRate: productUsdRate,
        installmentMarkups: installmentMarkupsForStorage(body.installmentMarkups) ?? undefined,
      },
    });

    if (branchId) await changeStock(tx, { productId: created.id, branchId, delta: intakeQty });
    created.stock = intakeQty;

    // intakeQty > 0 always comes with a branch (checked above).
    if (supplier && intakeQty > 0 && branchId) {
      const totalCost = lineTotal(costPrice, intakeQty);
      await tx.goodsReceipt.create({
        data: {
          storeId: session.storeId,
          branchId,
          supplierId: supplier.id,
          productId: created.id,
          productName: created.name,
          qty: intakeQty,
          totalCost,
          currency,
          costUsd: costUsdPerUnit ? costUsdPerUnit * intakeQty : null,
          usdRate,
          paymentMethod,
          paidAmount: paymentMethod === "CREDIT" ? 0 : totalCost,
        },
      });

      if (paymentMethod !== "CREDIT" && totalCost > 0) {
        const drawerId = await actingDrawerId(session, branchId);
        await assertPayout(tx, { storeId: session.storeId, branchId, drawerId, method: paymentMethod, amount: totalCost });
        await tx.ledgerEntry.create({
          data: {
            storeId: session.storeId,
            branchId,
            drawerId,
            direction: "OUT",
            amount: totalCost,
            method: paymentMethod,
            category: SUPPLIER_PAYMENT_CATEGORY,
            note: `Tovar kirimi: ${created.name} · ${supplier.name}`,
          },
        });
      }
    }

    return created;
  }));
  if (product instanceof ShortOfMoney) return NextResponse.json({ error: product.message }, { status: 400 });

  return NextResponse.json({ product }, { status: 201 });
}
