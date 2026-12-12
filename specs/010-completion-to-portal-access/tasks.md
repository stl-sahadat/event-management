# Implementation Tasks: Training Completion to Trainee Portal Access & Multi-Event Scoping

**Feature Branch:** `specs/010-completion-to-portal-access`  
**Status:** Completed

---

## Task Checklist

### Phase 1: Onboarding Service & Event Completion Trigger
- [x] **Task 1.1**: Design and implement `TraineeOnboardingService` in `apps/api/src/trainee/trainee-onboarding.service.ts`.
  - Profile metadata update (`isTrainee: true`, `completedEventIds`).
  - Magic link generation (`PORTAL_LOGIN` scope, `SESSION` purpose).
  - Notification dispatch via `NotificationService` with idempotency key.
  - Strict deduplication check (`NotificationLog` unique key & profile check).
- [x] **Task 1.2**: Wire `CheckInService.completeEvent` and `CheckInService.completeParticipant` to `TraineeOnboardingService`.
- [x] **Task 1.3**: Update `NotificationService.send` to accept and enforce custom `idempotencyKey` preventing duplicate dispatch.

### Phase 2: Multi-Event Access Scoping & Trainee Portal Updates
- [x] **Task 2.1**: Update `AudienceTargetingService` to recognize certificates and completed events in `isProfileAuthorized` and `findTargetProfiles`.
- [x] **Task 2.2**: Update `TraineeService.getTrainings` to dynamically aggregate all events (from check-ins, certificates, submissions) for a trainee.
- [x] **Task 2.3**: Update `TraineeService.getResources` and `TraineeController.getResources` to enforce cohort-based resource filtering based on trainee participation.
- [x] **Task 2.4**: Update Trainee Dashboard (`apps/web/app/[locale]/trainee/page.tsx` & `trainee.service.ts`) to surface all enrolled and completed trainings.

### Phase 3: Admin Backfill Tool
- [x] **Task 3.1**: Implement backfill API in `TraineeOnboardingService` and expose via controllers (`POST /api/check-in/backfill` & `POST /api/trainee/backfill`).
- [x] **Task 3.2**: Build Admin Backfill UI at `apps/web/app/admin/backfill/page.tsx` with CSV/JSON parsing, validation, batch progress, and result reporting.
- [x] **Task 3.3**: Add "Trainee Backfill" navigation item in `apps/web/app/admin/layout.tsx`.

### Phase 4: Automated Testing & Verification
- [x] **Task 4.1**: Unit tests in `apps/api/src/trainee/tests/trainee-onboarding.service.spec.ts` testing:
  - Auto-onboarding on event completion.
  - Strict idempotency (re-running sends exactly 1 message).
  - Single participant completion.
  - Multi-event aggregation in `getTrainings`.
  - Resource access scoping by cohort.
  - Backfill tool CSV/JSON intake.
- [x] **Task 4.2**: Playwright E2E test in `apps/web/tests/completion-to-portal.spec.ts` validating:
  - Completing an event triggers onboarding and sends exactly one notification.
  - Magic link logs user in directly to dashboard.
  - Trainee profile displays multiple completed courses.
  - Cohort-scoped resources are restricted to attendees.
  - Backfill UI handles import and triggers onboarding.
