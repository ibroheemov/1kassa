import { NextRequest, NextResponse } from "next/server";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { parseCardXabar } from "@/lib/cardXabar";
import { recordCardPayment } from "@/lib/cardPayments";

// Paste a @CardXabarBot notification by hand: the same path the listener uses, for testing or when it missed one.
export async function POST(req: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { text?: string };
  const text = body.text?.trim() ?? "";
  const credit = parseCardXabar(text);
  if (!credit) return NextResponse.json({ error: "Bu kiruvchi o'tkazma xabari emas (➕ ... UZS, 💳 ***1234, 🕓 vaqt kerak)" }, { status: 400 });
  const result = await recordCardPayment(credit, text, "pasted");
  await platformAudit(admin.id, "card-payment-pasted", null, { lastFour: credit.cardLastFour, amount: credit.amount, outcome: result.outcome });
  return NextResponse.json({ result, credit });
}
