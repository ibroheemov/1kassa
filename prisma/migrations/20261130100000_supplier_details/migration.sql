-- AlterTable
ALTER TABLE "Supplier"
  ADD COLUMN "markupPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "extraPhones" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "note" TEXT,
  ADD COLUMN "legalName" TEXT,
  ADD COLUMN "legalAddress" TEXT,
  ADD COLUMN "country" TEXT,
  ADD COLUMN "bankAccount" TEXT,
  ADD COLUMN "inn" TEXT,
  ADD COLUMN "mfo" TEXT,
  ADD COLUMN "documents" JSONB;
