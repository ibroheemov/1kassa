import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";

// Suspend or restore a store. A suspended store can't sign in and its storefront and online orders are closed;
// its data is untouched.
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/platform/stores/[id]">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const store = await prisma.store.findUnique({ where: { id }, select: { id: true, suspendedAt: true } });
  if (!store) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { suspended?: boolean; reason?: string };
  if (typeof body.suspended !== "boolean") return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });

  if (body.suspended) {
    const reason = body.reason?.trim();
    if (!reason) return NextResponse.json({ error: "Sababini yozing" }, { status: 400 });
    await prisma.store.update({ where: { id }, data: { suspendedAt: new Date(), suspendedReason: reason } });
    await platformAudit(admin.id, "store-suspended", id, { reason });
  } else {
    await prisma.store.update({ where: { id }, data: { suspendedAt: null, suspendedReason: null } });
    await platformAudit(admin.id, "store-restored", id);
  }
  return NextResponse.json({ ok: true });
}
