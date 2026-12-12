# Task Checklist: Feature 023 (Emergency Support)

- [ ] **Phase 1: Setup & Database Schema**
  - [ ] T001: Add `EmergencyStatus`, `EmergencyResponseStatus`, `EmergencyCampaign`, `EmergencyRecipient`, `LocalReliefTeam`, and `EmergencyFollowUp` models to `prisma/schema.prisma`.
  - [ ] T002: Run database schema sync (`npx prisma7 db push && npm run contract:emit`).

- [ ] **Phase 2: Backend Emergency Engine (`apps/api/src/emergency/`)**
  - [ ] T003: Implement DTOs in `apps/api/src/emergency/dto/emergency.dto.ts` (`CreateEmergencyCampaignDto`, `RespondEmergencyDto`, `SendReminderDto`, `FollowUpBroadcastDto`).
  - [ ] T004: Implement `EmergencyService` in `apps/api/src/emergency/emergency.service.ts` (campaign creation, priority-lane quiet-hour bypass, auto-enlistment into `LocalReliefTeam`, reminders to non-responders, team-only follow-ups, CSV export).
  - [ ] T005: Implement `EmergencyController` in `apps/api/src/emergency/emergency.controller.ts` with RBAC guards (`@Roles('admin', 'super_admin', 'event_manager')`) and public response endpoints.
  - [ ] T006: Register public emergency routes in `apps/api/src/auth/tests/route-guard-inventory.spec.ts` whitelist.
  - [ ] T007: Register `EmergencyModule` in `apps/api/src/app.module.ts`.

- [ ] **Phase 3: Automated Testing & 200-Recipient Drill Suite**
  - [ ] T008: Author `apps/api/src/emergency/tests/emergency-drill.spec.ts`.
  - [ ] T009: Test 200-recipient high-throughput drill condition: **Done when a drill with 200 sandbox recipients produces a correct relief team within minutes**.
  - [ ] T010: Test quiet-hours priority-lane bypass, non-responder reminders, and team-only follow-up isolation.

- [ ] **Phase 4: Frontend UI (Admin Command Centre & Mobile Magic Response)**
  - [ ] T011: Add localized Bangla copy to `apps/web/messages/bn.json` under `Admin.emergency` and `Magic.emergency`.
  - [ ] T012: Add Emergency navigation to Admin sidebar in `apps/web/app/admin/layout.tsx`.
  - [ ] T013: Build Campaigns Listing at `apps/web/app/admin/emergency/page.tsx`.
  - [ ] T014: Build Emergency Launcher at `apps/web/app/admin/emergency/new/page.tsx`.
  - [ ] T015: Build Live Command Centre at `apps/web/app/admin/emergency/[id]/page.tsx` (dashboard metrics, live map & relief team list, non-responder reminders, team follow-up, CSV export).
  - [ ] T016: Build Mobile One-Tap Emergency Response screen at `apps/web/app/[locale]/magic/emergency/page.tsx` (360px optimized, 48px touch targets, mosque address/location input).

- [ ] **Phase 5: Quality Gate, Security Audit & Strix Review**
  - [ ] T017: Run `npm run typecheck`, `npm run lint`, `npm run openapi:check`, `npm run test:guards`.
  - [ ] T018: Run full Vitest suite (864+ tests) and Playwright E2E suite.
  - [ ] T019: Self-review all newly added code, audit with Strix security playbooks, fix any findings.
  - [ ] T020: Commit and generate final comprehensive report.
