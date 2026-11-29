-- CreateEnum
CREATE TYPE "SaleDraftKind" AS ENUM ('DRAFT', 'POSTPONED');

-- CreateTable
CREATE TABLE "SaleDraft" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "storeId" TEXT NOT NULL,
    "kind" "SaleDraftKind" NOT NULL DEFAULT 'DRAFT',
    "items" JSONB NOT NULL,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "discountValue" INTEGER NOT NULL DEFAULT 0,
    "discountUnit" TEXT NOT NULL DEFAULT 'percent',
    "customerId" TEXT,
    "employeeId" TEXT,
    "note" TEXT,
    "expiresAt" TIMESTAMP(3),
    "postponedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaleDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SaleDraft_storeId_kind_updatedAt_idx" ON "SaleDraft"("storeId", "kind", "updatedAt");

-- AddForeignKey
ALTER TABLE "SaleDraft" ADD CONSTRAINT "SaleDraft_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
