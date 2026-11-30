-- AlterTable
ALTER TABLE "Store" ADD COLUMN "features" JSONB;

-- Existing stores keep what they already use; stores created later start with every optional feature off.
UPDATE "Store" s SET "features" = jsonb_build_object(
  'wholesale', false,
  'delivery', EXISTS (SELECT 1 FROM "OnlineOrder" o WHERE o."storeId" = s.id AND o."source" = 'POS'),
  'customerGroups',
    EXISTS (SELECT 1 FROM "CustomerGroup" g WHERE g."storeId" = s.id)
    OR EXISTS (SELECT 1 FROM "CustomerTag" t WHERE t."storeId" = s.id),
  'loyalty', EXISTS (SELECT 1 FROM "LoyaltyProgram" l WHERE l."storeId" = s.id AND l."enabled")
);
