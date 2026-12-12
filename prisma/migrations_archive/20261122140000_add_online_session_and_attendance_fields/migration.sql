-- Migration: Add Online Session and Attendance tracking fields
-- Target: ClassSession, Attendance

ALTER TABLE "public"."ClassSession" ALTER COLUMN "eventId" DROP NOT NULL;
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "platform" TEXT DEFAULT 'ZOOM';
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "sessionCategory" TEXT DEFAULT 'SKILL_SESSION';
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "minimumDurationMinutes" INTEGER DEFAULT 0;
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "audienceFilter" JSONB;
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "t1DaySent" BOOLEAN DEFAULT false;
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "t1HourSent" BOOLEAN DEFAULT false;
ALTER TABLE "public"."ClassSession" ADD COLUMN IF NOT EXISTS "reconciledAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "ClassSession_status_idx" ON "public"."ClassSession"("status");

ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "joinCount" INTEGER DEFAULT 1;
ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "firstJoinedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "lastJoinedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "durationMinutes" INTEGER DEFAULT 0;
ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "source" TEXT DEFAULT 'MAGIC_LINK';
ALTER TABLE "public"."Attendance" ADD COLUMN IF NOT EXISTS "notes" TEXT;
CREATE INDEX IF NOT EXISTS "Attendance_status_idx" ON "public"."Attendance"("status");
