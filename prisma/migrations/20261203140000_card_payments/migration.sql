-- Card-to-card subscription payments: the card pool, 5-minute reservations, and payments read from @CardXabarBot.

ALTER TABLE "BillingSettings" ADD COLUMN "paymentWindowMinutes" INTEGER NOT NULL DEFAULT 5;

CREATE TYPE "PaymentSessionStatus" AS ENUM ('OPEN', 'PAID', 'CANCELLED');
CREATE TYPE "CardPaymentStatus" AS ENUM ('MATCHED', 'UNMATCHED', 'IGNORED');

CREATE TABLE "PaymentCard" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "lastFour" TEXT NOT NULL,
    "holderName" TEXT NOT NULL,
    "label" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentCard_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PaymentCard_lastFour_idx" ON "PaymentCard"("lastFour");

CREATE TABLE "PaymentSession" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "PaymentSessionStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PaymentSession_cardId_status_expiresAt_idx" ON "PaymentSession"("cardId", "status", "expiresAt");
CREATE INDEX "PaymentSession_storeId_status_idx" ON "PaymentSession"("storeId", "status");
ALTER TABLE "PaymentSession" ADD CONSTRAINT "PaymentSession_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentSession" ADD CONSTRAINT "PaymentSession_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "PaymentCard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CardPayment" (
    "id" TEXT NOT NULL,
    "messageKey" TEXT,
    "cardLastFour" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "balanceAfter" INTEGER,
    "place" TEXT,
    "raw" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" "CardPaymentStatus" NOT NULL DEFAULT 'UNMATCHED',
    "sessionId" TEXT,
    "invoiceId" TEXT,
    "note" TEXT,

    CONSTRAINT "CardPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CardPayment_messageKey_key" ON "CardPayment"("messageKey");
CREATE INDEX "CardPayment_status_receivedAt_idx" ON "CardPayment"("status", "receivedAt");
CREATE INDEX "CardPayment_cardLastFour_occurredAt_idx" ON "CardPayment"("cardLastFour", "occurredAt");
ALTER TABLE "CardPayment" ADD CONSTRAINT "CardPayment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PaymentSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
