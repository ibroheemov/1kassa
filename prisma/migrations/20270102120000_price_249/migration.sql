-- New stores pay 249,000 so'm a month. Stores that already exist keep the price they have today.
ALTER TABLE "Subscription" ADD COLUMN "monthlyPrice" INTEGER;
UPDATE "Subscription" SET "monthlyPrice" = COALESCE((SELECT "monthlyPrice" FROM "BillingSettings" WHERE "id" = 1), 299000);

ALTER TABLE "BillingSettings" ALTER COLUMN "monthlyPrice" SET DEFAULT 249000;
UPDATE "BillingSettings" SET "monthlyPrice" = 249000, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 1;
