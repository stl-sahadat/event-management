-- Reversible Down Migration
ALTER TABLE "FormSubmission" DROP COLUMN IF EXISTS "gpsLocation";
ALTER TABLE "SupersededFormSubmission" DROP COLUMN IF EXISTS "gpsLocation";
