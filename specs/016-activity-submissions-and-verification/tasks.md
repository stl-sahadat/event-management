# Implementation Tasks: 016-activity-submissions-and-verification

## Phase 1: Database Schema & Contracts

- [x] T001: Extend `prisma/schema.prisma` with `NEEDS_REVIEW` status, `SubmissionPhoto` model, and updated `ActivitySubmission` fields.
- [x] T002: Apply migration to PostgreSQL and regenerate Prisma client & contracts (`npx prisma db update && npx prisma7 generate && npm run contract:emit`).

## Phase 2: Image Verification & Perceptual Hashing Engine (TDD)

- [x] T003: Write failing unit tests in `apps/api/src/activity/tests/image-verification.spec.ts` for dHash calculation, Hamming distance, duplicate thresholding, corrupt buffer rejection, solid block detection, and EXIF date validation.
- [x] T004: Implement `ImageVerificationService` in `apps/api/src/activity/image-verification.service.ts` using `sharp` and crypto.
- [x] T005: Verify `image-verification.spec.ts` turns GREEN.

## Phase 3: Activity Submission Core Service (TDD)

- [x] T006: Define DTOs in `apps/api/src/activity/dto/activity-submission.dto.ts`.
- [x] T007: Write failing integration tests in `apps/api/src/activity/tests/activity-submission.spec.ts` covering:
  - Magic Link submission with pre-selected activity
  - Clean photo upload auto-awarding +20 points (Cleanup Campaign)
  - Duplicate photo reuse triggering `NEEDS_REVIEW` without immediate points
  - Monthly summary report submission mode
- [x] T008: Implement `ActivitySubmissionService` in `apps/api/src/activity/activity-submission.service.ts` integrating with `PointsService` and `MagicLinkService`.
- [x] T009: Verify `activity-submission.spec.ts` turns GREEN.

## Phase 4: REST Controller, Module Registration & OpenAPI

- [x] T010: Implement `ActivitySubmissionController` in `apps/api/src/activity/activity-submission.controller.ts` with public Magic Link routes and RBAC-guarded admin routes.
- [x] T011: Register `ActivityModule` in `AppModule`.
- [x] T012: Run typecheck, linter, and OpenAPI synchronization (`npm run typecheck && npm run lint && npm run openapi:generate && npm run openapi:check`).

## Phase 5: End-to-End Verification & Reporting

- [x] T013: Run end-to-end verification assert cleanup campaign photo upload flow works within seconds and yields +20 points.
- [x] T014: Deliver final progress and completion report in fluent Bengali as requested.
