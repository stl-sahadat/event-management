# Technical Plan: 035 Cohort Analytics, District Comparisons, Message Effectiveness & Board Report

## 1. Architectural Design & Pipeline

```mermaid
flowchart TD
    subgraph DataSources["Existing Database Sources"]
        PointLedger["PointLedger (historical points)"]
        Profile["Profile (batches, districts, activity)"]
        ActivitySub["ActivitySubmission (khutba, cleanups)"]
        ExecutionLog["AutomationExecutionLog (clicks, sends)"]
        NotificationLog["NotificationLog (channels, costs)"]
        GeoUnit["GeoUnit (districts, divisions)"]
    end

    subgraph AnalyticsEngine["Analytics & Insights Services"]
        CohortService["CohortAnalyticsService<br/>Retention curves (M1, M3, M6, M12)"]
        DistrictService["DistrictComparisonService<br/>Performance index, division grouping"]
        MessageService["MessageEffectivenessService<br/>Hourly (0-23) & Day-of-Week engagement"]
    end

    subgraph ExecutiveReporting["Executive Reporting Layer"]
        BoardReportService["BoardReportService<br/>Board Summary JSON, PDF & CSV"]
    end

    PointLedger --> CohortService
    Profile --> CohortService
    PointLedger --> DistrictService
    GeoUnit --> DistrictService
    ActivitySub --> DistrictService
    ExecutionLog --> MessageService
    NotificationLog --> MessageService

    CohortService --> BoardReportService
    DistrictService --> BoardReportService
    MessageService --> BoardReportService

    BoardReportService --> Controller["ReportsController (RBAC: admin)"]
```

---

## 2. Service Contracts & Data Structures

### A. Cohort Analytics (`cohort-analytics.service.ts`)

- Grouping: Inductions bucketed into cohorts (by event or calendar quarters: `2025-Q1` through `2026-Q4`).
- Retention Calculation:
  - Trainee has activity/points within $[t, t + \Delta t]$ where $\Delta t \in \{30, 90, 180, 365\}$ days.
- State breakdown:
  - Active: $\le 30$ days inactive.
  - At Risk: $31 - 60$ days inactive.
  - Lapsed: $> 60$ days inactive.

### B. District Comparison (`district-comparison.service.ts`)

- Computes for each of the 64 districts:
  - `activeTrainees`, `totalTrainees`, `participationRatePercentage`.
  - `totalPoints`, `avgPointsPerActiveTrainee`, `khutbaSubmissions`.
  - Regional rank and division totals.
  - Tier categorization (Top tier, Mid tier, Priority intervention tier).

### C. Message Effectiveness (`message-effectiveness.service.ts`)

- Time zone: `Asia/Dhaka` (UTC+6).
- Aggregates by `hour` ($0-23$) and `dayOfWeek` ($0-6$):
  - Total messages attempted, delivered, failed.
  - Total link clicks (`clickedAt` or `MagicLink.usedAt`).
  - CTR: $(Clicks / Delivered) \times 100$.
- Identifies Top 3 recommended broadcast windows.

### D. Board Report Aggregator (`board-report.service.ts`)

- Consolidates all three analytical domains into a unified report.
- Formats:
  1. JSON (`GET /admin/reports/board-summary`).
  2. PDF (`GET /admin/reports/board-summary/pdf`): High-fidelity executive PDF via `PdfGeneratorService`.
  3. CSV (`GET /admin/reports/board-summary/csv`): UTF-8 BOM (`\uFEFF`) and CWE-1236 formula sanitization (`'` prepended).

---

## 3. Route Guard & RBAC Governance

All new endpoints are defined on `@Controller("admin/reports")` and inherit:

- `@UseGuards(JwtAuthGuard, RolesGuard)`
- `@Roles("admin", "super_admin")`
  Ensuring 0 unguarded routes and 100% compliance with `route-guard-inventory.spec.ts`.
