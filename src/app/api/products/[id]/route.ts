import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { branchStockQty, hasFractionalStock, setStock } from "@/lib/stock";
import { syncUsdPrices } from "@/lib/usdRate";
import { installmentMarkupsForStorage } from "@/lib/installment";
import { productImageOmit, resolveSubmittedImages } from "@/lib/productImageUrls";
import { fractionsOn } from "@/lib/fractions";
import { allowsFractions, fitsUnit, misfitMessage, normalizeUnit } from "@/lib/units";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/products/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const body = await req.json();
  const product = await prisma.product.findFirst({ where: { id, storeId: session.storeId } });
  if (!product) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  // Prices were synced when the list loaded; re-sync so a manual edit is based
  // on the current rate.
  await syncUsdPrices(session.storeId);
  // Kept photos come back as URLs (see withImageUrls); swap them for the stored data.
  const images = resolveSubmittedImages(
    Array.isArray(body.images) ? body.images.filter((u: unknown) => typeof u === "string") : [],
    product
  );

  // The edit form sends its own currency + rate, same as creating a product —
  // this is what lets switching a product into (or out of) Dollar mode while
  // editing it actually take effect, instead of only working at creation time.
  const currency = body.currency === "usd" ? "usd" : "som";
  const usdRate = currency === "usd" && Number(body.usdRate) > 0 ? Number(body.usdRate) : null;

  // The stock field is the active branch's count. In the "all branches" view it shows the store total and can't be
  // changed there, since it isn't clear which branch the difference belongs to.
  const stockQty = body.stock === undefined ? null : Number(body.stock);
  const lowStockAt = Number(body.lowStockAt ?? 3);
  const fractions = await fractionsOn(session.storeId);
  const typedUnit = (typeof body.unit === "string" && body.unit) || "dona";
  const unit = fractions ? normalizeUnit(typedUnit) : typedUnit;
  // A count that is already in decimals may stay as it is, or the product couldn't be edited with the switch off.
  const allowed = (qty: number, saved: number) => fitsUnit(qty, unit, fractions) || (qty === saved && allowsFractions(unit));
  const savedStock = scope.branchId ? await branchStockQty(prisma, id, scope.branchId) : product.stock;
  if ((stockQty !== null && !allowed(stockQty, savedStock)) || !allowed(lowStockAt, product.lowStockAt)) {
    return NextResponse.json({ error: misfitMessage(unit, fractions) }, { status: 400 });
  }
  if (!allowsFractions(unit) && unit !== product.unit && (await hasFractionalStock(prisma, id, stockQty === null ? null : scope.branchId))) {
    return NextResponse.json({ error: `Qoldiq kasr bo‘lgani uchun birlikni «${unit}» qilib bo‘lmaydi. Avval barcha filiallarda qoldiqni butun songa keltiring.` }, { status: 400 });
  }
  if (stockQty !== null && !scope.branchId && stockQty !== product.stock) {
    return NextResponse.json({ error: "Qoldiqni o‘zgartirish uchun avval filialni tanlang" }, { status: 400 });
  }
  // "" clears the supplier; a caller that doesn't send the field leaves it as it is.
  if (body.supplierId) {
    const supplier = await prisma.supplier.findFirst({ where: { id: String(body.supplierId), storeId: session.storeId } });
    if (!supplier) return NextResponse.json({ error: "Yetkazib beruvchi topilmadi" }, { status: 404 });
  }
  const updated = await prisma.$transaction(async (tx) => {
    if (stockQty !== null && scope.branchId) await setStock(tx, { productId: id, branchId: scope.branchId, qty: stockQty });
    return tx.product.update({
      where: { id },
      data: {
        name: body.name,
        sku: body.sku,
        price: Number(body.price),
        costPrice: Number(body.costPrice ?? 0),
        lowStockAt,
        categoryId: body.categoryId || null,
        imageUrl: images[0] ?? null,
        // The first photo already lives in imageUrl; only keep the list when there are several.
        images: images.length > 1 ? images : Prisma.JsonNull,
        unit,
        barcodePrice: body.barcodePrice ? Number(body.barcodePrice) : null,
        ...(body.wholesalePrice === undefined
          ? {}
          : { wholesalePrice: body.wholesalePrice ? Number(body.wholesalePrice) : null }),
        ...(body.supplierId === undefined ? {} : { supplierId: body.supplierId || null }),
        onSale: Boolean(body.onSale),
        salePrice: body.onSale && body.salePrice ? Number(body.salePrice) : null,
        usdRate,
        // Left alone by a caller that doesn't send them.
        ...(body.installmentMarkups === undefined
          ? {}
          : { installmentMarkups: installmentMarkupsForStorage(body.installmentMarkups) ?? Prisma.JsonNull }),
        // A hand-saved price is the new truth: drop the dollar bases so syncUsdPrices re-derives them.
        priceUsd: null,
        salePriceUsd: null,
        barcodePriceUsd: null,
        wholesalePriceUsd: null,
      },
      omit: productImageOmit,
    });
  });

  return NextResponse.json({ product: updated });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/products/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  const { id } = await ctx.params;

  const product = await prisma.product.findFirst({ where: { id, storeId: session.storeId } });
  if (!product) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  // The catalog is shared: deleting removes the product from every branch, so not while another branch still has it.
  const elsewhere = await prisma.branchStock.findMany({
    where: { productId: id, qty: { not: 0 }, ...(scope.branchId ? { branchId: { not: scope.branchId } } : {}) },
    select: { qty: true, branch: { select: { name: true } } },
  });
  if (elsewhere.length > 0) {
    const where = elsewhere.map((row) => `${row.branch.name}: ${row.qty}`).join(", ");
    return NextResponse.json(
      { error: `Bu mahsulot boshqa filialda bor (${where}). Avval u yerdagi qoldiqni tugating.` },
      { status: 409 }
    );
  }

  try {
    await prisma.product.delete({ where: { id } });
  } catch {
    return NextResponse.json(
      { error: "Bu mahsulot sotuvlarda ishlatilgan, o'chirib bo'lmaydi" },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
