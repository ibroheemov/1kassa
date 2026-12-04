-- Who gave and who received the cash, when picked from the staff list (a User or Employee id).
ALTER TABLE "CashHandover" ADD COLUMN "handedOverById" TEXT,
ADD COLUMN "receivedById" TEXT;
