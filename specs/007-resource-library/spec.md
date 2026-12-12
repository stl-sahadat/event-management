# Feature Spec: Resource Library & Khutba Distribution Engine

## 1. Overview
The Resource Library is a centralized digital asset distribution platform for Foundation imams, trainees, staff, and general users. It manages diverse asset types (Khutba PDFs, Book PDFs, Articles, Videos, Slide Decks) with rigorous audience targeting, chunked storage upload, virus scanning, PDF preview generation, HMAC-SHA256 signed expiring URLs, read/download tracking per profile, and an automated Khutba topic calendar releasing content every Tuesday morning for Friday prayers.

---

## 2. Core Functional Requirements

### 2.1 Asset Types & Metadata
- **Types**: `KHUTBA_PDF` (by topic), `BOOK_PDF`, `ARTICLE`, `VIDEO`, `SLIDE_DECK`.
- **Metadata**: Title, topic, language (Bangla default), publish date, file URL, preview URL, file size, MIME type, SHA-256 checksum, virus scan status (`PENDING`, `CLEAN`, `INFECTED`).
- **Audience Criteria**: JSON object targeting by:
  - `categories`: Allowed profile categories (`USER`, `PARTNER`, `STAFF`).
  - `districtIds`: Allowed geographic districts (`GeoUnit` ID).
  - `eventIds` / `batchIds`: Allowed event attendees or applicants.
  - If criteria is empty or null, resource is accessible to any authenticated profile.

### 2.2 Resumable Chunked Storage Upload & Security
- **Chunked Upload Pipeline**:
  - `initiate`: Allocate upload session with metadata, expected total chunks, file size.
  - `uploadChunk`: Persist chunk slices to temporary staging directory.
  - `complete`: Sequentially concatenate chunks, calculate SHA-256 checksum, verify against declared size, move to final storage (`uploads/resources/`), clean temporary chunks.
- **Virus Scanning**:
  - Automatically or manually triggerable security inspection.
  - Detects EICAR test signatures, executable byte headers masquerading as PDFs/docs, and malicious embedded script patterns.
  - Updates `virusScanStatus`. Infected files are strictly blocked from signed URL generation and downloads (`403 Forbidden`).

### 2.3 PDF Preview Generator & Viewer
- Extracts document metadata, page counts, or preview cover/text rendering.
- Viewer endpoint streams preview content safely to client applications.

### 2.4 Cryptographic Signed Expiring URLs
- HMAC-SHA256 signature generator: `HMAC_SHA256(resourceId + ':' + profileId + ':' + expires + ':' + action, secret)`.
- Verification on access:
  - Signature tampering check via constant-time `crypto.timingSafeEqual` -> `403 Forbidden: Invalid signature`.
  - Expiration check (`expires < now`) -> `403 Forbidden: Signed URL has expired`.
  - Audience targeting verification against profile's category, district, and event affiliations -> `403 Forbidden: Profile not in target audience`.
  - Virus check -> `403 Forbidden: Resource failed security scan`.
- Read/Download Tracking:
  - `view` action logs `ResourceAccess.openedAt` and increments resource `viewCount`.
  - `download` action logs `ResourceAccess.downloadedAt` and increments resource `downloadCount`.

### 2.5 Audience Targeting & Notification on Publish
- When a resource is published or Tuesday morning Khutba scheduler fires:
  - Evaluates matching active profiles matching category, district, and event affiliations.
  - Dispatches personalized notifications via `NotificationModule` / `TemplateService` containing personalized signed links.

### 2.6 Khutba Topic Calendar & Tuesday Morning Release Engine
- Schedules Khutba resources mapped to Friday dates.
- Release scheduled for Tuesday morning 06:00 Asia/Dhaka time (UTC 00:00).
- Automated scheduler / cron method:
  - Finds all unreleased schedules with `scheduledReleaseDate <= now()`.
  - Marks schedule as published (`published = true`, `publishedAt = now()`).
  - Sets assigned resource `isPublished = true`.
  - Dispatches automatic notification blast to target audience.

### 2.7 Read / Download Tracking & Admin Analytics
- Per-profile access history (`ResourceAccess`).
- Per-resource analytics in Admin UI:
  - Total views & downloads.
  - Unique profiles opened / downloaded.
  - Audience demographic breakdown by category and district.
  - Granular access log list with timestamps and user identification.

---

## 3. Acceptance Gates
1. Only the intended audience can open a resource URL via signed expiring URLs.
2. Expired signatures, tampered signatures, or out-of-audience profiles are denied with `403 Forbidden`.
3. Infected files cannot be accessed or downloaded under any circumstances.
4. Tuesday morning Khutba scheduler releases content and dispatches notifications accurately.
5. All unit, integration, and security tests pass cleanly.
