// Pure helpers shared by the server (Telegram) and the browser (in-app reminders).
const MINUTE = 60_000;

/** Orders in these statuses still need to reach the customer. */
export const ACTIVE_DELIVERY_STATUSES = ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY"] as const;
/** Orders overdue by more than this are treated as stale and no longer alarm anyone. */
export const OVERDUE_CUTOFF_MS = 24 * 60 * 60 * 1000;
export const OVERDUE_REPEAT_MS = 15 * 60 * 1000;

/** 0 = not yet, 1 = lead time reached, 2 = 15 minutes left, 3 = due or overdue. */
export function deliveryStage(deliveryAt: Date, leadMinutes: number, now = new Date()) {
  const left = (deliveryAt.getTime() - now.getTime()) / MINUTE;
  if (left <= 0) return 3;
  if (left <= 15) return 2;
  if (left <= leadMinutes) return 1;
  return 0;
}

