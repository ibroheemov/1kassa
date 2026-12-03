import { prisma } from "./prisma";
import { parseCardXabar } from "./cardXabar";
import { recordCardPayment, type RecordResult } from "./cardPayments";

// What the card listener (scripts/card-listener.ts) does with each message from @CardXabarBot, kept apart from the
// Telegram connection so it can be tested without one.

export const CARD_LISTENER_ID = "card-listener";
/** Messages older than this are not processed on the first start, so old history doesn't flood "unmatched". */
export const FIRST_START_LOOKBACK_MS = 6 * 60 * 60 * 1000;

export type IncomingMessage = { id: number; text: string; date: Date };

export type HandleResult = RecordResult | { outcome: "not-a-credit" };

/** Parses one @CardXabarBot message and records it. Safe to call again for the same message id. */
export async function handleCardXabarMessage(message: IncomingMessage): Promise<HandleResult> {
  const credit = parseCardXabar(message.text);
  if (!credit) return { outcome: "not-a-credit" };
  return recordCardPayment(credit, message.text, "telegram", `cardxabar:${message.id}`);
}

/** The newest message already handled, to resume after a restart. */
export async function listenerResumePoint() {
  const status = await prisma.workerStatus.findUnique({ where: { id: CARD_LISTENER_ID } });
  return {
    afterId: status?.lastMessageId ?? 0,
    notBefore: status?.lastMessageAt ?? new Date(Date.now() - FIRST_START_LOOKBACK_MS),
  };
}

export async function listenerStarted() {
  const now = new Date();
  await prisma.workerStatus.upsert({
    where: { id: CARD_LISTENER_ID },
    update: { startedAt: now, lastSeenAt: now, lastError: null },
    create: { id: CARD_LISTENER_ID, startedAt: now, lastSeenAt: now },
  });
}

export async function listenerHeartbeat(update: { lastMessageId?: number; lastMessageAt?: Date; lastError?: string | null } = {}) {
  await prisma.workerStatus.update({ where: { id: CARD_LISTENER_ID }, data: { lastSeenAt: new Date(), ...update } });
}

/** For the platform admin: running if it checked in within the last 3 minutes. */
export async function cardListenerStatus() {
  const status = await prisma.workerStatus.findUnique({ where: { id: CARD_LISTENER_ID } });
  if (!status) return { state: "never" as const, status: null };
  const alive = Date.now() - status.lastSeenAt.getTime() < 3 * 60 * 1000;
  return { state: alive ? ("running" as const) : ("down" as const), status };
}
