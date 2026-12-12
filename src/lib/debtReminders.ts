import { prisma } from "./prisma";
import { sendTelegramHtml } from "./telegram";
import { formatSom, formatDate } from "./format";
import { ymd, todayYmd } from "./debtBook";

const DAY_MS = 24 * 60 * 60 * 1000;

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type StoreForDebtReminders = {
  id: string;
  name: string;
  debtReminders: boolean;
  debtReminderDays: number;
  telegramBotToken: string | null;
  telegramChatId: string | null;
};

type DueDebt = {
  kind: "NASIYA" | "QARZ";
  id: string;
  debtorName: string;
  phone: string | null;
  remaining: number;
  dueDate: Date;
  overdue: boolean;
  customerTelegramChatId: string | null;
};

/**
 * Sends one Telegram digest a day to the store's own chat for debts due soon/overdue (Nasiya + Qarz daftari),
 * plus a personal nudge to any debtor who registered through the store's shopping bot. Debounced to once a
 * calendar day per debt via lastReminderAt, so it's safe to call from a daily cron (or more than once a day).
 */
export async function sendTelegramDebtReminders(store: StoreForDebtReminders) {
  if (!store.debtReminders || !store.telegramBotToken || !store.telegramChatId) return 0;
  const token = store.telegramBotToken;
  const now = new Date();
  const today = todayYmd(now);
  const cutoff = new Date(now.getTime() + store.debtReminderDays * DAY_MS);

  const [ledgers, entries] = await Promise.all([
    prisma.creditLedger.findMany({
      where: { storeId: store.id, dueDate: { lte: cutoff } },
      include: { customer: { select: { name: true, phone: true, telegramChatId: true } } },
    }),
    prisma.debtEntry.findMany({
      where: { storeId: store.id, canceledAt: null, dueDate: { lte: cutoff } },
      include: { customer: { select: { telegramChatId: true } } },
    }),
  ]);

  const due: DueDebt[] = [
    ...ledgers
      .filter((l) => l.paidAmount < l.totalAmount && (!l.lastReminderAt || ymd(l.lastReminderAt) < today))
      .map((l) => ({
        kind: "NASIYA" as const,
        id: l.id,
        debtorName: l.customer.name,
        phone: l.customer.phone,
        remaining: l.totalAmount - l.paidAmount,
        dueDate: l.dueDate,
        overdue: ymd(l.dueDate) < today,
        customerTelegramChatId: l.customer.telegramChatId,
      })),
    ...entries
      .filter((e) => e.paidAmount < e.totalAmount && (!e.lastReminderAt || ymd(e.lastReminderAt) < today))
      .map((e) => ({
        kind: "QARZ" as const,
        id: e.id,
        debtorName: e.debtorName,
        phone: e.phone,
        remaining: e.totalAmount - e.paidAmount,
        dueDate: e.dueDate,
        overdue: ymd(e.dueDate) < today,
        customerTelegramChatId: e.customer?.telegramChatId ?? null,
      })),
  ];
  if (due.length === 0) return 0;

  let sent = 0;
  const sentLedgerIds: string[] = [];
  const sentEntryIds: string[] = [];

  const overdue = due.filter((d) => d.overdue);
  const dueSoon = due.filter((d) => !d.overdue);
  const line = (d: DueDebt) =>
    `• ${escapeHtml(d.debtorName)} — <b>${formatSom(d.remaining)}</b>${d.phone ? ` — ${escapeHtml(d.phone)}` : ""} (${formatDate(d.dueDate)}, ${d.kind === "NASIYA" ? "Nasiya" : "Qarz daftari"})`;
  const sections = [
    overdue.length ? [`🚨 <b>Muddati o'tgan</b>`, ...overdue.map(line)].join("\n") : null,
    dueSoon.length ? [`⏰ <b>Muddati yaqinlashmoqda</b>`, ...dueSoon.map(line)].join("\n") : null,
  ].filter((s): s is string => s !== null);
  const digest = [`🧾 <b>Qarz eslatmasi</b> — ${escapeHtml(store.name)}`, "", ...sections].join("\n\n");

  const digestOk = await sendTelegramHtml(token, store.telegramChatId, digest);
  if (digestOk) {
    sent += 1;
    for (const d of due) (d.kind === "NASIYA" ? sentLedgerIds : sentEntryIds).push(d.id);
  }

  for (const d of due) {
    if (!d.customerTelegramChatId) continue;
    const text = [
      `${d.overdue ? "🚨" : "⏰"} Hurmatli ${escapeHtml(d.debtorName)},`,
      "",
      `Sizda <b>${formatSom(d.remaining)}</b> qarz bor.`,
      `${d.overdue ? "Muddati o'tgan" : "Qaytarish muddati"}: ${formatDate(d.dueDate)}.`,
      "",
      "Iltimos, yaqin orada to'lashingizni so'raymiz. Rahmat!",
    ].join("\n");
    const ok = await sendTelegramHtml(token, d.customerTelegramChatId, text);
    if (ok) {
      sent += 1;
      const list = d.kind === "NASIYA" ? sentLedgerIds : sentEntryIds;
      if (!list.includes(d.id)) list.push(d.id);
    }
  }

  if (sentLedgerIds.length || sentEntryIds.length) {
    await prisma.$transaction([
      ...(sentLedgerIds.length
        ? [prisma.creditLedger.updateMany({ where: { id: { in: sentLedgerIds } }, data: { lastReminderAt: now } })]
        : []),
      ...(sentEntryIds.length
        ? [prisma.debtEntry.updateMany({ where: { id: { in: sentEntryIds } }, data: { lastReminderAt: now } })]
        : []),
    ]);
  }

  return sent;
}
