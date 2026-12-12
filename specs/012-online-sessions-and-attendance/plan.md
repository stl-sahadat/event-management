# Architecture & Technical Plan: Online Sessions & Automated Attendance (Phase 5.4)

## 1. System Architecture Overview

The Online Sessions subsystem connects the administrative scheduling portal with the Smart Magic Link subsystem and notification dispatch engine.

```
┌─────────────────────────────────────────────────────────────┐
│                       Admin Dashboard                       │
│  - Create Class (Zoom / Google Meet, Date/Time, Audience)   │
│  - Dispatch Unique Join Links                               │
│  - Post-Class Reconciliation & Present/Absent Roster        │
│  - Zoom CSV/JSON Attendance Import Cross-Check              │
└──────────────────────────────┬──────────────────────────────┘
                               │ REST API
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 OnlineSessionService & Controller           │
│  - Audience Resolution via AudienceBuilderService           │
│  - Smart Magic Link Minting (scope: CLASS_JOIN)             │
│  - Friction-Free Join Redirection & Auto-Attendance         │
│  - T-1 Day / T-1 Hour Automated Reminder Engine             │
│  - Zoom Cross-Check Matching & Reconciliation Engine        │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐ ┌──────────────────────────────┐
│  Smart Magic Link Subsystem  │ │      Notification Module     │
│  - Nonce / SHA-256 Hashing   │ │  - SMS / Push Adapters       │
│  - Repeated Click Support    │ │  - Bangla Templates (J-6,J-9)│
└──────────────────────────────┘ └──────────────────────────────┘
```

---

## 2. Data Model Extensions

### 2.1 `ClassSession` Model Updates

- `eventId`: Change from mandatory to optional (`String?`), allowing sessions to either attach to an Event or run platform-wide (e.g. J-6, J-9).
- `platform`: `String` (default `'ZOOM'`, values: `'ZOOM' | 'GOOGLE_MEET'`).
- `sessionCategory`: `String` (default `'SKILL_SESSION'`, values: `'SKILL_SESSION' | 'SHEIKH_CONSULTATION' | 'GENERAL_CLASS'`).
- `audienceFilter`: `Json?` (dynamic criteria for invited participants).
- `minimumDurationMinutes`: `Int?` (default `0`).
- `t1DaySent`: `Boolean` (default `false`).
- `t1HourSent`: `Boolean` (default `false`).
- `reconciledAt`: `DateTime?`.

### 2.2 `Attendance` Model Updates

- `joinCount`: `Int` (default `1`).
- `firstJoinedAt`: `DateTime` (default `now()`).
- `lastJoinedAt`: `DateTime` (default `now()`).
- `durationMinutes`: `Int?` (default `0`).
- `source`: `String` (default `'MAGIC_LINK'`, values: `'MAGIC_LINK' | 'MANUAL' | 'ZOOM_IMPORT'`).
- `notes`: `String?`.

---

## 3. API Contracts

### 3.1 Admin Session Management (`/admin/sessions`)

- `POST /admin/sessions`: Create a new session.
  - Body: `{ title, startTime, endTime, platform, meetingUrl, eventId?, sessionCategory?, audienceFilter?, minimumDurationMinutes? }`
- `GET /admin/sessions`: List sessions with filters (`status`, `sessionCategory`).
- `GET /admin/sessions/:id`: Get session details and attendance summary.
- `POST /admin/sessions/:id/dispatch-links`: Mint unique Smart Magic Links and dispatch SMS to audience.
- `POST /admin/sessions/:id/reconcile`: Reconcile audience against attendance; generate Present/Absent list.
- `POST /admin/sessions/:id/import-zoom`: Import Zoom attendance JSON/CSV for cross-checking.
- `GET /admin/sessions/:id/attendance`: Retrieve detailed attendance roster.

### 3.2 Trainee Friction-Free Direct Join Endpoint (`/api/sessions/:id/join`)

- `GET /api/sessions/:id/join?token=...`:
  - Public endpoint (token-secured).
  - Validates Magic Link token (`scope: "CLASS_JOIN"`).
  - Automatically marks/updates `Attendance` (Present, increments `joinCount`, updates `lastJoinedAt`).
  - Returns HTTP 302 redirect to `session.meetingUrl` (Zoom or Google Meet).
  - Also supported via client page `/bn/magic/class-join?token=...`.

---

## 4. Verification & Testing Strategy

1. **Unit & Integration Suite (`apps/api/src/automation/tests/online-sessions.spec.ts`)**:
   - Session creation with duration calculation and validation.
   - Unique tracked join link generation.
   - First-time click records `Attendance: PRESENT` and redirects to `meetingUrl`.
   - Repeated click increments `joinCount`, updates `lastJoinedAt`, and still redirects without error.
   - Reconciliation produces accurate Present and Absent lists.
   - Zoom import cross-references durations and catches discrepancies.
2. **Security & Route Guard Audit**:
   - Verify all `/admin/sessions/*` routes are protected by `@Roles(['SUPER_ADMIN', 'ADMIN'])`.
   - Verify `/api/sessions/:id/join` is declared in `PUBLIC_ROUTES`.
   - Run `openapi:check` to prevent schema drift.
3. **End-to-End Lint & Typecheck**:
   - Run `turbo run lint typecheck` across all packages.
