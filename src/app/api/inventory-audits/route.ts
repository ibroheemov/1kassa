import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { defaultAuditName, listInventoryAudits } from "@/lib/inventoryAudit";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const audits = await listInventoryAudits(scope.storeId, scope.branchId);
  return NextResponse.json({ audits });
}

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const type = body.type === "PARTIAL" ? "PARTIAL" : "FULL";
  const requestedBranchId = typeof body.branchId === "string" && body.branchId ? body.branchId : null;
  const branchId = session.role === "ADMIN" ? (requestedBranchId ?? scope.branchId ?? scope.mainBranchId) : scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Filialni tanlang" }, { status: 400 });

  const branch = await prisma.branch.findFirst({ where: { id: branchId, storeId: scope.storeId }, select: { id: true, name: true } });
  if (!branch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });

  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  const name = rawName || defaultAuditName();

  const categoryIds = Array.isArray(body.categoryIds)
    ? body.categoryIds.filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  const shouldPreload = type === "FULL" || categoryIds.length > 0;
  const products = shouldPreload
    ? await withBranchStock(
        await prisma.product.findMany({
          where: {
            storeId: scope.storeId,
            hidden: false,
            ...(type === "PARTIAL" && categoryIds.length > 0 ? { categoryId: { in: categoryIds } } : {}),
          },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            sku: true,
            unit: true,
            price: true,
            salePrice: true,
            onSale: true,
            costPrice: true,
            stock: true,
            imageUrl: true,
            category: { select: { name: true } },
          },
        }),
        branch.id
      )
    : [];

  const audit = await prisma.$transaction(async (tx) => {
    const created = await tx.inventoryAudit.create({
      data: {
        storeId: scope.storeId,
        branchId: branch.id,
        name,
        type,
        createdById: session.userId,
        createdByName: actorName,
        items: {
          create: products.map((p) => ({
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            unit: p.unit || "dona",
            categoryName: p.category?.name ?? null,
            imageUrl: p.imageUrl ?? null,
            expectedQty: p.stock,
            countedQty: 0,
            scanned: false,
            costPrice: p.costPrice,
            salePrice: p.onSale && p.salePrice ? p.salePrice : p.price,
            isNew: false,
          })),
        },
        logs: {
          create: {
            userName: actorName,
            action: "Inventarizatsiya boshlandi",
            detail: `${type === "FULL" ? "To‘liq" : "Qisman"} · ${branch.name} · ${products.length} ta mahsulot`,
          },
        },
      },
      select: { id: true, number: true },
    });
    return created;
  });

  return NextResponse.json({ id: audit.id, number: audit.number }, { status: 201 });
}
