import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { inStockWhere, withBranchStock } from "@/lib/stock";
import { syncUsdPrices } from "@/lib/usdRate";
import { matchingProductIds } from "@/lib/productSearchDb";

const PAGE = 24;

/** The sale screen's product view, a page at a time: what is in stock first, then what is sold out, each by name (by best match when searching). */
export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session, branchId } = scope;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const categoryId = searchParams.get("categoryId");
  const offset = Math.max(0, Number(searchParams.get("offset")) || 0);
  if (!offset) await syncUsdPrices(session.storeId);

  // A search looks through every category.
  const ids = q ? await matchingProductIds(session.storeId, q) : [];
  const rank = new Map(ids.map((id, i) => [id, i]));
  const base: Prisma.ProductWhereInput = {
    storeId: session.storeId,
    hidden: false,
    ...(q ? { id: { in: ids } } : categoryId ? { categoryId } : {}),
  };
  const available: Prisma.ProductWhereInput = { AND: [base, inStockWhere(branchId)] };
  const soldOut: Prisma.ProductWhereInput = { AND: [base, { NOT: inStockWhere(branchId) }] };

  const [availableCount, total] = await Promise.all([
    prisma.product.count({ where: available }),
    prisma.product.count({ where: base }),
  ]);
  // A search is ordered by how well each product matches, so its page is picked from the ranking, not by name.
  const read = async (where: Prisma.ProductWhereInput, skip: number, take: number) => {
    let page = where;
    if (q) {
      const found = await prisma.product.findMany({ where, select: { id: true } });
      const wanted = found.map((p) => p.id).sort((a, b) => rank.get(a)! - rank.get(b)!).slice(skip, skip + take);
      page = { id: { in: wanted } };
    }
    const rows = await prisma.product.findMany({
      where: page,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      ...(q ? {} : { skip, take }),
      include: { category: true },
      omit: productImageOmit,
    });
    return q ? rows.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!) : rows;
  };
  const first = offset < availableCount ? await read(available, offset, PAGE) : [];
  const rest = first.length < PAGE ? await read(soldOut, Math.max(0, offset - availableCount), PAGE - first.length) : [];
  const products = await withImageUrls(await withBranchStock([...first, ...rest], branchId));

  // Sent with the first page only: the categories to pick from, and whether a search is a whole product code.
  const [categories, exact] = offset
    ? [undefined, false]
    : await Promise.all([
        prisma.category.findMany({
          where: { storeId: session.storeId, products: { some: { hidden: false } } },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
        q
          ? prisma.product
              .count({ where: { storeId: session.storeId, hidden: false, sku: { equals: q, mode: "insensitive" } } })
              .then((n) => n > 0)
          : false,
      ]);

  return NextResponse.json({ products, more: offset + products.length < total, categories, exact });
}
