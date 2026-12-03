import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cancelPaymentSession } from "@/lib/cardPayments";

// The payment screen asks every few seconds whether the transfer has arrived.
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/billing/pay/[id]">) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const { id } = await ctx.params;
  const payment = await prisma.paymentSession.findFirst({ where: { id, storeId: session.storeId }, select: { status: true, expiresAt: true } });
  if (!payment) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  const state = payment.status === "PAID" ? "paid" : payment.status === "CANCELLED" || payment.expiresAt < new Date() ? "expired" : "waiting";
  return NextResponse.json({ state, expiresAt: payment.expiresAt });
}

// The payer closed the screen without paying: the card goes back to the pool at once.
export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/billing/pay/[id]">) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const { id } = await ctx.params;
  await cancelPaymentSession(session.storeId, id);
  return NextResponse.json({ ok: true });
}
