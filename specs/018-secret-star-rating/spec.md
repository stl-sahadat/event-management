# Specification: 018-secret-star-rating

## 1. Executive Summary & Goals

The **Secret Star Rating** system provides a confidential, multi-factor evaluation (1 to 5 stars) of trainee engagement across As-Sunnah Foundation programs. The rating reflects long-term dedication, diversity of community initiatives, and monthly consistency.

This rating is strictly internal to Foundation leadership and program coordinators. It is never exposed to trainees, public APIs, message templates, or unauthorized exports. It empowers administrators to shortlist top-tier imams, madrasa teachers, and volunteers for leadership roles, specialized training cohorts, and national initiatives.

---

## 2. Core Functional Requirements

### 2.1 Configurable Banding Rules

The star calculation is governed by configurable banding rules evaluating engagement over a rolling 12-month window:

1. **Rolling 12-Month Points (Percentile / Volume):**
   - Evaluates total approved points earned from `PointLedger` within the last 365 days.
   - Percentile-based or threshold-based scoring.
2. **Breadth of Activity Types:**
   - Evaluates diversity across Foundation programs (e.g., Khutba, Cleanup, Tree Planting, Online Classes, Halaqa, Social Assistance).
   - Higher breadth indicates well-rounded community engagement.
3. **Consistency of Monthly Response:**
   - Counts the number of active months in the rolling 12-month window with at least one verified activity or class attendance.
4. **Composite Score & Star Assignment (1 - 5 Stars):**
   - **5 Stars:** Top performers with exceptional points percentile (e.g. top 10%), broad participation across 3+ activity types, and high monthly consistency ($\ge 8$ months).
   - **4 Stars:** High engagement (e.g. 70th-90th percentile), multi-activity engagement, regular monthly participation.
   - **3 Stars:** Moderate engagement (e.g. 40th-70th percentile), active in multiple events.
   - **2 Stars:** Low engagement (e.g. 15th-40th percentile), occasional participation.
   - **1 Star:** Minimal engagement (bottom 15% or sporadic activity).
   - **0 Stars / Unrated:** Completely inactive or newly onboarded trainees with 0 activities.

### 2.2 Recomputation & Snapshot History

- **On-Demand Calculation:** Admin endpoint `POST /admin/ratings/recompute` allows authorized staff to recompute star ratings for all trainees (or a filtered subset) at any time.
- **Monthly Automated Execution:** Scheduled job runs after each calendar month rolls over, calculating the updated 12-month metrics and recording snapshots.
- **Audit History (`RatingSnapshot`):**
  - Every calculation persists a historical snapshot containing: `profileId`, `stars`, `pointsRolling12M`, `activityBreadth`, `monthlyConsistency`, `percentile`, `calculationDetails`, `batchId`, `period` (e.g. "2026-11"), and `computedAt`.
  - Simultaneously updates `Profile.stars` for instant indexing and fast queries.

### 2.3 Strict Confidentiality & Access Control (`rating.view`)

- **Permission Guard:** Only administrators possessing the `rating.view` permission (or `super_admin`) can view star ratings, access the shortlist tool, view snapshot history, or export star data.
- **Trainee Isolation:**
  - Trainee-facing APIs (`/trainee/*`, `/magic/*`, `/public/*`, `/resources/*`) must NEVER return star ratings or rating snapshots.
  - Sanitization enforced by `TraineeSanitizerInterceptor` and strict Prisma query projections.
  - Outbound notification templates, SMS, and emails must never interpolate star ratings.
- **Sanitized Exports:**
  - Administrative profile exports strip `stars` and `metadata.rating` unless the requester explicitly possesses `rating.view` or `EXPORT_SENSITIVE`.

### 2.4 Admin Shortlisting & Filtering

- Admin search endpoint with filters:
  - `district` / `districtId` (e.g., "Cumilla", "Dhaka")
  - `minStars` / `stars` (e.g., $\ge 4$)
  - `category` (e.g., `USER` / `imam`, `teacher`, `volunteer`)
  - `status` (`ACTIVE`)
- Enables 1-click export of shortlisted candidates for future assignments.

---

## 3. Acceptance Criteria & Verification Invariants

1. **Given** a set of trainees with verified activity ledgers over the past 12 months,
   **When** recompute is triggered,
   **Then** composite scores are calculated according to the active banding rules, `Profile.stars` is updated (1–5), and a `RatingSnapshot` entry is recorded for each trainee.
2. **Given** an admin user without `rating.view` permission,
   **When** accessing `/admin/ratings/*` or requesting profile exports,
   **Then** the request is rejected with 403 Forbidden or the star fields are completely omitted.
3. **Given** an admin user with `rating.view` permission,
   **When** filtering `district = Cumilla, stars >= 4, category = USER`,
   **Then** only qualifying profiles meeting all criteria are returned with their respective star ratings.
4. **Given** an automated crawl test that queries all registered trainee-facing endpoints with authenticated trainee sessions,
   **Then** 0 occurrences of `stars`, `rating`, or forbidden internal rating fields are found in any response payload.
