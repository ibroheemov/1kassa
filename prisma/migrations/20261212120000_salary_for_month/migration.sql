-- Xodimlar: a salary payment records the month it is for, so pay for December handed over in January counts for December.
ALTER TABLE "SalaryPayment" ADD COLUMN "forMonth" TEXT;

CREATE INDEX "SalaryPayment_storeId_forMonth_idx" ON "SalaryPayment"("storeId", "forMonth");
