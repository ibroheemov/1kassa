import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { maskCard } from "@/lib/cardPayments";

// Take a card out of the pool (or put it back). A card that is out is never offered to payers; payments to it are
// still recorded.
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/platform/cards/[id]">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { active?: boolean };
  if (typeof body.active !== "boolean") return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  const card = await prisma.paymentCard.findUnique({ where: { id } });
  if (!card) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (body.active && (await prisma.paymentCard.findFirst({ where: { lastFour: card.lastFour, active: true, id: { not: id } } }))) {
    return NextResponse.json({ error: `***${card.lastFour} bilan tugaydigan faol karta allaqachon bor` }, { status: 400 });
  }
  await prisma.paymentCard.update({ where: { id }, data: { active: body.active } });
  await platformAudit(admin.id, body.active ? "card-enabled" : "card-disabled", null, { card: maskCard(card.number) });
  return NextResponse.json({ ok: true });
}
