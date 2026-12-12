-- AlterTable
ALTER TABLE "FormSubmission" ADD COLUMN "gpsLocation" JSONB;

-- AlterTable
ALTER TABLE "SupersededFormSubmission" ADD COLUMN "gpsLocation" JSONB;
