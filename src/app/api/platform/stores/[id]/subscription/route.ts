import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";

const DAY = 24 * 60 * 60 * 1000;

// A store's subscription: make it free (or not), or give it extra days (a longer trial, a goodwill extension).
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/platform/stores/[id]/subscription">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { free?: boolean; extendDays?: number; reason?: string };

  const store = await prisma.store.findUnique({ where: { id }, select: { id: true } });
  if (!store) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  const sub =
    (await prisma.subscription.findUnique({ where: { storeId: id } })) ??
    (await prisma.subscription.create({ data: { storeId: id, paidUntil: new Date() } }));

  if (typeof body.free === "boolean") {
    await prisma.subscription.update({ where: { storeId: id }, data: { free: body.free } });
    // A free store owes nothing: open invoices are cancelled.
    if (body.free) await prisma.invoice.updateMany({ where: { storeId: id, status: "UNPAID" }, data: { status: "VOID", note: "Bepul qilindi" } });
    await platformAudit(admin.id, body.free ? "subscription-free" : "subscription-paid", id, { reason: body.reason });
  }
  if (body.extendDays !== undefined) {
    const days = Number(body.extendDays);
    if (!Number.isInteger(days) || days < 1 || days > 366) return NextResponse.json({ error: "1–366 kun kiriting" }, { status: 400 });
    if (!body.reason?.trim()) return NextResponse.json({ error: "Sababini yozing" }, { status: 400 });
    // Extends from today when the paid period already ran out, so the days aren't spent on the past.
    const from = Math.max(sub.paidUntil.getTime(), Date.now());
    const paidUntil = new Date(from + days * DAY);
    await prisma.subscription.update({ where: { storeId: id }, data: { paidUntil } });
    // Months now covered by the extension are no longer owed; the invoice after it is issued when it comes due.
    await prisma.invoice.updateMany({
      where: { storeId: id, status: "UNPAID", periodStart: { lt: paidUntil } },
      data: { status: "VOID", note: `Muddat uzaytirildi: ${body.reason.trim()}` },
    });
    await platformAudit(admin.id, "subscription-extended", id, { days, reason: body.reason.trim(), paidUntil });
  }
  return NextResponse.json({ subscription: await prisma.subscription.findUnique({ where: { storeId: id } }) });
}
