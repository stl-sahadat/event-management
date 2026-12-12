# Actionable Task Checklist: Online Sessions & Automated Attendance (Phase 5.4)

## Phase 1: Database Schema & Migration

- [x] T001: Extend `ClassSession` and `Attendance` models in `prisma/schema.prisma` with platform, sessionCategory, duration tracking, and repeated join tracking.
- [x] T002: Execute SQL migration on PostgreSQL to update `ClassSession` and `Attendance` tables, make `eventId` nullable, and run `npm run contract:emit`.

## Phase 2: Backend Online Session Core Service

- [x] T003: Create DTOs (`create-session.dto.ts`, `session-attendance.dto.ts`, `zoom-import.dto.ts`) with input validation and Asia/Dhaka time handling.
- [x] T004: Implement `OnlineSessionService` (`apps/api/src/automation/online-session.service.ts`):
  - Session creation and duration formatting (Bangla & English).
  - Audience link minting and SMS dispatch using `AudienceBuilderService` and `MagicLinkService`.
  - Trainee join attendance tracking (`recordAttendanceAndGetRedirectUrl`) with repeat-click idempotency.
  - Reconciliation engine for Present / Absent roster calculation.
  - Zoom report parser and cross-check matcher.

## Phase 3: REST Controller & Public Join Redirection

- [x] T005: Implement `OnlineSessionController` (`apps/api/src/automation/online-session.controller.ts`) with RBAC guards for admin endpoints (`/admin/sessions/*`) and public join endpoint (`GET /api/sessions/:id/join`).
- [x] T006: Update Magic Link consumer and web join page (`apps/web/app/[locale]/magic/class-join/page.tsx`) to support direct meeting redirection upon token exchange.

## Phase 4: Job Seeder & Bangla Notification Templates (J-6, J-9)

- [x] T007: Add standard Bangla notification templates for online sessions in `apps/api/src/automation/seeds/templates.data.ts`:
  - `session_invite`: Initial join link invitation.
  - `session_reminder_t_minus_1_day`: T-1 day reminder.
  - `session_reminder_t_minus_1_hour`: T-1 hour reminder.
  - `sheikh_consultation_invite`: J-9 Sheikh Ahmadullah consultation invite.
- [x] T008: Register J-6 (Quarterly Skill Sessions) and J-9 (4-Monthly Sheikh Ahmadullah Consultations) in `apps/api/src/automation/seeds/automation-jobs.seed.ts` and run seed script.

## Phase 5: Automated Reminder Engine (T-1 Day, T-1 Hour)

- [x] T009: Implement automated reminder check in `OnlineSessionService` (`processUpcomingSessionReminders`) dispatching T-1 day and T-1 hour reminders idempotently.

## Phase 6: Frontend Admin Sessions & Attendance Management UI

- [x] T010: Build `/admin/sessions` dashboard with session creation modal, platform selector (Zoom/Meet), audience filters, and link dispatch actions.
- [x] T011: Build `/admin/sessions/[id]/attendance` roster view with summary metrics, Present/Absent status badges, repeated join counts, and Zoom import dialog.

## Phase 7: Verification, Test Suites & Route Inventory

- [x] T012: Write comprehensive Vitest test suite `apps/api/src/automation/tests/online-sessions.spec.ts` covering session lifecycle, link dispatch, repeated click handling, reconciliation, and Zoom cross-check.
- [x] T013: Run OpenAPI regeneration, Route Guard inventory test, Anti-mock guard, lint, and typecheck to verify 100% compliance.
