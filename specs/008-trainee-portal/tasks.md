# Implementation Tasks: Trainee Portal in Bangla

## Phase 1: Authentication & Session Infrastructure
- [x] T001: Implement mobile OTP and Magic Link dual entry at `apps/web/app/[locale]/trainee/login/page.tsx`
- [x] T002: Implement `apps/web/lib/trainee-auth.ts` helper for managing `x-trainee-session-token` and 30-day sliding session renewal
- [x] T003: Expose and verify `/api/otp/request`, `/api/otp/verify`, and `/api/magic-link/exchange` for trainee portal login

## Phase 2: Backend Trainee Endpoints & Service
- [x] T004: Implement `TraineeService` and `TraineeController` in `apps/api/src/trainee/`:
  - `GET /trainee/dashboard`
  - `GET /trainee/profile`
  - `GET /trainee/classes`
  - `GET /trainee/field-work` & `POST /trainee/field-work` (with +50 points award)
  - `GET /trainee/notifications`, `PATCH /trainee/notifications/:id/read`, `POST /trainee/notifications/read-all`
  - `GET /trainee/certificates`
- [x] T005: Add 8 unit tests in `apps/api/src/trainee/tests/trainee-portal.service.spec.ts` validating points, badges, zero star ratings, and data integrity

## Phase 3: Bangla Trainee Web Portal Pages
- [x] T006: Build Trainee App Layout with bottom navigation bar, 48px touch targets, and offline banner (`apps/web/app/[locale]/trainee/layout.tsx`)
- [x] T007: Build Trainee Dashboard (`apps/web/app/[locale]/trainee/page.tsx`) with warm Bangla greeting, next class, report status, points & badges (ZERO stars)
- [x] T008: Build Profile & Trainings Page (`apps/web/app/[locale]/trainee/profile/page.tsx`) with personal details and trainer contact bios
- [x] T009: Build Resources & Khutba Library (`apps/web/app/[locale]/trainee/resources/page.tsx`) with search, filter, and offline download
- [x] T010: Build Online Classes Page (`apps/web/app/[locale]/trainee/classes/page.tsx`) with upcoming schedule, join links, and recorded archives
- [x] T011: Build Field Work Submissions Page (`apps/web/app/[locale]/trainee/field-work/page.tsx`) with offline draft queuing and submission history
- [x] T012: Build Notifications Inbox (`apps/web/app/[locale]/trainee/notifications/page.tsx`) with unread filter and mark all as read
- [x] T013: Build Certificates Page (`apps/web/app/[locale]/trainee/certificates/page.tsx`) with QR verification pass and printable view

## Phase 4: PWA Offline Shell & Mobile Emulation Verification
- [x] T014: Author Web App Manifest (`apps/web/public/manifest.json`) and Bengali offline fallback (`apps/web/public/offline.html`)
- [x] T015: Implement IndexedDB wrapper (`apps/web/lib/offline-storage.ts`) using `localforage` for caching downloaded PDF blobs
- [x] T016: Write Playwright mobile E2E test suite (`apps/web/tests/trainee-portal-mobile.spec.ts`) emulating low-end Android (Pixel 5) on throttled 3G (750 kbps down, 250 kbps up, 100ms latency)
- [x] T017: Run end-to-end tests and verify all 10 tests pass, capturing screenshots for all views
