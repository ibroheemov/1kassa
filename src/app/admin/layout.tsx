import type { Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RefineShell } from "@/components/refine/RefineShell";
import { appVersion } from "@/lib/appVersion";
import { BillingBanner } from "@/components/billing/BillingBanner";
import { monthlyAmount, storeBilling } from "@/lib/billing";
import { resolveFeatures, storeFeatures } from "@/lib/features";
import { hasPendingSettlements } from "@/lib/thirdParty";
import { PIN_COOKIE } from "@/lib/pinCookie";
import { getScope } from "@/lib/scope";
import { checkInPlace } from "@/lib/branchLocation";
import { parseMenuLayout } from "@/lib/menuLayout";
import { startOfDay } from "@/lib/stats";
import { primaryColorCss } from "@/lib/primaryColor";
import { LangProvider } from "@/lib/i18n/LangProvider";
import { requestLang } from "@/lib/i18n/server";

// "cover" lets the phone's bottom bar read the safe-area insets (home indicator) when installed as an app.
export const viewport: Viewport = { themeColor: "#FFFFFF", viewportFit: "cover" };

// Every /admin page: the Refine shell (sidebar) around the page, with the billing banner above it.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const lang = await requestLang();
  const isEmployee = session.role === "EMPLOYEE";
  const [store, user] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? prisma.employee.findFirst({ where: { id: session.employeeId, active: true }, select: { name: true } })
      : prisma.user.findUnique({ where: { id: session.userId } }),
  ]);
  if (!store || !user) redirect("/login");

  // Also issues the next invoice when it is due, so billing needs no scheduler.
  const billing = await storeBilling(store.id);
  const amountDue = billing.unpaid.reduce((sum, invoice) => sum + invoice.amount, 0);

  // The owner of a paying store sees the subscription in the sidebar (card + modal); free stores have nothing to pay.
  const showSubscription = session.role === "ADMIN" && billing.state !== "free";
  const [branchCount, payCards] = showSubscription
    ? await Promise.all([
        prisma.branch.count({ where: { storeId: store.id } }),
        prisma.paymentCard.count({ where: { active: true } }),
      ])
    : [0, 0];

  // Admins of a store with several branches pick the branch they work in (shown only when there are several).
  const scope = session.role === "ADMIN" ? await getScope() : null;
  const branches = scope
    ? await prisma.branch.findMany({
        where: { storeId: session.storeId },
        select: { id: true, name: true, isMain: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      })
    : [];
  const branchSwitcher = scope && branches.length > 1 ? { branches, activeId: scope.branchId } : undefined;

  // Employees mark their own arrival and departure from the sidebar.
  const me = isEmployee
    ? await prisma.employee.findUnique({
        where: { id: session.employeeId },
        include: { branch: { select: { lat: true, lng: true, radius: true } } },
      })
    : null;
  const today = startOfDay(new Date());
  const todayAttendance = me
    ? await prisma.attendance.findFirst({
        where: { employeeId: me.id, date: { gte: today, lt: new Date(today.getTime() + 86400000) } },
      })
    : null;

  const brandCss = primaryColorCss(store.primaryColor);

  return (
    <LangProvider lang={lang}>
      {brandCss && <style>{brandCss}</style>}
      <BillingBanner status={billing} amountDue={amountDue} isAdmin={session.role === "ADMIN"} />
      <RefineShell
        version={appVersion()}
        storeName={store.name}
        userName={user.name}
        userId={session.userId}
        pinSet={(await cookies()).get(PIN_COOKIE)?.value === session.userId}
        menuLayout={"menuLayout" in user ? parseMenuLayout(user.menuLayout) : null}
        features={storeFeatures(store.features, store.deferredPaymentMethods, await hasPendingSettlements(store.id))}
        branchSwitcher={branchSwitcher}
        kassaOnly={isEmployee}
        billingLock={{ readOnly: billing.state === "readOnly", isOwner: session.role === "ADMIN" }}
        subscription={
          showSubscription && billing.state !== "free"
            ? {
                state: billing.state,
                paidUntil: billing.paidUntil?.toISOString() ?? null,
                readOnlyFrom: billing.readOnlyFrom?.toISOString() ?? null,
                amountDue,
                branches: branchCount,
                monthly: monthlyAmount(branchCount, billing.settings),
                monthlyPrice: billing.settings.monthlyPrice,
                extraBranchPrice: billing.settings.extraBranchPrice,
                canPay: payCards > 0,
                unpaid: billing.unpaid.map((invoice) => ({
                  id: invoice.id,
                  periodStart: invoice.periodStart.toISOString(),
                  periodEnd: invoice.periodEnd.toISOString(),
                  amount: invoice.amount,
                  branches: invoice.branches,
                })),
              }
            : undefined
        }
        // New-order and delivery reminders link to the Buyurtmalar page, so they stay off while it is hidden.
        alerts={isEmployee || !resolveFeatures(store.features).customerOrders ? undefined : { notifyNewOrders: store.notifyNewOrders, soundAlert: store.soundAlert }}
        attendance={
          me
            ? {
                employeeId: me.id,
                employeeName: me.name,
                requireLocation: checkInPlace(me, me.branch) != null,
                requireFace: !!me.faceDescriptor,
                checkIn: todayAttendance?.checkIn?.toISOString() ?? null,
                checkOut: todayAttendance?.checkOut?.toISOString() ?? null,
              }
            : undefined
        }
      >
        {children}
      </RefineShell>
    </LangProvider>
  );
}
