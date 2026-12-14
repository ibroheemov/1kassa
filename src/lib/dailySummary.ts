import { sendTelegramHtml } from "./telegram";
import { getDaySummary } from "./stats";
import { debtSummary, stockAlerts } from "./ownerBot";
import { formatSom, formatNumber } from "./format";

type StoreForDailySummary = {
  id: string;
  name: string;
  dailySummaryReports: boolean;
  telegramBotToken: string | null;
  telegramChatId: string | null;
};

/** Once-a-day digest (sales, stock, debts) to the store's Telegram chat — same data as /sotuv, /ombor and /qarz
 * in lib/ownerBot.ts, just combined into one message. Called from a daily cron; returns whether it sent. */
export async function sendTelegramDailySummary(store: StoreForDailySummary) {
  if (!store.dailySummaryReports || !store.telegramBotToken || !store.telegramChatId) return false;

  const [sales, stock, debt] = await Promise.all([
    getDaySummary(store.id, new Date()),
    stockAlerts(store.id),
    debtSummary(store.id),
  ]);

  const text = [
    `🧾 <b>Kunlik hisobot</b> — ${store.name}`,
    "",
    "<b>📊 Savdo</b>",
    `Jami: ${formatSom(sales.totalSales)}, foyda: ${formatSom(sales.totalProfit)}`,
    `Cheklar: ${formatNumber(sales.receipts)} ta`,
    "",
    "<b>📦 Ombor</b>",
    `Kam qolgan: ${formatNumber(stock.low)} ta, tugagan: ${formatNumber(stock.out)} ta`,
    "",
    "<b>🧾 Qarzlar</b>",
    `Jami: ${formatSom(debt.total)} (${formatNumber(debt.count)} ta qarzdor, ${formatNumber(debt.overdue)} tasi muddati o'tgan)`,
  ].join("\n");

  return sendTelegramHtml(store.telegramBotToken, store.telegramChatId, text);
}
