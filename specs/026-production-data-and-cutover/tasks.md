# Tasks: 026 Production Data Preparation, Reconciliation, Pilot Onboarding, and Cutover

**Feature:** `026-production-data-and-cutover`  
**Status:** Complete

---

## Phase 1: Setup & Data Fixtures

- [x] T001 Define TypeScript DTOs & interfaces in `apps/api/src/admin/production-data/dto/production-data.dto.ts`.
- [x] T002 Create realistic production seed dataset with 120+ trainees across 4 categories and multiple districts in `prisma/data/production-trainees.json`.

---

## Phase 2: Foundational Import, De-duplication & Location Engine

- [x] T003 Implement `ProductionDataService` core import logic with Bangladeshi phone normalization and attribute merging in `apps/api/src/admin/production-data/production-data.service.ts`.
- [x] T004 Implement two-way GeoUnit mapping (Bangla & English string matching across Division, District, Upazila, Union) in `production-data.service.ts`.
- [x] T005 Implement category and designation assignment with anomaly detection in `production-data.service.ts`.
- [x] T006 Implement reconciliation report generator (counts, duplicate rates, location resolution percentages, anomaly log) with CSV formula injection sanitization.

---

## Phase 3: Historical Event Seeding & Certificate Backfill

- [x] T007 Seed historical completed As-Sunnah Foundation events (`ASF-EVT-2024-IMAM`, `ASF-EVT-2023-DAWAH`, `ASF-EVT-2022-RELIEF`) in database.
- [x] T008 Implement participation history backfill (FormSubmissions, CheckIn records, and valid Certificate issuance with QR tokens) in `production-data.service.ts`.
- [x] T009 Ensure immediate trainee portal access (`isTrainee: true`, `completedEventIds`) upon successful import.

---

## Phase 4: Pilot Group Onboarding Engine (50-100 Imams in Waves)

- [x] T010 Implement pilot group filtering for 50-100 imams across 2-3 target districts (Dhaka, Cumilla, Kurigram).
- [x] T011 Implement wave partitioner (Wave 1: Dhaka, Wave 2: Cumilla, Wave 3: Kurigram) with Magic Link generation.
- [x] T012 Format and queue warm Bangla instructional SMS messages with one-tap magic login links.

---

## Phase 5: Atomic Rollback Engine & CLI Tooling

- [x] T013 Implement atomic batch rollback logic in `production-data.service.ts` to cleanly purge records by `importBatchId`.
- [x] T014 Implement Super Admin controller `apps/api/src/admin/production-data/production-data.controller.ts` with strict RBAC guards (`@Roles('super_admin')`).
- [x] T015 Register `ProductionDataModule` in `apps/api/src/app.module.ts` and update route guard inventories.
- [x] T016 Create CLI executable `scripts/prepare-production-data.ts` and add package script `"data:prepare"` and `"data:rollback"`.

---

## Phase 6: Operational Artifacts & Checklists

- [x] T017 Author `ROLLBACK_PLAN.md` with step-by-step procedures, SQL queries, and emergency recovery runbooks.
- [x] T018 Author `PRODUCTION_CUTOVER_CHECKLIST.md` with pre-flight, cutover window, and post-cutover verification protocols.

---

## Phase 7: Frontend Admin UI & i18n

- [x] T019 Add Bengali translations to `apps/web/messages/bn.json` under `Admin.productionData`.
- [x] T020 Build Admin Production Data & Cutover Hub at `apps/web/app/admin/production-data/page.tsx` with import trigger, reconciliation report, pilot wave launcher, and cutover checklist.

---

## Phase 8: Comprehensive Testing, Strix Security Review & Verification

- [x] T021 Author Vitest integration test suite `apps/api/src/admin/production-data/tests/production-data.spec.ts`.
- [x] T022 Perform security audit using Strix vulnerability patterns (RBAC, token exposure, IDOR, CSV injection) and apply fixes.
- [x] T023 Run full regression suite (`npm --prefix apps/api run test -- --run`) and verify all 890 tests pass green across 79 files.
- [x] T024 Run `npm run typecheck && npm run lint` and verify 0 errors across the monorepo.
