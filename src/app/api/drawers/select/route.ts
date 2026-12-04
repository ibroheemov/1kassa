import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { DRAWER_COOKIE } from "@/lib/drawers";

/** Picks the drawer a store user (admin or cashier account) works in when the branch has several; null clears it. */
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  // An employee works in the shift they opened, so there is nothing to pick.
  if (scope.session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const res = NextResponse.json({ ok: true });
  if (!body.drawerId) {
    res.cookies.delete(DRAWER_COOKIE);
    return res;
  }
  const drawer = await prisma.drawer.findFirst({
    where: { id: String(body.drawerId), storeId: scope.storeId, branchId: scope.branchId, active: true },
    select: { id: true },
  });
  if (!drawer) return NextResponse.json({ error: "Kassa topilmadi" }, { status: 404 });
  res.cookies.set(DRAWER_COOKIE, drawer.id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 30 });
  return res;
}
