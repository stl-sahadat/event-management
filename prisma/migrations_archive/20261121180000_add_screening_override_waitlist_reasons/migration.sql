-- AlterTable
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "reasonEn" TEXT;
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "reasonBn" TEXT;
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "isOverridden" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "overriddenBy" TEXT;
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "overrideReason" TEXT;
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "overriddenAt" TIMESTAMP(3);
ALTER TABLE "ScreeningResult" ADD COLUMN IF NOT EXISTS "originalOutcome" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ScreeningResult_outcome_idx" ON "ScreeningResult"("outcome");
CREATE INDEX IF NOT EXISTS "ScreeningResult_rank_idx" ON "ScreeningResult"("rank");
CREATE INDEX IF NOT EXISTS "ScreeningResult_isOverridden_idx" ON "ScreeningResult"("isOverridden");
