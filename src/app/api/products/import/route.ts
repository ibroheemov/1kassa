import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { hasFractionalStock, setStock } from "@/lib/stock";
import { fractionsOn } from "@/lib/fractions";
import { allowsFractions, normalizeUnit, roundToUnit } from "@/lib/units";

type ImportRow = {
  name: string;
  sku: string;
  price: number;
  costPrice: number;
  barcodePrice: number | null;
  wholesalePrice: number | null;
  stock: number;
  category: string;
  unit: string;
  lowStockAt: number | null;
  salePrice: number | null;
  onSale: boolean;
};

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const storeId = scope.storeId;

  const body = await req.json();
  const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return NextResponse.json({ error: "Import qilinadigan qatorlar topilmadi" }, { status: 400 });
  }
  // Which target fields actually had a source column chosen in the mapping
  // step — on update, a field the user never mapped is left untouched rather
  // than being overwritten with a default (0/null).
  const mappedFields: Set<string> = new Set(Array.isArray(body.mappedFields) ? body.mappedFields : []);
  // Cost price has already been converted to so'm client-side; when it came
  // from a USD column we also record the rate, so the product stays pegged
  // and rescales with the live USD rate like a manually added dollar product.
  const costCurrencyUsd = Boolean(body.costCurrencyUsd);
  const importUsdRate = costCurrencyUsd && Number(body.usdRate) > 0 ? Number(body.usdRate) : null;

  // Cache category name -> id lookups within this batch so the same new
  // category name (e.g. "Aksessuarlar" repeated across many rows) is only
  // created once instead of racing itself.
  const categoryCache = new Map<string, string>();
  async function resolveCategoryId(name: string): Promise<string | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const key = trimmed.toLowerCase();
    const cached = categoryCache.get(key);
    if (cached) return cached;
    const existing = await prisma.category.findFirst({
      where: { storeId, name: { equals: trimmed, mode: "insensitive" } },
    });
    if (existing) {
      categoryCache.set(key, existing.id);
      return existing.id;
    }
    const created = await prisma.category.create({ data: { storeId, name: trimmed } });
    categoryCache.set(key, created.id);
    return created.id;
  }

  // Imported stock is the count in the branch being worked in; new products join the shared catalog.
  const branchId = scope.branchId;
  if (!branchId && mappedFields.has("stock")) {
    return NextResponse.json({ error: "Qoldiqni import qilish uchun avval filialni tanlang" }, { status: 400 });
  }
  const fractions = await fractionsOn(storeId);
  let created = 0;
  let updated = 0;
  const skipped: { row: number; reason: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 2; // +1 for 0-index, +1 for the header row, matches the row number in the spreadsheet
    const name = (r.name || "").trim();
    const price = Number(r.price) || 0;
    if (!name || price <= 0) {
      skipped.push({ row: rowNum, reason: !name ? "Nomi yo'q" : "Narxi noto'g'ri" });
      continue;
    }

    const sku = (r.sku || "").trim() || `AUTO-${Date.now()}${i}`;
    const categoryId = r.category ? await resolveCategoryId(r.category) : null;
    const onSale = Boolean(r.onSale && Number(r.salePrice) > 0);
    // Imported stock is the main branch's count (Phase 1 of branch separation).
    const typedUnit = (r.unit || "").trim() || "dona";
    const unit = fractions ? normalizeUnit(typedUnit) : typedUnit;
    const data = {
      name,
      price,
      costPrice: Math.max(0, Math.round(Number(r.costPrice) || 0)),
      barcodePrice: r.barcodePrice && Number(r.barcodePrice) > 0 ? Math.round(Number(r.barcodePrice)) : null,
      wholesalePrice: r.wholesalePrice && Number(r.wholesalePrice) > 0 ? Math.round(Number(r.wholesalePrice)) : null,
      unit,
      categoryId,
      lowStockAt: r.lowStockAt != null && Number(r.lowStockAt) >= 0 ? roundToUnit(r.lowStockAt, unit, fractions) : 3,
      onSale,
      salePrice: onSale ? Math.round(Number(r.salePrice)) : null,
      usdRate: importUsdRate,
    };

    try {
      const existingProduct = await prisma.product.findUnique({
        where: { storeId_sku: { storeId, sku } },
      });
      // A file without a unit column leaves the product's own unit, and that one decides.
      const countedIn = existingProduct && !mappedFields.has("unit") ? existingProduct.unit : unit;
      const stock = Math.max(0, roundToUnit(r.stock, countedIn, fractions));
      if (existingProduct) {
        if (
          countedIn !== existingProduct.unit &&
          !allowsFractions(countedIn) &&
          (await hasFractionalStock(prisma, existingProduct.id, mappedFields.has("stock") ? branchId : null))
        ) {
          skipped.push({ row: rowNum, reason: `Qoldiq kasr, birlikni «${countedIn}» qilib bo‘lmaydi` });
          continue;
        }
        const updateData: Partial<typeof data> = { name, price };
        if (mappedFields.has("costPrice")) updateData.costPrice = data.costPrice;
        if (mappedFields.has("barcodePrice")) updateData.barcodePrice = data.barcodePrice;
        if (mappedFields.has("wholesalePrice")) updateData.wholesalePrice = data.wholesalePrice;
        if (mappedFields.has("unit")) updateData.unit = data.unit;
        if (mappedFields.has("category")) updateData.categoryId = data.categoryId;
        if (mappedFields.has("lowStockAt")) {
          updateData.lowStockAt = r.lowStockAt != null && Number(r.lowStockAt) >= 0 ? roundToUnit(r.lowStockAt, countedIn, fractions) : 3;
        }
        if (mappedFields.has("salePrice")) {
          updateData.onSale = data.onSale;
          updateData.salePrice = data.salePrice;
        }
        if (mappedFields.has("costPrice") && costCurrencyUsd) updateData.usdRate = data.usdRate;
        // Imported prices are hand-set: drop the dollar bases so syncUsdPrices re-derives them.
        await prisma.$transaction(async (tx) => {
          await tx.product.update({
            where: { id: existingProduct.id },
            data: { ...updateData, hidden: false, priceUsd: null, salePriceUsd: null, barcodePriceUsd: null, wholesalePriceUsd: null },
          });
          if (branchId && mappedFields.has("stock")) await setStock(tx, { productId: existingProduct.id, branchId, qty: stock });
        });
        updated++;
      } else {
        await prisma.$transaction(async (tx) => {
          const product = await tx.product.create({ data: { ...data, storeId, sku } });
          if (branchId) await setStock(tx, { productId: product.id, branchId, qty: stock });
        });
        created++;
      }
    } catch {
      skipped.push({ row: rowNum, reason: "Saqlashda xatolik" });
    }
  }

  return NextResponse.json({ created, updated, skipped });
}
