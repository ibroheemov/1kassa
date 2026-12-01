-- AlterTable
ALTER TABLE "Branch" ADD COLUMN "lat" DOUBLE PRECISION,
ADD COLUMN "lng" DOUBLE PRECISION,
ADD COLUMN "radius" INTEGER NOT NULL DEFAULT 100;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "deductLateEarly" BOOLEAN NOT NULL DEFAULT false;

-- The main branch takes over the location its employees already had (first one found per store)
UPDATE "Branch" b
SET "lat" = src."allowedLat", "lng" = src."allowedLng", "radius" = COALESCE(src."allowedRadius", 100)
FROM (
  SELECT DISTINCT ON ("storeId") "storeId", "allowedLat", "allowedLng", "allowedRadius"
  FROM "Employee"
  WHERE "allowedLat" IS NOT NULL AND "allowedLng" IS NOT NULL
  ORDER BY "storeId", "createdAt"
) src
WHERE b."storeId" = src."storeId" AND b."isMain" AND b."lat" IS NULL;

-- Employees that already have a schedule keep getting late/early deductions, as before
UPDATE "Employee" SET "deductLateEarly" = true WHERE "workStartTime" IS NOT NULL AND "workEndTime" IS NOT NULL;
