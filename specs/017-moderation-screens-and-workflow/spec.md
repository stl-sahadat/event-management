# Feature Specification: 017-moderation-screens-and-workflow

## 1. Executive Summary & Vision

This feature implements comprehensive administrative Moderation Screens and Workflows for As-Sunnah Foundation's activity submission ecosystem. It provides administrators with a high-performance visual gallery to inspect incoming trainee photos, examine perceptual hash (dHash) and EXIF metadata in a big image viewer, triage suspicious submissions in a dedicated 'Needs Review' queue, execute bulk actions, cancel invalid/irrelevant submissions with automatic points reversal and polite trainee notifications, and draw random representative samples for telephone call-back verification.

---

## 2. User Stories

### Story 1 (P1): Visual Submission Gallery & Detailed Image Inspection

**As an** Administrator or Moderator,  
**I want to** browse a responsive visual gallery of all incoming activity submissions with filters for district, activity type, status, and suspicious flags, and open any submission in a high-resolution viewer with full metadata,  
**So that** I can rapidly inspect the authenticity of field work across Bangladesh.

#### Acceptance Criteria

- Gallery displays thumbnail, imam name, mobile, district/upazila, activity type, points, submission timestamp, and status badges (`APPROVED`, `NEEDS_REVIEW`, `CANCELLED`, `REJECTED`).
- Filters supported: `districtId`, `activityCode`, `status`, `isSuspicious`, `search` (name or mobile), and date range.
- Big Image Viewer displays high-res photo, 64-bit dHash, image dimensions, file size, EXIF capture date, GPS coordinates, and submission audit trail.

---

### Story 2 (P1): Cancellation & Automated Points Reversal with Audit Trail

**As an** Administrator,  
**I want to** cancel any irrelevant, fake, or invalid activity photo with a required reason,  
**So that** the points are automatically deducted from the trainee's profile and ledger, the cancellation is recorded in the immutable audit log, and the trainee can be politely notified.

#### Acceptance Criteria

- Admin provides mandatory cancellation reason.
- Submission status transitions to `CANCELLED`.
- System automatically locates all associated `PointLedger` entries for the submission and invokes `PointsService.reversePoints`, creating a compensating negative ledger entry.
- Profile `total_points` is atomically decremented, dynamically updating rankings and leaderboards.
- Audit log records `ACTIVITY_SUBMISSION_CANCELLED` with `adminId`, `submissionId`, `profileId`, `pointsReversed`, and `reason`.
- If `notifyTrainee: true`, sends polite notification in natural Bangla (e.g. "আসসালামু আলাইকুম, আপনার দাখিলকৃত কার্যক্রমটি অসঙ্গতির কারণে বাতিল করা হয়েছে...").

---

### Story 3 (P1): 'Needs Review' Queue & Bulk Actions

**As a** Senior Moderator,  
**I want** a dedicated queue for flagged submissions (e.g., duplicate photo reuse, impossible EXIF dates) and the ability to execute bulk approvals or cancellations,  
**So that** review backlogs are cleared efficiently without manual repetition.

#### Acceptance Criteria

- Dedicated view/endpoint filtering `status === 'NEEDS_REVIEW'` or `isSuspicious === true` with highlighted suspicious reason tags (`DUPLICATE_PHOTO_DETECTED`, `UNPLAUSIBLE_EXIF_DATE`, `LOW_QUALITY_IMAGE`).
- Bulk action endpoint accepts array of `submissionIds` and applies `APPROVE` or `CANCEL` in batch, executing points award or compensating reversal for each.

---

### Story 4 (P2): Random Sample Selection for Call-Back Verification

**As a** Quality Assurance Lead,  
**I want to** extract a random sample of approved submissions (e.g., 5% or N records) with trainee phone numbers,  
**So that** staff can conduct phone call-back verification to verify field execution with local mosque committees.

#### Acceptance Criteria

- Endpoint accepts `sampleSize` or `percentage`, filtering by `status` (default `APPROVED`) and optional `activityCode` or `districtId`.
- Utilizes cryptographically random sampling to produce an un-biased roster of trainees for call-back verification.
- Logs sampling run to `AuditLog`.

---

## 3. Mathematical & Business Invariants

1. **Reversal Invariant**:
   $$\text{Profile.total\_points}_{\text{after}} = \text{Profile.total\_points}_{\text{before}} - \text{PointsAwarded}$$
   Reversal creates an append-only negative entry in `PointLedger` with `isReversal: true` and `reversalOfId = originalEntry.id`.
2. **Ranking Consistency**:
   Cancelling an approved submission immediately recalculates the trainee's standing relative to peers.
3. **Audit Immutability**:
   Every cancellation, review, and sampling action creates a permanent, non-deletable record in `AuditLog`.
