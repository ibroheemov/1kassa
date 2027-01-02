import { prisma } from "./prisma";
import { BillingError, ensureNextInvoice, getBillingSettings, payInvoice, settingsFor } from "./billing";
import type { CardCredit } from "./cardXabar";

// Card-to-card subscription payments.
// 1. The store's owner presses "To'lash": one active card that nobody else holds right now is reserved for them for
//    paymentWindowMinutes, with the invoice's amount (startPaymentSession).
// 2. Each incoming transfer read from @CardXabarBot (recordCardPayment) is matched to the session on that card whose
//    window contains the transfer's time, if the amount is at least the session's. A match pays the invoice.
// 3. Anything else to a pool card is kept as "unmatched" for a platform admin to attach or ignore. Transfers to cards
//    that aren't in the pool (the account's other cards) are not recorded at all.

const MINUTE = 60 * 1000;

/** Masks the middle of a card number for anything but the payment screen: "9860 **** **** 3522". */
export function maskCard(number: string) {
  const digits = number.replace(/\D/g, "");
  return `${digits.slice(0, 4)} **** **** ${digits.slice(-4)}`;
}

/** "9860123456783522" -> "9860 1234 5678 3522". */
export function formatCardNumber(number: string) {
  return number.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
}

export class PaymentError extends Error {}

/**
 * Reserves a free card for the store's oldest unpaid invoice (or returns the store's reservation that is still open).
 * The whole pick runs under one database lock, so two payers can never get the same card at the same time.
 */
export async function startPaymentSession(storeId: string, invoiceId: string) {
  const settings = await getBillingSettings();
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('savdo-payment-cards'))`;
    const now = new Date();

    const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, storeId } });
    if (!invoice || invoice.status !== "UNPAID") throw new PaymentError("Bu hisob to'lanishi kerak emas");
    const older = await tx.invoice.count({ where: { storeId, status: "UNPAID", periodStart: { lt: invoice.periodStart } } });
    if (older) throw new PaymentError("Avval oldingi hisobni to'lang");

    const open = await tx.paymentSession.findFirst({
      where: { invoiceId, status: "OPEN", expiresAt: { gt: now } },
      include: { card: true },
    });
    if (open) return open;

    const busy = await tx.paymentSession.findMany({
      where: { status: "OPEN", expiresAt: { gt: now } },
      select: { cardId: true },
    });
    const free = await tx.paymentCard.findMany({
      where: { active: true, id: { notIn: busy.map((b) => b.cardId) } },
    });
    if (free.length === 0) throw new PaymentError("Hozir barcha kartalar band. 1–2 daqiqadan keyin qayta urining");
    const card = free[Math.floor(Math.random() * free.length)];

    return tx.paymentSession.create({
      data: {
        storeId,
        invoiceId,
        cardId: card.id,
        amount: invoice.amount,
        expiresAt: new Date(now.getTime() + settings.paymentWindowMinutes * MINUTE),
      },
      include: { card: true },
    });
  });
}

/**
 * Paying ahead: the invoice for the month after the current paid period (the trial included), issued now. Paying it
 * adds that month after paidUntil, so no paid or free days are lost. Returns the store's oldest unpaid invoice if one
 * is already open.
 */
export async function earlyInvoice(storeId: string) {
  const open = await prisma.invoice.findFirst({ where: { storeId, status: "UNPAID" }, orderBy: { periodStart: "asc" } });
  if (open) return open;
  const sub = await prisma.subscription.findUnique({ where: { storeId } });
  if (!sub || sub.free) throw new PaymentError("Bu do'kon uchun to'lov olinmaydi");
  const invoice = await ensureNextInvoice(storeId, sub.paidUntil, settingsFor(sub, await getBillingSettings()), new Date(), true);
  if (!invoice) throw new PaymentError("Hisobni yaratib bo'lmadi");
  return invoice;
}

/** The payer closed the window: the card is free for the next payer at once. */
export async function cancelPaymentSession(storeId: string, sessionId: string) {
  await prisma.paymentSession.updateMany({ where: { id: sessionId, storeId, status: "OPEN" }, data: { status: "CANCELLED" } });
}

export type RecordResult =
  | { outcome: "not-a-pool-card" }
  | { outcome: "duplicate" }
  | { outcome: "matched"; paymentId: string; invoiceId: string }
  | { outcome: "unmatched"; paymentId: string; reason: string };

/** Records an incoming transfer and pays the invoice it belongs to, if any. Safe to call twice for one message. */
export async function recordCardPayment(
  credit: CardCredit,
  raw: string,
  source: "telegram" | "pasted",
  messageKey?: string
): Promise<RecordResult> {
  const cards = await prisma.paymentCard.findMany({ where: { lastFour: credit.cardLastFour }, select: { id: true } });
  if (cards.length === 0) return { outcome: "not-a-pool-card" };
  if (messageKey && (await prisma.cardPayment.findUnique({ where: { messageKey } }))) return { outcome: "duplicate" };

  let payment;
  try {
    payment = await prisma.cardPayment.create({
      data: {
        messageKey: messageKey ?? null,
        cardLastFour: credit.cardLastFour,
        amount: credit.amount,
        occurredAt: credit.occurredAt,
        balanceAfter: credit.balanceAfter,
        place: credit.place,
        raw,
        source,
      },
    });
  } catch {
    return { outcome: "duplicate" }; // the same message arrived twice at once
  }

  // Notification times are whole minutes, so a session's window starts at the minute it was opened.
  const candidates = await prisma.paymentSession.findMany({
    where: {
      cardId: { in: cards.map((c) => c.id) },
      status: "OPEN",
      createdAt: { lt: new Date(credit.occurredAt.getTime() + MINUTE) },
      expiresAt: { gte: credit.occurredAt },
    },
  });
  const fits = candidates.filter((s) => credit.amount >= s.amount);
  const unmatched = async (reason: string): Promise<RecordResult> => {
    await prisma.cardPayment.update({ where: { id: payment.id }, data: { note: reason } });
    return { outcome: "unmatched", paymentId: payment.id, reason };
  };
  if (fits.length === 0) {
    return unmatched(candidates.length ? "Summa hisobdan kam" : "Shu vaqtda bu kartada kutilgan to'lov yo'q");
  }
  if (fits.length > 1) return unmatched("Bir nechta kutilgan to'lovga mos keldi");

  const session = fits[0];
  try {
    await payInvoice(session.invoiceId, "card", `Karta ***${credit.cardLastFour}, ${credit.amount} so'm`);
  } catch (error) {
    if (error instanceof BillingError) return unmatched(error.message);
    throw error;
  }
  await prisma.$transaction([
    prisma.paymentSession.update({ where: { id: session.id }, data: { status: "PAID" } }),
    prisma.cardPayment.update({
      where: { id: payment.id },
      data: { status: "MATCHED", sessionId: session.id, invoiceId: session.invoiceId, note: null },
    }),
  ]);
  return { outcome: "matched", paymentId: payment.id, invoiceId: session.invoiceId };
}

/** Platform admin: an unmatched payment belongs to this invoice. */
export async function attachCardPayment(paymentId: string, invoiceId: string) {
  const payment = await prisma.cardPayment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.status !== "UNMATCHED") throw new PaymentError("Faqat bog'lanmagan to'lovni biriktirish mumkin");
  await payInvoice(invoiceId, "card", `Karta ***${payment.cardLastFour}, ${payment.amount} so'm (qo'lda biriktirildi)`);
  await prisma.cardPayment.update({ where: { id: paymentId }, data: { status: "MATCHED", invoiceId, note: "Qo'lda biriktirildi" } });
  await prisma.paymentSession.updateMany({ where: { invoiceId, status: "OPEN" }, data: { status: "PAID" } });
}

/** Platform admin: not a subscription payment (a personal transfer to a pool card). */
export async function ignoreCardPayment(paymentId: string, note?: string) {
  const updated = await prisma.cardPayment.updateMany({
    where: { id: paymentId, status: "UNMATCHED" },
    data: { status: "IGNORED", note: note?.trim() || "E'tiborsiz qoldirildi" },
  });
  if (updated.count === 0) throw new PaymentError("Faqat bog'lanmagan to'lovni e'tiborsiz qoldirish mumkin");
}
