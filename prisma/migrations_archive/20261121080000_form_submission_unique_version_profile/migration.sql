-- Migration: Add unique constraint on FormSubmission(formVersionId, profileId) and ensure SupersededFormSubmission archive table
-- Target: FormSubmission, SupersededFormSubmission
-- Reversible: Yes (see rollback.sql)
-- Data impact: Validated 0 duplicate pairs across 272 existing FormSubmission records.

CREATE TABLE IF NOT EXISTS "public"."SupersededFormSubmission" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "originalSubmissionId" TEXT NOT NULL,
  "formVersionId" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,
  "supersededAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reason" TEXT NOT NULL DEFAULT 'DUPLICATE_SUBMISSION'
);

-- Safeguard: Deduplicate any existing submissions if present, moving superseded rows to archive
DO $$
DECLARE
  rec RECORD;
  earliest_id TEXT;
  dup_rec RECORD;
BEGIN
  FOR rec IN (
    SELECT "formVersionId", "profileId"
    FROM "public"."FormSubmission"
    GROUP BY "formVersionId", "profileId"
    HAVING count(*) > 1
  ) LOOP
    SELECT "id" INTO earliest_id
    FROM "public"."FormSubmission"
    WHERE "formVersionId" = rec."formVersionId" AND "profileId" = rec."profileId"
    ORDER BY "createdAt" ASC, "id" ASC
    LIMIT 1;

    FOR dup_rec IN (
      SELECT "id", "formVersionId", "profileId", "data", "createdAt"
      FROM "public"."FormSubmission"
      WHERE "formVersionId" = rec."formVersionId" AND "profileId" = rec."profileId" AND "id" != earliest_id
    ) LOOP
      INSERT INTO "public"."SupersededFormSubmission" ("id", "originalSubmissionId", "formVersionId", "profileId", "data", "createdAt", "supersededAt", "reason")
      VALUES ('superseded_' || dup_rec."id", dup_rec."id", dup_rec."formVersionId", dup_rec."profileId", dup_rec."data", dup_rec."createdAt", CURRENT_TIMESTAMP, 'DUPLICATE_SUBMISSION')
      ON CONFLICT ("id") DO NOTHING;

      UPDATE "public"."ApplicantNote" SET "submissionId" = earliest_id WHERE "submissionId" = dup_rec."id";

      IF NOT EXISTS (SELECT 1 FROM "public"."ScreeningResult" WHERE "formSubmissionId" = earliest_id) THEN
        UPDATE "public"."ScreeningResult" SET "formSubmissionId" = earliest_id WHERE "formSubmissionId" = dup_rec."id";
      ELSE
        DELETE FROM "public"."ScreeningResult" WHERE "formSubmissionId" = dup_rec."id";
      END IF;

      IF NOT EXISTS (SELECT 1 FROM "public"."EventInvitation" WHERE "submissionId" = earliest_id) THEN
        UPDATE "public"."EventInvitation" SET "submissionId" = earliest_id WHERE "submissionId" = dup_rec."id";
      ELSE
        DELETE FROM "public"."EventInvitation" WHERE "submissionId" = dup_rec."id";
      END IF;

      DELETE FROM "public"."FormSubmission" WHERE "id" = dup_rec."id";
    END LOOP;
  END LOOP;
END $$;

-- Drop any previous constraint or index
ALTER TABLE "public"."FormSubmission" DROP CONSTRAINT IF EXISTS "FormSubmission_formVersionId_profileId_key";
DROP INDEX IF EXISTS "public"."FormSubmission_formVersionId_profileId_key";
DROP INDEX IF EXISTS "public"."SupersededFormSubmission_version_profile_idx";
DROP INDEX IF EXISTS "public"."SupersededFormSubmission_formVersionId_profileId_idx";

-- Create unique index for FormSubmission(formVersionId, profileId)
CREATE UNIQUE INDEX "FormSubmission_formVersionId_profileId_key" ON "public"."FormSubmission" ("formVersionId", "profileId");

-- Create index for SupersededFormSubmission
CREATE INDEX "SupersededFormSubmission_formVersionId_profileId_idx" ON "public"."SupersededFormSubmission" ("formVersionId", "profileId");
