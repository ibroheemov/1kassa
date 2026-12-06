import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RefineShell } from "@/components/refine/RefineShell";
import { BillingBanner } from "@/components/billing/BillingBanner";
import { storeBilling } from "@/lib/billing";
import { resolveFeatures } from "@/lib/features";
import { getScope } from "@/lib/scope";
import { checkInPlace } from "@/lib/branchLocation";
import { startOfDay } from "@/lib/stats";

// Every /admin page: the Refine shell (sidebar) around the page, with the billing banner above it.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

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

  return (
    <>
      <BillingBanner status={billing} amountDue={amountDue} isAdmin={session.role === "ADMIN"} />
      <RefineShell
        storeName={store.name}
        userName={user.name}
        features={resolveFeatures(store.features)}
        branchSwitcher={branchSwitcher}
        kassaOnly={isEmployee}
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
    </>
  );
}
