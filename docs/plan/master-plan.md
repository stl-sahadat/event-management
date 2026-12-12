# As-Sunnah Foundation Event Management Platform

# Phase 5 Master Plan: Automation, Points Ledger, Hijri Engine & Live Monitoring

## 1. Executive Summary & Goals

Phase 5 delivers **Layer 2 (Automation Engine, 24x7)** and **Layer 3 (Admin + Live Monitoring)** of the As-Sunnah Foundation Event Management & Post-Training Follow-up Platform.

The objective is to sustain longitudinal post-training engagement across nationwide trainees (imams, madrasa teachers, volunteers) through automated workflows, verified community field activities, an immutable points ledger, moon-sighting-aware lunar scheduling, 60-day inactivity detection, and confidential administrative monitoring.

---

## 2. Core Architecture & Global Constraints

### 2.1 Identity & Data Isolation

- **Identity Key:** Bangladeshi mobile number in E.164 format (`+8801XXXXXXXXX`). Exactly one profile per mobile number across all events, forms, and activities.
- **Trainee Data Isolation & Confidentiality:**
  - Internal staff evaluations (`stars` 1–5, `red_flag`, `internalNotes`, `CallLog`) are **strictly confidential**.
  - They must **NEVER** be leaked to trainee-facing endpoints (`/trainee/*`), public APIs, or export formats.
  - Sanitization is enforced at database query projection level and intercepted via NestJS `TraineeSanitizerInterceptor`.

### 2.2 Localization & Typography

- **Public & Trainee Interface:** 100% natural Bangla (Bengali), utilizing `next-intl` message bundles (`apps/web/messages/bn.json`), Bengali typography, and verified conjunct/ligature rendering.
- **Admin Interface:** Bilingual (Bangla & English).
- **Code & Audits:** Code, comments, commits, API docs, and error codes in English.

### 2.3 Timezone & Hijri Calendar Engine

- **System Timezone:** Strictly `Asia/Dhaka` (`UTC+6`).
- **Islamic Day Roll:** Day transitions occur at **Maghrib (sunset)** rather than midnight.
- **Moon Sighting Offset:** Default `-1` day offset from Saudi Arabia baseline. System provides an admin 1-click Moon Sighting Adjustment (`-1, 0, +1` day) that persists to the database and dynamically recalculates and reschedules pending BullMQ jobs.

### 2.4 Idempotency & Reversibility

- Every background job and campaign dispatch is idempotent (retrying never double-sends, guarded by Redis locks and `NotificationLog(idempotencyKey)` constraints).
- Every automated decision (points award, red flag trigger, screening result) must be explainable, logged in `AuditLog` / `AutomationJobLog`, and reversible by an authorized administrator.

---

## 3. Detailed Component Architecture

### 3.1 Points Engine & Immutable Ledger (`apps/api/src/points`)

- **Activity Point Allocation (Fixed & Configurable):**
  - Khutba Delivered: **+5 points**
  - Cleanup Campaign Organized: **+20 points**
  - Tree Planting Initiative: **+20 points**
  - Online Class Attended: **+20 points**
  - Halaqa / Study Circle Conducted: **+15 points**
  - Other Approved Social Activity: **Configurable (default +10 points)**
- **Immutable Ledger Model (`PointLedger`):**
  - Ledgers are append-only. Existing records are never updated or deleted.
  - Profile `total_points` is updated atomically inside a PostgreSQL `prisma.$transaction`.
  - Reversals (e.g. photo cancellation by admin) write a compensating entry:
    - `isReversal: true`
    - `reversalOfId: originalEntryId`
    - `points: -originalPoints`
    - `reason: "Admin cancelled photo: <reason>"`

### 3.2 Trainee Activity Submission & Proof Verification (`apps/api/src/activity`)

- **Trainee Portal Submissions:** Trainees upload field activity reports with title, activity type, location, date, and photographic proof via `POST /trainee/activities`.
- **Photo Processing Pipeline:** Images pass through Sharp for EXIF/GPS metadata stripping, orientation correction, and WebP normalization, with a 50MB ceiling and magic-byte validation.
- **Admin Review & Photo Cancellation:** Authorized staff inspect submissions. If an admin rejects or cancels an approved photo via `POST /admin/activities/:id/cancel`, the system triggers an automatic points reversal via the Points Engine.

### 3.3 24x7 Scheduler & Hijri Calendar Engine (`apps/api/src/scheduler`)

- **BullMQ Queue in `Asia/Dhaka`:**
  - **Daily Midnight Sweep:** Evaluates lunar calendar offsets, upcoming milestones, and retention red flags.
  - **Maghrib Transition Worker:** Shifts Hijri date boundaries and triggers evening campaigns (e.g. Ramadan Taraweeh notices, Arafah eve alerts).
  - **Friday Khutba Reminders:** Automated SMS/Email dispatches every Thursday evening and Friday morning with linked resource PDFs.
  - **Event Lifecycle State Transitions:** Monitors `Event.scheduleEnd`. Automatically transitions `ONGOING` / `UPCOMING` events to `COMPLETED` and auto-publishes an announcement `Notice`.
  - **Post-Event Survey Dispatch:** Automatically dispatches feedback surveys to verified attendees (`CheckIn.status = 'CHECKED_IN'`) 24 hours after event completion.
- **Admin Moon Sighting Adjustment:**
  - Endpoint `POST /admin/calendar/offset` allows authorized staff to set monthly Hijri offset (`-1, 0, +1`).
  - Upon adjustment, the scheduler systematically reschedules pending lunar-dependent BullMQ jobs.

### 3.4 60-Day Inactivity Red Flag Detector & Call Log Engine (`apps/api/src/retention`)

- **Automated Red Flag Detector:**
  - Daily scheduled cron sweeps `Profile.last_activity_at`.
  - If `now() - last_activity_at > 60 days` and `status == 'ACTIVE'`, sets `red_flag = true`.
- **Staff Retention Dashboard:**
  - `/admin/retention` lists all stagnant trainees sorted by duration of inactivity and prior engagement points.
  - Authorized staff make outreach calls and record results via `POST /admin/retention/:profileId/call-logs`.
  - Recording a call log optionally resolves the Red Flag (`clearedRedFlag: true`), updating `last_activity_at` and unflagging the profile.

### 3.5 Live Activity Work Feed, Auto-Ranking & Secret Stars (`apps/api/src/monitoring`)

- **Live 4-Source Work Feed:**
  - Real-time aggregation of:
    1. Field Activity Submissions (`ActivitySubmission`)
    2. Venue Check-Ins (`CheckIn`)
    3. Certificate Issuances (`Certificate`)
    4. Event Applications (`FormSubmission`)
  - Filterable by activity type, division, district, and date.
- **Auto-Ranking Leaderboard:**
  - Nationwide and district-level trainee rankings sorted by accumulated `total_points`.
- **Secret 1–5 Star Rating Interface:**
  - Staff-only inline star evaluation (`PATCH /admin/monitoring/trainees/:id/stars`) with audit tracking.
  - Completely invisible to trainees across all public/portal surfaces.

### 3.6 Monthly & Annual TrueType Bengali PDF Reporting (`apps/api/src/reports`)

- **Analytics Aggregator:**
  - Aggregates events count, total attendance, activity submissions by category, points distributed, red flags resolved, and top districts.
- **PDF Generation Pipeline:**
  - PDFKit vector rendering using official Bengali Unicode fonts (`NotoSansBengali-Regular.ttf` & `NotoSansBengali-Bold.ttf`).
  - Full complex conjunct ligature shaping and Bengali numeral formatting (`toBanglaDigits`).
  - One-click downloads for monthly and annual performance reports from `/admin/reports`.

---

## 4. Verification & Testing Strategy

1. **Unit & Integration Tests (Vitest):**
   - Points calculations, ledger immutability, and transactional reversals.
   - Activity submission workflows and photo rejection logic.
   - Hijri offset adjustments and job rescheduling idempotency.
   - 60-day red flag detection and call log clearance.
   - Trainee route crawl verifying zero leak of `stars` or `red_flag`.
2. **OpenAPI & Route Guard Integrity:**
   - Run `npm run openapi:check` and verify 100% route inventory coverage.
3. **End-to-End Tests (Playwright):**
   - Trainee activity submission and photo upload flow.
   - Admin photo cancellation and points reversal.
   - Admin moon sighting adjustment and live feed verification.
   - Bengali PDF report generation and download.
