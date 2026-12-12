-- Migration: Add ClassSession and Attendance models
-- Target: ClassSession, Attendance
-- Reversible: Yes (see rollback.sql)

CREATE TABLE IF NOT EXISTS "public"."ClassSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "eventId" TEXT NOT NULL,
  "trainerId" TEXT,
  "title" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'ONLINE',
  "venue" TEXT,
  "meetingUrl" TEXT,
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UPCOMING',
  "duration" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClassSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClassSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "public"."Trainer"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClassSession_eventId_idx" ON "public"."ClassSession"("eventId");
CREATE INDEX IF NOT EXISTS "ClassSession_trainerId_idx" ON "public"."ClassSession"("trainerId");
CREATE INDEX IF NOT EXISTS "ClassSession_startTime_idx" ON "public"."ClassSession"("startTime");

CREATE TABLE IF NOT EXISTS "public"."Attendance" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "classSessionId" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PRESENT',
  "attendedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Attendance_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "public"."ClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Attendance_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "public"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Attendance_profileId_classSessionId_key" ON "public"."Attendance"("profileId", "classSessionId");
CREATE INDEX IF NOT EXISTS "Attendance_classSessionId_idx" ON "public"."Attendance"("classSessionId");
CREATE INDEX IF NOT EXISTS "Attendance_profileId_idx" ON "public"."Attendance"("profileId");
