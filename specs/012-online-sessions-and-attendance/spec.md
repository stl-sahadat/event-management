# Specification: Online Sessions & Automated Attendance (Phase 5.4)

## 1. Overview & Purpose

This specification defines the online class and live consultation subsystem (J-6, J-9) for the As-Sunnah Foundation Event Management & Post-Training Follow-up Platform.
The system allows administrators to schedule virtual sessions (on Zoom or Google Meet), dispatch unique tracked join links to targeted audiences (Imams, Madrasa Teachers, Volunteers, or All Trainees), automatically record attendance the instant a participant clicks the link, and smoothly redirect them to the live meeting with zero required login credentials or separate forms.
Following the session, administrators can generate Present/Absent reconciliation rosters, enforce minimum engagement duration rules, and cross-check records via Zoom attendance report import.

---

## 2. User Stories

### P1: Admin Schedules Online Class & Dispatches Unique Links

- **As an** Administrator,
- **I want to** create an online session with title, date/time (Asia/Dhaka), platform (Zoom/Meet), real meeting URL, and audience criteria,
- **So that** the platform can automatically manage the schedule, send reminders, and track individual attendance.

### P1: Trainee One-Click Attendance & Meeting Redirection

- **As an** Imam or Trainee,
- **I want to** receive an SMS/message with a unique personal join link and click it to immediately enter the live session,
- **So that** my attendance is logged without having to fill out forms, enter passwords, or register separately.

### P1: Repeated Link Click Idempotency

- **As a** Trainee who experiences connection drops or switches devices,
- **I want to** click my unique join link multiple times,
- **So that** I am safely re-admitted to the meeting without errors, while my attendance is updated rather than duplicated.

### P2: Automated Reminders (T-1 Day and T-1 Hour)

- **As an** Imam or Trainee,
- **I want to** receive timely Bangla reminders 24 hours (T-1 day) and 1 hour (T-1 hour) before the class with my unique join link,
- **So that** I do not miss the session and can easily join at the scheduled time.

### P2: Post-Session Attendance Reconciliation & Zoom Cross-Check

- **As an** Administrator,
- **I want to** reconcile attendance after a class to generate accurate Present and Absent lists, and optionally import Zoom attendance logs,
- **So that** I have a validated record of who attended and who was absent for follow-up and future point awarding.

### P2: Standard Automated Jobs (J-6 & J-9)

- **As the** System,
- **I want to** provide pre-configured templates and automation job definitions for quarterly Skill Development Sessions (J-6) and 4-monthly Live Consultations with Sheikh Ahmadullah (J-9),
- **So that** recurring organizational learning milestones run smoothly on schedule.

---

## 3. Acceptance Criteria

### AC1: Session Creation

- **Given** an authorized administrator,
- **When** submitting session details (`title`, `startTime`, `endTime`, `platform`, `meetingUrl`, `audience`),
- **Then** the session is created with status `SCHEDULED`, formatted duration (Bangla/English), and stored in `Asia/Dhaka` timezone.

### AC2: Unique Tracked Join Links & Direct Redirect

- **Given** an audience member with a profile,
- **When** a join link is generated,
- **Then** it contains a cryptographically secure Smart Magic Link token with `scope: "CLASS_JOIN"` and `isSingleUse: false`.
- **When** the recipient navigates to the join link (`/api/sessions/:id/join?token=...` or `/bn/magic/class-join?token=...`),
- **Then** the system records an `Attendance` record with status `PRESENT`, `attendedAt: now()`, `joinCount: 1`, and immediately issues an HTTP 302 redirect to the external `meetingUrl`.

### AC3: Repeated Link Clicks (Idempotency)

- **Given** a participant who already clicked their link and was marked `PRESENT`,
- **When** they click their join link a second or subsequent time,
- **Then** the system increments `joinCount`, updates `lastJoinedAt`, leaves `status: "PRESENT"`, does not duplicate the record, and successfully redirects them to `meetingUrl`.

### AC4: Automated Reminders (T-1 Day & T-1 Hour)

- **Given** a scheduled session with targeted audience,
- **When** the current time enters the T-1 day window (24 hours prior) or T-1 hour window (1 hour prior),
- **Then** the reminder dispatcher generates personalized Bangla SMS/notifications with the attendee's unique join link, ensuring no duplicate reminder dispatches.

### AC5: Present / Absent Reconciliation

- **Given** a class that has ended,
- **When** the administrator requests reconciliation,
- **Then** all profiles in the targeted audience are verified:
  - Participants with join records meeting minimum duration are marked `PRESENT`.
  - Non-attendees are flagged `ABSENT`.
  - The session status updates to `COMPLETED`, and summary statistics (Total, Present, Absent, Rate %) are generated.

### AC6: Zoom Attendance Cross-Check Import

- **Given** an admin with a Zoom attendance export (JSON or CSV),
- **When** uploading the file for a session,
- **Then** the system matches participants by mobile, email, or name, updates actual `durationMinutes`, and reconciles discrepancies.

---

## 4. Edge Cases & Robustness

1. **Network Disconnections & Re-entry**: Participants re-joining mid-meeting must never be locked out by a "token already used" restriction.
2. **Invalid or Expired Token**: If the token is invalid or past expiration, an informative Bangla error page is shown with an option to request a fresh link via mobile OTP.
3. **External Platform Neutrality**: Works seamlessly whether the `meetingUrl` is Zoom, Google Meet, Microsoft Teams, or custom web meeting links.
4. **Timezone Handling**: All scheduling inputs and reminder calculations are anchored strictly to `Asia/Dhaka` (`UTC+6`).

---

## 5. Out of Scope (Strictly Postponed)

- Writing transactions into the Phase 6 immutable points ledger (a trigger hook/flag is prepared, but points ledger tables belong to Phase 6).
- WebRTC in-browser video conferencing (all streaming happens via third-party providers: Zoom / Google Meet).
