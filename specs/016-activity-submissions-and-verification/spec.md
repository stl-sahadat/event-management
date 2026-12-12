# Feature Specification: 016-activity-submissions-and-verification

## 1. Executive Summary & Vision

This feature implements Activity Submissions via Smart Magic Links and the Trainee Portal for the As-Sunnah Foundation Event & Trainee Management System. It empowers imams and trainees to submit evidence of field activities (such as Jumu'ah khutbas, cleanup campaigns, tree planting, and monthly summary reports) with zero login friction via Magic Link, while providing automated quality assurance, duplicate photo detection via perceptual hashing (dHash), EXIF date verification, safety content screening, and instantaneous point awards.

---

## 2. User Stories

### Story 1 (P1): Magic Link Submission Flow (Zero-Friction Imam Experience)

**As an** Imam or Trainee,  
**I want to** tap a tracked magic link from SMS or WhatsApp, select an activity (or have it pre-selected), upload photo evidence with optional description and GPS location, and tap Submit,  
**So that** I don't need to remember passwords or fill tedious multi-step forms in the field.

#### Acceptance Criteria

- **Given** a valid Magic Link with `scope: "REPORT_UPLOAD"` or pre-selected `activityCode: "CLEANUP_CAMPAIGN"`,
- **When** the trainee accesses the submission endpoint or consumes the link,
- **Then** the system recognizes the trainee (`profileId`), validates the activity type against `ActivityTypeConfig`, and accepts the submission payload.

---

### Story 2 (P1): Automated Quality, Duplicate & Safety Verification

**As a** System Auditor and Administrator,  
**I want** every uploaded photo and submission to be automatically checked for validity, quality, duplication, and safety,  
**So that** fraudulent submissions (reused photos, empty images, duplicate claims) are intercepted before awarding points.

#### Acceptance Criteria

- **File Validation**: Must accept standard image formats (`image/jpeg`, `image/png`, `image/webp`) and reject files exceeding the maximum size limit (10MB).
- **Quality Check**: Must reject corrupt image buffers, sub-resolution images (< 150x150), or zero-entropy solid black/white dummy images.
- **Perceptual Hash Duplicate Detection (pHash)**:
  - System computes a 64-bit difference hash (dHash) for every uploaded photo.
  - Compares against all previously accepted photo hashes in `SubmissionPhoto`.
  - If Hamming distance $\le 5$ bits against any existing submission in the system (reused by anyone), flags submission as `DUPLICATE_PHOTO`.
- **EXIF Date Plausibility**:
  - If EXIF metadata contains `DateTimeOriginal` / `CreateDate`, verify it is not in the future and occurred within a plausible timeframe (within the last 6 months or matching target month).
  - If EXIF date is impossibly far in the past or future, flags as `UNPLAUSIBLE_EXIF_DATE`.
- **Safety & Content Screen**:
  - Rejects or flags vulgarity/spam in description text and suspicious placeholder payloads.
- **Monthly Cap Enforcement**:
  - Checks trainee's accrued points for this activity in the current month against `monthlyCap`. If exceeded, points awarded are capped at 0 or remaining cap allowance.

---

### Story 3 (P1): Immediate Point Posting & Suspicious Review Triage

**As a** Trainee and Foundation Admin,  
**I want** clean submissions to immediately award points to the immutable ledger and digital file, while suspicious submissions are quarantined for admin review,  
**So that** genuine imams receive instant gratification and bad actors cannot game the scoring system.

#### Acceptance Criteria

- **Given** a submission that passes all automated checks:
  - Status is set to `APPROVED`.
  - `PointsService.awardPoints` is called atomically within a transaction.
  - Points (e.g. +20 for Cleanup Campaign) are appended to `PointLedger` and updated on `Profile.total_points`.
  - Photos are attached to the trainee's digital record.
- **Given** a submission with detected anomalies (duplicate photo, improbable EXIF, spam text):
  - Status is set to `NEEDS_REVIEW`.
  - `isSuspicious: true` and `suspiciousReasons` are recorded (e.g. `["DUPLICATE_PHOTO"]`).
  - No points are posted immediately.
  - The submission is queued in the admin review triage list.

---

### Story 4 (P2): Monthly Summary Report Mode

**As an** Imam,  
**I want to** submit a monthly summary report containing free-text reflection and multiple photos for the preceding month (e.g. October 2026),  
**So that** the Foundation receives structured narrative feedback alongside activity tracking.

#### Acceptance Criteria

- Supports `isMonthlyReport: true` with a target `reportMonth` (e.g. `2026-10`).
- Accepts rich free-text descriptions detailing local community impact.
- Enforces single monthly report submission per profile per month.

---

## 3. Mathematical Invariants & Perceptual Hashing Rules

1. **64-bit dHash Representation**:
   - 9x8 grayscale image produces 64 difference comparisons, encoded as 16 hexadecimal characters (e.g., `a1b2c3d4e5f60718`).
2. **Hamming Distance Metric**:
   $$D_H(h_1, h_2) = \text{popcount}(h_1 \oplus h_2)$$
   - $D_H \le 5$: Duplicate / near-duplicate image (re-compressed, resized, or reused) $\implies$ Mark `DUPLICATE_PHOTO`.
   - $D_H > 5$: Novel image $\implies$ Unique.
3. **Ledger Invariant**:
   - Points are posted only when `status === APPROVED`.
   - Reversal or rejection later creates a compensating entry via `PointsService.reversePoints`.

---

## 4. Out of Scope

- External proprietary AI computer-vision APIs (AWS Rekognition / Google Vision) requiring paid third-party external networks. All perceptual hashing, EXIF parsing, entropy checking, and quality checks are executed locally, securely, and in-process using Node.js `sharp` and crypto.
- Direct physical camera hardware control (handled natively by browser `<input type="file" capture="environment">`).
