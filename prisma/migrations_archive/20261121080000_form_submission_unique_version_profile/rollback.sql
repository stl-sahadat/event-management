-- Rollback Migration: Remove unique index on FormSubmission(formVersionId, profileId)
-- Target: FormSubmission, SupersededFormSubmission

DROP INDEX IF EXISTS "public"."FormSubmission_formVersionId_profileId_key";
DROP INDEX IF EXISTS "public"."SupersededFormSubmission_formVersionId_profileId_idx";

-- Restore any superseded submissions back into FormSubmission to restore pre-migration state
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'SupersededFormSubmission') THEN
    INSERT INTO "public"."FormSubmission" ("id", "formVersionId", "profileId", "data", "createdAt")
    SELECT "originalSubmissionId", "formVersionId", "profileId", "data", "createdAt"
    FROM "public"."SupersededFormSubmission"
    ON CONFLICT ("id") DO NOTHING;
  END IF;
END $$;
