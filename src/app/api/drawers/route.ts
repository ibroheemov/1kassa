import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { expectedDrawer } from "@/lib/cashHandover";

/** The branch's drawers, with who has each one open and (for staff who may see it) the cash in each. */
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!scope.branchId) return NextResponse.json({ drawers: [] });

  const [drawers, open] = await Promise.all([
    prisma.drawer.findMany({
      where: { storeId: scope.storeId, branchId: scope.branchId },
      orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
    }),
    prisma.shift.findMany({
      where: { storeId: scope.storeId, branchId: scope.branchId, status: "OPEN" },
      select: { id: true, drawerId: true, openedByName: true, openedAt: true },
    }),
  ]);
  // Employees never get here (and count blind); store users see what each drawer should hold.
  const showCash = scope.session.role !== "EMPLOYEE";
  const rows = await Promise.all(
    drawers.map(async (drawer) => ({
      ...drawer,
      shift: open.find((s) => s.drawerId === drawer.id) ?? null,
      cash: showCash ? await prisma.$transaction((tx) => expectedDrawer(tx, scope.storeId, scope.branchId!, drawer.id)) : null,
    })),
  );
  return NextResponse.json({ drawers: rows, canManage: scope.session.role === "ADMIN" });
}

/** Adds a drawer to the branch (admin). */
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Kassa nomini kiriting" }, { status: 400 });
  if (name.length > 60) return NextResponse.json({ error: "Kassa nomi juda uzun" }, { status: 400 });
  if (await prisma.drawer.findFirst({ where: { branchId: scope.branchId, name } })) {
    return NextResponse.json({ error: "Bu nomli kassa allaqachon bor" }, { status: 409 });
  }
  const drawer = await prisma.drawer.create({ data: { storeId: scope.storeId, branchId: scope.branchId, name } });
  return NextResponse.json({ drawer }, { status: 201 });
}
