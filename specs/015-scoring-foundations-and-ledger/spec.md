# Feature Specification: 015-scoring-foundations-and-ledger

## 1. Overview & Context

This feature implements the foundational scoring engine for the As-Sunnah Foundation Event Management Platform (Phase 6.1). It establishes:

1. **Admin-Managed Activity Types:** Pre-configured and customizable community field activities with bilingual naming, default points, monthly caps, evidence requirements, and activation flags.
2. **Immutable Points Ledger (`PointLedger`):** An append-only transactional ledger recording every credit and debit, guaranteeing that trainee point totals are strictly derived from ledger sums.
3. **Compensating Reversals:** Historical ledger entries are never modified or deleted; cancellations and reversals produce compensating negative entries linked to the original entry.
4. **Automated Attendance Scoring Hook:** Seamless integration with the Online Session module (`apps/api/src/automation/online-session.service.ts`) awarding 20 points upon class join idempotently.
5. **Periodic Aggregations:** Aggregations for monthly, 4-month (termester / quadrimestral), and annual activity reporting.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Admin Manages Activity Types

**As an** Administrator (`super_admin`, `admin`),  
**I want to** configure default and custom community activity types with points, monthly caps, and evidence types,  
**So that** the foundation can incentivize community initiatives (Khutba, cleanup campaigns, tree planting, halaqas) with configurable point thresholds.

**Acceptance Criteria:**

- **Pre-seeded defaults:**
  - Khutba Delivered: 5 points, evidence `DOCUMENT`/`PHOTO`, monthly cap (e.g. 25 points / 5 khutbas per month).
  - Cleanup Campaign Organized: 20 points, evidence `GPS_PHOTO`.
  - Tree Planting Initiative: 20 points, evidence `GPS_PHOTO`.
  - Online Class Attended: 20 points, evidence `ATTENDANCE_LINK`.
  - Halaqa / Study Circle: 15 points, evidence `PHOTO`.
- Admins can create new custom activity types with unique code, English name, Bangla name, points, monthly cap, evidence type, and active status.
- Inactive activity types cannot be used for new point awards.

### User Story 2: Immutable Points Ledger & Profile Balance

**As a** System Auditor,  
**I want** every point transaction to be recorded in an immutable append-only ledger,  
**So that** trainee total points are always verifiable, explainable, and mathematically equal to the ledger sum.

**Acceptance Criteria:**

- Every ledger record contains `profileId`, `activityCode`, `points`, `balanceAfter`, `reason`, `createdBy`, `isReversal`, `createdAt`.
- Existing ledger records can NEVER be updated or deleted via API.
- Profile `total_points` is updated atomically inside PostgreSQL `prisma.$transaction`.
- Monthly caps are enforced at award time: if awarding points exceeds the monthly cap for that activity, the award is capped or rejected with clear explanation.

### User Story 3: Compensating Reversals

**As an** Administrator,  
**I want to** reverse an erroneously awarded or cancelled activity submission,  
**So that** points are deducted without altering past transaction history.

**Acceptance Criteria:**

- Reversal creates a new record with `points = -original.points`, `isReversal = true`, `reversalOfId = original.id`, `reversedBy = adminId`, `reason = <cancellation reason>`.
- Reversal updates profile `total_points` atomically.
- An entry that has already been reversed cannot be reversed a second time.

### User Story 4: Automated Online Class Attendance Hook

**As a** Trainee attending an online session,  
**I want** my 20 attendance points to be automatically credited when I join the class,  
**So that** I don't have to fill out separate attendance claim forms.

**Acceptance Criteria:**

- First link click in `OnlineSessionService.recordAttendanceAndGetRedirectUrl` automatically posts +20 points to the trainee's ledger.
- Repeated clicks for the same session do NOT award duplicate points (idempotency key / uniqueness per `classSessionId` + `profileId`).

### User Story 5: Periodic Aggregations (Monthly, 4-Month, Annual)

**As an** Administrator or Monitoring Officer,  
**I want to** view aggregated points breakdown by month, 4-month termester, and year,  
**So that** seasonal rankings, quadrimestral reviews (J-9/J-10), and annual reunions (J-11) have instant analytics.

---

## 3. Mathematical Invariants & Verification

- **Invariant 1 (Ledger Conservation):**  
  $$\forall p \in \text{Profiles}, \quad p.\text{total\_points} = \sum_{e \in \text{Ledger}(p)} e.\text{points}$$
- **Invariant 2 (Append-Only):**  
  $$\text{LedgerCount}(t_2) \ge \text{LedgerCount}(t_1) \quad \text{for } t_2 > t_1$$
- **Invariant 3 (Reversal Sum Zero):**  
  $$\text{entry.points} + \text{reversal.points} = 0$$
- Verified via property-based randomized simulation tests over 100+ transactional cycles.
