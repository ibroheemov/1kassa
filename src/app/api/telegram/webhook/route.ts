import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleTelegramUpdate, type TgUpdate } from "@/lib/telegramBot";

// The old single-store webhook address, kept only until the store that used it re-registers its bot (Sozlamalar →
// Telegram bot → webhook button), which moves it to /api/telegram/webhook/<storeId> with a secret. Until then it
// serves the store named by LEGACY_STOREFRONT_SLUG, and only while that store has no per-store registration;
// every other request is acknowledged and dropped. Remove this route once no store relies on it.
export async function POST(req: NextRequest) {
  const slug = process.env.LEGACY_STOREFRONT_SLUG;
  if (!slug) return NextResponse.json({ ok: true });

  const store = await prisma.store.findUnique({
    where: { slug },
    select: { id: true, telegramBotToken: true, telegramWebhookSecret: true, suspendedAt: true },
  });
  if (!store?.telegramBotToken || store.telegramWebhookSecret || store.suspendedAt) return NextResponse.json({ ok: true });

  const update = (await req.json().catch(() => null)) as TgUpdate | null;
  if (!update) return NextResponse.json({ ok: true });

  try {
    await handleTelegramUpdate(store.id, update);
  } catch (err) {
    console.error("telegram webhook error (legacy address)", err);
  }

  return NextResponse.json({ ok: true });
}
