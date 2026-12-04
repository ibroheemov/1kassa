-- CreateTable
CREATE TABLE "CashTransfer" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "fromDrawerId" TEXT NOT NULL,
    "toDrawerId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "note" TEXT,
    "status" "HandoverStatus" NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "decidedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "CashTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CashTransfer_storeId_createdAt_idx" ON "CashTransfer"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "CashTransfer_branchId_idx" ON "CashTransfer"("branchId");

-- CreateIndex
CREATE INDEX "CashTransfer_fromDrawerId_status_idx" ON "CashTransfer"("fromDrawerId", "status");

-- CreateIndex
CREATE INDEX "CashTransfer_toDrawerId_status_idx" ON "CashTransfer"("toDrawerId", "status");

-- AddForeignKey
ALTER TABLE "CashTransfer" ADD CONSTRAINT "CashTransfer_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashTransfer" ADD CONSTRAINT "CashTransfer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashTransfer" ADD CONSTRAINT "CashTransfer_fromDrawerId_fkey" FOREIGN KEY ("fromDrawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashTransfer" ADD CONSTRAINT "CashTransfer_toDrawerId_fkey" FOREIGN KEY ("toDrawerId") REFERENCES "Drawer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

