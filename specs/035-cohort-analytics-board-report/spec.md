# Feature Specification: 035 Cohort Analytics, District Comparisons, Message Effectiveness & Board Report

## 1. Executive Summary & Problem Statement

The As-Sunnah Foundation executive board and program leadership require deep operational intelligence derived from existing historical database records (`PointLedger`, `Profile`, `ActivitySubmission`, `NotificationLog`, `AutomationExecutionLog`). Specifically, leadership needs to observe:

1. **Cohort Retention by Batch**: How different intake batches or quarterly cohorts sustain participation over 1, 3, 6, and 12 months.
2. **Cross-District Comparisons**: How districts benchmark against each other in activity volume, imam engagement, and points generation.
3. **Message Effectiveness**: What hours of the day and days of the week achieve the highest delivery, click-through, and response rates.
4. **Exportable Board Report**: A unified executive summary available via JSON dashboard, printable Bangla PDF, and formula-injection-safe CSV export.

---

## 2. User Stories & Value Themes

### US1: Cohort Analytics (Retention by Batch) (Priority: P1)

- **As an** Executive Board Member or Program Director,
- **I want to** review trainee retention segmented by induction batch or quarterly intake,
- **So that** we can evaluate program sustainability, identify drop-off periods, and assess the long-term impact of curriculum changes.
- **Acceptance Criteria**:
  - GIVEN a set of trainee profiles with induction dates (events or quarterly cohorts)
  - WHEN cohort analytics are requested
  - THEN each cohort displays total enrolled ($N$), Month 1, Month 3, Month 6, and Month 12 active retention percentages (derived from `PointLedger` entries and activity timestamps).
  - AND classifies cohort members into Active, At-Risk, and Lapsed states.

### US2: Cross-District Comparisons & Regional Benchmarks (Priority: P1)

- **As a** Regional Operations Manager,
- **I want to** compare performance metrics across districts and divisions,
- **So that** resources, outreach, and supervision can be directed toward underperforming areas.
- **Acceptance Criteria**:
  - GIVEN historical activity submissions and point ledgers across 64 districts
  - WHEN district comparison is requested
  - THEN the system aggregates active participants, total points, submission rates, and computes a regional performance score.
  - AND provides top-performing and bottom-performing district cohorts with division grouping.

### US3: Message Effectiveness & Optimal Send Times (Priority: P1)

- **As a** Communications & Automation Specialist,
- **I want to** analyze historical delivery and engagement timestamps,
- **So that** weekly khutba reminders and milestone broadcasts can be dispatched at hours with peak engagement.
- **Acceptance Criteria**:
  - GIVEN historical delivery and click records in `AutomationExecutionLog` and `NotificationLog`
  - WHEN message effectiveness analytics are queried
  - THEN the system calculates delivery rate, link click rate, and response rate broken down by:
    1. Hour of Day (00:00 to 23:00 in `Asia/Dhaka` time).
    2. Day of the Week (Sunday through Saturday).
  - AND highlights the top recommended send windows (e.g. Post-Fajr morning, Post-Maghrib evening).

### US4: Exportable Executive Board Report (Priority: P1)

- **As a** Board Member or Admin,
- **I want to** export the aggregated strategic report as a high-fidelity PDF and CSV,
- **So that** it can be presented during board meetings and analyzed in spreadsheets.
- **Acceptance Criteria**:
  - GIVEN the aggregated board analytics data
  - WHEN `GET /admin/reports/board-summary/pdf` is invoked
  - THEN an executive PDF report in Bengali is generated with KPI cards, cohort tables, and district rankings.
  - WHEN `GET /admin/reports/board-summary/csv` is invoked
  - THEN a UTF-8 BOM CSV is streamed, with cells sanitized against CWE-1236 Formula Injection.

---

## 3. Data Integrity & Invariants

- **Existing Data Utilization**: Zero changes to historical points or notification tables. Computations must read existing `pointLedger`, `profile`, `activitySubmission`, and `automationExecutionLog` / `notificationLog`.
- **Security & Authorization**: All endpoints guarded with `JwtAuthGuard` and `RolesGuard` requiring `admin` or `super_admin` role.
- **CWE-1236 Defense**: All formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) in CSV exports must be prepended with a single quote `'`.
