# Implementation Tasks: 018-secret-star-rating

## Phase 1: Prisma Schema & Database Models

- [x] T001: Extend `prisma/schema.prisma` with `RatingSnapshot` and `RatingBandingConfig` models and relation to `Profile`.
- [x] T002: Run Prisma generate and emit contract bindings (`npx prisma7 generate` & `npm run contract:emit`).

## Phase 2: Core Rating Calculation Engine & TDD

- [x] T003: Create DTOs in `apps/api/src/ratings/dto/rating.dto.ts` for recompute, shortlist filters, snapshots, and banding rules.
- [x] T004: Write comprehensive unit tests in `apps/api/src/ratings/tests/star-rating.spec.ts` covering rolling 12-month points, activity breadth, monthly consistency, percentiles, and star derivation (1-5 stars).
- [x] T005: Implement `StarRatingService` in `apps/api/src/ratings/star-rating.service.ts`.
- [x] T006: Write RBAC tests in `apps/api/src/ratings/tests/star-rating-rbac.spec.ts` verifying that users lacking `rating.view` receive 403 Forbidden.
- [x] T007: Implement `StarRatingController` in `apps/api/src/ratings/star-rating.controller.ts` guarded by `JwtAuthGuard`, `RolesGuard`, `RbacGuard`, and `@Permissions('rating.view')`.
- [x] T008: Wire `RatingsModule` into `apps/api/src/app.module.ts` and `apps/api/src/scheduler` for monthly sweeps.

## Phase 3: Trainee Crawl Security & Zero-Leakage Audit

- [x] T009: Implement automated security crawl test in `apps/api/src/ratings/tests/secret-star-security.spec.ts` crawling all trainee-facing endpoints and asserting 0 leaks of star ratings.

## Phase 4: Frontend Admin Shortlist Console & Verification

- [x] T010: Build Admin Shortlist & Rating Console in `apps/web/app/admin/ratings/page.tsx` with district, stars, and category filters, candidate cards/table, on-demand recomputation trigger, and rules viewer.
- [x] T011: Run full typecheck, linter, and OpenAPI check (`npm run typecheck`, `npm run lint`, `npm run openapi:check`).

## Phase 5: Final Bengali Report

- [x] T012: Deliver comprehensive completion report in fluent natural Bengali as requested.
