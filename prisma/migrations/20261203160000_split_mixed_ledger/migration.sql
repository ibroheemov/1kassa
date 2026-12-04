-- A sale paid partly in cash and partly by card used to be one MIXED book row. Cash and card balances only add up
-- CASH and CARD rows, so those sales never reached the drawer. Each sale now has one row per method.

-- DropIndex: a sale can have several rows now
DROP INDEX "LedgerEntry_saleId_key";

-- CreateIndex
CREATE INDEX "LedgerEntry_saleId_idx" ON "LedgerEntry"("saleId");

-- Sales: add the card and custom-method rows first (they read the old MIXED amount), then turn the original row
-- into the cash row, or drop it when no cash was paid.
INSERT INTO "LedgerEntry" ("id", "storeId", "branchId", "saleId", "direction", "amount", "method", "category", "note", "createdAt")
SELECT gen_random_uuid()::text, l."storeId", l."branchId", l."saleId", l."direction", s."cardAmount", 'CARD', l."category", l."note", l."createdAt"
FROM "LedgerEntry" l JOIN "Sale" s ON s."id" = l."saleId"
WHERE l."method" = 'MIXED' AND l."direction" = 'IN' AND s."cardAmount" > 0;

INSERT INTO "LedgerEntry" ("id", "storeId", "branchId", "saleId", "direction", "amount", "method", "category", "note", "createdAt")
SELECT gen_random_uuid()::text, l."storeId", l."branchId", l."saleId", l."direction",
       l."amount" - s."cashAmount" - s."cardAmount", 'CUSTOM', l."category", l."note", l."createdAt"
FROM "LedgerEntry" l JOIN "Sale" s ON s."id" = l."saleId"
WHERE l."method" = 'MIXED' AND l."direction" = 'IN' AND l."amount" - s."cashAmount" - s."cardAmount" > 0;

UPDATE "LedgerEntry" l SET "method" = 'CASH', "amount" = s."cashAmount"
FROM "Sale" s
WHERE s."id" = l."saleId" AND l."method" = 'MIXED' AND l."direction" = 'IN' AND s."cashAmount" > 0;

DELETE FROM "LedgerEntry" l USING "Sale" s
WHERE s."id" = l."saleId" AND l."method" = 'MIXED' AND l."direction" = 'IN' AND s."cashAmount" <= 0;

-- Cancellations: the refund row has no sale link, only the sale id at the end of its note.
INSERT INTO "LedgerEntry" ("id", "storeId", "branchId", "saleId", "direction", "amount", "method", "category", "note", "createdAt")
SELECT gen_random_uuid()::text, l."storeId", l."branchId", NULL, l."direction", s."cardAmount", 'CARD', l."category", l."note", l."createdAt"
FROM "LedgerEntry" l JOIN "Sale" s ON s."id" = substring(l."note" from ': ([^ :]+)$')
WHERE l."method" = 'MIXED' AND l."direction" = 'OUT' AND s."cardAmount" > 0;

UPDATE "LedgerEntry" l SET "method" = 'CASH', "amount" = s."cashAmount"
FROM "Sale" s
WHERE s."id" = substring(l."note" from ': ([^ :]+)$') AND l."method" = 'MIXED' AND l."direction" = 'OUT' AND s."cashAmount" > 0;

DELETE FROM "LedgerEntry" l USING "Sale" s
WHERE s."id" = substring(l."note" from ': ([^ :]+)$') AND l."method" = 'MIXED' AND l."direction" = 'OUT' AND s."cashAmount" <= 0;
