# Implementation Tasks: 020-layer3-foundation-dashboard

## Phase 1: Database Model & Prisma Schema

- [x] T001: Add `feedHidden Boolean @default(false)` and composite index to `ActivitySubmission` in `prisma/schema.prisma`.
- [x] T002: Run Prisma generate and emit contract bindings (`npx prisma7 generate` & `npm run contract:emit`).

## Phase 2: Core Layer 3 Engine, Feed SSE & Widgets

- [x] T003: Create DTOs in `apps/api/src/layer3/dto/layer3.dto.ts` for feed events, leaderboard queries, widgets, and district activity.
- [x] T004: Write failing unit tests in `apps/api/src/layer3/tests/feed-stream.spec.ts` covering real-time SSE stream delivery, item hiding, and point cancellation.
- [x] T005: Implement `Layer3FeedService` in `apps/api/src/layer3/layer3-feed.service.ts` with RxJS Subject, event formatting, hide, and cancel hooks.
- [x] T006: Connect `ActivitySubmissionService` to broadcast verified submissions to `Layer3FeedService`.
- [x] T007: Implement `Layer3DashboardService` in `apps/api/src/layer3/layer3-dashboard.service.ts` for multi-horizon leaderboards, permission-gated stars, strategic KPI widgets, and district breakdown.
- [x] T008: Implement `Layer3Controller` in `apps/api/src/layer3/layer3.controller.ts` with SSE streaming, feed controls, leaderboard, widgets, and district routes; register `Layer3Module` in `app.module.ts`.

## Phase 3: Performance, Scale & Security Verification

- [x] T009: Implement scale benchmark test in `apps/api/src/layer3/tests/layer3-scale-benchmark.spec.ts` asserting sub-500ms response with 10,000 simulated profiles.
- [x] T010: Implement permission and security tests in `apps/api/src/layer3/tests/layer3-permissions.spec.ts` asserting stars are completely redacted without `rating.view`.
- [x] T011: Run trainee route crawl to assert no Layer 3 or star leak to trainees.

## Phase 4: Frontend Layer 3 Executive Console

- [x] T012: Build Next.js Layer 3 Executive Console in `apps/web/app/admin/layer3/page.tsx` featuring:
  - Real-time live work feed via Server-Sent Events with formatted Bangla cards and hide/cancel actions.
  - Projector-ready "Big-Screen Mode" with fullscreen, high-contrast dark theme, and auto-scrolling ticker.
  - Strategic KPI widgets (Active % vs 60% KPI, Khutba % vs 50% KPI, Class Attendance, Red Flags, Upcoming Jobs, Message Health).
  - Multi-horizon leaderboards (Month, 4 Months, Year) with filters and permission-checked star ratings.
  - Interactive district activity visualization.
- [x] T013: Add sidebar link in `apps/web/app/admin/layout.tsx`.

## Phase 5: Verification & Bengali Report

- [x] T014: Run full typecheck, lint, and OpenAPI check (`npm run typecheck`, `npm run lint`, `npm run openapi:check`).
- [x] T015: Deliver comprehensive completion report in fluent natural Bengali as requested.
