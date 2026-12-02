-- CreateEnum
CREATE TYPE "HandoverKind" AS ENUM ('REMOVAL', 'SHIFT');

-- AlterTable: existing handovers took the cash out of the till, so they stay REMOVAL
ALTER TABLE "CashHandover" ADD COLUMN "kind" "HandoverKind" NOT NULL DEFAULT 'REMOVAL',
ADD COLUMN "expectedCash" INTEGER,
ADD COLUMN "countedCash" INTEGER,
ADD COLUMN "difference" INTEGER NOT NULL DEFAULT 0;
