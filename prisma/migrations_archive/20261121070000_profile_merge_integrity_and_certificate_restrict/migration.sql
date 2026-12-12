-- Migration: Profile merge integrity, self-relation tracking, and restrict certificate/resource deletion
-- Target: Profile, Certificate, ResourceAccess
-- Reversible: Yes (see rollback.sql)
-- Data impact: Validated 0 orphaned certificates and existing foreign keys are compatible.

-- Alter Profile table: add merge tracking self-relation fields
ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "mergedIntoId" TEXT;
ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "mergedAt" TIMESTAMP(3);

-- Add self-relation foreign key and index
ALTER TABLE "Profile" DROP CONSTRAINT IF EXISTS "Profile_mergedIntoId_fkey";
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_mergedIntoId_fkey" FOREIGN KEY ("mergedIntoId") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "Profile_mergedIntoId_idx" ON "Profile"("mergedIntoId");

-- Alter Certificate table: change onDelete from CASCADE to RESTRICT to protect earned certificates
ALTER TABLE "Certificate" DROP CONSTRAINT IF EXISTS "Certificate_profileId_fkey";
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Alter ResourceAccess table: change onDelete from CASCADE to RESTRICT to protect access audit logs
ALTER TABLE "ResourceAccess" DROP CONSTRAINT IF EXISTS "ResourceAccess_profileId_fkey";
ALTER TABLE "ResourceAccess" ADD CONSTRAINT "ResourceAccess_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
