-- DropForeignKey
ALTER TABLE "Profile" DROP CONSTRAINT IF EXISTS "Profile_unionId_fkey";
ALTER TABLE "Profile" DROP CONSTRAINT IF EXISTS "Profile_upazilaId_fkey";
ALTER TABLE "Profile" DROP CONSTRAINT IF EXISTS "Profile_divisionId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "GeoUnit_type_idx";
DROP INDEX IF EXISTS "Profile_unionId_idx";
DROP INDEX IF EXISTS "Profile_upazilaId_idx";
DROP INDEX IF EXISTS "Profile_divisionId_idx";

-- AlterTable
ALTER TABLE "Profile" DROP COLUMN IF EXISTS "unionId";
ALTER TABLE "Profile" DROP COLUMN IF EXISTS "upazilaId";
ALTER TABLE "Profile" DROP COLUMN IF EXISTS "divisionId";
