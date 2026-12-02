-- AlterTable
ALTER TABLE "CashHandover" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "CreditLedger" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "DebtEntry" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "GoodsReceipt" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "LayawayOrder" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "OnlineOrder" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "SalaryPayment" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "SaleDraft" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "SupplierPayment" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "ThirdPartySettlement" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "BranchStock" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchStock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BranchStock_productId_idx" ON "BranchStock"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchStock_branchId_productId_key" ON "BranchStock"("branchId", "productId");

-- CreateIndex
CREATE INDEX "CashHandover_branchId_idx" ON "CashHandover"("branchId");

-- CreateIndex
CREATE INDEX "CreditLedger_branchId_idx" ON "CreditLedger"("branchId");

-- CreateIndex
CREATE INDEX "DebtEntry_branchId_idx" ON "DebtEntry"("branchId");

-- CreateIndex
CREATE INDEX "GoodsReceipt_branchId_idx" ON "GoodsReceipt"("branchId");

-- CreateIndex
CREATE INDEX "LayawayOrder_branchId_idx" ON "LayawayOrder"("branchId");

-- CreateIndex
CREATE INDEX "LedgerEntry_branchId_createdAt_idx" ON "LedgerEntry"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "OnlineOrder_branchId_idx" ON "OnlineOrder"("branchId");

-- CreateIndex
CREATE INDEX "SalaryPayment_branchId_idx" ON "SalaryPayment"("branchId");

-- CreateIndex
CREATE INDEX "Sale_branchId_createdAt_idx" ON "Sale"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "SaleDraft_branchId_idx" ON "SaleDraft"("branchId");

-- CreateIndex
CREATE INDEX "SupplierPayment_branchId_idx" ON "SupplierPayment"("branchId");

-- CreateIndex
CREATE INDEX "ThirdPartySettlement_branchId_idx" ON "ThirdPartySettlement"("branchId");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThirdPartySettlement" ADD CONSTRAINT "ThirdPartySettlement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditLedger" ADD CONSTRAINT "CreditLedger_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayawayOrder" ADD CONSTRAINT "LayawayOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchStock" ADD CONSTRAINT "BranchStock_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchStock" ADD CONSTRAINT "BranchStock_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DebtEntry" ADD CONSTRAINT "DebtEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleDraft" ADD CONSTRAINT "SaleDraft_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------
-- Backfill: everything that exists today belongs to the store's main branch.
-- ---------------------------------------------------------------------------------------------

-- Every store has a main branch (the 20261201130000_main_branch migration did this already; repeated for stores created since).
INSERT INTO "Branch" ("id", "storeId", "name", "isMain")
SELECT 'main_' || s."id", s."id", 'Asosiy filial', true
FROM "Store" s
WHERE NOT EXISTS (SELECT 1 FROM "Branch" b WHERE b."storeId" = s."id" AND b."isMain");

-- The main branch of a store (null when the store has none).
CREATE OR REPLACE FUNCTION savdo_main_branch(store_id TEXT) RETURNS TEXT AS $$
  SELECT b."id" FROM "Branch" b WHERE b."storeId" = store_id AND b."isMain" ORDER BY b."createdAt" LIMIT 1
$$ LANGUAGE sql STABLE;

UPDATE "Sale"                 SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "LedgerEntry"          SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "SaleDraft"            SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "LayawayOrder"         SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "CashHandover"         SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "GoodsReceipt"         SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "SupplierPayment"      SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "SalaryPayment"        SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "ThirdPartySettlement" SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "OnlineOrder"          SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "CreditLedger"         SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;
UPDATE "DebtEntry"            SET "branchId" = savdo_main_branch("storeId") WHERE "branchId" IS NULL;

-- All current stock sits in the main branch. Product.stock stays as the store-wide total.
INSERT INTO "BranchStock" ("id", "branchId", "productId", "qty", "updatedAt")
SELECT 'bs_' || p."id", savdo_main_branch(p."storeId"), p."id", p."stock", CURRENT_TIMESTAMP
FROM "Product" p
WHERE savdo_main_branch(p."storeId") IS NOT NULL
ON CONFLICT ("branchId", "productId") DO NOTHING;

-- ---------------------------------------------------------------------------------------------
-- Until every writer passes branchId itself (Phase 2), a new row without one goes to the main branch.
-- Phase 2 drops these triggers and makes branchId NOT NULL.
-- ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION savdo_fill_branch() RETURNS trigger AS $$
BEGIN
  IF NEW."branchId" IS NULL THEN
    NEW."branchId" := savdo_main_branch(NEW."storeId");
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['Sale','LedgerEntry','SaleDraft','LayawayOrder','CashHandover','GoodsReceipt',
                           'SupplierPayment','SalaryPayment','ThirdPartySettlement','OnlineOrder','CreditLedger','DebtEntry']
  LOOP
    EXECUTE format('CREATE TRIGGER savdo_fill_branch BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION savdo_fill_branch()', t);
  END LOOP;
END
$$;
