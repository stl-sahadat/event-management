# Technical Architecture & Implementation Plan: 023-emergency-support

## 1. Architecture Overview

The Emergency Support module consists of four core tiers:

1. **Database Schema (Prisma 7 Postgres)**: Models `EmergencyCampaign`, `EmergencyRecipient`, `LocalReliefTeam`, and `EmergencyFollowUp`.
2. **Backend Engine (`apps/api/src/emergency/`)**:
   - `EmergencyService`: Geo-narrowing, priority-lane dispatching (bypassing quiet hours), atomic RSVP response handler with auto-enlistment into `LocalReliefTeam`, reminder dispatcher, CSV exporter, and follow-up broadcaster.
   - `AdminEmergencyController`: `@Roles('admin', 'super_admin', 'event_manager')` protected endpoints for launching campaigns, viewing dashboards, dispatching reminders, follow-up messages, and CSV exports.
   - `PublicEmergencyController`: High-performance public endpoints for magic response link resolution and one-tap submission (`GET /emergency/respond/:token`, `POST /emergency/respond/:token`).
3. **Frontend UI Components (`apps/web/app/admin/emergency/` & `apps/web/app/[locale]/magic/emergency/`)**:
   - `apps/web/app/admin/emergency/page.tsx`: Campaigns dashboard with disaster status, response rate metrics, and launch button.
   - `apps/web/app/admin/emergency/new/page.tsx`: Emergency mobilization launcher with priority-lane toggle, geo cascade selectors, live preview.
   - `apps/web/app/admin/emergency/[id]/page.tsx`: Live operational command centre: poll pie/bar charts, live map pins, relief team table, reminder trigger, follow-up composer, CSV download button.
   - `apps/web/app/[locale]/magic/emergency/page.tsx`: Mobile-first 360px one-tap emergency poll response screen with mosque address / location capture.
4. **Verification & Drill Suite (`apps/api/src/emergency/tests/emergency-drill.spec.ts`)**:
   - 200-recipient high-throughput drill simulation proving instant formation of Local Relief Teams, non-responder filtering, and zero quiet-hour blockage.

## 2. Database Schema Extensions

```prisma
enum EmergencyStatus {
  ACTIVE
  CLOSED
  ARCHIVED
}

enum EmergencyResponseStatus {
  PENDING
  YES_READY
  NO_UNABLE
}

model EmergencyCampaign {
  id                String            @id @default(uuid())
  title             String
  disasterType      String            @default("FLOOD")
  status            EmergencyStatus   @default(ACTIVE)
  divisionId        String?
  districtId        String?
  upazilaId         String?
  unionId           String?
  affectedAreaName  String?
  priorityLane      Boolean           @default(true)
  totalContacted    Int               @default(0)
  yesCount          Int               @default(0)
  noCount           Int               @default(0)
  pendingCount      Int               @default(0)
  createdById       String
  createdAt         DateTime          @default(now())
  updatedAt         DateTime          @updatedAt

  recipients        EmergencyRecipient[]
  reliefTeams       LocalReliefTeam[]
  followUps         EmergencyFollowUp[]

  @@index([status])
  @@index([districtId])
  @@index([upazilaId])
}

model EmergencyRecipient {
  id                String                  @id @default(uuid())
  campaignId        String
  campaign          EmergencyCampaign       @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  profileId         String
  name              String
  mobile            String
  magicToken        String                  @unique
  status            EmergencyResponseStatus @default(PENDING)
  respondedAt       DateTime?
  reminderCount     Int                     @default(0)
  lastReminderAt    DateTime?
  createdAt         DateTime                @default(now())
  updatedAt         DateTime                @updatedAt

  reliefTeam        LocalReliefTeam?

  @@index([campaignId, status])
}

model LocalReliefTeam {
  id                String             @id @default(uuid())
  campaignId        String
  campaign          EmergencyCampaign  @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  recipientId       String             @unique
  recipient         EmergencyRecipient @relation(fields: [recipientId], references: [id], onDelete: Cascade)
  profileId         String
  name              String
  mobile            String
  mosqueName        String?
  mosqueAddress     String?
  latitude          Float?
  longitude         Float?
  isAvailable       Boolean            @default(true)
  joinedAt          DateTime           @default(now())

  @@index([campaignId])
}

model EmergencyFollowUp {
  id                String             @id @default(uuid())
  campaignId        String
  campaign          EmergencyCampaign  @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  message           String
  recipientCount    Int
  sentAt            DateTime           @default(now())
  createdById       String

  @@index([campaignId])
}
```

## 3. Security & Quiet-Hours Bypass Rules

- **Quiet-Hours Bypass Protocol**: Regular broadcasts are blocked between 10:00 PM and 7:00 AM (Dhaka time). Emergency campaigns set `priorityLane: true`, which overrides the schedule restriction while logging an immutable security audit entry with `priority: "EMERGENCY_OVERRIDE"`.
- **BOLA / IDOR Defense**: The public response endpoint relies on a 128-bit unguessable crypto token (`crypto.randomBytes(16).toString('hex')`). Only the holder of that token can submit readiness.
- **Atomic Counters**: When a recipient submits or updates response, Prisma transaction ensures counters (`yesCount`, `noCount`, `pendingCount`) update atomically without race conditions.
