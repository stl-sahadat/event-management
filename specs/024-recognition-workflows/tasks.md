# Task List: Feature 024 (Recognition Workflows)

## Phase 1: Database Schema & Contracts

- [ ] T001: Add `AwardCycleStatus` enum, `SocialPromotionCard`, `AwardCycle`, `AwardWinner`, `ReunionEvent`, and `ReunionInvitation` models to `prisma/schema.prisma`.
- [ ] T002: Run database synchronization (`npx prisma7 db push && npm run contract:emit`).

## Phase 2: Backend Recognition Module (`apps/api/src/recognition/`)

- [ ] T003: Implement DTOs in `apps/api/src/recognition/dto/recognition.dto.ts`.
- [ ] T004: Implement `RecognitionService` in `apps/api/src/recognition/recognition.service.ts` (social media card generator, 4-month cycle leaderboard, winner marking, honour certificate issuance, SMS congratulations dispatch, reunion invitations & seating management, RSVP resolution).
- [ ] T005: Implement `AdminRecognitionController` and `PublicRecognitionController` in `apps/api/src/recognition/recognition.controller.ts`.
- [ ] T006: Register `RecognitionModule` in `apps/api/src/app.module.ts`.
- [ ] T007: Register public reunion RSVP route in `apps/api/src/auth/tests/route-guard-inventory.spec.ts`.
- [ ] T008: Regenerate OpenAPI specification (`npm run openapi:generate && npm run openapi:check`).

## Phase 3: Automated Testing & "Under 10 Minutes" Awards Flow Verification

- [ ] T009: Author `apps/api/src/recognition/tests/recognition-awards.spec.ts` testing:
  - 4-month cycle ranking and top performers query.
  - Finalizing awards in under 10 seconds (ranking -> marking winners -> issuing honour certificates -> sending congratulations).
  - Social media promotion card generation with Bangla hashtags.
  - Reunion event creation, RSVP via magic link, seating assignment, and special honour tagging.

## Phase 4: Frontend UI (Admin Recognition Hub & Mobile Reunion RSVP)

- [ ] T010: Add Bengali translations to `apps/web/messages/bn.json` under `Admin.recognition` and `Magic.reunion`.
- [ ] T011: Add Recognition navigation item to Admin sidebar in `apps/web/app/admin/layout.tsx`.
- [ ] T012: Build Unified Recognition Hub at `apps/web/app/admin/recognition/page.tsx` with 3 functional tabs:
  - Tab 1: Social Media Promotion Kit (card generator, Bangla copy, download/copy).
  - Tab 2: Every-4-Months Awards (leaderboard, mark winners, issue certificates).
  - Tab 3: J-11 Annual Reunion (invitations, seating table, RSVP stats, QR status).
- [ ] T013: Build Mobile One-Tap Reunion RSVP screen at `apps/web/app/[locale]/magic/reunion/page.tsx` (360px optimized, 48px touch targets, VIP honour badge for top performers, seat number preview).

## Phase 5: Quality Gate, Strix Security Audit & Visual Verification

- [ ] T014: Author Playwright E2E spec in `apps/web/tests/recognition-workflows.spec.ts`.
- [ ] T015: Run full test gate: `npm run typecheck`, `npm run lint`, `npm run test:guards`, `npm --prefix apps/api run test -- --run`, and Playwright E2E.
- [ ] T016: Capture screenshots (Recognition Hub at 1440px and Mobile Reunion RSVP at 360px).
- [ ] T017: Perform Strix security self-review and fix any vulnerabilities found.
- [ ] T018: Commit and deliver comprehensive Bengali report.
