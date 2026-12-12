# Technical Plan: 017-moderation-screens-and-workflow

## 1. Architecture & Component Hierarchy

```text
apps/api/src/
├── activity/
│   ├── dto/
│   │   ├── activity-submission.dto.ts
│   │   └── moderation.dto.ts            # Cancellation, bulk actions, and random sampling DTOs
│   ├── activity-submission.service.ts   # Core cancellation, reversal hook, bulk actions, sampling
│   ├── activity-submission.controller.ts # REST endpoints for moderation gallery, cancel, bulk, sampling
│   └── tests/
│       └── activity-moderation.spec.ts  # TDD tests: cancellation -> point reversal -> audit trail -> bulk -> sampling
apps/web/
├── app/admin/moderation/
│   ├── page.tsx                         # Next.js Admin Moderation Console (Gallery, Filters, Big Viewer, Needs Review Queue, Bulk, Sample tool)
│   └── components/
│       ├── submission-modal.tsx         # Big image viewer modal with metadata & EXIF details
│       ├── cancellation-dialog.tsx      # Reason dialog with polite Bangla notification preview
│       └── callback-sampling-modal.tsx  # Call-back verification sampling tool
```

---

## 2. API Contracts & Moderation Endpoints

### 2.1 Cancellation & Points Reversal

- `POST /admin/activities/submissions/:id/cancel`
  - Body: `{ reason: string, notifyTrainee?: boolean }`
  - Logic:
    1. Verify submission exists and is not already `CANCELLED`.
    2. Transition status to `CANCELLED`, store `rejectionReason = reason`.
    3. Query `PointLedger` where `submissionId == id` and `isReversal == false`.
    4. For each positive entry: call `pointsService.reversePoints(entry.id, adminId, reason)`.
    5. Decrement `submission.pointsAwarded = 0`.
    6. If `notifyTrainee === true`, dispatch Bangla SMS/Notification:
       "আসসালামু আলাইকুম, ফাউন্ডেশনের অডিট যাচাইয়ে আপনার দাখিলকৃত [তারিখ] কার্যক্রমের ছবি বাতিল করা হয়েছে। কারণ: [reason]।"
    7. Write to `AuditLog` (`action: "ACTIVITY_SUBMISSION_CANCELLED"`).

### 2.2 Bulk Actions

- `POST /admin/activities/submissions/bulk-action`
  - Body: `{ action: "APPROVE" | "CANCEL", submissionIds: string[], reason?: string, notifyTrainee?: boolean }`
  - Applies atomic loop across selected submissions, executing approval points award or cancellation reversal.

### 2.3 'Needs Review' Priority Queue

- `GET /admin/activities/submissions/needs-review`
  - Returns flagged submissions where `status === 'NEEDS_REVIEW'` or `isSuspicious === true`.

### 2.4 Random Sample Selection for Call-Back Verification

- `POST /admin/activities/submissions/random-sample`
  - Body: `{ sampleSize?: number, percentage?: number, activityCode?: string, districtId?: string }`
  - Randomly selects subset of `APPROVED` submissions, returning trainee contact info, mosque, photo URL, and submission ID for phone verification.
  - Logs `ACTIVITY_CALLBACK_SAMPLE_GENERATED` in `AuditLog`.

---

## 3. Frontend Moderation Console Design (`apps/web/app/admin/moderation/page.tsx`)

- **Filter Bar**: District select, activity select (`CLEANUP_CAMPAIGN`, `KHUTBA`, `TREE_PLANTING`, `HALAQA`), Status tabs (`ALL`, `NEEDS_REVIEW`, `APPROVED`, `CANCELLED`), Search box, and Date filter.
- **Visual Card Grid / Gallery**: Displays high-quality image thumbnails, trainee name in Bangla, badge indicating verification status, points, and action toolbar.
- **Big Image Viewer**: Fullscreen modal showing high-res photo, 64-bit dHash, dimensions, GPS coordinates with map preview, capture date, and audit trail.
- **Cancellation Modal**: Input for mandatory reason, optional polite SMS notification toggle, and instant confirmation.
- **Call-Back Sampling Modal**: Simple slider / number input to draw 5%, 10%, or $N$ random submissions for immediate telephone verification.
- **Live Feed & Ranking Feed**: Automatically reflects revised points total.
