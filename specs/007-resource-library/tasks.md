# Tasks Breakdown: Resource Library & Khutba Distribution Engine

## Phase 1: Database Models & Shared Interfaces
- [x] T1.1: Update `prisma/schema.prisma` with `ResourceType`, `VirusScanStatus`, `Resource`, `ResourceAccess`, `KhutbaSchedule`, and `Profile` relations.
- [x] T1.2: Run `prisma7 db push`, `prisma7 generate`, and `contract:emit`.
- [x] T1.3: Define interfaces in `packages/shared/src/resource.interface.ts` and re-export in `packages/shared/src/index.ts`.

## Phase 2: Backend Core Services
- [x] T2.1: Implement `ResourceStorageService` for chunked uploads, checksum calculation, and file storage.
- [x] T2.2: Implement `VirusScannerService` for file scanning and status tagging (`CLEAN`/`INFECTED`).
- [x] T2.3: Implement `PdfPreviewService` for document preview generation.
- [x] T2.4: Implement `SignedUrlService` with HMAC-SHA256 URL generation and constant-time signature verification.
- [x] T2.5: Implement `AudienceTargetingService` for profile authorization (category, district, event affiliations) and audience queries.
- [x] T2.6: Implement `KhutbaCalendarService` with Friday-to-Tuesday morning schedule calculator and automated release engine.
- [x] T2.7: Implement `ResourceService` for CRUD, access tracking, analytics, and notification publishing.
- [x] T2.8: Implement `ResourceController` and wire up `ResourceModule` in `apps/api/src/app.module.ts`.

## Phase 3: Notification Blast Integration
- [x] T3.1: Integrate `TemplateService` and `NotificationService` for automated resource/khutba publishing notifications.

## Phase 4: Frontend Admin & Member Portal UI
- [x] T4.1: Build Admin Resource Management view (`/admin/resources`).
- [x] T4.2: Build Admin Resource Creation & Chunked Uploader view (`/admin/resources/new`).
- [x] T4.3: Build Admin Per-Resource Analytics dashboard (`/admin/resources/[id]/analytics`).
- [x] T4.4: Build Admin Khutba Topic Calendar view (`/admin/resources/khutba-calendar`).
- [x] T4.5: Build Trainee / Member Resource Library view (`/[locale]/resources`) with PDF preview modal.

## Phase 5: Testing & Verification
- [x] T5.1: Unit and security integration tests for Signed Expiring URLs (valid, expired, tampered).
- [x] T5.2: Unit tests for Audience Targeting rules (category, district, event eligibility).
- [x] T5.3: Unit tests for Chunked Upload, Checksums, and Virus Scanner.
- [x] T5.4: Unit tests for Khutba Topic Calendar & Tuesday release cron.
- [x] T5.5: Run full test suite and verify 0 regression.
