-- Quantities may have up to 3 decimals (2.5 kg). Whole numbers stay exactly as they are.
-- The checks keep the range the whole-number columns had, so a barcode typed as a quantity is still refused.

ALTER TABLE "Product"
  ALTER COLUMN "stock" SET DATA TYPE DOUBLE PRECISION,
  ALTER COLUMN "lowStockAt" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "Product_stock_range" CHECK (abs("stock") <= 2147483647),
  ADD CONSTRAINT "Product_lowStockAt_range" CHECK (abs("lowStockAt") <= 2147483647);

ALTER TABLE "SaleIssue"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "SaleIssue_qty_range" CHECK (abs("qty") <= 2147483647);

ALTER TABLE "SaleItem"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "SaleItem_qty_range" CHECK (abs("qty") <= 2147483647);

ALTER TABLE "GoodsReceipt"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "GoodsReceipt_qty_range" CHECK (abs("qty") <= 2147483647);

ALTER TABLE "LayawayOrder"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "LayawayOrder_qty_range" CHECK (abs("qty") <= 2147483647);

ALTER TABLE "BranchStock"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "BranchStock_qty_range" CHECK (abs("qty") <= 2147483647);

ALTER TABLE "StockTransferItem"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ALTER COLUMN "receivedQty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "StockTransferItem_qty_range" CHECK (abs("qty") <= 2147483647),
  ADD CONSTRAINT "StockTransferItem_receivedQty_range" CHECK (abs("receivedQty") <= 2147483647);

ALTER TABLE "SaleDraft"
  ALTER COLUMN "itemCount" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "SaleDraft_itemCount_range" CHECK (abs("itemCount") <= 2147483647);

ALTER TABLE "InventoryAuditItem"
  ALTER COLUMN "expectedQty" SET DATA TYPE DOUBLE PRECISION,
  ALTER COLUMN "countedQty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "InventoryAuditItem_expectedQty_range" CHECK (abs("expectedQty") <= 2147483647),
  ADD CONSTRAINT "InventoryAuditItem_countedQty_range" CHECK (abs("countedQty") <= 2147483647);

ALTER TABLE "SupplierOrderItem"
  ALTER COLUMN "orderedQty" SET DATA TYPE DOUBLE PRECISION,
  ALTER COLUMN "receivedQty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "SupplierOrderItem_orderedQty_range" CHECK (abs("orderedQty") <= 2147483647),
  ADD CONSTRAINT "SupplierOrderItem_receivedQty_range" CHECK (abs("receivedQty") <= 2147483647);

ALTER TABLE "ProductRevaluationItem"
  ALTER COLUMN "stockQty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "ProductRevaluationItem_stockQty_range" CHECK (abs("stockQty") <= 2147483647);

ALTER TABLE "StockWriteOffItem"
  ALTER COLUMN "qty" SET DATA TYPE DOUBLE PRECISION,
  ADD CONSTRAINT "StockWriteOffItem_qty_range" CHECK (abs("qty") <= 2147483647);

-- The unit each line was sold in: the product's own one for sales made before this. Every row is written, in the order
-- the rows lie in: rewriting only some would shuffle the lines of many old receipts, which are read in no set order.
ALTER TABLE "SaleItem" ADD COLUMN "unit" TEXT NOT NULL DEFAULT 'dona';
UPDATE "SaleItem" i SET "unit" = COALESCE((SELECT p."unit" FROM "Product" p WHERE p."id" = i."productId"), 'dona');
