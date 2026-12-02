-- Per-store Telegram webhooks: the secret Telegram sends back on every update.
ALTER TABLE "Store" ADD COLUMN "telegramWebhookSecret" TEXT;
