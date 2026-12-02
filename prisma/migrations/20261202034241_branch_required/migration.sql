-- Branch separation, Phase 4: every branch record must name its branch.
--
-- Until now a database trigger (savdo_fill_branch, added in branch_separation_foundation) quietly filed rows that came
-- without a branchId under the store's main branch. Every writer now passes the branch, so the trigger only hides
-- mistakes. It is dropped, any row still missing a branch goes to the main branch one last time, and the column becomes
-- required, so a missing branch is an error instead of a wrong branch.

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['Sale','LedgerEntry','SaleDraft','LayawayOrder','CashHandover','GoodsReceipt',
                           'SupplierPayment','SalaryPayment','ThirdPartySettlement','OnlineOrder','CreditLedger','DebtEntry']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS savdo_fill_branch ON %I', t);
    EXECUTE format(
      'UPDATE %I r SET "branchId" = (SELECT b."id" FROM "Branch" b WHERE b."storeId" = r."storeId" AND b."isMain" ORDER BY b."createdAt" LIMIT 1) WHERE r."branchId" IS NULL',
      t
    );
  END LOOP;
END
$$;

DROP FUNCTION IF EXISTS savdo_fill_branch();
DROP FUNCTION IF EXISTS savdo_main_branch(TEXT);

-- AlterTable
ALTER TABLE "CashHandover" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "CreditLedger" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "DebtEntry" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "GoodsReceipt" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "LayawayOrder" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "LedgerEntry" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "OnlineOrder" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "SalaryPayment" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Sale" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "SaleDraft" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "SupplierPayment" ALTER COLUMN "branchId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ThirdPartySettlement" ALTER COLUMN "branchId" SET NOT NULL;
