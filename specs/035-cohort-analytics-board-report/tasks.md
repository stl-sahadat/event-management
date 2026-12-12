# Tasks: 035 Cohort Analytics, District Comparisons, Message Effectiveness & Board Report

- [ ] **Phase 1: Analytics Services Implementation**
  - [ ] T001: Implement `CohortAnalyticsService` in `apps/api/src/reports/cohort-analytics.service.ts`
  - [ ] T002: Implement `DistrictComparisonService` in `apps/api/src/reports/district-comparison.service.ts`
  - [ ] T003: Implement `MessageEffectivenessService` in `apps/api/src/reports/message-effectiveness.service.ts`
  - [ ] T004: Implement `BoardReportService` in `apps/api/src/reports/board-report.service.ts` with PDF and CWE-1236 safe CSV generation

- [ ] **Phase 2: Controller & Module Registration**
  - [ ] T005: Add endpoints in `ReportsController` (`apps/api/src/reports/reports.controller.ts`) for cohorts, district comparisons, message effectiveness, and board reports (JSON, PDF, CSV)
  - [ ] T006: Register new services in `ReportsModule` (`apps/api/src/reports/reports.module.ts`)

- [ ] **Phase 3: Automated Testing & Verification**
  - [ ] T007: Author unit and integration tests in `apps/api/src/reports/tests/cohort-board-analytics.spec.ts`
  - [ ] T008: Verify route guard inventory in `apps/api/src/auth/tests/route-guard-inventory.spec.ts`
  - [ ] T009: Run anti-mock guard check (`node scripts/anti-mock-guard.js`)
  - [ ] T010: Run full monorepo regression suite (`npm --prefix apps/api run test -- --run`)
  - [ ] T011: Run monorepo typecheck & lint (`npm run typecheck && npm run lint`)
  - [ ] T012: Commit all changes to `feat/035-cohort-analytics-board-report`
