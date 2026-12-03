"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Clock, PackageOpen, Truck, X } from "lucide-react";
import { playAlertSound, unlockAlertSound } from "@/lib/alertSound";
import { deliveryStage, OVERDUE_REPEAT_MS } from "@/lib/deliveryStage";
import { formatDateTime } from "@/lib/format";

export const ORDERS_HREF = "/admin/mijozlar/buyurtmalar";
export const DELIVERY_HREF = `${ORDERS_HREF}?tab=yetkazish`;

type DueOrder = {
  id: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  items: { name: string; qty: number }[];
  status: string;
  deliveryDate: string | null;
  courierName: string | null;
};

type DuePayload = { enabled: boolean; leadMinutes?: number; sound?: boolean; orders: DueOrder[] };

const ORDERS_POLL_MS = 20_000;
const DELIVERY_POLL_MS = 60_000;
const TICK_MS = 30_000;
const ACK_KEY = "savdo_delivery_ack";
const HEARD_KEY = "savdo_delivery_heard";

function readSet(key: string) {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch {
    return new Set<string>();
  }
}

function writeSet(key: string, set: Set<string>) {
  try {
    // Keep it small: only the newest keys matter.
    localStorage.setItem(key, JSON.stringify([...set].slice(-200)));
  } catch {
    /* storage unavailable */
  }
}

/** One key per reminder moment: lead, 15 min, due, and every 15 min while overdue. */
function reminderKey(order: DueOrder, lead: number, now: number) {
  if (!order.deliveryDate) return null;
  const at = new Date(order.deliveryDate);
  const stage = deliveryStage(at, lead, new Date(now));
  if (stage === 0) return null;
  const overdueSlot = stage === 3 ? Math.floor((now - at.getTime()) / OVERDUE_REPEAT_MS) : 0;
  return { key: `${order.id}:${stage}:${overdueSlot}`, stage };
}

function timeText(deliveryDate: string, now: number) {
  const minutes = Math.round((new Date(deliveryDate).getTime() - now) / 60000);
  const abs = Math.abs(minutes);
  const span = abs >= 60 ? `${Math.floor(abs / 60)} soat ${abs % 60} daqiqa` : `${abs} daqiqa`;
  return minutes > 0 ? `${span} qoldi` : `Muddati ${span} o‘tdi`;
}

type Reminder = { order: DueOrder; key: string; overdue: boolean };

/**
 * Admin-only alerts for the New design shell: how many online orders wait for confirmation (polled every 20 s,
 * with a sound when one arrives) and delivery deadline reminders (polled every minute, a sound once per reminder
 * moment, remembered across reloads). Settings: Sozlamalar -> Bildirishnomalar.
 */
export function useShellAlerts({ enabled, notifyNewOrders, soundAlert }: { enabled: boolean; notifyNewOrders: boolean; soundAlert: boolean }) {
  const [pending, setPending] = useState(0);
  const [due, setDue] = useState<DuePayload>({ enabled: false, orders: [] });
  const [now, setNow] = useState(() => Date.now());
  const [acked, setAcked] = useState<Set<string>>(() => new Set());
  const lastPending = useRef<number | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?status=PENDING", { cache: "no-store" });
      if (!res.ok) return;
      const count = ((await res.json()).orders ?? []).length as number;
      if (soundAlert && lastPending.current != null && count > lastPending.current) playAlertSound("soft");
      lastPending.current = count;
      setPending(count);
    } catch {
      /* offline: try again next poll */
    }
  }, [soundAlert]);

  const loadDue = useCallback(async () => {
    try {
      const res = await fetch("/api/orders/due-soon", { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as DuePayload;
      setDue(next);
      const time = Date.now();
      setNow(time);

      const lead = next.leadMinutes ?? 60;
      const heard = readSet(HEARD_KEY);
      let loudest: "reminder" | "urgent" | null = null;
      for (const order of next.orders) {
        const info = reminderKey(order, lead, time);
        if (!info || heard.has(info.key)) continue;
        heard.add(info.key);
        loudest = info.stage === 3 ? "urgent" : (loudest ?? "reminder");
      }
      if (loudest) {
        writeSet(HEARD_KEY, heard);
        if (next.sound ?? soundAlert) playAlertSound(loudest);
      }
    } catch {
      /* offline: try again next poll */
    }
  }, [soundAlert]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => {
      setAcked(readSet(ACK_KEY));
      void loadDue();
      if (notifyNewOrders) void loadOrders();
    }, 0);
    const timers = [
      setInterval(() => void loadDue(), DELIVERY_POLL_MS),
      setInterval(() => setNow(Date.now()), TICK_MS),
      ...(notifyNewOrders ? [setInterval(() => void loadOrders(), ORDERS_POLL_MS)] : []),
    ];
    // Browsers only play sound after the user has interacted with the page.
    const unlock = () => unlockAlertSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      clearTimeout(first);
      timers.forEach(clearInterval);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [enabled, notifyNewOrders, loadDue, loadOrders]);

  const lead = due.leadMinutes ?? 60;
  const reminders: Reminder[] = due.enabled
    ? due.orders.flatMap((order) => {
        const info = reminderKey(order, lead, now);
        return info && !acked.has(info.key) ? [{ order, key: info.key, overdue: info.stage === 3 }] : [];
      })
    : [];

  function acknowledge(key: string) {
    const next = new Set(acked);
    next.add(key);
    setAcked(next);
    writeSet(ACK_KEY, next);
  }

  return {
    pendingOrders: notifyNewOrders ? pending : 0,
    dueDeliveries: due.enabled ? due.orders.length : 0,
    reminders,
    now,
    acknowledge,
  };
}

/** Sidebar entries with the counts; nothing is shown while both are zero. */
export function ShellAlertItems({ pendingOrders, dueDeliveries }: { pendingOrders: number; dueDeliveries: number }) {
  if (!pendingOrders && !dueDeliveries) return null;
  return (
    <div className="sb-group rf-alerts">
      {pendingOrders > 0 && (
        <Link href={ORDERS_HREF} className="sb-item" title={`Yangi onlayn buyurtmalar: ${pendingOrders}`}>
          <PackageOpen className="ic" size={20} />
          <span className="hide-c">Yangi buyurtmalar</span>
          <span className="end">
            <span className="count">{pendingOrders}</span>
          </span>
        </Link>
      )}
      {dueDeliveries > 0 && (
        <Link href={DELIVERY_HREF} className="sb-item" title={`Yaqinlashayotgan yetkazib berishlar: ${dueDeliveries}`}>
          <Truck className="ic" size={20} />
          <span className="hide-c">Yetkazish vaqti</span>
          <span className="end">
            <span className="count rf-count-warning">{dueDeliveries}</span>
          </span>
        </Link>
      )}
    </div>
  );
}

/** Delivery reminder cards in the bottom-right corner (at most three, then "+N ta yana"). */
export function DeliveryToasts({ reminders, now, onAcknowledge }: { reminders: Reminder[]; now: number; onAcknowledge: (key: string) => void }) {
  if (reminders.length === 0) return null;
  return (
    <div className="rf-toasts">
      {reminders.slice(0, 3).map(({ order, key, overdue }) => (
        <div key={key} role="alert" className={`toast rf-toast${overdue ? " is-overdue" : ""}`}>
          <span className={`ic-tile ${overdue ? "danger" : "warning"}`}>
            {overdue ? <Truck className="ic" size={18} /> : <Clock className="ic" size={18} />}
          </span>
          <div className="rf-toast-body">
            <b>{order.deliveryDate ? timeText(order.deliveryDate, now) : ""}</b>
            <p className="rf-ellipsis">{order.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</p>
            <p>
              {order.customerName}
              {order.customerPhone ? ` · ${order.customerPhone}` : ""}
              {order.customerAddress ? ` · ${order.customerAddress}` : ""}
            </p>
            <p>
              Yetkazish: {order.deliveryDate ? formatDateTime(order.deliveryDate) : "—"}
              {order.courierName ? ` · Kuryer: ${order.courierName}` : ""}
            </p>
            <div className="acts">
              <Link href={DELIVERY_HREF} className="btn btn-primary btn-sm">
                Buyurtmalar
              </Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onAcknowledge(key)}>
                Ko‘rdim
              </button>
            </div>
          </div>
          <button type="button" className="x-btn" onClick={() => onAcknowledge(key)} aria-label="Yopish">
            <X className="ic" size={16} />
          </button>
        </div>
      ))}
      {reminders.length > 3 && <span className="rf-toasts-more">+{reminders.length - 3} ta yana</span>}
    </div>
  );
}
