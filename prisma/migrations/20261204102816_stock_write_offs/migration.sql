-- CreateEnum
CREATE TYPE "WriteOffStatus" AS ENUM ('NEW', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "WriteOffReason" AS ENUM ('DAMAGED', 'EXPIRED', 'LOST', 'INTERNAL_USE', 'OTHER');

-- CreateTable
CREATE TABLE "StockWriteOff" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "status" "WriteOffStatus" NOT NULL DEFAULT 'NEW',
    "reason" "WriteOffReason" NOT NULL DEFAULT 'DAMAGED',
    "comment" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "completedById" TEXT,
    "completedByName" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockWriteOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockWriteOffItem" (
    "id" TEXT NOT NULL,
    "writeOffId" TEXT NOT NULL,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "sku" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'dona',
    "qty" INTEGER NOT NULL,
    "costPrice" INTEGER NOT NULL DEFAULT 0,
    "salePrice" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StockWriteOffItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockWriteOff_storeId_createdAt_idx" ON "StockWriteOff"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "StockWriteOff_branchId_idx" ON "StockWriteOff"("branchId");

-- CreateIndex
CREATE INDEX "StockWriteOffItem_writeOffId_idx" ON "StockWriteOffItem"("writeOffId");

-- CreateIndex
CREATE INDEX "StockWriteOffItem_productId_idx" ON "StockWriteOffItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "StockWriteOffItem_writeOffId_productId_key" ON "StockWriteOffItem"("writeOffId", "productId");

-- AddForeignKey
ALTER TABLE "StockWriteOff" ADD CONSTRAINT "StockWriteOff_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockWriteOff" ADD CONSTRAINT "StockWriteOff_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockWriteOffItem" ADD CONSTRAINT "StockWriteOffItem_writeOffId_fkey" FOREIGN KEY ("writeOffId") REFERENCES "StockWriteOff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockWriteOffItem" ADD CONSTRAINT "StockWriteOffItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
