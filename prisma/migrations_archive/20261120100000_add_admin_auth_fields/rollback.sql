-- Rollback Migration: Add Admin Authentication Fields
-- Target: AdminUser

-- AlterTable
ALTER TABLE "AdminUser" DROP COLUMN IF EXISTS "passwordHash",
DROP COLUMN IF EXISTS "totpSecret",
DROP COLUMN IF EXISTS "totpEnabled",
DROP COLUMN IF EXISTS "failedLoginCount",
DROP COLUMN IF EXISTS "lockedUntil",
DROP COLUMN IF EXISTS "lastLoginAt";
