import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { storeFeatures } from "@/lib/features";
import { hasPendingSettlements } from "@/lib/thirdParty";
import { SozlamalarView } from "@/components/refine/SozlamalarView";
import { requestLang } from "@/lib/i18n/server";
import { monthlyAmount, storeBilling } from "@/lib/billing";

export default async function NewDesignSozlamalarPage() {
  const session = await getSession();
  if (!session) return null;
  // Switching features on and off is for the store's administrator only.
  if (session.role !== "ADMIN") redirect("/admin");

  const [store, user, billing, branches, cards] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } }),
    storeBilling(session.storeId),
    prisma.branch.count({ where: { storeId: session.storeId } }),
    prisma.paymentCard.count({ where: { active: true } }),
  ]);
  if (!store) return null;

  return (
    <SozlamalarView
      initialFeatures={storeFeatures(store.features, store.deferredPaymentMethods, await hasPendingSettlements(store.id))}
      lang={await requestLang()}
      loginPhone={user?.phone ?? null}
      userId={session.userId}
      store={{
        // Only the fields the cards edit: the row also holds secrets (telegramWebhookSecret) that must stay on the server.
        id: store.id,
        name: store.name,
        slug: store.slug,
        currency: store.currency,
        phone: store.phone,
        address: store.address,
        logoUrl: store.logoUrl,
        primaryColor: store.primaryColor,
        usdRate: store.usdRate,
        showDebtInUsdOnly: store.showDebtInUsdOnly,
        enableMixedPayment: store.enableMixedPayment,
        notifyNewOrders: store.notifyNewOrders,
        soundAlert: store.soundAlert,
        deliveryReminders: store.deliveryReminders,
        deliveryReminderMinutes: store.deliveryReminderMinutes,
        debtReminders: store.debtReminders,
        debtReminderDays: store.debtReminderDays,
        dailySummaryReports: store.dailySummaryReports,
        autoPrintReceipt: store.autoPrintReceipt,
        receiptFooter: store.receiptFooter,
        telegramUsername: store.telegramUsername,
        instagramUsername: store.instagramUsername,
        telegramBotUsername: store.telegramBotUsername,
        telegramChannelUsername: store.telegramChannelUsername,
        telegramBotToken: store.telegramBotToken,
        telegramChatId: store.telegramChatId,
        fxChannelUsername: store.fxChannelUsername,
        fxKeyword: store.fxKeyword,
        fxNumberIndex: store.fxNumberIndex,
        locationLat: store.locationLat,
        locationLng: store.locationLng,
        customPaymentMethods: Array.isArray(store.customPaymentMethods) ? (store.customPaymentMethods as string[]) : null,
        deferredPaymentMethods:
          store.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
            ? (store.deferredPaymentMethods as Record<string, boolean>)
            : null,
      }}
      subscription={{
        state: billing.state,
        paidUntil: billing.paidUntil,
        readOnlyFrom: billing.readOnlyFrom,
        branches,
        monthly: monthlyAmount(branches, billing.settings),
        monthlyPrice: billing.settings.monthlyPrice,
        extraBranchPrice: billing.settings.extraBranchPrice,
        canPay: cards > 0,
        unpaid: billing.unpaid.map((i) => ({ id: i.id, periodStart: i.periodStart, periodEnd: i.periodEnd, amount: i.amount, branches: i.branches })),
      }}
    />
  );
}
