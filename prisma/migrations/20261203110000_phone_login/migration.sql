-- Admins sign in by phone at /login; staff sign in at /<slug>/login with a login that is unique within their store.

-- Logins were unique across the whole database; now only within a store.
DROP INDEX "User_login_key";
CREATE UNIQUE INDEX "User_storeId_login_key" ON "User"("storeId", "login");
CREATE UNIQUE INDEX "Employee_storeId_login_key" ON "Employee"("storeId", "login");

-- The admin's sign-in phone, +998XXXXXXXXX, unique across all stores. Empty until the admin sets it in Sozlamalar.
ALTER TABLE "User" ADD COLUMN "phone" TEXT;
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
