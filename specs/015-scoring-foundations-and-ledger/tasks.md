# Implementation Tasks: 015-scoring-foundations-and-ledger

## Phase 1: Database Schema & Contracts

- [x] T001: Extend `prisma/schema.prisma` with `ActivityTypeConfig` and updated `PointLedger` fields.
- [x] T002: Run Prisma migration and emit TypeScript contract types (`npx prisma7 generate && npm run contract:emit`).

## Phase 2: Points Engine Core (TDD)

- [x] T003: Define DTOs in `apps/api/src/points/dto/points.dto.ts` and `activity-type.dto.ts`.
- [x] T004: Write failing unit tests in `apps/api/src/points/tests/points-ledger.spec.ts` for activity type seeding, point awarding, monthly cap enforcement, and compensating reversals.
- [x] T005: Implement `ActivityTypeService` with pre-seeded defaults (Khutba: 5, Cleanup: 20, Tree: 20, Online Class: 20, Halaqa: 15) and custom CRUD.
- [x] T006: Implement `PointsService` with immutable append-only ledger logic, atomic `prisma.$transaction`, monthly cap checking, and periodic aggregations (monthly, 4-month termester, yearly).
- [x] T007: Verify unit tests turn GREEN.

## Phase 3: Property-Based Verification Test

- [x] T008: Write property-based test `apps/api/src/points/tests/points-property.spec.ts` simulating random transactional sequences asserting `profile.total_points === sum(ledger.points)`.
- [x] T009: Verify property-based tests pass cleanly.

## Phase 4: Integration with Online Session Attendance Hook

- [x] T010: Write failing integration test for online class attendance points hook in `online-sessions.spec.ts`.
- [x] T011: Wire `OnlineSessionService.triggerPhase6PointsHook` to invoke `PointsService.awardOnlineClassAttendance`.
- [x] T012: Verify attendance hook awards +20 points idempotently on first click.

## Phase 5: REST Controller, OpenAPI & Guard Audit

- [x] T013: Implement `PointsController` guarded by `@UseGuards(JwtAuthGuard, RolesGuard)` with endpoints for activity types, points history, admin adjustment/reversal, and aggregations.
- [x] T014: Register `PointsModule` in `AppModule`.
- [x] T015: Run OpenAPI check (`npm run openapi:check`) and full test suite (`npm test`).
