# Implementation Tasks: 017-moderation-screens-and-workflow

## Phase 1: API DTOs & Backend Core Logic (TDD)

- [x] T001: Define moderation DTOs in `apps/api/src/activity/dto/moderation.dto.ts` for cancellation, bulk actions, and random sampling.
- [x] T002: Write failing unit/integration tests in `apps/api/src/activity/tests/activity-moderation.spec.ts` covering:
  - Cancellation with mandatory reason, automatic `PointLedger` compensating reversal, and Profile total_points decrement.
  - AuditLog creation for cancellation.
  - Polite Bengali SMS notification dispatch on cancellation.
  - Bulk approval and bulk cancellation.
  - 'Needs Review' queue filtering.
  - Cryptographic random sample selection for phone call-back verification.
- [x] T003: Implement moderation methods in `apps/api/src/activity/activity-submission.service.ts`:
  - `cancelSubmission(id, adminId, dto)`
  - `bulkAction(adminId, dto)`
  - `getNeedsReviewQueue(query)`
  - `generateRandomSample(adminId, dto)`
- [x] T004: Implement moderation endpoints in `apps/api/src/activity/activity-submission.controller.ts`.
- [x] T005: Verify `activity-moderation.spec.ts` turns GREEN.

## Phase 2: Frontend Moderation Screen & UI Components

- [x] T006: Build Next.js Admin Moderation Console in `apps/web/app/admin/moderation/page.tsx`:
  - Responsive visual photo gallery with status badges and filter bar (district, activity, status, suspicious).
  - 'Needs Review' priority queue tab.
  - Big Image Viewer modal with metadata (pHash, resolution, capture time, EXIF, GPS).
  - Cancellation dialog with mandatory reason and polite notification toggle.
  - Bulk selection & action bar (Bulk Approve, Bulk Cancel).
  - Random sampling modal for telephone call-back verification.
- [x] T007: Verify UI build and linting (`npm run build` or `npm run typecheck` across `web`).

## Phase 3: End-to-End Verification & Reporting

- [x] T008: Verify end-to-end: cancelling a submission updates profile totals, ledger, rankings, and live feed correctly.
- [x] T009: Deliver final progress and completion report in fluent Bengali as requested.
