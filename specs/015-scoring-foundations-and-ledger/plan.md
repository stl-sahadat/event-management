# Technical Plan: 015-scoring-foundations-and-ledger

## 1. Architecture & Module Structure

```text
apps/api/src/
├── points/
│   ├── dto/
│   │   ├── points.dto.ts              # DTOs for award, reverse, activity type CRUD, query & aggregation
│   │   └── activity-type.dto.ts
│   ├── activity-type.service.ts       # Service managing admin-configured activity types
│   ├── points.service.ts              # Immutable ledger engine, atomic transactions, monthly caps
│   ├── points.controller.ts           # Admin REST endpoints (guards: JwtAuthGuard, RolesGuard)
│   ├── points.module.ts               # PointsModule exported for OnlineSession & Activity integrations
│   └── tests/
│       ├── points-ledger.spec.ts      # Unit tests: award, reverse, idempotency, monthly cap
│       └── points-property.spec.ts    # Property-based tests: ledger conservation invariant across random actions
└── automation/
    └── online-session.service.ts      # Hook pointsService.awardOnlineClassAttendancePoints()
```

---

## 2. Database Schema Extensions (`prisma/schema.prisma`)

1. **`model ActivityTypeConfig`**:
   - `id`: UUID
   - `code`: String @unique (e.g., `KHUTBA`, `CLEANUP_CAMPAIGN`, `TREE_PLANTING`, `ONLINE_CLASS`, `HALAQA`)
   - `name`: String (English name)
   - `nameBn`: String (Bangla name)
   - `points`: Int @default(0)
   - `monthlyCap`: Int? (Maximum allowable points in a single Gregorian calendar month; null if uncapped)
   - `evidenceType`: String @default("PHOTO") (PHOTO, GPS_PHOTO, DOCUMENT, ATTENDANCE, NONE)
   - `active`: Boolean @default(true)
   - `description`: String?
   - Timestamps

2. **Extend `model PointLedger`**:
   - `id`: UUID
   - `profileId`: String (references `Profile.id`)
   - `submissionId`: String? (references `ActivitySubmission.id`)
   - `classSessionId`: String? (references `ClassSession.id`)
   - `activityCode`: String (e.g. `KHUTBA`, `ONLINE_CLASS`)
   - `activityTypeConfigId`: String? (optional relation to `ActivityTypeConfig`)
   - `points`: Int (positive for credits, negative for debits/reversals)
   - `balanceAfter`: Int (snapshot of profile balance immediately after entry)
   - `reason`: String (audit explanation)
   - `createdBy`: String? (admin ID, "SYSTEM", or "ATTENDANCE_HOOK")
   - `reversedBy`: String? (admin ID authorizing reversal)
   - `isReversal`: Boolean @default(false)
   - `reversalOfId`: String? (self-referencing relation to reversed `PointLedger`)
   - `monthKey`: String? (e.g. "2026-11" for index-backed monthly aggregations)
   - `termesterKey`: String? (e.g. "2026-T3" for 4-month aggregations: T1=Jan-Apr, T2=May-Aug, T3=Sep-Dec)
   - `yearKey`: Int? (e.g. 2026)
   - `createdAt`: DateTime @default(now())

---

## 3. Core Logic & Invariants

### 3.1 Award Points Flow

1. Check `ActivityTypeConfig`: Must exist and be `active: true`.
2. Evaluate Monthly Cap:
   - Query total points awarded to `profileId` for this `activityCode` in the current month `YYYY-MM`.
   - If `currentMonthTotal + awardPoints > monthlyCap`, cap the award to remaining allowance or throw `BadRequestException`.
3. Inside `prisma.$transaction`:
   - Fetch current profile `total_points` with lock / atomic check.
   - Insert new `PointLedger` entry with `balanceAfter = profile.total_points + points`.
   - Update `Profile`: `total_points: { increment: points }, last_activity_at: new Date()`.
   - Log to `AuditLog`.

### 3.2 Reversal Flow

1. Locate target `PointLedger` entry.
2. Assert `!entry.isReversal` (cannot reverse a reversal).
3. Assert no existing entry has `reversalOfId == entry.id` (cannot reverse twice).
4. Inside `prisma.$transaction`:
   - Insert compensating `PointLedger` with:
     - `points = -entry.points`
     - `isReversal = true`
     - `reversalOfId = entry.id`
     - `reversedBy = adminId`
     - `reason = "Reversal: " + reason`
     - `balanceAfter = profile.total_points - entry.points`
   - Update `Profile`: `total_points: { decrement: entry.points }`.
   - Log to `AuditLog`.

### 3.3 Online Session Hook

- In `OnlineSessionService.recordAttendanceAndGetRedirectUrl`, on first link click:
  - Call `pointsService.awardOnlineClassAttendance(profileId, session)`
  - Use idempotency check on `(profileId, classSessionId)` to prevent duplicate points.

---

## 4. Verification & Property-Based Testing

- **Property Test (`points-property.spec.ts`)**:
  - Run randomized sequences of 200 operations (Award, Reverse, Cap check) across 10 profiles.
  - Assert after every single step:
    $$p.\text{total\_points} == \sum_{\text{ledger}} \text{points}$$
  - Assert zero drift, zero negative points if constrained, and all reversals point to valid targets.
