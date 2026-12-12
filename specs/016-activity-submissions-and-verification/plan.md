# Technical Plan: 016-activity-submissions-and-verification

## 1. Architecture & Module Design

```text
apps/api/src/
├── activity/
│   ├── dto/
│   │   ├── activity-submission.dto.ts   # Magic link & portal submission DTOs
│   │   └── submission-query.dto.ts      # Admin review & filtering DTOs
│   ├── image-verification.service.ts    # Sharp-based dHash, Hamming distance, EXIF, quality, and content screening
│   ├── activity-submission.service.ts   # Core submission lifecycle, verification pipeline, PointsService integration
│   ├── activity-submission.controller.ts # Trainee, Magic Link, and Admin endpoints
│   ├── activity.module.ts               # NestJS module bundling submission engine
│   └── tests/
│       ├── image-verification.spec.ts   # Unit tests for dHash, Hamming distance, EXIF, corrupt/dummy checks
│       └── activity-submission.spec.ts  # End-to-end integration: imam magic link cleanup upload -> +20 points
```

---

## 2. Database Schema Extensions (`prisma/schema.prisma`)

```prisma
enum ActivitySubmissionStatus {
  PENDING
  APPROVED
  REJECTED
  CANCELLED
  NEEDS_REVIEW
}

model SubmissionPhoto {
  id           String              @id @default(uuid())
  submissionId String
  submission   ActivitySubmission  @relation(fields: [submissionId], references: [id], onDelete: Cascade)
  url          String
  pHash        String              // 16-character hex (64-bit difference hash)
  width        Int?
  height       Int?
  sizeBytes    Int?
  mimeType     String?
  exifDate     DateTime?
  createdAt    DateTime            @default(now())

  @@index([submissionId])
  @@index([pHash])
}

// Extend ActivitySubmission:
// - photos SubmissionPhoto[]
// - pHash String?
// - isSuspicious Boolean @default(false)
// - suspiciousReasons Json? @default("[]")
// - autoVerified Boolean @default(false)
// - source String @default("MAGIC_LINK")
// - isMonthlyReport Boolean @default(false)
// - reportMonth String?
// - capturedAt DateTime?
// - latitude Float?
// - longitude Float?
// - accuracy Float?
```

---

## 3. Algorithmic Pipeline & Verification Rules

### 3.1 Perceptual Difference Hash (dHash) & Hamming Distance

1. **Resize & Grayscale**:
   - `sharp(buffer).resize(9, 8, { fit: 'fill' }).grayscale().raw().toBuffer()`
2. **Comparison**:
   - Each row has 8 adjacent pixel comparisons (pixel $x$ vs pixel $x+1$).
   - 8 rows $\times$ 8 comparisons = 64 bits.
   - Converted into a 16-character hexadecimal string.
3. **Hamming Distance**:
   - XOR between two 64-bit numbers; count the number of 1s (`popcount`).
   - If distance $\le 5$, the photo is flagged as an exact or recompressed duplicate.

### 3.2 Image Quality & Entropy Screen

- Rejects buffers that fail to parse with Sharp.
- Checks minimum resolution ($150 \times 150$).
- Checks image standard deviation / entropy: solid black, white, or single-color dummy files have near-zero variance and are flagged.

### 3.3 EXIF Date Plausibility

- Parses EXIF buffer via `sharp(buffer).metadata()` or `exif-reader`.
- If `DateTimeOriginal` is present:
  - Check: `exifDate <= now + 5 minutes` (not in future).
  - Check: `exifDate >= now - 180 days` (not older than 6 months).

### 3.4 Content & Monthly Cap

- Description text sanitized and screened for spam patterns.
- Monthly cap checked against `activityTypeConfig.monthlyCap`.

---

## 4. End-to-End Execution Flow (Cleanup Example)

1. Imam receives SMS/WhatsApp with Magic Link (`scope: "REPORT_UPLOAD"` or token with pre-selected `activityCode: "CLEANUP_CAMPAIGN"`).
2. Client sends photo buffer, optional description "মসজিদ প্রাঙ্গণ পরিষ্কার কার্যক্রম", and GPS coordinates.
3. `ActivitySubmissionService` verifies:
   - Magic Link valid and belongs to `profileId`.
   - Image passes quality & corruption checks.
   - Image dHash is novel ($D_H > 5$ against all existing photo hashes).
   - EXIF date is plausible.
   - Monthly cap not exceeded.
4. Auto-Verification passes:
   - Create `ActivitySubmission` with `status: APPROVED`, `autoVerified: true`.
   - Create `SubmissionPhoto` with `pHash`.
   - Call `PointsService.awardPoints` with +20 points.
   - Update `Profile.total_points`.
5. Return 201 Created with `{ success: true, submissionId, pointsAwarded: 20, status: "APPROVED" }`.
