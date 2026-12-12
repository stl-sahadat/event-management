# Tasks: 022-regional-broadcasts

- [ ] **Phase 1: Setup & Database Schema**
  - [ ] T001: Add `BroadcastType`, `BroadcastStatus`, `RegionalBroadcast`, and `BroadcastRecipient` models to `prisma/schema.prisma`.
  - [ ] T002: Run database migration and emit contract bindings (`npx prisma7 migrate dev --name add_regional_broadcasts && npm run contract:emit`).

- [ ] **Phase 2: Backend Broadcast Core Engine**
  - [ ] T003: Implement `apps/api/src/broadcast/dto/` (`create-broadcast.dto.ts`, `query-audience.dto.ts`, `preview-broadcast.dto.ts`, `rsvp.dto.ts`).
  - [ ] T004: Implement `BroadcastService` with geographic exclusivity query logic (`divisionId`, `districtId`, `upazilaId`, `unionId`) in `apps/api/src/broadcast/broadcast.service.ts`.
  - [ ] T005: Implement Halaqa Alert and Sheikh Visit message formatters with call-to-join and venue/dates interpolation.
  - [ ] T006: Implement `BroadcastController` in `apps/api/src/broadcast/broadcast.controller.ts` with RBAC guards (`@Roles('admin', 'event_manager')`).

- [ ] **Phase 3: Safety, Rate Limits, Audit & RSVP**
  - [ ] T007: Implement Redis-backed 12-hour regional cooldown rate limiter in `BroadcastService`.
  - [ ] T008: Integrate `AuditService.logAction` for `REGIONAL_BROADCAST_DRY_RUN` and `REGIONAL_BROADCAST_SENT`.
  - [ ] T009: Implement One-Tap RSVP endpoints (`GET /broadcasts/rsvp/:token` and `POST /broadcasts/rsvp/:token`).
  - [ ] T010: Register `BroadcastModule` in `apps/api/src/app.module.ts`.

- [ ] **Phase 4: Automated Testing & Geographic Exclusivity Proof**
  - [ ] T011: Author comprehensive unit & integration suite `apps/api/src/broadcast/tests/regional-broadcast.spec.ts`.
  - [ ] T012: Verify test condition: **Tests prove mathematically that nobody outside the selected geographic boundary receives the message**.
  - [ ] T013: Verify rate-limit rejection, dry-run zero-SMS guarantee, and RSVP recording.

- [ ] **Phase 5: Frontend Admin Broadcast Console & Mobile RSVP**
  - [ ] T014: Add localized message keys to `apps/web/messages/bn.json` under `Admin.broadcasts` and `Magic.rsvp`.
  - [ ] T015: Build Admin Broadcast Console at `apps/web/app/admin/broadcasts/page.tsx` (listing, stats, status badges).
  - [ ] T016: Build Admin Broadcast Composer at `apps/web/app/admin/broadcasts/new/page.tsx` (geo cascades, audience count, preview, dry-run modal).
  - [ ] T017: Build Mobile One-Tap RSVP page at `apps/web/app/[locale]/magic/rsvp/page.tsx` (360px optimized, 48px touch targets).

- [ ] **Phase 6: Quality Gate, Security Check & Verification**
  - [ ] T018: Run full lint, typecheck, OpenAPI drift check (`npm run openapi:check`), route guard inventory (`npm run test:guards`).
  - [ ] T019: Run full Vitest suite (852+ tests) and Playwright suite (57+ tests).
  - [ ] T020: Execute Strix security scan triage and ensure zero vulnerabilities.
