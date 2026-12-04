-- A branch can have several cash drawers, each with its own cash, shifts and cash removals.

-- CreateTable
CREATE TABLE "Drawer" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Drawer_pkey" PRIMARY KEY ("id")
);

-- Every existing branch gets its main drawer; all its cash so far belongs to it.
INSERT INTO "Drawer" ("id", "storeId", "branchId", "name", "isMain")
SELECT gen_random_uuid()::text, b."storeId", b."id", 'Asosiy kassa', true FROM "Branch" b;

-- AlterTable: new columns start empty, are filled from the branch's main drawer, then the required ones are enforced
ALTER TABLE "Shift" ADD COLUMN "drawerId" TEXT;
ALTER TABLE "CashHandover" ADD COLUMN "drawerId" TEXT;
ALTER TABLE "LedgerEntry" ADD COLUMN "drawerId" TEXT;
ALTER TABLE "Sale" ADD COLUMN "drawerId" TEXT;

UPDATE "Shift" s SET "drawerId" = d."id" FROM "Drawer" d WHERE d."branchId" = s."branchId" AND d."isMain";
UPDATE "CashHandover" h SET "drawerId" = d."id" FROM "Drawer" d WHERE d."branchId" = h."branchId" AND d."isMain";
-- LedgerEntry.drawerId and Sale.drawerId stay null for old rows: null counts toward the branch's main drawer.

ALTER TABLE "Shift" ALTER COLUMN "drawerId" SET NOT NULL;
ALTER TABLE "CashHandover" ALTER COLUMN "drawerId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Drawer_storeId_idx" ON "Drawer"("storeId");
CREATE UNIQUE INDEX "Drawer_branchId_name_key" ON "Drawer"("branchId", "name");
CREATE INDEX "Shift_drawerId_status_idx" ON "Shift"("drawerId", "status");
CREATE INDEX "CashHandover_drawerId_idx" ON "CashHandover"("drawerId");
CREATE INDEX "LedgerEntry_drawerId_idx" ON "LedgerEntry"("drawerId");
CREATE INDEX "Sale_drawerId_idx" ON "Sale"("drawerId");

-- AddForeignKey
ALTER TABLE "Drawer" ADD CONSTRAINT "Drawer_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Drawer" ADD CONSTRAINT "Drawer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_drawerId_fkey" FOREIGN KEY ("drawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_drawerId_fkey" FOREIGN KEY ("drawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_drawerId_fkey" FOREIGN KEY ("drawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_drawerId_fkey" FOREIGN KEY ("drawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
