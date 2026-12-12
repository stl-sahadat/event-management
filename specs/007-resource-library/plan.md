# Implementation Plan: Resource Library & Khutba Distribution Engine

## Architecture & Technology Stack
- **Database**: PostgreSQL with Prisma ORM 8 / Prisma 7 schema (`prisma/schema.prisma`).
- **Backend API**: NestJS 12 with `@prisma/client`, BullMQ for queues, crypto for HMAC-SHA256.
- **Frontend Admin & Portal**: Next.js 16 App Router, Tailwind CSS, Bangla localization.
- **Shared Types**: `@as-sunnah/shared` package.

## Execution Phases

### Phase 1: Database Schema & Shared Types
- Update `prisma/schema.prisma` with `ResourceType`, `VirusScanStatus`, `Resource`, `ResourceAccess`, and `KhutbaSchedule` models and relations to `Profile`.
- Run `prisma7 db push`, `prisma7 generate`, and `contract:emit`.
- Add `packages/shared/src/resource.interface.ts` and export in `packages/shared/src/index.ts`.

### Phase 2: Core Resource Backend Services (`apps/api/src/resource/`)
1. `ResourceStorageService`:
   - Resumable chunked upload: `initiateChunkedUpload`, `uploadChunk`, `completeChunkedUpload`, `getChunkStatus`.
   - File assembly, SHA-256 integrity calculation, file storage in `uploads/resources/`.
2. `VirusScannerService`:
   - Inspection for clean/infected status (EICAR, malicious executable signatures, dangerous embedded script tags).
   - Resource status update to `CLEAN` or `INFECTED`.
3. `PdfPreviewService`:
   - Generate preview representation (metadata, page summary, SVG/text preview card).
4. `SignedUrlService`:
   - Generate HMAC-SHA256 signed expiring URL: `resourceId:profileId:expires:action`.
   - Verify signed URL: check signature tampering via `timingSafeEqual`, check expiry, enforce expiration time (default 1 hour).
5. `AudienceTargetingService`:
   - Validate profile eligibility: categories, district, event affiliations.
   - Query matching audience profiles for notification blasts.
6. `KhutbaCalendarService`:
   - Calendar date helper: Friday to Tuesday 06:00 Asia/Dhaka.
   - Schedule management and automated release cron/worker.
7. `ResourceService`:
   - CRUD, access logging (`openedAt`, `downloadedAt`), analytics aggregation, publish dispatch.
8. `ResourceController`:
   - Secure endpoints for upload, access, signed URL generation, Khutba calendar, and analytics.

### Phase 3: Notification Integration
- Inject `NotificationModule` & `TemplateService`.
- Dispatch notification with personalized signed link upon publish and on Tuesday morning Khutba release.

### Phase 4: Frontend Admin & Public/Trainee UI (`apps/web/`)
- Admin pages:
  - `/admin/resources`: Resource management table with filters.
  - `/admin/resources/new`: Chunked uploader with progress and audience targeting.
  - `/admin/resources/[id]/analytics`: Granular analytics dashboard with access logs and demographics.
  - `/admin/resources/khutba-calendar`: Friday-to-Tuesday Khutba scheduling calendar.
- Trainee portal view:
  - `/bn/resources` or `/bn/resources/my-library`: Responsive resource card grid with PDF preview and signed secure download.

### Phase 5: Verification & Testing
- Unit and integration tests for upload, virus scan, signed URL, audience authorization, khutba calendar, and analytics.
