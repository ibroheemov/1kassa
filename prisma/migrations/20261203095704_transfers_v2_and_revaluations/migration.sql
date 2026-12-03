-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('NEW', 'PENDING', 'VERIFYING', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "RevaluationType" AS ENUM ('EXCHANGE_RATE', 'SALE_PRICE', 'COST_PRICE', 'RETRO_COST_PRICE');

-- CreateEnum
CREATE TYPE "RevaluationStatus" AS ENUM ('NEW', 'COMPLETED', 'CANCELED');

-- AlterTable
ALTER TABLE "StockTransfer" ADD COLUMN     "fromFile" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "receivedById" TEXT,
ADD COLUMN     "receivedByName" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "status" "TransferStatus" NOT NULL DEFAULT 'COMPLETED',
ADD COLUMN     "totalAmount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StockTransferItem" ADD COLUMN     "costPrice" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "receivedQty" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "salePrice" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'dona';

-- CreateTable
CREATE TABLE "ProductRevaluation" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "branchId" TEXT,
    "type" "RevaluationType" NOT NULL,
    "status" "RevaluationStatus" NOT NULL DEFAULT 'NEW',
    "fromFile" BOOLEAN NOT NULL DEFAULT false,
    "newUsdRate" DOUBLE PRECISION,
    "comment" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "completedById" TEXT,
    "completedByName" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductRevaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductRevaluationItem" (
    "id" TEXT NOT NULL,
    "revaluationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'dona',
    "stockQty" INTEGER NOT NULL DEFAULT 0,
    "oldUsdRate" DOUBLE PRECISION,
    "newUsdRate" DOUBLE PRECISION,
    "oldCostPrice" INTEGER NOT NULL DEFAULT 0,
    "newCostPrice" INTEGER,
    "oldSalePrice" INTEGER NOT NULL DEFAULT 0,
    "newSalePrice" INTEGER,
    "selected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ProductRevaluationItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductRevaluation_storeId_createdAt_idx" ON "ProductRevaluation"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "ProductRevaluation_storeId_status_idx" ON "ProductRevaluation"("storeId", "status");

-- CreateIndex
CREATE INDEX "ProductRevaluationItem_revaluationId_idx" ON "ProductRevaluationItem"("revaluationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductRevaluationItem_revaluationId_productId_key" ON "ProductRevaluationItem"("revaluationId", "productId");

-- AddForeignKey
ALTER TABLE "ProductRevaluation" ADD CONSTRAINT "ProductRevaluation_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductRevaluation" ADD CONSTRAINT "ProductRevaluation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductRevaluationItem" ADD CONSTRAINT "ProductRevaluationItem_revaluationId_fkey" FOREIGN KEY ("revaluationId") REFERENCES "ProductRevaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductRevaluationItem" ADD CONSTRAINT "ProductRevaluationItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
