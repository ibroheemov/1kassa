import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { branchStockQty } from "@/lib/stock";
import { getInventoryAuditDetail } from "@/lib/inventoryAudit";
import { roundQty } from "@/lib/qty";
import { fractionsOn } from "@/lib/fractions";
import { fitsUnit, misfitMessage, roundToUnit } from "@/lib/units";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/inventory-audits/[id]/scan">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const audit = await prisma.inventoryAudit.findFirst({
    where: { id, storeId: scope.storeId },
    select: { id: true, branchId: true, status: true, locked: true, lockedById: true },
  });
  if (!audit) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (audit.status !== "IN_PROGRESS") {
    return NextResponse.json({ error: "Faqat jarayondagi inventarizatsiyani tahrirlash mumkin" }, { status: 400 });
  }
  if (audit.locked && audit.lockedById !== scope.session.userId) {
    return NextResponse.json({ error: "Inventarizatsiya bloklangan" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const fractions = await fractionsOn(scope.storeId);
  const action = typeof body.action === "string" ? body.action : "scan";
  const user = await prisma.user.findUnique({ where: { id: scope.session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  if (action === "toggleDisputed") {
    const itemId = typeof body.itemId === "string" ? body.itemId : "";
    const item = await prisma.inventoryAuditItem.findFirst({ where: { id: itemId, auditId: audit.id } });
    if (!item) return NextResponse.json({ error: "Qator topilmadi" }, { status: 404 });
    const nextDisputed = typeof body.disputed === "boolean" ? body.disputed : !item.disputed;
    await prisma.inventoryAuditItem.update({ where: { id: item.id }, data: { disputed: nextDisputed } });
    return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
  }

  if (action === "removeItem") {
    const itemId = typeof body.itemId === "string" ? body.itemId : "";
    const item = await prisma.inventoryAuditItem.findFirst({ where: { id: itemId, auditId: audit.id } });
    if (!item) return NextResponse.json({ error: "Qator topilmadi" }, { status: 404 });
    if (item.isNew) {
      await prisma.inventoryAuditItem.delete({ where: { id: item.id } });
    } else {
      await prisma.inventoryAuditItem.update({ where: { id: item.id }, data: { scanned: false, countedQty: 0 } });
    }
    return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
  }

  if (action === "import") {
    const rawRows = Array.isArray(body.rows) ? body.rows : [];
    if (rawRows.length === 0) return NextResponse.json({ error: "Faylda qatorlar topilmadi" }, { status: 400 });
    const mode = body.mode === "increment" ? "increment" : "set";

    const merged = new Map<string, { sku: string; qty: number; name?: string }>();
    for (const raw of rawRows) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      const sku = String(r.sku ?? "").trim();
      // Rounded to its unit once the product is known.
      const qty = Math.max(0, roundToUnit(r.qty, null, fractions));
      const name = typeof r.name === "string" ? r.name.trim() : undefined;
      if (!sku) continue;
      const key = sku.toLowerCase();
      const prev = merged.get(key);
      if (prev) prev.qty = roundQty(prev.qty + qty);
      else merged.set(key, { sku, qty, name });
    }
    if (merged.size === 0) return NextResponse.json({ error: "Shtrix-kodli qatorlar topilmadi" }, { status: 400 });

    await prisma.$transaction(async (tx) => {
      const existingItems = await tx.inventoryAuditItem.findMany({ where: { auditId: audit.id } });
      const itemBySku = new Map(existingItems.map((i) => [i.sku.toLowerCase(), i]));

      const storeProducts = await tx.product.findMany({
        where: { storeId: scope.storeId, hidden: false },
        include: { category: { select: { name: true } } },
      });
      const productBySku = new Map(storeProducts.map((p) => [p.sku.toLowerCase(), p]));

      for (const [key, row] of merged) {
        const existing = itemBySku.get(key);
        if (existing) {
          const counted = roundToUnit(row.qty, existing.unit, fractions);
          const nextQty = mode === "increment" ? roundQty(existing.countedQty + counted) : counted;
          await tx.inventoryAuditItem.update({
            where: { id: existing.id },
            data: { countedQty: nextQty, scanned: true },
          });
          continue;
        }
        const catalogProduct = productBySku.get(key);
        if (catalogProduct) {
          const expected = await branchStockQty(tx, catalogProduct.id, audit.branchId);
          await tx.inventoryAuditItem.create({
            data: {
              auditId: audit.id,
              productId: catalogProduct.id,
              productName: catalogProduct.name,
              sku: catalogProduct.sku,
              unit: catalogProduct.unit || "dona",
              categoryName: catalogProduct.category?.name ?? null,
              imageUrl: catalogProduct.imageUrl ?? null,
              expectedQty: expected,
              countedQty: roundToUnit(row.qty, catalogProduct.unit, fractions),
              scanned: true,
              costPrice: catalogProduct.costPrice,
              salePrice: catalogProduct.onSale && catalogProduct.salePrice ? catalogProduct.salePrice : catalogProduct.price,
              isNew: false,
            },
          });
        } else {
          await tx.inventoryAuditItem.create({
            data: {
              auditId: audit.id,
              productId: null,
              productName: row.name || `Yangi mahsulot (${row.sku})`,
              sku: row.sku,
              unit: "dona",
              expectedQty: 0,
              countedQty: Math.round(row.qty),
              scanned: true,
              costPrice: 0,
              salePrice: 0,
              isNew: true,
            },
          });
        }
      }

      await tx.inventoryAuditLog.create({
        data: {
          auditId: audit.id,
          userName: actorName,
          action: "Fayldan yuklash",
          detail: `${merged.size} ta shtrix-kod yuklandi`,
        },
      });
    });

    return NextResponse.json({ audit: await getInventoryAuditDetail(scope.storeId, audit.id) });
  }

  // Default action: "scan" (barcode scan, product add, or inline countedQty update)
  const itemId = typeof body.itemId === "string" ? body.itemId : "";
  const productId = typeof body.productId === "string" ? body.productId : "";
  const sku = typeof body.sku === "string" ? body.sku.trim() : "";
  const mode = body.mode === "set" ? "set" : "increment";
  const qty = Math.max(0, roundToUnit(body.qty ?? 1, null, fractions));
  const misfit = (unit: string) => NextResponse.json({ error: misfitMessage(unit, fractions) }, { status: 400 });
  const clear = body.clear === true;

  const existing = itemId
    ? await prisma.inventoryAuditItem.findFirst({ where: { id: itemId, auditId: audit.id } })
    : productId
      ? await prisma.inventoryAuditItem.findFirst({ where: { productId, auditId: audit.id } })
      : sku
        ? await prisma.inventoryAuditItem.findFirst({
            where: { auditId: audit.id, sku: { equals: sku, mode: "insensitive" } },
          })
        : null;

  let matchedItemId = existing?.id ?? null;
  let matchedName = existing?.productName ?? "";
  let matchedIsNew = existing?.isNew ?? false;

  if (existing) {
    if (!fitsUnit(qty, existing.unit, fractions)) return misfit(existing.unit);
    const nextQty = clear ? 0 : mode === "set" ? qty : Math.max(0, roundQty(existing.countedQty + qty));
    await prisma.inventoryAuditItem.update({
      where: { id: existing.id },
      data: { countedQty: nextQty, scanned: !clear },
    });
  } else {
    if (!productId && !sku) {
      return NextResponse.json({ error: "Shtrix-kod yoki mahsulotni kiriting" }, { status: 400 });
    }

    const catalogProduct = productId
      ? await prisma.product.findFirst({
          where: { id: productId, storeId: scope.storeId },
          include: { category: { select: { name: true } } },
        })
      : await prisma.product.findFirst({
          where: { storeId: scope.storeId, sku: { equals: sku, mode: "insensitive" } },
          include: { category: { select: { name: true } } },
        });

    const unit = catalogProduct?.unit || "dona";
    if (!fitsUnit(qty, unit, fractions)) return misfit(unit);
    if (catalogProduct) {
      const expected = await branchStockQty(prisma, catalogProduct.id, audit.branchId);
      const created = await prisma.inventoryAuditItem.create({
        data: {
          auditId: audit.id,
          productId: catalogProduct.id,
          productName: catalogProduct.name,
          sku: catalogProduct.sku,
          unit: catalogProduct.unit || "dona",
          categoryName: catalogProduct.category?.name ?? null,
          imageUrl: catalogProduct.imageUrl ?? null,
          expectedQty: expected,
          countedQty: qty,
          scanned: true,
          costPrice: catalogProduct.costPrice,
          salePrice: catalogProduct.onSale && catalogProduct.salePrice ? catalogProduct.salePrice : catalogProduct.price,
          isNew: false,
        },
        select: { id: true, productName: true },
      });
      matchedItemId = created.id;
      matchedName = created.productName;
    } else {
      const customName = typeof body.productName === "string" && body.productName.trim() ? body.productName.trim() : `Yangi mahsulot (${sku})`;
      const created = await prisma.inventoryAuditItem.create({
        data: {
          auditId: audit.id,
          productId: null,
          productName: customName,
          sku,
          unit: "dona",
          expectedQty: 0,
          countedQty: qty,
          scanned: true,
          costPrice: 0,
          salePrice: 0,
          isNew: true,
        },
        select: { id: true, productName: true },
      });
      matchedItemId = created.id;
      matchedName = created.productName;
      matchedIsNew = true;
    }
  }

  return NextResponse.json({
    matchedItemId,
    matchedName,
    matchedIsNew,
    audit: await getInventoryAuditDetail(scope.storeId, audit.id),
  });
}
