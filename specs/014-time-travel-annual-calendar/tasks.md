# Actionable Task Checklist: Time-Travel Annual Calendar Test Harness & Verification (Phase 5.6)

## Phase 1: Core Time-Travel Simulator Enhancements

- [x] T001: Extend `AutomationSimulationService` in `apps/api/src/automation/automation-simulation.service.ts` to support J-7 (25th of month), J-6 (every 3 months), J-9 (every 4 months), and J-11 (yearly gathering).
- [x] T002: Implement `simulateYearWeekly(startYear, offsetDays)` in `AutomationSimulationService` grouping dispatches into 52 calendar weeks and compiling an Expected vs. Actual verification matrix.

## Phase 2: REST Endpoint & Standalone CLI Runner

- [x] T003: Add `GET /admin/automation/calendar/time-travel` to `AutomationController` with `@Roles("super_admin", "admin", "editor")`.
- [x] T004: Create CLI runner `scripts/time-travel-annual-simulation.ts` to print the formatted 52-week output and verification table to stdout.

## Phase 3: Route Guards & OpenAPI Documentation

- [x] T005: Regenerate OpenAPI schema (`npm run openapi:generate`) and verify zero drift (`npm run openapi:check`).
- [x] T006: Run route guard inventory test (`src/auth/tests/route-guard-inventory.spec.ts`) and update `docs/routeguards.md`.

## Phase 4: Vitest Test Suite & Cadence Verification

- [x] T007: Expand `apps/api/src/automation/tests/annual-calendar-simulation.spec.ts` to assert:
  - Exactly 52 Tuesday Khutbas (J-1)
  - Exactly 104 Sun/Wed Nafl fast reminders (J-2: 52 Sun, 52 Wed)
  - Exactly 12 lunar Ayyam al-Bid reminders (J-3)
  - Exactly 12 monthly 25th field report reminders (J-7)
  - Exactly 4 quarterly online skill sessions (J-6)
  - Exactly 3 quadrimestral live consultations with Sheikh Ahmadullah (J-9)
  - Exactly 1 annual gathering reminder (J-11)
  - Full 52-week message distribution with zero mismatches against master schedule.

## Phase 5: Monorepo Quality & Regression Checks

- [x] T008: Run typecheck (`npm run typecheck`), lint (`npm run lint`), anti-mock guard (`npm run guard:anti-mock`), and full Vitest suite (`npm --prefix apps/api test run`).
