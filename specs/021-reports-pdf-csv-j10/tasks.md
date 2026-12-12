# Implementation Tasks: 021-reports-pdf-csv-j10

## Phase 1: Database Schema & Prisma Models

- [x] T001: Add `ReviewPack` and `ReportEmailSetting` models to `prisma/schema.prisma`.
- [x] T002: Run Prisma generate and emit contract bindings (`npx prisma7 generate` & `npm run contract:emit`).

## Phase 2: Core Data Aggregation & Services

- [x] T003: Create DTOs in `apps/api/src/reports/dto/reports.dto.ts` for report queries, data structures, J-10 packs, and settings.
- [x] T004: Implement `ReportsDataService` in `apps/api/src/reports/reports-data.service.ts` aggregating KPIs, activities, top performers, district breakdown, red-flag call logs, and event/attendance metrics.
- [x] T005: Implement `ReportsPdfService` in `apps/api/src/reports/reports-pdf.service.ts` rendering high-fidelity HTML with embedded Noto Sans Bengali font and SVG charts, executing Chrome headless printing.
- [x] T006: Implement `ReportsCsvService` in `apps/api/src/reports/reports-csv.service.ts` formatting report data as UTF-8 BOM CSV with audit logging.
- [x] T007: Implement `ReviewPackService` in `apps/api/src/reports/review-pack.service.ts` for J-10 4-monthly review packs (awards candidates, inactive cohort, termester stats) and `ReportsEmailService` for scheduled mailing.

## Phase 3: Controller & API Routing

- [x] T008: Implement `ReportsController` in `apps/api/src/reports/reports.controller.ts` with PDF stream, CSV export, email dispatch, J-10 review pack endpoints; register `ReportsModule` in `app.module.ts`.

## Phase 4: Test Harness, SLA Benchmark & Verification

- [x] T009: Write unit & integration tests in `apps/api/src/reports/tests/reports-data.spec.ts` for data aggregation and CSV formatting.
- [x] T010: Write annual PDF generation benchmark test in `apps/api/src/reports/tests/annual-pdf-benchmark.spec.ts` asserting generation of annual report with 12 months simulated data finishes in < 60 seconds and produces valid PDF buffer.
- [x] T011: Write J-10 automation test in `apps/api/src/reports/tests/j10-review-pack.spec.ts` verifying 4-monthly cycle execution.

## Phase 5: Frontend Admin Reports Console

- [x] T012: Build Next.js Admin Reports page in `apps/web/app/admin/reports/page.tsx` with:
  - Period selectors (Monthly / Annual, month & year pickers)
  - One-click "পিডিএফ ডাউনলোড করুন (Bangla PDF)"
  - One-click "সিএসভি এক্সপোর্ট (CSV Export)"
  - "ইমেইলে পাঠান" modal with recipients
  - J-10 4-Monthly Review Packs viewer & manual trigger
- [x] T013: Add sidebar link in `apps/web/app/admin/layout.tsx`.

## Phase 6: Quality Gates & Bengali Report

- [x] T014: Run full typecheck, lint, and OpenAPI check (`npm run typecheck`, `npm run lint`, `npm run openapi:check`).
- [x] T015: Deliver comprehensive completion report in fluent natural Bengali as requested.
