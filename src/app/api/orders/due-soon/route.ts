import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { branchWhere, getScope } from "@/lib/scope";
import { dueOrdersWhere, sendTelegramDeliveryReminders } from "@/lib/deliveryReminders";

/** Undelivered orders whose delivery time is near or past, for the in-app reminders. Also nudges Telegram reminders. */
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  if (!store || !store.deliveryReminders) return NextResponse.json({ enabled: false, orders: [] });

  const orders = await prisma.onlineOrder.findMany({
    where: { ...dueOrdersWhere(store.id, store.deliveryReminderMinutes), ...branchWhere(scope) },
    include: { courier: { select: { name: true } } },
    orderBy: { deliveryDate: "asc" },
  });

  // Fire-and-forget: a Telegram hiccup must not slow or break the in-app reminders.
  void sendTelegramDeliveryReminders(store).catch((err) => console.error("delivery telegram reminders", err));

  return NextResponse.json({
    enabled: true,
    leadMinutes: store.deliveryReminderMinutes,
    sound: store.soundAlert,
    orders: orders.map((o) => ({
      id: o.id,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerAddress: o.customerAddress,
      items: Array.isArray(o.items) ? o.items : [],
      total: o.total,
      status: o.status,
      deliveryDate: o.deliveryDate?.toISOString() ?? null,
      courierName: o.courier?.name ?? null,
    })),
  });
}
