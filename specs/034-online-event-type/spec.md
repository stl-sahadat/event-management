# Feature Specification: 034 Online Event Type (Auto-Meeting, Attendance, Recording & Certificates)

## 1. Executive Summary & Problem Statement

As-Sunnah Foundation regularly conducts virtual workshops, quarterly online skill development sessions (J-6), and online live consultations (J-9). Currently, offline events have check-ins and invitations, while online sessions exist in automation modules. There is a need to unify the online event experience into the core Event and Trainee Portal modules: allowing event managers to create online events with auto-provisioned meeting rooms, seamless trainee registration, zero-friction attendance tracking via tracked join links, post-session recording access, and digital certificate generation for qualified online participants.

---

## 2. User Stories & Value Themes

### US1: Online Event Configuration & Auto-Created Meeting (Priority: P1)

- **As an** Event Manager or Administrator,
- **I want to** create or publish an event designated as `ONLINE` with automated virtual room provisioning,
- **So that** a secure meeting link (Zoom / Google Meet / Jitsi) is generated and bound to the event without requiring manual link juggling.
- **Acceptance Criteria**:
  - GIVEN an admin creating an event with `isOnline: true` (or `type: "ONLINE"`) and `autoCreateMeeting: true`
  - WHEN the event is saved or published
  - THEN the system automatically creates a virtual meeting session with `meetingUrl`, `meetingPassword`, and `platform` populated.
  - AND links the event to a corresponding `ClassSession` for session tracking.

### US2: Online Registration & Magic Join Access (Priority: P1)

- **As a** Trainee or Applicant,
- **I want to** register for the online event through the public event registration form and access it via my Trainee Portal,
- **So that** I receive a personalized tracked meeting join link upon approval.
- **Acceptance Criteria**:
  - GIVEN an approved or registered trainee for an online event
  - WHEN they view the event in their Trainee Portal or click their invitation SMS/email
  - THEN they receive a unique, tamper-proof tracked join URL (`/sessions/:id/join?token=...`).

### US3: Automated Attendance Logging (Priority: P1)

- **As an** Event Administrator,
- **I want** participant attendance to be recorded when they join the virtual meeting,
- **So that** attendance rates, join times, and participation duration are captured in the existing `Attendance` model.
- **Acceptance Criteria**:
  - GIVEN an approved trainee navigating to their tracked join link
  - WHEN the join endpoint redirects them to the live meeting room
  - THEN an `Attendance` record is created or updated (`status: "PRESENT"`, `firstJoinedAt`, `lastJoinedAt`, `joinCount: +1`) for their `profileId` and the event's `classSessionId`.

### US4: Session Recording Link in Portal (Priority: P2)

- **As an** Administrator,
- **I want to** add a `recordingUrl` (and optional playback notes) to the event once the live session is over,
- **So that** registered trainees can view or review the session recording directly within their Trainee Portal event details.
- **Acceptance Criteria**:
  - GIVEN an event with a saved `recordingUrl`
  - WHEN a registered/attended trainee opens the event in the Trainee Portal
  - THEN the recording link is displayed with a secure player/redirect action.
  - GIVEN an unauthorized user who was not enrolled in the event
  - THEN access to the recording link is blocked or hidden.

### US5: Digital Certificates for Online Participants (Priority: P2)

- **As an** Administrator or Automated Process,
- **I want to** issue digital certificates to participants who attended the online event,
- **So that** eligible participants can download their verified PDF certificate through the existing Certificate module.
- **Acceptance Criteria**:
  - GIVEN an online event with an assigned `CertificateTemplate` and attended participants
  - WHEN the admin triggers certificate generation (or automated issuance upon session completion)
  - THEN a valid `Certificate` with a unique verification code (`ASF-CERT-...`) is created for each qualifying attendee.
  - AND the trainee can view and download the PDF certificate from their portal and verify it at `/certificates/verify/:number`.

---

## 3. Boundary & Non-Goals

- **Non-Goal**: We are not building a custom WebRTC video conferencing engine inside the browser. The system provisions and redirects to established video platforms (Zoom, Google Meet, Jitsi Meet).
- **Non-Goal**: We are not changing in-person event check-in rules (QR scanner check-ins for physical venues remain untouched).
- **Preservation Invariant**: Existing offline event flows, check-ins, screening, and payments remain completely functional without regressions.
