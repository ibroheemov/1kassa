import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { readBranchPlace } from "@/lib/branches";

const BRANCH_SELECT = {
  id: true,
  name: true,
  address: true,
  isMain: true,
  lat: true,
  lng: true,
  radius: true,
} as const;

/** Partial update: only the fields present in the body change. `isMain: true` makes this the store's main branch. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/branches/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;
  const branch = await prisma.branch.findFirst({ where: { id, storeId: session.storeId } });
  if (!branch) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: { name?: string; address?: string | null; lat?: number | null; lng?: number | null; radius?: number } =
    {};

  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return NextResponse.json({ error: "Filial nomini kiriting" }, { status: 400 });
    if (name !== branch.name && (await prisma.branch.findFirst({ where: { storeId: session.storeId, name } }))) {
      return NextResponse.json({ error: "Bu filial allaqachon mavjud" }, { status: 409 });
    }
    data.name = name;
  }
  if (body.address !== undefined) {
    data.address = typeof body.address === "string" && body.address.trim() ? body.address.trim() : null;
  }
  if ("lat" in body || "lng" in body || "radius" in body) {
    const place = readBranchPlace(body);
    if ("error" in place) return NextResponse.json({ error: place.error }, { status: 400 });
    data.lat = place.lat;
    data.lng = place.lng;
    data.radius = place.radius;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (body.isMain === true && !branch.isMain) {
      await tx.branch.updateMany({ where: { storeId: session.storeId, isMain: true }, data: { isMain: false } });
      return tx.branch.update({ where: { id }, data: { ...data, isMain: true }, select: BRANCH_SELECT });
    }
    return tx.branch.update({ where: { id }, data, select: BRANCH_SELECT });
  });
  return NextResponse.json({ branch: updated });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/branches/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;
  const branch = await prisma.branch.findFirst({
    where: { id, storeId: session.storeId },
    include: { _count: { select: { employees: true } } },
  });
  if (!branch) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  if (branch.isMain) {
    return NextResponse.json(
      { error: "Asosiy filialni o‘chirib bo‘lmaydi. Avval boshqa filialni asosiy qiling." },
      { status: 409 },
    );
  }
  if (branch._count.employees > 0) {
    return NextResponse.json(
      { error: `Bu filialda ${branch._count.employees} ta xodim bor. Avval ularni boshqa filialga o‘tkazing.` },
      { status: 409 },
    );
  }

  // A branch that holds stock or has its own sales, cash book or other records can't be removed.
  const [stockLeft, records] = await Promise.all([
    prisma.branchStock.count({ where: { branchId: id, qty: { not: 0 } } }),
    prisma.branch.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            sales: true, ledger: true, saleDrafts: true, layawayOrders: true, handovers: true, receipts: true,
            supplierPayments: true, salaryPayments: true, settlements: true, orders: true, creditLedgers: true, debtEntries: true,
            transfersOut: true, transfersIn: true, shifts: true, cashTransfers: true,
          },
        },
      },
    }),
  ]);
  if (stockLeft > 0) {
    return NextResponse.json(
      { error: `Bu filialda ${stockLeft} xil tovar qoldig‘i bor. Avval tovarlarni boshqa filialga o‘tkazing.` },
      { status: 409 },
    );
  }
  if (records && Object.values(records._count).some((n) => n > 0)) {
    return NextResponse.json(
      { error: "Bu filialda savdo, kassa yoki o‘tkazma yozuvlari bor, uni o‘chirib bo‘lmaydi." },
      { status: 409 },
    );
  }

  // Its drawers (empty: there are no records) go with it.
  await prisma.$transaction([prisma.drawer.deleteMany({ where: { branchId: id } }), prisma.branch.delete({ where: { id } })]);
  return NextResponse.json({ ok: true });
}
