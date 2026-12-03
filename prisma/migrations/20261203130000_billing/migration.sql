-- Billing: platform-wide prices, one subscription per store, monthly invoices.

CREATE TYPE "InvoiceStatus" AS ENUM ('UNPAID', 'PAID', 'VOID');

CREATE TABLE "BillingSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "monthlyPrice" INTEGER NOT NULL DEFAULT 299000,
    "extraBranchPrice" INTEGER NOT NULL DEFAULT 99000,
    "trialDays" INTEGER NOT NULL DEFAULT 14,
    "graceDays" INTEGER NOT NULL DEFAULT 7,
    "invoiceLeadDays" INTEGER NOT NULL DEFAULT 5,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingSettings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "BillingSettings" ("id") VALUES (1);

CREATE TABLE "Subscription" (
    "storeId" TEXT NOT NULL,
    "free" BOOLEAN NOT NULL DEFAULT false,
    "paidUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("storeId")
);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "branches" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'UNPAID',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    "paidVia" TEXT,
    "note" TEXT,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Invoice_storeId_periodStart_key" ON "Invoice"("storeId", "periodStart");
CREATE INDEX "Invoice_status_issuedAt_idx" ON "Invoice"("status", "issuedAt");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing stores: Texno Chegirma (the platform's own store) is free; any other store starts a 14-day trial today.
INSERT INTO "Subscription" ("storeId", "free", "paidUntil", "updatedAt")
SELECT "id", "slug" = 'texno-chegirma', CURRENT_TIMESTAMP + INTERVAL '14 days', CURRENT_TIMESTAMP FROM "Store";
