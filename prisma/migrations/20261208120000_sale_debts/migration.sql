-- Qarz daftari: a debt can now come from a sale made on debt at the till. Entries written by hand keep both empty.
ALTER TABLE "DebtEntry" ADD COLUMN "saleId" TEXT;
ALTER TABLE "DebtEntry" ADD COLUMN "customerId" TEXT;

CREATE UNIQUE INDEX "DebtEntry_saleId_key" ON "DebtEntry"("saleId");
CREATE INDEX "DebtEntry_customerId_idx" ON "DebtEntry"("customerId");

ALTER TABLE "DebtEntry" ADD CONSTRAINT "DebtEntry_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DebtEntry" ADD CONSTRAINT "DebtEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
