# Implementation Plan: Training Completion to Trainee Portal Access & Multi-Event Scoping

**Feature Directory:** `specs/010-completion-to-portal-access`  
**Status:** In Progress

---

## 1. Architecture & Component Blueprint

```
                     +---------------------------------------+
                     |         Admin / Scanner Client        |
                     +---------------------------------------+
                       | completeEvent() / completeParticipant()
                       v
+--------------------------------------------------------------------------+
| CheckInService (apps/api/src/check-in/check-in.service.ts)               |
| - Transitions event state to COMPLETED                                   |
| - Triggers CertificateService.bulkIssueEventCertificates()               |
| - Calls TraineeOnboardingService.onboardEventParticipants(eventId)       |
+--------------------------------------------------------------------------+
                                  |
                                  v
+--------------------------------------------------------------------------+
| TraineeOnboardingService (apps/api/src/trainee/trainee-onboarding.service)|
| 1. Finds all event participants (CheckIn & Certificate records)          |
| 2. Updates Profile.metadata -> isTrainee: true, completedEvents: [...]   |
| 3. Strict Idempotency Check (NotificationLog unique idempotencyKey)       |
| 4. Generates Smart Magic Link (PORTAL_LOGIN scope, SESSION purpose)      |
| 5. Dispatches Onboarding SMS/Email via NotificationService               |
+--------------------------------------------------------------------------+
          |                                              |
          v                                              v
+------------------------------------+       +-----------------------------+
| AudienceTargetingService           |       | TraineeService              |
| - Checks submissions, checkIns,    |       | - Dynamic getTrainings()    |
|   certificates, & completedEvents  |       | - Cohort-scoped getResources|
| - Evaluates eventIds & batchIds    |       | - Scoped getClasses()       |
+------------------------------------+       +-----------------------------+
```

---

## 2. Phased Implementation Strategy

### Phase 1: Core Onboarding Service & Event Completion Wiring
- Create `TraineeOnboardingService` with:
  - `onboardEventParticipants(eventId)`
  - `onboardParticipant(eventId, profileId)`
  - `backfillTrainees(dto)`
- Wire `CheckInService.completeEvent` to call `TraineeOnboardingService.onboardEventParticipants`.
- Expose `completeParticipant(eventId, profileId)` on `CheckInController`.
- Implement strict idempotency check: `onboarding-${profileId}-${eventId}` key in `NotificationLog` and profile metadata.
- Enhance `NotificationService.send` to support explicit `idempotencyKey` verification to prevent duplicate queue jobs.

### Phase 2: Multi-Event Access Scoping
- Enhance `AudienceTargetingService.isProfileAuthorized`:
  - Include certificates in event participation evaluation.
  - Allow access if trainee completed the event or holds a certificate.
- Update `TraineeService.getTrainings(profileId)`:
  - Dynamically query all events attended/completed by the trainee (via checkIns, certificates, submissions).
  - Map into rich training items (with status 'সম্পন্ন' or 'চলমান').
- Update `TraineeService.getResources`:
  - Accept `profileId` and filter out cohort-restricted resources that the trainee has not participated in.
- Update `TraineeService.getDashboard`:
  - Surface active/completed trainings for the trainee so multi-event attendees see all trainings in one profile.

### Phase 3: Admin Backfill Tool
- Expose `POST /api/check-in/backfill` and `POST /api/trainee/backfill`.
- Support JSON payload and CSV text with columns: `mobile`, `name`, `eventId`, `email`, `districtId`, `grade`.
- Normalize phone numbers with E.164 (`+8801...`).
- Upsert profiles, record checked-in status, issue certificates, and dispatch onboarding magic links with strict deduplication.
- Build Admin Backfill UI at `apps/web/app/admin/backfill/page.tsx` with file upload, CSV/JSON parser, validation table, and execution summary.
- Add link in `apps/web/app/admin/layout.tsx`.

### Phase 4: Verification & Acceptance
- Unit tests in `apps/api` covering:
  - `completeEvent` onboarding trigger
  - Strict idempotency (exactly one message sent on multiple completeEvent calls)
  - `completeParticipant` individual trigger
  - Multi-event profile display and cohort-restricted resource filtering
  - Backfill CSV/JSON import and deduplication
- Playwright E2E tests in `apps/web/tests/completion-to-portal.spec.ts` verifying:
  - Event completion grants portal access and sends exactly one onboarding message.
  - Multi-event trainee profile display.
  - Resource access gating for cohort vs non-cohort trainees.
  - Admin backfill tool UI and submission.
