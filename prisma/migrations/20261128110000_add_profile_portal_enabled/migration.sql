-- Reversible migration: adds portal_enabled, portal_enabled_at, portal_enabled_reason to Profile.
-- Rollback (DOWN):
--   ALTER TABLE "Profile"
--     DROP COLUMN IF EXISTS "portal_enabled_reason",
--     DROP COLUMN IF EXISTS "portal_enabled_at",
--     DROP COLUMN IF EXISTS "portal_enabled";

ALTER TABLE "Profile"
  ADD COLUMN IF NOT EXISTS "portal_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "portal_enabled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "portal_enabled_reason" TEXT;

-- Backfill existing profiles ONLY where there is completed participation (CheckIn CHECKED_IN),
-- a Certificate, legacy metadata.isTrainee = true, or is_verified_imam = true.
UPDATE "Profile" p
SET
  "portal_enabled" = true,
  "portal_enabled_at" = COALESCE(p."portal_enabled_at", NOW()),
  "portal_enabled_reason" = COALESCE(
    p."portal_enabled_reason",
    CASE
      WHEN EXISTS (SELECT 1 FROM "Certificate" c WHERE c."profileId" = p."id")
        OR EXISTS (SELECT 1 FROM "CheckIn" ci WHERE ci."profileId" = p."id" AND ci."status" = 'CHECKED_IN')
        OR (p."metadata"->>'isTrainee')::boolean IS TRUE
        THEN 'event_completion'
      ELSE 'admin'
    END
  )
WHERE p."deletedAt" IS NULL
  AND (
    p."is_verified_imam" = true
    OR EXISTS (SELECT 1 FROM "Certificate" c WHERE c."profileId" = p."id")
    OR EXISTS (SELECT 1 FROM "CheckIn" ci WHERE ci."profileId" = p."id" AND ci."status" = 'CHECKED_IN')
    OR (p."metadata"->>'isTrainee')::boolean IS TRUE
  );
