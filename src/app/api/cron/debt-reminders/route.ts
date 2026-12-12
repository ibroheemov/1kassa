import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendTelegramDebtReminders } from "@/lib/debtReminders";

/**
 * Called by an external scheduler (once a day) so Nasiya/Qarz daftari reminders go out even when nobody has the
 * app open. Needs the CRON_SECRET env var; send it as `Authorization: Bearer <secret>`.
 */
async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET sozlanmagan" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 401 });
  }

  const stores = await prisma.store.findMany({
    where: { debtReminders: true, telegramBotToken: { not: null }, telegramChatId: { not: null }, suspendedAt: null },
  });
  let sent = 0;
  for (const store of stores) sent += await sendTelegramDebtReminders(store);
  return NextResponse.json({ ok: true, stores: stores.length, sent });
}

export const GET = run;
export const POST = run;
