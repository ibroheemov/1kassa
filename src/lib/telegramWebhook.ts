import { randomBytes, timingSafeEqual } from "crypto";

/** A new secret for setWebhook's secret_token: 1–256 characters of A–Z, a–z, 0–9, _ and -. */
export function newWebhookSecret() {
  return randomBytes(32).toString("base64url");
}

/** True when the update carries the store's own secret (Telegram's X-Telegram-Bot-Api-Secret-Token header). */
export function webhookSecretMatches(expected: string | null, received: string | null) {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Where a store's bot sends its updates. */
export function webhookUrl(origin: string, storeId: string) {
  return `${origin}/api/telegram/webhook/${storeId}`;
}
