-- Migration: Add CMS models and fields for Notice, ContactMessage, and Gallery Album
-- Target: Notice, ContactMessage, Album, Photo
-- Reversible: Yes (see rollback.sql)

-- 1. Update Notice table
ALTER TABLE "public"."Notice" ADD COLUMN IF NOT EXISTS "isPublished" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "public"."Notice" ADD COLUMN IF NOT EXISTS "eventId" TEXT;
ALTER TABLE "public"."Notice" ADD COLUMN IF NOT EXISTS "link" TEXT;

CREATE INDEX IF NOT EXISTS "Notice_isPublished_idx" ON "public"."Notice"("isPublished");
CREATE INDEX IF NOT EXISTS "Notice_eventId_idx" ON "public"."Notice"("eventId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Notice_eventId_fkey'
  ) THEN
    ALTER TABLE "public"."Notice"
    ADD CONSTRAINT "Notice_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 2. Update Album table (make eventId nullable)
ALTER TABLE "public"."Album" ALTER COLUMN "eventId" DROP NOT NULL;
ALTER TABLE "public"."Album" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 3. Update Photo table (add title if needed)
ALTER TABLE "public"."Photo" ADD COLUMN IF NOT EXISTS "title" TEXT;

-- 4. Create ContactMessage table
CREATE TABLE IF NOT EXISTS "public"."ContactMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "mobile" TEXT,
  "subject" TEXT,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UNREAD',
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ContactMessage_status_idx" ON "public"."ContactMessage"("status");
CREATE INDEX IF NOT EXISTS "ContactMessage_createdAt_idx" ON "public"."ContactMessage"("createdAt");
