-- AlterTable
ALTER TABLE "CreditLedger" ADD COLUMN     "lastReminderAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DebtEntry" ADD COLUMN     "lastReminderAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "debtReminderDays" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "debtReminders" BOOLEAN NOT NULL DEFAULT false;
