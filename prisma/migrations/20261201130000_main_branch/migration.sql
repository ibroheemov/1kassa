-- AlterTable
ALTER TABLE "Branch" ADD COLUMN "isMain" BOOLEAN NOT NULL DEFAULT false;

-- Every existing store gets its main branch
INSERT INTO "Branch" ("id", "storeId", "name", "isMain")
SELECT 'main_' || s."id", s."id", 'Asosiy filial', true
FROM "Store" s
WHERE NOT EXISTS (SELECT 1 FROM "Branch" b WHERE b."storeId" = s."id" AND b."isMain");

-- Employees without a branch belong to the main branch
UPDATE "Employee" e
SET "branchId" = (SELECT b."id" FROM "Branch" b WHERE b."storeId" = e."storeId" AND b."isMain" LIMIT 1)
WHERE e."branchId" IS NULL;
