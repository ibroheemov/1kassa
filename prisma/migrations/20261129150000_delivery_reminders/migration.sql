-- AlterTable
ALTER TABLE "Store" ADD COLUMN "deliveryReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "deliveryReminderMinutes" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "OnlineOrder" ADD COLUMN "reminderStage" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastReminderAt" TIMESTAMP(3);
