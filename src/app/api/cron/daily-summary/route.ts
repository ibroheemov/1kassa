import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendTelegramDailySummary } from "@/lib/dailySummary";

/**
 * Called by an external scheduler (once a day) so the owner gets a sales/stock/debt digest in Telegram even
 * when nobody has the app open. Needs the CRON_SECRET env var; send it as `Authorization: Bearer <secret>`.
 */
async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET sozlanmagan" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 401 });
  }

  const stores = await prisma.store.findMany({
    where: { dailySummaryReports: true, telegramBotToken: { not: null }, telegramChatId: { not: null }, suspendedAt: null },
  });
  let sent = 0;
  for (const store of stores) if (await sendTelegramDailySummary(store)) sent += 1;
  return NextResponse.json({ ok: true, stores: stores.length, sent });
}

export const GET = run;
export const POST = run;
