import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { BillingError } from "@/lib/billing";
import { attachCardPayment, ignoreCardPayment, PaymentError } from "@/lib/cardPayments";

// An unmatched payment: attach it to an invoice (pays it), or ignore it (not a subscription payment).
export async function POST(req: NextRequest, ctx: RouteContext<"/api/platform/card-payments/[id]">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: string; invoiceId?: string; note?: string };
  try {
    if (body.action === "attach" && body.invoiceId) {
      await attachCardPayment(id, body.invoiceId);
      const invoice = await prisma.invoice.findUnique({ where: { id: body.invoiceId }, select: { storeId: true, amount: true } });
      await platformAudit(admin.id, "card-payment-attached", invoice?.storeId ?? null, { paymentId: id, invoiceId: body.invoiceId });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "ignore") {
      await ignoreCardPayment(id, body.note);
      await platformAudit(admin.id, "card-payment-ignored", null, { paymentId: id, note: body.note });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  } catch (error) {
    if (error instanceof PaymentError || error instanceof BillingError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
