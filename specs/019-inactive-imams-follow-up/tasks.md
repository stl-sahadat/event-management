# Implementation Tasks: 019-inactive-imams-follow-up

## Phase 1: Prisma Schema & Database Models

- [x] T001: Extend `CallLog` model with `resultCode`, `nextAction`, `callbackDate` and add `RetentionSetting` model to `prisma/schema.prisma`.
- [x] T002: Run Prisma generate and emit contract bindings (`npx prisma7 generate` & `npm run contract:emit`).

## Phase 2: Core Retention Engine, DTOs & TDD

- [x] T003: Create DTOs in `apps/api/src/retention/dto/retention.dto.ts` for call logs, result codes, settings, and filter queries.
- [x] T004: Write failing unit tests in `apps/api/src/retention/tests/retention-logic.spec.ts` covering:
  - 60-day inactivity evaluation and `red_flag` setting.
  - Configurable response criteria (`LINK_CLICK`, `PORTAL_VISIT`, `SUBMISSION`, `ANY`).
  - Call log creation with result codes, notes, next action, and callback date.
  - Permanent call history preservation across flag toggles.
- [x] T005: Implement `RetentionService` in `apps/api/src/retention/retention.service.ts`.
- [x] T006: Write auto-clearance tests in `apps/api/src/retention/tests/auto-clearance.spec.ts` verifying flag clearance on responses.
- [x] T007: Wire auto-clearance hooks into `ActivitySubmissionService` and `MagicLinkService`.
- [x] T008: Implement `RetentionController` in `apps/api/src/retention/retention.controller.ts` and register `RetentionModule` in `app.module.ts`.

## Phase 3: Time-Travel Test Harness & Annual Calendar Integration

- [x] T009: Implement time-travel test harness in `apps/api/src/retention/tests/time-travel-retention.spec.ts` fast-forwarding 70 days, asserting flag appears on Day 60 and clears automatically on Day 65.
- [x] T010: Update `AutomationSimulationService` to include J-8 daily job in annual calendar simulation.

## Phase 4: Frontend Red Flag Panel & Verification

- [x] T011: Build Next.js Admin Retention Console in `apps/web/app/admin/retention/page.tsx` with focused flagged queue, call logging modal, permanent history timeline, and settings drawer.
- [x] T012: Verify full typecheck, lint, and OpenAPI check (`npm run typecheck`, `npm run lint`, `npm run openapi:check`).

## Phase 5: Final Bengali Report

- [x] T013: Deliver comprehensive completion report in fluent natural Bengali as requested.
