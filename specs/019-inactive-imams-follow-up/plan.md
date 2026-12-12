# Architecture Plan: 019-inactive-imams-follow-up

## 1. System Architecture

The Retention & Inactive Imams Follow-Up architecture integrates five core services:

1. **Inactivity Detection & Response Classifier (`RetentionService`):**
   - Evaluates inactivity based on a configurable criteria setting (`LINK_CLICK`, `PORTAL_VISIT`, `SUBMISSION`, or `ANY`).
   - Executes daily sweep (J-8) detecting imams with $\ge 60$ consecutive inactive days.
2. **Auto-Clearance Hook Pipeline:**
   - Intercepts incoming responses from:
     - Magic Link access (`MagicLinkService`)
     - Portal authentication / session touch (`DeviceSessionService`)
     - Activity submissions (`ActivitySubmissionService`)
   - Immediately resets `last_activity_at = now()` and sets `red_flag = false`.
3. **Permanent Outreach Registry (`CallLog`):**
   - Call officers record structured outcomes (`REACHED_WILL_RESUME`, `WRONG_NUMBER`, `RELOCATED`, `UNWELL`, `NOT_INTERESTED`, `ESCALATE`), detailed notes, next action, and scheduled callback date.
   - Historical logs are append-only and immutable.
4. **J-7 Monthly Campaign Dispatcher:**
   - Runs on the 25th of each month (10:00 Asia/Dhaka) with submission window through the 30th.
   - Generates personalized Magic Links directing imams to upload monthly field reports.
5. **Time-Travel Simulation Harness:**
   - Verifies chronologically that flags trigger at day 60 and clear autonomously upon user response.

```mermaid
flowchart TD
    subgraph Periodic Sweeps
        J8[J-8 Daily Inactivity Sweep]
        J7[J-7 Monthly 25th Reminder]
    end

    subgraph Response Detection
        CLICK[Magic Link Click]
        VISIT[Portal Login / Visit]
        SUBMIT[Activity Photo Upload]
    end

    subgraph Retention Engine
        CRIT{Evaluate Inactivity vs Criteria}
        FLAG[Set red_flag = true]
        CLEAR[Set red_flag = false]
        CALL_LOG[Append Permanent CallLog]
    end

    subgraph Staff Panel
        UI[Admin /admin/retention]
    end

    J8 --> CRIT
    CRIT -->|>= 60 Days Inactive| FLAG
    FLAG --> UI
    UI -->|Record Outreach Call| CALL_LOG

    CLICK --> CLEAR
    VISIT --> CLEAR
    SUBMIT --> CLEAR
    CLEAR -->|Preserves Call History| CALL_LOG
```

---

## 2. Database Schema Extensions (`prisma/schema.prisma`)

```prisma
model CallLog {
  id             String    @id @default(uuid())
  profileId      String
  profile        Profile   @relation(fields: [profileId], references: [id], onDelete: Cascade)
  callerAdminId  String
  callerAdmin    AdminUser @relation(fields: [callerAdminId], references: [id])
  outcome        String    // REACHED_WILL_RESUME, WRONG_NUMBER, RELOCATED, UNWELL, NOT_INTERESTED, ESCALATE
  resultCode     String?   // Normalized code
  notes          String
  nextAction     String?   // Next planned step
  callbackDate   DateTime? // Scheduled callback date
  followUpDate   DateTime?
  clearedRedFlag Boolean   @default(false)
  createdAt      DateTime  @default(now())

  @@index([profileId])
  @@index([callerAdminId])
  @@index([createdAt])
}

model RetentionSetting {
  id               String   @id @default(uuid())
  inactivityDays   Int      @default(60)
  responseCriteria String   @default("ANY") // "LINK_CLICK", "PORTAL_VISIT", "SUBMISSION", "ANY"
  updatedBy        String?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
}
```

---

## 3. Endpoints & API Contract

### Admin Retention Endpoints (Guarded by `JwtAuthGuard`, `RolesGuard('admin', 'super_admin')`)

- `GET /admin/retention/red-flags`: Get paginated list of currently red-flagged imams (with inactivity duration and last call info).
- `POST /admin/retention/:profileId/call-logs`: Record outreach phone call with result code, note, next action, callback date, and optional flag clear.
- `GET /admin/retention/:profileId/call-logs`: Fetch complete permanent call history for an imam.
- `POST /admin/retention/sweep`: Trigger manual / scheduled inactivity sweep.
- `GET /admin/retention/settings`: Get current inactivity threshold and response criteria.
- `PUT /admin/retention/settings`: Update response criteria (`LINK_CLICK`, `PORTAL_VISIT`, `SUBMISSION`, `ANY`) or threshold days.

---

## 4. Verification Plan

1. **Unit & Logic Tests (`src/retention/tests/retention-logic.spec.ts`):**
   - Correct evaluation of inactivity days across different response criteria.
   - Flagging logic: $\ge 60$ days triggers flag, $< 60$ days does not.
   - Call log creation with all 6 result codes, next action, and callback date.
   - Permanent preservation of call history across flag state transitions.
2. **Auto-Clearance Hook Tests (`src/retention/tests/auto-clearance.spec.ts`):**
   - Magic link click clears red flag automatically.
   - Activity submission clears red flag automatically.
   - Portal visit clears red flag automatically.
3. **Time-Travel Test Harness (`src/retention/tests/time-travel-retention.spec.ts`):**
   - Fast-forwards simulated clock across 70 days.
   - Verifies flag triggers at Day 60 and clears at Day 65 when a response occurs.
4. **Frontend Admin Retention Console (`apps/web/app/admin/retention/page.tsx`):**
   - Focused 5-10% red flag queue.
   - Interactive call logging dialog and timeline history modal.
