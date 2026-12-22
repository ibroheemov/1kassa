import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { defaultRevaluationName, listRevaluations, type RevaluationTypeValue } from "@/lib/revaluation";

const VALID_TYPES = new Set<RevaluationTypeValue>([
  "EXCHANGE_RATE",
  "SALE_PRICE",
  "COST_PRICE",
  "RETRO_COST_PRICE",
]);

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const revaluations = await listRevaluations(scope.storeId, scope.branchId);
  return NextResponse.json({ revaluations });
}

type FileRowInput = { sku?: unknown; newCostPrice?: unknown; newSalePrice?: unknown };

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const type = VALID_TYPES.has(body.type as RevaluationTypeValue)
    ? (body.type as RevaluationTypeValue)
    : "SALE_PRICE";
  const fromFile = Boolean(body.fromFile);
  const branchId =
    fromFile || body.branchId === "ALL" || !body.branchId
      ? null
      : typeof body.branchId === "string"
        ? body.branchId
        : scope.branchId;

  if (branchId) {
    const branch = await prisma.branch.findFirst({ where: { id: branchId, storeId: scope.storeId }, select: { id: true } });
    if (!branch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });
  }

  const name = (typeof body.name === "string" ? body.name.trim() : "") || defaultRevaluationName();
  const newUsdRate = Number(body.newUsdRate) > 0 ? Number(body.newUsdRate) : null;

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  const actorName = user?.name ?? "Admin";

  const products = await withBranchStock(
    await prisma.product.findMany({
      where: { storeId: scope.storeId, hidden: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true, unit: true, stock: true, costPrice: true, price: true, usdRate: true },
    }),
    branchId
  );

  const fileMap = new Map<string, { newCostPrice?: number; newSalePrice?: number }>();
  if (fromFile && Array.isArray(body.items)) {
    for (const raw of body.items as FileRowInput[]) {
      const sku = typeof raw.sku === "string" ? raw.sku.trim().toLowerCase() : "";
      if (!sku) continue;
      fileMap.set(sku, {
        newCostPrice: raw.newCostPrice != null && raw.newCostPrice !== "" ? Math.max(0, Math.round(Number(raw.newCostPrice))) : undefined,
        newSalePrice: raw.newSalePrice != null && raw.newSalePrice !== "" ? Math.max(0, Math.round(Number(raw.newSalePrice))) : undefined,
      });
    }
  }

  const created = await prisma.productRevaluation.create({
    data: {
      name,
      storeId: scope.storeId,
      branchId,
      type,
      fromFile,
      newUsdRate,
      createdById: session.userId,
      createdByName: actorName,
      items: {
        create: products.map((p) => {
          const fileHit = fileMap.get(p.sku.toLowerCase());
          const hasChange =
            fileHit != null && (fileHit.newCostPrice != null || fileHit.newSalePrice != null);
          return {
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            unit: p.unit || "dona",
            stockQty: p.stock,
            oldUsdRate: p.usdRate,
            newUsdRate: null,
            oldCostPrice: p.costPrice,
            newCostPrice: fileHit?.newCostPrice ?? null,
            oldSalePrice: p.price,
            newSalePrice: fileHit?.newSalePrice ?? null,
            selected: hasChange,
          };
        }),
      },
    },
    select: { id: true, number: true },
  });

  return NextResponse.json({ id: created.id, number: created.number }, { status: 201 });
}
