import { prisma } from "./prisma";
import { sendTelegramHtml } from "./telegram";
import { formatSom } from "./format";

import { ACTIVE_DELIVERY_STATUSES, OVERDUE_CUTOFF_MS, OVERDUE_REPEAT_MS, deliveryStage } from "./deliveryStage";

export { deliveryStage };
const MINUTE = 60_000;

export function dueOrdersWhere(storeId: string, leadMinutes: number, now = new Date()) {
  return {
    storeId,
    status: { in: [...ACTIVE_DELIVERY_STATUSES] },
    deliveryDate: {
      gte: new Date(now.getTime() - OVERDUE_CUTOFF_MS),
      lte: new Date(now.getTime() + leadMinutes * MINUTE),
    },
  };
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function timeLeftText(deliveryAt: Date, now: Date) {
  const minutes = Math.round((deliveryAt.getTime() - now.getTime()) / MINUTE);
  if (minutes > 0) return minutes >= 60 ? `${Math.floor(minutes / 60)} soat ${minutes % 60} daqiqa qoldi` : `${minutes} daqiqa qoldi`;
  const over = Math.abs(minutes);
  return over >= 60 ? `muddati ${Math.floor(over / 60)} soat ${over % 60} daqiqa o'tdi` : `muddati ${over} daqiqa o'tdi`;
}

type StoreForReminders = {
  id: string;
  name: string;
  deliveryReminders: boolean;
  deliveryReminderMinutes: number;
  telegramBotToken: string | null;
  telegramChatId: string | null;
};

/**
 * Sends a Telegram message for every due delivery whose reminder stage moved on (or, while overdue, every 15 minutes).
 * Safe to call from several places at once: an order's stage is claimed with a compare-and-set before sending.
 */
export async function sendTelegramDeliveryReminders(store: StoreForReminders) {
  if (!store.deliveryReminders || !store.telegramBotToken || !store.telegramChatId) return 0;
  const now = new Date();
  const orders = await prisma.onlineOrder.findMany({
    where: dueOrdersWhere(store.id, store.deliveryReminderMinutes, now),
    include: { courier: { select: { name: true } } },
    orderBy: { deliveryDate: "asc" },
  });

  let sent = 0;
  for (const order of orders) {
    if (!order.deliveryDate) continue;
    const stage = deliveryStage(order.deliveryDate, store.deliveryReminderMinutes, now);
    if (stage === 0) continue;
    const repeatOverdue =
      stage === 3 && order.reminderStage === 3 && (!order.lastReminderAt || now.getTime() - order.lastReminderAt.getTime() >= OVERDUE_REPEAT_MS);
    if (stage <= order.reminderStage && !repeatOverdue) continue;

    const { count } = await prisma.onlineOrder.updateMany({
      where: { id: order.id, reminderStage: order.reminderStage, lastReminderAt: order.lastReminderAt },
      data: { reminderStage: stage, lastReminderAt: now },
    });
    if (count === 0) continue;

    const items = Array.isArray(order.items) ? (order.items as { name: string; qty: number }[]) : [];
    const text = [
      `${stage === 3 ? "🚨" : "⏰"} <b>Yetkazib berish eslatmasi</b> — ${escapeHtml(store.name)}`,
      `<b>${timeLeftText(order.deliveryDate, now)}</b>`,
      "",
      ...items.map((i) => `• ${escapeHtml(i.name)} × ${i.qty}`),
      "",
      `Mijoz: ${escapeHtml(order.customerName)}${order.customerPhone ? ` (${escapeHtml(order.customerPhone)})` : ""}`,
      order.customerAddress ? `Manzil: ${escapeHtml(order.customerAddress)}` : null,
      order.courier ? `Kuryer: ${escapeHtml(order.courier.name)}` : null,
      `Jami: ${formatSom(order.total)}`,
    ]
      .filter((l): l is string => l !== null)
      .join("\n");

    const ok = await sendTelegramHtml(store.telegramBotToken, store.telegramChatId, text);
    if (ok) sent += 1;
    else {
      // Put the stage back so the next run retries.
      await prisma.onlineOrder.updateMany({
        where: { id: order.id, reminderStage: stage, lastReminderAt: now },
        data: { reminderStage: order.reminderStage, lastReminderAt: order.lastReminderAt },
      });
    }
  }
  return sent;
}
