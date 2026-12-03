-- Billing tables: updatedAt is set by Prisma (@updatedAt), so the column needs no database default.
ALTER TABLE "BillingSettings" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "Subscription" ALTER COLUMN "updatedAt" DROP DEFAULT;
