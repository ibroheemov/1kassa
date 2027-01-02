import { prisma } from "./prisma";

// Savdo billing: one plan priced per month (including the main branch) plus a price per extra branch, both set at
// /platform/billing. A store may keep its own monthly price (Subscription.monthlyPrice).
// Each store has a Subscription with a "paid until" date:
// - active:    before paidUntil (an invoice for the next month appears invoiceLeadDays before it);
// - grace:     up to graceDays after paidUntil: everything works, with a banner;
// - read-only: after that: pages open and data can be exported, but nothing can be saved until an invoice is paid.
// Free stores (the platform's own) are never invoiced and never expire. Invoices are issued on demand, when the
// store's pages or the platform admin are opened, so no scheduler is needed.

const DAY = 24 * 60 * 60 * 1000;

export type BillingSettingsValues = {
  monthlyPrice: number;
  extraBranchPrice: number;
  trialDays: number;
  graceDays: number;
  invoiceLeadDays: number;
  paymentWindowMinutes: number;
};

export type BillingState = "free" | "active" | "grace" | "readOnly";

export type BillingStatus = {
  state: BillingState;
  paidUntil: Date | null;
  /** When the store becomes read-only (paidUntil + grace), or null for free stores. */
  readOnlyFrom: Date | null;
};

export async function getBillingSettings(): Promise<BillingSettingsValues> {
  return prisma.billingSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

/** The settings as they apply to one store: its own monthly price, if it has one, replaces the platform's. */
export function settingsFor(sub: { monthlyPrice: number | null } | null, settings: BillingSettingsValues): BillingSettingsValues {
  return { ...settings, monthlyPrice: sub?.monthlyPrice ?? settings.monthlyPrice };
}

/** The monthly amount for a store with this many branches. */
export function monthlyAmount(branches: number, settings: BillingSettingsValues) {
  return settings.monthlyPrice + Math.max(0, branches - 1) * settings.extraBranchPrice;
}

/** Same day next month; the 31st becomes the last day of a shorter month. */
export function addMonth(date: Date) {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

export function billingStatusOf(
  sub: { free: boolean; paidUntil: Date } | null,
  settings: Pick<BillingSettingsValues, "graceDays">,
  now = new Date()
): BillingStatus {
  // No subscription row means the store predates billing and wasn't migrated: treat it as free rather than lock it.
  if (!sub || sub.free) return { state: "free", paidUntil: null, readOnlyFrom: null };
  const readOnlyFrom = new Date(sub.paidUntil.getTime() + settings.graceDays * DAY);
  const state: BillingState = now < sub.paidUntil ? "active" : now < readOnlyFrom ? "grace" : "readOnly";
  return { state, paidUntil: sub.paidUntil, readOnlyFrom };
}

/** True when the store's subscription ran out past its grace period: nothing may be saved until it is paid. */
export async function storeIsReadOnly(storeId: string, now = new Date()) {
  const [sub, settings] = await Promise.all([
    prisma.subscription.findUnique({ where: { storeId }, select: { free: true, paidUntil: true } }),
    prisma.billingSettings.findUnique({ where: { id: 1 }, select: { graceDays: true } }),
  ]);
  return billingStatusOf(sub, settings ?? { graceDays: 7 }, now).state === "readOnly";
}

/**
 * Why a save was refused in read-only. The owner pays from the "Obuna" card in the sidebar; staff can't pay, so they
 * are told to tell the owner.
 */
export function readOnlyMessage(isOwner: boolean) {
  return isOwner
    ? "Obuna muddati tugagan: to'lov qilinmaguncha o'zgartirish kiritib bo'lmaydi. To'lash uchun chap menyudagi «Obuna» kartasini oching."
    : "Obuna muddati tugagan: sotuv va o'zgartirishlar to'xtatilgan. Do'kon egasiga xabar bering.";
}

/** The store's billing status and its own prices, issuing the next invoice first if it is due. */
export async function storeBilling(storeId: string, now = new Date()) {
  const [platform, sub] = await Promise.all([
    getBillingSettings(),
    prisma.subscription.findUnique({ where: { storeId } }),
  ]);
  const settings = settingsFor(sub, platform);
  if (sub && !sub.free) await ensureNextInvoice(storeId, sub.paidUntil, settings, now);
  const unpaid = await prisma.invoice.findMany({
    where: { storeId, status: "UNPAID" },
    orderBy: { periodStart: "asc" },
  });
  return { ...billingStatusOf(sub, settings, now), unpaid, settings };
}

/**
 * Issues the invoice for the month that starts at paidUntil, once it is within invoiceLeadDays (or overdue), or at once
 * with `early` (the owner chose to pay ahead, e.g. during the trial). Idempotent: one invoice per store and period start.
 */
export async function ensureNextInvoice(
  storeId: string,
  paidUntil: Date,
  settings: BillingSettingsValues,
  now = new Date(),
  early = false
) {
  if (!early && now.getTime() < paidUntil.getTime() - settings.invoiceLeadDays * DAY) return null;
  const existing = await prisma.invoice.findUnique({ where: { storeId_periodStart: { storeId, periodStart: paidUntil } } });
  const branches = await prisma.branch.count({ where: { storeId } });
  if (existing?.status === "VOID") {
    // Cancelled by a platform admin: issue it again at today's branch count and prices.
    return prisma.invoice.update({
      where: { id: existing.id },
      data: { status: "UNPAID", branches, amount: monthlyAmount(branches, settings), issuedAt: now, note: null },
    });
  }
  if (existing) return existing;
  try {
    return await prisma.invoice.create({
      data: {
        storeId,
        periodStart: paidUntil,
        periodEnd: addMonth(paidUntil),
        branches,
        amount: monthlyAmount(branches, settings),
      },
    });
  } catch {
    // Issued at the same moment by another request.
    return prisma.invoice.findUnique({ where: { storeId_periodStart: { storeId, periodStart: paidUntil } } });
  }
}

export class BillingError extends Error {}

/**
 * Marks an invoice paid and moves the store's paidUntil to the invoice's period end. Invoices are paid oldest first,
 * so a later month can't be paid while an earlier one is open.
 */
export async function payInvoice(invoiceId: string, via: "manual" | "card", note?: string) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new BillingError("Hisob topilmadi");
    if (invoice.status !== "UNPAID") throw new BillingError("Bu hisob to'lanmagan holatda emas");
    const earlier = await tx.invoice.count({
      where: { storeId: invoice.storeId, status: "UNPAID", periodStart: { lt: invoice.periodStart } },
    });
    if (earlier) throw new BillingError("Avval oldingi hisobni to'lang");

    const paid = await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: "PAID", paidAt: new Date(), paidVia: via, note: note?.trim() || null },
    });
    const sub = await tx.subscription.findUnique({ where: { storeId: invoice.storeId } });
    const paidUntil = sub && sub.paidUntil > invoice.periodEnd ? sub.paidUntil : invoice.periodEnd;
    await tx.subscription.upsert({
      where: { storeId: invoice.storeId },
      update: { paidUntil },
      create: { storeId: invoice.storeId, paidUntil },
    });
    return paid;
  });
}

/**
 * Cancels an unpaid invoice, e.g. after changing prices or branches. If the store's paid period still runs out, the next
 * time its billing is read the same month is invoiced again at the current branch count and prices.
 */
export async function voidInvoice(invoiceId: string, note?: string) {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.status !== "UNPAID") throw new BillingError("Faqat to'lanmagan hisobni bekor qilish mumkin");
  return prisma.invoice.update({ where: { id: invoice.id }, data: { status: "VOID", note: note?.trim() || null } });
}

/** Days left until a date (rounded up), for banners. */
export function daysUntil(date: Date, now = new Date()) {
  return Math.max(0, Math.ceil((date.getTime() - now.getTime()) / DAY));
}
