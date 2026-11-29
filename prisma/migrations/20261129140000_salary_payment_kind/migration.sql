-- CreateEnum
CREATE TYPE "SalaryPaymentKind" AS ENUM ('SALARY', 'BONUS');

-- AlterTable
ALTER TABLE "SalaryPayment" ADD COLUMN "kind" "SalaryPaymentKind" NOT NULL DEFAULT 'SALARY';
