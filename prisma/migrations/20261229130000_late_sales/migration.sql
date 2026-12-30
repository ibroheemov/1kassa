-- CreateEnum
CREATE TYPE "SaleIssueKind" AS ENUM ('OVERSOLD', 'STOCK_COUNTED', 'SHIFT', 'DRAWER_CLOSED');

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "syncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SaleIssue" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "kind" "SaleIssueKind" NOT NULL,
    "productId" TEXT,
    "qty" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedByName" TEXT,

    CONSTRAINT "SaleIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SaleIssue_storeId_resolvedAt_idx" ON "SaleIssue"("storeId", "resolvedAt");

-- CreateIndex
CREATE INDEX "SaleIssue_branchId_resolvedAt_idx" ON "SaleIssue"("branchId", "resolvedAt");

-- CreateIndex
CREATE INDEX "SaleIssue_saleId_idx" ON "SaleIssue"("saleId");

-- AddForeignKey
ALTER TABLE "SaleIssue" ADD CONSTRAINT "SaleIssue_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleIssue" ADD CONSTRAINT "SaleIssue_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleIssue" ADD CONSTRAINT "SaleIssue_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleIssue" ADD CONSTRAINT "SaleIssue_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

