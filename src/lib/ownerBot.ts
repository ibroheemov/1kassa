// The owner/staff side of the store's Telegram bot: the same bot and the same chat (Store.telegramChatId) that
// new-order/delivery/debt notifications already go to — see telegramBot.ts, which routes here instead of the
// customer shopping flow whenever an update's chat id matches that configured chat.

import { prisma } from "./prisma";
import { totalText } from "./units";
import { sendTelegramHtml, editMessage, answerCallbackQuery, type InlineKeyboard } from "./telegram";
import { getDaySummary, getRangeSummary, getInventorySummary, startOfDay, endOfDay } from "./stats";
import { ymd, todayYmd } from "./debtBook";
import { decideCashHandover } from "./cashHandover";
import { formatSom, formatNumber } from "./format";
import type { Store, CashHandover } from "@prisma/client";
import type { TgUpdate } from "./telegramBot";

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type OwnerStore = Pick<Store, "id" | "name" | "telegramBotToken" | "telegramChatId">;

/** Outstanding Nasiya (CreditLedger) + Qarz daftari (DebtEntry) combined — same two tables lib/debtReminders.ts reads. */
export async function debtSummary(storeId: string) {
  const today = todayYmd();
  const [ledgers, entries] = await Promise.all([
    prisma.creditLedger.findMany({ where: { storeId }, select: { totalAmount: true, paidAmount: true, dueDate: true } }),
    prisma.debtEntry.findMany({
      where: { storeId, canceledAt: null },
      select: { totalAmount: true, paidAmount: true, dueDate: true },
    }),
  ]);
  const unpaid = [...ledgers, ...entries].filter((d) => d.paidAmount < d.totalAmount);
  const total = unpaid.reduce((sum, d) => sum + (d.totalAmount - d.paidAmount), 0);
  const overdue = unpaid.filter((d) => ymd(d.dueDate) < today).length;
  return { count: unpaid.length, total, overdue };
}

/** Same low/out-of-stock thresholds OmborView.tsx's statusCounts uses. */
export async function stockAlerts(storeId: string) {
  const products = await prisma.product.findMany({ where: { storeId, hidden: false }, select: { stock: true, lowStockAt: true } });
  const low = products.filter((p) => p.stock > 0 && p.stock <= p.lowStockAt).length;
  const out = products.filter((p) => p.stock <= 0).length;
  return { low, out };
}

const HELP_TEXT = [
  "<b>Buyruqlar</b>",
  "/sotuv — bugungi savdo",
  "/moliya — bugungi naqd/karta/nasiya",
  "/ombor — ombor qiymati va kam qolganlar",
  "/qarz — jami qarzlar",
  "/yordam — shu ro'yxat",
].join("\n");

async function commandSotuv(storeId: string) {
  const s = await getDaySummary(storeId, new Date());
  return [
    "<b>📊 Bugungi savdo</b>",
    `Jami: ${formatSom(s.totalSales)}`,
    `Foyda: ${formatSom(s.totalProfit)}`,
    `Cheklar: ${formatNumber(s.receipts)} ta`,
    `Sotilgan mahsulot: ${totalText(s.itemsSold)}`,
  ].join("\n");
}

async function commandMoliya(storeId: string) {
  const now = new Date();
  const s = await getRangeSummary(storeId, startOfDay(now), endOfDay(now));
  return [
    "<b>💰 Bugungi kassa</b>",
    `Naqd: ${formatSom(s.payments.cash)}`,
    `Karta: ${formatSom(s.payments.card)}`,
    `Nasiya: ${formatSom(s.payments.credit)}`,
  ].join("\n");
}

async function commandOmbor(storeId: string) {
  const [inv, stock] = await Promise.all([getInventorySummary(storeId), stockAlerts(storeId)]);
  return [
    "<b>📦 Ombor</b>",
    `Tan narx bo'yicha: ${formatSom(inv.totalCostValue)}`,
    `Sotuv narxi bo'yicha: ${formatSom(inv.totalSaleValue)}`,
    `Kam qolgan: ${formatNumber(stock.low)} ta`,
    `Tugagan: ${formatNumber(stock.out)} ta`,
  ].join("\n");
}

async function commandQarz(storeId: string) {
  const d = await debtSummary(storeId);
  return [
    "<b>🧾 Qarzlar</b>",
    `Jami: ${formatSom(d.total)} (${formatNumber(d.count)} ta qarzdor)`,
    `Muddati o'tgan: ${formatNumber(d.overdue)} ta`,
  ].join("\n");
}

function handoverText(handover: CashHandover, drawerName: string) {
  if (handover.kind === "REMOVAL") {
    return [
      "💵 <b>Kassadan pul chiqarish</b>",
      `${escapeHtml(drawerName)}: ${formatSom(handover.totalAmount)}`,
      `${escapeHtml(handover.handedOverBy)} → ${escapeHtml(handover.receivedBy)}`,
      handover.note ? escapeHtml(handover.note) : null,
    ]
      .filter((l): l is string => l !== null)
      .join("\n");
  }
  const diff = handover.difference;
  const label = diff > 0 ? "ortiqcha" : "kamomad";
  return [
    `⚠️ <b>Smena farqi</b> — ${label} ${formatSom(Math.abs(diff))}`,
    `${escapeHtml(drawerName)}: kutilgan ${formatSom(handover.expectedCash ?? 0)}, sanalgan ${formatSom(handover.countedCash ?? 0)}`,
    `${escapeHtml(handover.handedOverBy)} → ${escapeHtml(handover.receivedBy)}`,
    handover.note ? escapeHtml(handover.note) : null,
  ]
    .filter((l): l is string => l !== null)
    .join("\n");
}

/** Pings the store's chat with an approve/reject keyboard for a newly-created PENDING handover. Safe to call and
 * forget: it no-ops quietly if the store has no bot configured. */
export async function notifyPendingHandover(storeId: string, handover: CashHandover) {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { telegramBotToken: true, telegramChatId: true },
  });
  if (!store?.telegramBotToken || !store?.telegramChatId) return;
  const drawer = await prisma.drawer.findUnique({ where: { id: handover.drawerId }, select: { name: true } });
  const keyboard: InlineKeyboard = [
    [
      { text: "✅ Tasdiqlash", callback_data: `handover:approve:${handover.id}` },
      { text: "❌ Rad etish", callback_data: `handover:reject:${handover.id}` },
    ],
  ];
  await sendTelegramHtml(store.telegramBotToken, store.telegramChatId, handoverText(handover, drawer?.name ?? "Kassa"), keyboard);
}

export async function handleOwnerUpdate(store: OwnerStore, update: TgUpdate) {
  const token = store.telegramBotToken;
  if (!token) return;

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat.id;
    const messageId = cq.message?.message_id;
    const match = /^handover:(approve|reject):(.+)$/.exec(cq.data ?? "");
    if (match && chatId !== undefined && messageId !== undefined) {
      const [, action, id] = match;
      const result = await decideCashHandover({ id, storeId: store.id }, action === "approve" ? "APPROVED" : "REJECTED");
      await answerCallbackQuery(token, cq.id, result.ok ? (action === "approve" ? "Tasdiqlandi" : "Rad etildi") : result.error);
      if (result.ok) {
        await editMessage(token, chatId, messageId, action === "approve" ? "✅ Tasdiqlandi." : "❌ Rad etildi.");
      }
      return;
    }
    await answerCallbackQuery(token, cq.id);
    return;
  }

  const chatId = update.message?.chat.id;
  const text = update.message?.text?.trim();
  if (chatId === undefined || !text) return;
  const command = text.split(/\s/)[0].toLowerCase();

  let reply: string;
  switch (command) {
    case "/sotuv":
      reply = await commandSotuv(store.id);
      break;
    case "/moliya":
      reply = await commandMoliya(store.id);
      break;
    case "/ombor":
      reply = await commandOmbor(store.id);
      break;
    case "/qarz":
      reply = await commandQarz(store.id);
      break;
    default:
      reply = HELP_TEXT;
  }
  await sendTelegramHtml(token, chatId, reply);
}
