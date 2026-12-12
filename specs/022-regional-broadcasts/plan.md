# Implementation Plan: 022-regional-broadcasts

## 1. Architecture Overview

The **Regional Broadcasts** feature introduces an administrative communication pipeline that guarantees strict geographic audience confinement based on profile administrative tags (`divisionId`, `districtId`, `upazilaId`, `unionId`).

```mermaid
flowchart TD
    Admin[Admin / Regional Coordinator] -->|1. Select Geo Hierarchy & Compose| Console[Admin Broadcast Console /admin/broadcasts]
    Console -->|2. Query Audience Count| CountAPI[GET /admin/broadcasts/audience-count]
    CountAPI -->|3. Query Geographically Gated Profiles| DB[(PostgreSQL Profile Table)]
    Console -->|4. Live Preview & Cost Est.| PrevAPI[POST /admin/broadcasts/preview]
    Console -->|5. Execute Dry-Run or Live Send| SendAPI[POST /admin/broadcasts/send]
    SendAPI --> RateLimit{Redis Rate Limit Check}
    RateLimit -->|Exceeded| Error429[429 Cooldown Active]
    RateLimit -->|Pass| BcastService[BroadcastService]
    BcastService --> Audit[AuditService.logAction]
    BcastService --> SaveRecord[Prisma.RegionalBroadcast]
    BcastService --> Queue[BullMQ / NotificationService]
    Queue -->|Live SMS with Magic Token| Imams[Targeted Imams in Selected Geo Only]
    Imams -->|One-Tap Mobile RSVP| RSVPPage[GET/POST /bn/magic/rsvp?token=...]
    RSVPPage --> UpdateRSVP[Update BroadcastRecipient & Broadcast Counts]
```

---

## 2. Data Models & Schema Enhancements

In `prisma/schema.prisma`:

```prisma
enum BroadcastType {
  HALAQA_ALERT
  SHEIKH_VISIT
  GENERAL_ALERT
}

enum BroadcastStatus {
  DRAFT
  PROCESSING
  COMPLETED
  CANCELLED
}

model RegionalBroadcast {
  id             String          @id @default(uuid())
  title          String
  type           BroadcastType   @default(GENERAL_ALERT)
  message        String
  channel        String          @default("SMS")

  // Geographic Hierarchy Boundaries (Nullable = Nationwide/Whole Division etc.)
  divisionId     String?
  districtId     String?
  upazilaId      String?
  unionId        String?

  // Purpose-specific fields
  locationName   String?
  eventTime      String?
  startDate      DateTime?
  endDate        DateTime?

  includeRsvp    Boolean         @default(false)
  dryRun         Boolean         @default(false)
  status         BroadcastStatus @default(COMPLETED)

  recipientCount Int             @default(0)
  deliveredCount Int             @default(0)
  failedCount    Int             @default(0)
  rsvpYesCount   Int             @default(0)
  rsvpNoCount    Int             @default(0)

  createdById    String
  createdAt      DateTime        @default(now())
  updatedAt      DateTime        @updatedAt
  sentAt         DateTime?

  recipients     BroadcastRecipient[]

  @@index([divisionId])
  @@index([districtId])
  @@index([upazilaId])
  @@index([unionId])
  @@index([type])
  @@index([status])
  @@index([createdAt])
}

model BroadcastRecipient {
  id             String            @id @default(uuid())
  broadcastId    String
  broadcast      RegionalBroadcast @relation(fields: [broadcastId], references: [id], onDelete: Cascade)
  profileId      String
  mobile         String
  name           String?
  status         String            @default("QUEUED") // QUEUED, SENT, FAILED
  magicToken     String?           @unique
  rsvpStatus     String?           // ACCEPTED, DECLINED
  rsvpAt         DateTime?
  errorMessage   String?
  createdAt      DateTime          @default(now())

  @@unique([broadcastId, profileId])
  @@index([broadcastId, status])
  @@index([magicToken])
}
```

---

## 3. Backend API Contract (`apps/api/src/broadcast/`)

1. **`GET /admin/broadcasts/audience-count`**
   - Query params: `divisionId`, `districtId`, `upazilaId`, `unionId`, `category`
   - Response: `{ count: number, breakdown: { division: string, district?: string, upazila?: string, union?: string } }`

2. **`POST /admin/broadcasts/preview`**
   - Body: `{ type, message, locationName, eventTime, startDate, endDate, includeRsvp }`
   - Response: `{ previewText: string, characterCount: number, segmentCount: number, estimatedCostPerRecipient: number }`

3. **`POST /admin/broadcasts/send`**
   - Body: `{ title, type, message, divisionId, districtId, upazilaId, unionId, locationName, eventTime, startDate, endDate, includeRsvp, dryRun }`
   - Response: `{ success: true, broadcastId: string, recipientCount: number, dryRun: boolean, status: string }`

4. **`GET /admin/broadcasts`**
   - Query params: `page`, `limit`, `type`, `status`
   - Response: `{ data: RegionalBroadcast[], total: number, page: number, totalPages: number }`

5. **`GET /admin/broadcasts/:id`**
   - Returns full broadcast details, delivery stats, recipient log with RSVP breakdown.

6. **Public RSVP Endpoints (`/broadcasts/rsvp`):**
   - `GET /broadcasts/rsvp/:token` -> returns `{ title, type, locationName, eventTime, recipientName, rsvpStatus }`
   - `POST /broadcasts/rsvp/:token` -> body `{ response: 'ACCEPTED' | 'DECLINED' }` -> records answer atomically.

---

## 4. Geographic Exclusion & Isolation Logic

To strictly guarantee that **nobody outside the target boundary receives a message**:

```typescript
const where: Prisma.ProfileWhereInput = {
  status: "ACTIVE",
  deletedAt: null,
  mergedIntoId: null,
};

// Hierarchy narrowing: most specific boundary wins
if (dto.unionId) {
  where.unionId = dto.unionId;
} else if (dto.upazilaId) {
  where.upazilaId = dto.upazilaId;
} else if (dto.districtId) {
  where.districtId = dto.districtId;
} else if (dto.divisionId) {
  where.divisionId = dto.divisionId;
} else {
  throw new BadRequestException(
    "At least one geographic boundary must be selected.",
  );
}
```

This ensures zero leakage: if District A is selected, any profile with a different `districtId` (or null) is mathematically excluded from the SQL result set.

---

## 5. Frontend Console (`apps/web/app/admin/broadcasts/`)

- Built with Design Tokens (`tokens.css`) & UI Components (`Card`, `Button`, `Badge`, `Select`, `Input`, `Textarea`, `Modal`, `Table`).
- Live Audience Counter tile updating on change.
- Live Message Preview card showing exact SMS text.
- Dry-Run simulator modal showing sample masked recipients.
- Responsive design verified at 360px and 1440px viewports.
- All copy in `apps/web/messages/bn.json` under `Admin.broadcasts`.
