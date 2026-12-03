import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { maskCard } from "@/lib/cardPayments";

// Add a card to the pool stores pay to.
export async function POST(req: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { number?: string; holderName?: string; label?: string };
  const number = (body.number ?? "").replace(/\D/g, "");
  const holderName = body.holderName?.trim() ?? "";
  if (number.length !== 16) return NextResponse.json({ error: "Karta raqami 16 ta raqam bo'lsin" }, { status: 400 });
  if (!holderName) return NextResponse.json({ error: "Karta egasining ismini kiriting" }, { status: 400 });
  const lastFour = number.slice(-4);
  // Notifications show only the last 4 digits, so two active cards can't share them.
  if (await prisma.paymentCard.findFirst({ where: { lastFour, active: true } })) {
    return NextResponse.json({ error: `***${lastFour} bilan tugaydigan faol karta allaqachon bor` }, { status: 400 });
  }
  const card = await prisma.paymentCard.create({ data: { number, lastFour, holderName, label: body.label?.trim() || null } });
  await platformAudit(admin.id, "card-added", null, { card: maskCard(number), holderName });
  return NextResponse.json({ id: card.id }, { status: 201 });
}
