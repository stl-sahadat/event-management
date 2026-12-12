-- Rollback Migration: Profile merge integrity, self-relation tracking, and restrict certificate/resource deletion
-- Target: Profile, Certificate, ResourceAccess

-- Revert Certificate onDelete to CASCADE
ALTER TABLE "Certificate" DROP CONSTRAINT IF EXISTS "Certificate_profileId_fkey";
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Revert ResourceAccess onDelete to CASCADE
ALTER TABLE "ResourceAccess" DROP CONSTRAINT IF EXISTS "ResourceAccess_profileId_fkey";
ALTER TABLE "ResourceAccess" ADD CONSTRAINT "ResourceAccess_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Drop self-relation foreign key, index, and columns from Profile
DROP INDEX IF EXISTS "Profile_mergedIntoId_idx";
ALTER TABLE "Profile" DROP CONSTRAINT IF EXISTS "Profile_mergedIntoId_fkey";
ALTER TABLE "Profile" DROP COLUMN IF EXISTS "mergedAt";
ALTER TABLE "Profile" DROP COLUMN IF EXISTS "mergedIntoId";
