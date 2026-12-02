import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { findStoreBySlug } from "@/lib/storefront";
import { verifyWebAppInitData } from "@/lib/telegramWebApp";

// Looks up the name a customer already gave the store's Telegram bot (during /start registration) so the Mini App's
// order form can prefill it, instead of the Telegram account's own profile name. Public (no session) since customers
// open the Mini App, but the caller must send Telegram's signed initData: it proves who they are, so nobody can read
// another customer's name by guessing a chat id.
export async function POST(req: NextRequest, ctx: RouteContext<"/api/public/[slug]/telegram-customer">) {
  const { slug } = await ctx.params;
  const store = await findStoreBySlug(slug);
  if (!store) return NextResponse.json({ name: null }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { initData?: string } | null;
  const chatId = verifyWebAppInitData(body?.initData, store.telegramBotToken);
  if (!chatId) return NextResponse.json({ name: null });

  const customer = await prisma.customer.findUnique({
    where: { storeId_telegramChatId: { storeId: store.id, telegramChatId: chatId } },
    select: { name: true },
  });

  return NextResponse.json({ name: customer?.name ?? null });
}
