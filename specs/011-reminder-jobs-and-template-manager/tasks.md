# Implementation Tasks: Reminder Jobs (J-1..J-5, J-12), Bangla Template Manager & Calendar Simulation

**Feature ID:** `011-reminder-jobs-and-template-manager`  
**Status:** In Progress

---

## Phase 1: Seed Jobs & Bangla Templates (J-1..J-5, J-12)

- [ ] T001: Define Bangla templates for J-1, J-2, J-3, J-4 (Dhul-Hijjah, Ashura, Ramadan), J-5, and J-12 in `apps/api/src/automation/seeds/templates.data.ts`.
- [ ] T002: Implement idempotent seeder function `seedAutomationJobsAndTemplates()` in `apps/api/src/automation/seeds/automation-jobs.seed.ts`.
- [ ] T003: Integrate job seeding into `prisma/seed.ts` and verify execution.

## Phase 2: Template Manager Backend API

- [ ] T004: Create `TemplateManagementController` in `apps/api/src/notification/template-management.controller.ts` with RBAC `@Roles('super_admin', 'admin', 'editor')`.
- [ ] T005: Implement template listing, versioning, and preview methods in `apps/api/src/notification/template.service.ts`.
- [ ] T006: Add unit tests for template management and preview calculations in `apps/api/src/notification/tests/template-management.spec.ts`.

## Phase 3: 12-Month Calendar Simulation Engine

- [ ] T007: Implement `AutomationSimulationService` in `apps/api/src/automation/automation-simulation.service.ts` simulating a full 365-day year in `Asia/Dhaka` time.
- [ ] T008: Write comprehensive test suite in `apps/api/src/automation/tests/annual-calendar-simulation.spec.ts` asserting exact send counts (52 Tuesdays, 104 Sun/Wed, 12 Ayyam al-Bid, and seasonal windows).

## Phase 4: Frontend Template Manager UI

- [ ] T009: Implement Template Manager page at `apps/web/app/admin/templates/page.tsx` with Bengali text editing, quick-insert variable pills, live mobile preview, and version history.
- [ ] T010: Add navigation link to Admin sidebar/layout (`apps/web/app/admin/layout.tsx`).

## Phase 5: Verification & Closeout

- [ ] T011: Run route guard inventory and OpenAPI drift check (`npm run openapi:check`).
- [ ] T012: Run typecheck, lint, and anti-mock guards across monorepo.
