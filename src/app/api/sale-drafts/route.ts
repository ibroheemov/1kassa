import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { withBranchStock } from "@/lib/stock";
import { itemsToJson, parseDraftFields, type SaleDraftDto, type SaleDraftItem, type SaleDraftLine } from "@/lib/saleDrafts";

type Row = Awaited<ReturnType<typeof prisma.saleDraft.findMany>>[number];

/**
 * Joins live product, customer and seller data onto the stored rows. Lines whose product was deleted are dropped.
 * Product stock is the branch's count (the store total when `branchId` is null).
 */
export async function hydrateDrafts(storeId: string, rows: Row[], branchId: string | null): Promise<SaleDraftDto[]> {
  const itemsOf = (row: Row) => (Array.isArray(row.items) ? (row.items as unknown as SaleDraftItem[]) : []);
  const productIds = [...new Set(rows.flatMap((row) => itemsOf(row).map((item) => item.productId)))];
  const customerIds = [...new Set(rows.map((row) => row.customerId).filter((id): id is string => !!id))];
  const employeeIds = [...new Set(rows.map((row) => row.employeeId).filter((id): id is string => !!id))];

  const [products, customers, employees] = await Promise.all([
    productIds.length
      ? prisma.product
          .findMany({ where: { storeId, id: { in: productIds } }, include: { category: true } })
          .then((rows) => withBranchStock(rows, branchId))
      : [],
    customerIds.length
      ? prisma.customer.findMany({ where: { storeId, id: { in: customerIds } }, select: { id: true, name: true } })
      : [],
    employeeIds.length
      ? prisma.employee.findMany({ where: { storeId, id: { in: employeeIds } }, select: { id: true, name: true } })
      : [],
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const customerName = new Map(customers.map((customer) => [customer.id, customer.name]));
  const employeeName = new Map(employees.map((employee) => [employee.id, employee.name]));

  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    kind: row.kind,
    itemCount: row.itemCount,
    positions: itemsOf(row).length,
    total: row.total,
    discountValue: row.discountValue,
    discountUnit: row.discountUnit === "amount" ? "amount" : "percent",
    customerId: row.customerId,
    customerName: row.customerId ? (customerName.get(row.customerId) ?? null) : null,
    employeeId: row.employeeId,
    employeeName: row.employeeId ? (employeeName.get(row.employeeId) ?? null) : null,
    note: row.note,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    postponedAt: row.postponedAt?.toISOString() ?? null,
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lines: itemsOf(row).flatMap((item): SaleDraftLine[] => {
      const product = productById.get(item.productId);
      return product
        ? [{ product: product as unknown as SaleDraftLine["product"], qty: item.qty, adjustment: item.adjustment ?? null }]
        : [];
    }),
  }));
}

export async function currentUserName(session: { role: string; userId?: string; employeeId?: string }) {
  if (session.role === "EMPLOYEE") {
    const employee = await prisma.employee.findUnique({ where: { id: session.employeeId }, select: { name: true } });
    return employee?.name ?? "Xodim";
  }
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  return user?.name ?? "Admin";
}

// Drafts and postponed sales are shared by everyone in the branch, so any cashier can finish a colleague's sale.
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const rows = await prisma.saleDraft.findMany({
    where: { storeId: scope.storeId, ...(scope.branchId ? { branchId: scope.branchId } : {}) },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });
  return NextResponse.json({ drafts: await hydrateDrafts(scope.storeId, rows, scope.branchId) });
}

// Starts a new draft from the active cart (the Kassa then keeps it up to date with PATCH).
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (!scope.branchId) return NextResponse.json({ error: "Sotish uchun avval filialni tanlang" }, { status: 400 });
  const parsed = parseDraftFields(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { items, ...rest } = parsed.data;

  const draft = await prisma.saleDraft.create({
    data: {
      ...rest,
      items: itemsToJson(items),
      storeId: session.storeId,
      branchId: scope.branchId,
      createdById: session.role === "EMPLOYEE" ? (session.employeeId ?? "") : session.userId,
      createdByName: await currentUserName(session),
    },
  });
  return NextResponse.json({ id: draft.id, number: draft.number }, { status: 201 });
}
