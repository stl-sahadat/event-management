# Architecture Plan: 018-secret-star-rating

## 1. System Architecture & Component Design

The Secret Star Rating architecture consists of four primary layers:

1. **Banding & Metric Evaluation Engine (`StarRatingService`):**
   - Ingests rolling 365-day ledger entries (`PointLedger`) for each active profile.
   - Computes:
     - $P_{\text{12M}}$: Net rolling 12-month points.
     - $B_{\text{act}}$: Activity breadth (count of unique `activityType`s).
     - $C_{\text{mo}}$: Monthly consistency (count of distinct calendar months with $\ge 1$ verified activity).
   - Evaluates composite engagement score based on configurable banding rules.
   - Assigns discrete star band (1 to 5).
2. **Snapshot & History Persistence (`RatingSnapshot`):**
   - Writes immutable snapshots with calculation metadata, percentiles, and timestamps.
   - Atomically synchronizes `Profile.stars` within a database transaction.
3. **Role-Based Access Control & Sanitization (`rating.view`):**
   - Protected by `RbacGuard` and `@Permissions('rating.view')`.
   - Admin users lacking `rating.view` permission cannot view star ratings or snapshots, and profile exports omit the star field.
   - Zero-leakage enforcement via `TraineeSanitizerInterceptor` for all public and trainee APIs.
4. **Admin Shortlist & Configuration Interface:**
   - Next.js Admin console allowing multi-factor query filtering (e.g., District = "Cumilla", Category = "USER", Stars $\ge 4$).
   - On-demand calculation trigger and banding rules configuration.

```mermaid
flowchart TD
    subgraph Data Sources
        PL[PointLedger - 12M Rolling]
        ACT[ActivitySubmission]
        ATT[Attendance Records]
    end

    subgraph Star Rating Engine
        ENG[StarRatingService.recomputeAllRatings]
        METRIC[Calculate P_12M, B_act, C_mo]
        RULE[Apply Configurable Banding Rules]
        SNAP[Persist RatingSnapshot History]
        SYNC[Update Profile.stars]
    end

    subgraph Security & Access Layer
        RBAC[RbacGuard: rating.view permission]
        SAN[TraineeSanitizerInterceptor]
        ADMIN_API[Admin Shortlist & Recompute API]
        TRAINEE_API[Trainee APIs & Portal]
    end

    PL --> METRIC
    ACT --> METRIC
    ATT --> METRIC
    METRIC --> RULE
    RULE --> SNAP
    RULE --> SYNC

    SYNC --> ADMIN_API
    SNAP --> ADMIN_API
    ADMIN_API -.->|Permitted if rating.view| ADMIN_USER[Authorized Admin / Leadership]
    SYNC -.-> SAN
    SAN -.->|Stars Strictly Stripped| TRAINEE_API
    TRAINEE_API -.-> TRAINEE_USER[Imam / Trainee Portal]
```

---

## 2. Data Models & Prisma Schema Extensions

```prisma
model RatingSnapshot {
  id                 String   @id @default(uuid())
  profileId          String
  profile            Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  stars              Int      // 1 to 5
  pointsRolling12M   Int      @default(0)
  activityBreadth    Int      @default(0)
  monthlyConsistency Int      @default(0)
  percentile         Float    @default(0)
  period             String   // e.g. "2026-11"
  batchId            String?
  metadata           Json?    @default("{}")
  computedAt         DateTime @default(now())

  @@index([profileId])
  @@index([period])
  @@index([stars])
  @@index([computedAt])
}

model RatingBandingConfig {
  id             String   @id @default(uuid())
  name           String   @default("default") @unique
  rules          Json     // Configured thresholds, weights, and percentiles
  isActive       Boolean  @default(true)
  updatedBy      String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
}
```

---

## 3. Endpoints & API Contract

### Admin Ratings Endpoints (Protected by `JwtAuthGuard`, `RolesGuard('admin', 'super_admin')`, `RbacGuard`, `@Permissions('rating.view')`)

- `POST /admin/ratings/recompute`: Trigger full on-demand recomputation across all active profiles or specified profile IDs.
- `GET /admin/ratings/shortlist`: Filter candidate profiles by `district`, `minStars`, `category`, and `status`.
- `GET /admin/ratings/snapshots/:profileId`: Retrieve historical snapshots and progress metrics for a trainee.
- `GET /admin/ratings/rules`: Fetch active banding thresholds and weights.
- `PUT /admin/ratings/rules`: Update configurable banding rules.

---

## 4. Verification Plan

1. **Unit & Mathematical Invariants (`src/ratings/tests/star-rating.spec.ts`):**
   - Correct rolling 12M point calculation (subtracting reversals).
   - Breadth evaluation across diverse activity types.
   - Monthly consistency counting across calendar months.
   - Percentile and composite score derivation (5 stars down to 1 star).
   - Snapshot creation and `Profile.stars` update atomicity.
2. **Access Control & RBAC (`src/ratings/tests/star-rating-rbac.spec.ts`):**
   - User without `rating.view` receives 403 Forbidden on all `/admin/ratings/*` endpoints.
   - Profile export by unauthorized user redacts `stars` and `rating` metadata.
3. **Automated Crawl Audit (`src/ratings/tests/secret-star-security.spec.ts` & `trainee-route-crawl.spec.ts`):**
   - Injects 5-star rating into test profile in database.
   - Crawls all trainee-facing endpoints (`/trainee/*`, `/resources/*`, `/magic/*`).
   - Asserts 0 occurrences of `stars`, `rating`, or snapshot fields anywhere in response payloads.
