# Feature Specification: Training Completion to Trainee Portal Access & Multi-Event Scoping (প্রশিক্ষণ সমাপন, ট্রেইনি পোর্টাল এক্সেস ও বহু-ইভেন্ট সমন্বয়)

**Feature Branch:** `specs/010-completion-to-portal-access`  
**Status:** In Progress  
**Priority:** High (Core Training Lifecycle, Portal Access, and Multi-Event Governance)

---

## 1. Overview & Goals

This subsystem wires training completion directly to Trainee Portal access across As-Sunnah Foundation event cohorts. When an event is completed (or an individual participant is marked completed), eligible participants are automatically onboarded: their profile is upgraded to active trainee status (`isTrainee: true`), digital certificates are generated, immediate access to event-scoped resources and classes is granted, and an onboarding Smart Magic Link session URL is dispatched via SMS/Email.

### Key Principles & Requirements:
1. **Automated Onboarding on Completion**: Marking an event `COMPLETED` (via `CheckInService.completeEvent`) or completing an individual participant immediately unlocks trainee portal privileges, issues certificates, and sends an onboarding link.
2. **Strict Idempotency**: Exactly one onboarding message is sent per person per event cohort. Repeated invocations, re-runs, or concurrent triggers MUST never produce duplicate SMS/Email notifications (enforced via database unique constraint on `NotificationLog.idempotencyKey` and profile metadata audit).
3. **Multi-Event Access Scoping**:
   - Content and resources restricted to an event cohort are accessible ONLY to participants of that event.
   - If a participant attends multiple events (e.g. Event A and Event B), their single profile displays all enrolled and completed trainings on `/bn/trainee/profile` and `/bn/trainee/dashboard`.
4. **Admin Backfill Tool**: Provides an administrative API (`POST /api/check-in/backfill` or `/api/trainee/backfill`) and web UI (`/admin/backfill`) to bulk-import past trainees from CSV or JSON lists, upserting profiles, recording completed attendance, issuing certificates, and dispatching onboarding links with strict deduplication.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Event Completion Trigger & Auto-Onboarding (P0)
**As an** administrator or event manager completing a training event,  
**I want** all attendees of that event to immediately gain Trainee Portal access, receive their digital certificate, and get a Smart Magic Link by SMS/email,  
**So that** participants can instantly access portal resources without manual account setup.
- **AC 1.1**: When `CheckInService.completeEvent(eventId)` is invoked, event status transitions to `COMPLETED`.
- **AC 1.2**: All verified attendees (from `CheckIn` records) are updated: profile metadata records `isTrainee: true`, `onboardedAt`, and records `eventId` in completed events history.
- **AC 1.3**: Certificates are issued automatically for attendees who do not yet have one.
- **AC 1.4**: A Smart Magic Link with scope `PORTAL_LOGIN` and purpose `SESSION` is created for each attendee.
- **AC 1.5**: Notification is dispatched via `NotificationService` with the one-click session link into `/bn/trainee/dashboard`.
- **AC 1.6**: **Strict Idempotency**: Exactly one onboarding message is sent per person per event. If `completeEvent` is executed again, existing recipients are safely skipped without duplicate messages.

### User Story 2: Individual Participant Completion (P1)
**As an** administrator or instructor,  
**I want to** mark an individual participant as completed for an event,  
**So that** late completions, special approvals, or make-up participants receive portal access and certificates individually.
- **AC 2.1**: Admin endpoint/service `completeParticipant(eventId, profileId)` records completed participation.
- **AC 2.2**: Auto-issues certificate if not present, marks profile as `isTrainee: true`, and dispatches the single onboarding Magic Link.
- **AC 2.3**: Idempotency check prevents duplicate notifications if the participant was already onboarded for this event.

### User Story 3: Multi-Event Access Scoping & Unified Trainee Profile (P0)
**As a** trainee participating in one or multiple As-Sunnah training programs,  
**I want to** access event-specific materials for cohorts I attended, and view all my courses from a single profile,  
**So that** I have a unified training dashboard while respecting cohort content boundaries.
- **AC 3.1**: Resources restricted to specific events (`audienceCriteria.eventIds` or `batchIds`) are visible and downloadable ONLY by trainees who checked in or completed that event. Non-participants are rejected with `403 Forbidden` and do not see the resource in `/bn/trainee/resources`.
- **AC 3.2**: A trainee who attended multiple events (e.g., Event A and Event B) sees both events in `/bn/trainee/trainings`, `/bn/trainee/profile`, and `/bn/trainee/dashboard`.
- **AC 3.3**: Trainee classes (`/api/trainee/classes`) return upcoming and recorded sessions relevant to the trainee's enrolled/completed event cohorts.

### User Story 4: Admin Backfill Tool for Legacy & External Trainees (P1)
**As an** administrator,  
**I want to** bulk-import historical trainees from CSV or JSON with mobile, name, eventId,  
**So that** legacy graduates gain instant portal access, receive certificates, and get their onboarding Magic Link in a single operation.
- **AC 4.1**: Backend backfill endpoint accepts CSV text or JSON array with fields `mobile`, `name`, `eventId`, optional `email`, `districtId`, `grade`.
- **AC 4.2**: Normalizes Bangladeshi mobile numbers into E.164 (`+8801XXXXXXXXX`), upserts `Profile`, creates `CheckIn` record, issues `Certificate`, and triggers onboarding Magic Link.
- **AC 4.3**: Deduplicates inputs and skips duplicate dispatches if already onboarded for the event.
- **AC 4.4**: Admin UI at `/admin/backfill` provides upload/paste interface, column mapping preview, live progress, and detailed execution summaries.

---

## 3. Security & Boundary Requirements

1. **Zero Duplicate Dispatch**: Idempotency key format `onboarding-${profileId}-${eventId}` enforced at database layer on `NotificationLog.idempotencyKey` and checked prior to queue insertion.
2. **Access Isolation**: Unauthorized profiles attempting to access restricted resources must receive `403 Forbidden` from `AudienceTargetingService.assertProfileAuthorized`.
3. **No Star Ratings**: Preserves the strict requirement of zero star ratings across the Trainee Portal (only points & badges).
4. **Sliding Sessions**: Magic link tokens with scope `PORTAL_LOGIN` exchange into 30-day sliding sessions via `DeviceSessionService`.
