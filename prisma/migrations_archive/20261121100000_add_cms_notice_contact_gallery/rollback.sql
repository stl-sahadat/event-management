-- Rollback Migration: Revert Notice, ContactMessage, and Gallery Album additions

DROP TABLE IF EXISTS "public"."ContactMessage";

ALTER TABLE "public"."Notice" DROP CONSTRAINT IF EXISTS "Notice_eventId_fkey";
DROP INDEX IF EXISTS "public"."Notice_isPublished_idx";
DROP INDEX IF EXISTS "public"."Notice_eventId_idx";

ALTER TABLE "public"."Notice" DROP COLUMN IF EXISTS "isPublished";
ALTER TABLE "public"."Notice" DROP COLUMN IF EXISTS "eventId";
ALTER TABLE "public"."Notice" DROP COLUMN IF EXISTS "link";

ALTER TABLE "public"."Photo" DROP COLUMN IF EXISTS "title";
ALTER TABLE "public"."Album" DROP COLUMN IF EXISTS "updatedAt";
