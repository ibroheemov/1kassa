import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendTelegramDeliveryReminders } from "@/lib/deliveryReminders";

/**
 * Called by an external scheduler (e.g. every 5 minutes) so Telegram reminders go out even when nobody has the app open.
 * Needs the CRON_SECRET env var; send it as `Authorization: Bearer <secret>`.
 */
async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET sozlanmagan" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 401 });
  }

  const stores = await prisma.store.findMany({
    where: { deliveryReminders: true, telegramBotToken: { not: null }, telegramChatId: { not: null }, suspendedAt: null },
  });
  let sent = 0;
  for (const store of stores) sent += await sendTelegramDeliveryReminders(store);
  return NextResponse.json({ ok: true, stores: stores.length, sent });
}

export const GET = run;
export const POST = run;
