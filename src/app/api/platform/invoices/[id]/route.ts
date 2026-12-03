import { NextRequest, NextResponse } from "next/server";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { BillingError, payInvoice, voidInvoice } from "@/lib/billing";

// Mark an invoice paid by hand (cash, bank transfer, a card payment the listener missed) or cancel it.
export async function POST(req: NextRequest, ctx: RouteContext<"/api/platform/invoices/[id]">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { action?: string; note?: string };

  try {
    if (body.action === "pay") {
      const invoice = await payInvoice(id, "manual", body.note);
      await platformAudit(admin.id, "invoice-paid", invoice.storeId, { invoiceId: id, amount: invoice.amount, note: body.note });
      return NextResponse.json({ invoice });
    }
    if (body.action === "void") {
      const invoice = await voidInvoice(id, body.note);
      await platformAudit(admin.id, "invoice-voided", invoice.storeId, { invoiceId: id, amount: invoice.amount, note: body.note });
      return NextResponse.json({ invoice });
    }
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  } catch (error) {
    if (error instanceof BillingError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
