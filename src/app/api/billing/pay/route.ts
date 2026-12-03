import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { earlyInvoice, formatCardNumber, PaymentError, startPaymentSession } from "@/lib/cardPayments";

// The store's administrator pressed "To'lash": reserve a card for their oldest unpaid invoice. Works in read-only mode
// too (proxy.ts lets /api/billing through), since paying is how a store gets out of it.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { invoiceId?: string; early?: boolean };
  try {
    // { early: true }: pay for the next month ahead (no invoice yet, e.g. during the trial).
    const invoiceId = body.early ? (await earlyInvoice(session.storeId)).id : body.invoiceId ?? "";
    const payment = await startPaymentSession(session.storeId, invoiceId);
    return NextResponse.json({
      id: payment.id,
      amount: payment.amount,
      expiresAt: payment.expiresAt,
      card: { number: formatCardNumber(payment.card.number), holderName: payment.card.holderName },
    });
  } catch (error) {
    if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
