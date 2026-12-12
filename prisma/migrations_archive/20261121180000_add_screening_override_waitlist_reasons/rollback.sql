-- DropIndex
DROP INDEX IF EXISTS "ScreeningResult_isOverridden_idx";
DROP INDEX IF EXISTS "ScreeningResult_rank_idx";
DROP INDEX IF EXISTS "ScreeningResult_outcome_idx";

-- AlterTable
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "originalOutcome";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "overriddenAt";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "overrideReason";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "overriddenBy";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "isOverridden";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "reasonBn";
ALTER TABLE "ScreeningResult" DROP COLUMN IF EXISTS "reasonEn";
