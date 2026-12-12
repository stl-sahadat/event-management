# Technical Plan: 034 Online Event Type

## 1. Architectural Strategy & Design

To avoid duplicating event infrastructure, the Online Event Type builds directly onto the existing `Event`, `ClassSession`, `Attendance`, and `Certificate` data models.

```mermaid
flowchart TD
    Admin["Event Manager / Admin"] -->|Create Event isOnline: true| EventsService
    EventsService -->|autoCreateMeeting: true| MeetingProvisioner["MeetingProvisionerService"]
    MeetingProvisioner -->|Generate Jitsi / Zoom Room| DB[("PostgreSQL Database")]

    DB --> EventRecord["Event (isOnline, meetingUrl, recordingUrl)"]
    DB --> ClassSessionRecord["ClassSession (eventId, meetingUrl)"]

    Trainee["Trainee / Participant"] -->|Register via Event Form| FormSubmission["FormSubmission"]
    Trainee -->|Click Tracked Join Link| JoinHandler["Session Join Handler"]

    JoinHandler -->|Record Attendance| AttendanceRecord["Attendance (PRESENT, joinCount+1)"]
    JoinHandler -->|302 Redirect| LiveMeeting["Live Meeting Room"]

    Admin -->|Attach recordingUrl| EventRecord
    Trainee -->|View Portal Event Details| Portal["Trainee Portal (View Recording & Join)"]

    Admin -->|Trigger Certificate Generation| CertEngine["CertificateService"]
    CertEngine -->|Issue for Online Attendees| Certificate["Certificate (Unique QR & Code)"]
```

---

## 2. Database Schema Delta (`prisma/schema.prisma`)

Add the following fields to `Event`:

```prisma
model Event {
  // Existing fields...
  isOnline          Boolean   @default(false)
  meetingPlatform   String?   @default("ZOOM") // "ZOOM", "GOOGLE_MEET", "JITSI"
  meetingUrl        String?
  meetingPassword   String?
  autoCreateMeeting Boolean   @default(true)
  recordingUrl      String?
  recordingNotes    String?
  // Existing relations...
}
```

---

## 3. Core Components & Responsibilities

### A. `MeetingProvisionerService` (`apps/api/src/events/meeting-provisioner.service.ts`)

- Generates platform-compliant meeting URLs:
  - **JITSI**: `https://meet.jit.si/as-sunnah-${cleanSlug}-${entropy}`
  - **ZOOM**: Generates standard meeting ID and numeric passcode (simulation/webhook-ready).
  - **GOOGLE_MEET**: `https://meet.google.com/${slug}-${entropy}`
- Synchronizes with `ClassSession` for unified calendar tracking.

### B. `EventsService` & `EventsManagementService` Enhancements

- In `createEvent` / `updateEvent`:
  - If `isOnline: true` (or `type === 'ONLINE'`) and `autoCreateMeeting: true` without existing `meetingUrl`:
    - Automatically invoke `MeetingProvisionerService`.
    - Persist `meetingUrl`, `meetingPassword`, and link primary `ClassSession`.
- Expose `updateRecording(eventId, { recordingUrl, recordingNotes })`.

### C. Online Attendance Tracking & Join Redirection

- Trainees join via `/events/:id/join` or `/sessions/:id/join` with their auth token or magic link.
- Resolves participant identity and marks `Attendance` as `PRESENT` (`joinCount: +1`, `lastJoinedAt: now()`).
- Redirects participant to live room.

### D. Online Certificate Issuance

- Adds `issueCertificatesForOnlineAttendees(eventId: string, adminId: string)`:
  - Finds all attendees who joined the online session (`Attendance.status === 'PRESENT'`).
  - Fetches the active `CertificateTemplate` for the event.
  - Issues certificates with unique verification numbers (`ASF-CERT-...`).

---

## 4. Verification & Testing Matrix

1. **Auto-Creation**: Creating an online event generates a valid meeting room URL and creates a linked `ClassSession`.
2. **Attendance**: Calling the tracked join endpoint logs `Attendance` for the participant.
3. **Recording Link**: Admin can attach `recordingUrl`, and enrolled trainees can access it.
4. **Certificate Issuance**: Attendees receive verified certificates with unique codes.
5. **Screening & Invariance**: Offline events, check-ins, screening, and existing 924 tests remain 100% green.
