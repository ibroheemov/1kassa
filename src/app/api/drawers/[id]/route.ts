import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";

/** Renames a drawer or turns it off and on (admin). The main drawer and one with an open shift stay on. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/drawers/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });
  const { id } = await ctx.params;

  const drawer = await prisma.drawer.findFirst({ where: { id, storeId: scope.storeId, ...branchWhere(scope) } });
  if (!drawer) return NextResponse.json({ error: "Kassa topilmadi" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: { name?: string; active?: boolean } = {};

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "Kassa nomini kiriting" }, { status: 400 });
    if (name.length > 60) return NextResponse.json({ error: "Kassa nomi juda uzun" }, { status: 400 });
    const same = await prisma.drawer.findFirst({ where: { branchId: drawer.branchId, name, NOT: { id } } });
    if (same) return NextResponse.json({ error: "Bu nomli kassa allaqachon bor" }, { status: 409 });
    data.name = name;
  }

  if (body.active !== undefined) {
    const active = body.active === true;
    if (!active) {
      if (drawer.isMain) return NextResponse.json({ error: "Asosiy kassani o‘chirib bo‘lmaydi" }, { status: 409 });
      const [openShift, pending, moving] = await Promise.all([
        prisma.shift.findFirst({ where: { drawerId: id, status: "OPEN" }, select: { id: true } }),
        prisma.cashHandover.findFirst({ where: { drawerId: id, status: "PENDING" }, select: { id: true } }),
        prisma.cashTransfer.findFirst({ where: { status: "PENDING", OR: [{ fromDrawerId: id }, { toDrawerId: id }] }, select: { id: true } }),
      ]);
      if (openShift) return NextResponse.json({ error: "Bu kassada smena ochiq. Avval uni yoping" }, { status: 409 });
      if (pending) return NextResponse.json({ error: "Bu kassada tasdiqlanmagan topshirish bor" }, { status: 409 });
      if (moving) return NextResponse.json({ error: "Bu kassada tasdiqlanmagan o‘tkazma bor" }, { status: 409 });
    }
    data.active = active;
  }

  if (!Object.keys(data).length) return NextResponse.json({ error: "O‘zgartirish yo‘q" }, { status: 400 });
  return NextResponse.json({ drawer: await prisma.drawer.update({ where: { id }, data }) });
}
