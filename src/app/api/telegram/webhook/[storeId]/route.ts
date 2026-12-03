import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleTelegramUpdate, type TgUpdate } from "@/lib/telegramBot";
import { webhookSecretMatches } from "@/lib/telegramWebhook";

// Each store's bot posts its updates here (registered by /api/telegram/webhook/register). The store comes from the
// URL, and Telegram's secret header proves the update came from that store's bot registration: without it anyone
// who knows a store id could post fake updates.
export async function POST(req: NextRequest, ctx: RouteContext<"/api/telegram/webhook/[storeId]">) {
  const { storeId } = await ctx.params;
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, telegramBotToken: true, telegramWebhookSecret: true, suspendedAt: true },
  });
  const secret = req.headers.get("x-telegram-bot-api-secret-token");
  if (!store?.telegramBotToken || !webhookSecretMatches(store.telegramWebhookSecret, secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as TgUpdate | null;
  // A suspended store's bot stays quiet; the update is acknowledged so Telegram doesn't keep retrying it.
  if (!update || store.suspendedAt) return NextResponse.json({ ok: true });

  try {
    await handleTelegramUpdate(store.id, update);
  } catch (err) {
    console.error("telegram webhook error", { storeId: store.id }, err);
  }

  return NextResponse.json({ ok: true });
}
