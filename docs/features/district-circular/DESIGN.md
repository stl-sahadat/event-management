# District-Wise Imam Training Circular — Design Specification

> **Status:** Design Review (No application files modified)  
> **Authoritative Requirements:** [`docs/features/district-circular/REQUIREMENTS.md`](./REQUIREMENTS.md) (R1–R8)

---

## 1. Codebase Inspection Summary (Verified Paths)

| Area                            | Current Implementation & Findings                                                                                                                                                                                                                                                                                                                                               | Verified File Paths                                                                                                                                                                                                                                                                            |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Events**                      | `Event` model (`EventState`: `DRAFT`, `UPCOMING`, `APPLICATIONS_OPEN`, `APPLICATIONS_CLOSED`, `SCREENING`, `ONGOING`, `COMPLETED`, `ARCHIVED`). `EventsService.createPublishedNotice` auto-creates a `Notice` on publish.                                                                                                                                                       | `prisma/schema.prisma` (L316–L374), `apps/api/src/events/events.service.ts`, `apps/api/src/events/events-management.service.ts`, `apps/api/src/events/events.controller.ts`, `apps/api/src/events/events-management.controller.ts`                                                             |
| **Form Builder & Applications** | `FormDefinition` (`eventId @unique`) -> `FormVersion` -> `FormSubmission` (`@@unique([formVersionId, profileId])`), `SupersededFormSubmission`. Public apply without login via OTP auto-fill (`ApplicationForm` + `DynamicEventForm`), one submission per mobile per version.                                                                                                   | `prisma/schema.prisma` (L144–L201), `apps/api/src/forms/forms.service.ts`, `apps/api/src/forms/form-validation.service.ts`, `apps/api/src/forms/forms.controller.ts`, `apps/api/src/otp/otp.service.ts`, `apps/web/components/ApplicationForm.tsx`, `apps/web/components/DynamicEventForm.tsx` |
| **Screening & District Quotas** | `ScreeningCriteria` (`eventId @unique`) & `ScreeningResult` (`ELIGIBLE`, `NOT_ELIGIBLE`, `WAITLIST`, overrides, rank). `ScreeningService` already supports district-quota waitlist placement in rank order.                                                                                                                                                                     | `prisma/schema.prisma` (L205–L235), `apps/api/src/screening/screening.service.ts`, `apps/api/src/screening/criteria.service.ts`, `apps/api/src/screening/screening.controller.ts`                                                                                                              |
| **Selection & QR Pass**         | `EventInvitation` linked 1:1 to `FormSubmission`; `QrCodeService` generates signed/verified QR passes; `MagicLinkService` issues scoped tokens (`MagicLink`).                                                                                                                                                                                                                   | `prisma/schema.prisma` (L498–L525, L586–L598), `apps/api/src/events/qr.service.ts`, `apps/api/src/magic-link/magic-link.service.ts`                                                                                                                                                            |
| **Notices**                     | `Notice` model (`eventId?`, `isPinned`, `isPublished`, `link`, `expiresAt`); `NoticeService` creates/queries published notices.                                                                                                                                                                                                                                                 | `prisma/schema.prisma` (L416–L431), `apps/api/src/notice/notice.service.ts`, `apps/api/src/notice/notice.controller.ts`                                                                                                                                                                        |
| **Notifications & Templates**   | `NotificationTemplate` + `NotificationLog`; `NotificationService` & `TemplateService` handle SMS/email dispatch; `HtmlSanitizerService` sanitizes rich HTML.                                                                                                                                                                                                                    | `prisma/schema.prisma` (L281–L306), `apps/api/src/notification/notification.service.ts`, `apps/api/src/notification/template.service.ts`, `apps/api/src/common/html-sanitizer.service.ts`                                                                                                      |
| **Certificates & Check-In**     | `CheckIn` (`eventId`, `profileId`), `Certificate` & `CertificateTemplate`, `PdfGeneratorService` (Bangla PDF), `ExportService` (CSV export).                                                                                                                                                                                                                                    | `prisma/schema.prisma` (L609–L625, L729–L777), `apps/api/src/check-in/check-in.service.ts`, `apps/api/src/certificate/certificate.service.ts`, `apps/api/src/certificate/pdf-generator.service.ts`, `apps/api/src/events/export.service.ts`                                                    |
| **Geo & Profile District**      | `GeoUnit` hierarchy (`division`, `district`, `upazila`, `union`). `Profile` stores `divisionId`, `districtId`, `upazilaId`, `unionId` (representing the imam's primary/profile geo location), plus `category` (`USER`/`PARTNER`/`STAFF`), `is_verified_imam`, `imam_role`, `stars`, `red_flag`. Mosque/madrasa details can be stored in `Profile.metadata` / submission `data`. | `prisma/schema.prisma` (L23–L93, L239–L255), `apps/api/src/geo/geo.service.ts`, `apps/web/components/CascadingGeoSelector.tsx`                                                                                                                                                                 |
| **Admin Navigation**            | `menuGroups` in `AdminLayoutClient.tsx` renders collapsible sidebar items.                                                                                                                                                                                                                                                                                                      | `apps/web/app/admin/AdminLayoutClient.tsx`                                                                                                                                                                                                                                                     |
| **Home Page Structure**         | `apps/web/app/[locale]/page.tsx` (`force-dynamic`, `no-store`) renders `<Hero />`, `<NoticeTickerSection />`, and 9 below-the-fold sections.                                                                                                                                                                                                                                    | `apps/web/app/[locale]/page.tsx`, `apps/web/components/home/NoticeTickerSection.tsx`                                                                                                                                                                                                           |
| **i18n Structure**              | `next-intl` configured in `apps/web/i18n/request.ts` loading `apps/web/messages/bn.json` (and `en.json`).                                                                                                                                                                                                                                                                       | `apps/web/i18n/request.ts`, `apps/web/messages/bn.json`, `apps/web/messages/en.json`                                                                                                                                                                                                           |
| **Permissions & RBAC**          | `AdminUser` -> `Role` -> `Permission[]`. Controllers must use `@UseGuards(JwtAuthGuard, RolesGuard, RbacGuard)` with explicit `@Roles(...)` (checked by `route-guard-inventory.spec.ts`) and `@Permissions(...)` (checked by `RbacGuard`, with `super_admin` bypass).                                                                                                           | `prisma/schema.prisma` (L95–L127), `apps/api/src/auth/roles.guard.ts`, `apps/api/src/admin/rbac.guard.ts`, `apps/api/src/admin/permissions.decorator.ts`, `apps/api/src/auth/tests/route-guard-inventory.spec.ts`                                                                              |

---

## 2. Core Architecture & Reuse Map

A **District-Wise Imam Training Circular** is modeled as an **extension of `Event`** (`TrainingCircular.eventId @unique`), so the existing Event lifecycle, Form Builder, OTP auto-fill, Screening Engine, Selection/QR Pass, Check-In, Certificates, and Trainee Portal work automatically.

| Existing Capability                | How Circular Uses It                                                                                                                                                                                                 | Existing File(s) Touched & Why                                                                                 |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **Module Wiring**                  | Register `CircularModule` in NestJS DI container.                                                                                                                                                                    | `apps/api/src/app.module.ts` (import `CircularModule`)                                                         |
| **Event Lifecycle & Auto-Notice**  | On circular create/publish, `CircularService` calls `EventsService` & `NoticeService` public methods to create/publish the linked `Event` (`type: "IMAM_TRAINING_CIRCULAR"`) and auto-create exactly one `Notice`.   | None (reused via public service methods)                                                                       |
| **Form Builder & Submissions**     | Ships a default `"Imam Training Application"` `FormDefinition`/`FormVersion` schema; admins extend it with extra fields via `FormsService`. Public apply writes `FormSubmission` + `CircularApplication` atomically. | None (reused via `FormsService` public methods)                                                                |
| **OTP Auto-Fill & Magic Link**     | 7-step form reuses `OtpService` & `CascadingGeoSelector`; status tracking & OTP-gated edits reuse `OtpService` / `MagicLinkService`.                                                                                 | None                                                                                                           |
| **Screening & District Quotas**    | `CircularService` syncs district `seats` + eligibility (`category: imam`) into `ScreeningCriteria` and delegates screening/waitlist ranking to `ScreeningService`.                                                   | None                                                                                                           |
| **Selection, QR, Check-In, Certs** | Selected applicants receive `EventInvitation` + `QrCodeService` pass, enabling existing `/[locale]/check-in` and `CertificateService`.                                                                               | None                                                                                                           |
| **Notifications & Audit Log**      | Every status change dispatches 1 templated message via `NotificationService` + `TemplateService`; every admin mutation logs via `AuditService` (fail-closed).                                                        | None                                                                                                           |
| **Feature Flagged UI Entry**       | Mount breaking-news ticker + optional banner in 1 flagged Home slot; add 1 flagged nav link in Public Header and Admin Sidebar.                                                                                      | `apps/web/app/[locale]/page.tsx`, `apps/web/components/Header.tsx`, `apps/web/app/admin/AdminLayoutClient.tsx` |
| **Schema, Env, i18n, OpenAPI**     | Additive models/enums, `ENABLE_DISTRICT_CIRCULARS=false`, `"circular"` i18n keys, regenerated OpenAPI.                                                                                                               | `prisma/schema.prisma`, `.env.example`, `apps/web/messages/bn.json` / `en.json`, `openapi.json`                |

---

## 3. Data Model (New Additive Tables Only)

All existing tables (`Event`, `FormSubmission`, `Profile`, `GeoUnit`, `Notice`, `AuditLog`) remain **unmodified**.

1. **`TrainingCircular`**
   - `id` (UUID PK), `eventId` (String `@unique` -> `Event.id`), `noticeId` (String? -> `Notice.id`)
   - `slug` (String `@unique`), `circularNo` (String `@unique`), `title` (String), `summary` (String), `body` (String, sanitised HTML)
   - `issuedAt` (DateTime?), `pdfUrl` (String?), `generatedPdfUrl` (String?)
   - `status` (`CircularStatus`: `DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`)
   - Ticker fields (R1/R2): `showInTicker` (Boolean `@default(false)`), `tickerText` (String?), `tickerPriority` (Int `@default(0)`)
   - Subject/Rule flags (R4/R7): `allowMultipleSubjects` (Boolean `@default(false)`), `requireProfileDistrictMatch` (Boolean `@default(true)`), `allowCrossDistrictWithReview` (Boolean `@default(false)`), `allowWaitlist` (Boolean `@default(true)`), `showCounts` (Boolean `@default(true)`)
   - `createdAt`, `updatedAt`

2. **`CircularSubject`** (R4 — optional training tracks)
   - `id` (UUID PK), `circularId` (FK -> `TrainingCircular.id`), `code` (String), `titleBn` (String), `titleEn` (String?), `sortOrder` (Int `@default(0)`)
   - `@@unique([circularId, code])`

3. **`CircularDistrictAllocation`** (R1/R6/R7)
   - `id` (UUID PK), `circularId` (FK), `districtId` (FK -> `GeoUnit.id`)
   - `seats` (Int), `waitlistSeats` (Int `@default(0)`), `maxApplicationsCap` (Int?)
   - Optional overrides: `venue` (String?), `startAt` (DateTime?), `endAt` (DateTime?), `coordinatorName` (String?), `coordinatorMobile` (String?), `deadlineOverride` (DateTime?)
   - `status` (`DistrictAllocationStatus`: `OPEN`, `CLOSED`)
   - `@@unique([circularId, districtId])`

4. **`CircularSubjectQuota`** (R4 — optional per-district-per-subject seats)
   - `id` (UUID PK), `allocationId` (FK -> `CircularDistrictAllocation.id`), `subjectId` (FK -> `CircularSubject.id`), `seats` (Int)
   - `@@unique([allocationId, subjectId])`

5. **`CircularApplication`** (R3/R5/R6/R7)
   - `id` (UUID PK), `applicationNo` (String `@unique`), `circularId` (FK), `districtId` (FK -> `GeoUnit.id`), `formSubmissionId` (String `@unique` -> `FormSubmission.id`), `profileId` (FK -> `Profile.id`)
   - `profileDistrictId` (String? -> `GeoUnit.id`), `districtMismatch` (Boolean `@default(false)`)
   - `subjectIds` (String[] — selected subject IDs), `status` (`CircularApplicationStatus`: `SUBMITTED`, `UNDER_REVIEW`, `NEEDS_CORRECTION`, `SELECTED`, `WAITLISTED`, `NOT_SELECTED`, `WITHDRAWN`)
   - `statusReason` (String?), `correctionMessage` (String?), `submittedAt` (DateTime `@default(now())`), `updatedAt` (DateTime `@updatedAt`)
   - `@@unique([circularId, profileId])` (enforces one application per mobile/profile per circular)

6. **`CircularApplicationEdit`** (R5 — versioned applicant edits & diff history)
   - `id` (UUID PK), `circularApplicationId` (FK), `version` (Int), `previousData` (Json), `newData` (Json), `editedAt` (DateTime `@default(now())`)

7. **`CircularApplicationNote`** (R6 — internal admin notes)
   - `id` (UUID PK), `circularApplicationId` (FK), `adminId` (FK -> `AdminUser.id`), `note` (String), `createdAt` (DateTime `@default(now())`)

_(Seat logic: applications are accepted until the circular/district deadline; **SELECTION** enforces seats per district and optional per-subject quotas, placing overflow into district waitlist when `allowWaitlist=true`.)_

---

## 4. API List (All Guarded by `ENABLE_DISTRICT_CIRCULARS`, Returning `404` When `false`)

### Public Endpoints (`@Public()`, Rate-Limited, CAPTCHA on Apply)

- `GET /circulars/ticker` — Active ticker items ordered by `tickerPriority` & window state (`COMING_SOON`, `OPEN`, `CLOSING_SOON`; expired omitted).
- `GET /circulars` — List published circulars with open district summaries.
- `GET /circulars/:slug` — Circular detail, subjects, district allocations, and public PDF URL.
- `GET /circulars/:slug/pdf` — Download official or generated Bangla circular PDF.
- `POST /circulars/:slug/apply` — Rate-limited + Turnstile CAPTCHA verified 7-step submission (DTO `whitelist: true, forbidNonWhitelisted: true`); returns `applicationNo` & acknowledgement PDF link.
- `POST /circulars/track/request-otp` & `POST /circulars/track/status` — Track status/timeline via `applicationNo` + mobile OTP (or Magic Link).
- `PATCH /circulars/track/edit` — OTP-verified edit when window is open and status is `SUBMITTED` or `NEEDS_CORRECTION` (records `CircularApplicationEdit` diff).
- `POST /circulars/track/withdraw` — OTP-verified withdrawal (`WITHDRAWN`).
- `GET /circulars/applications/:applicationNo/acknowledgement-pdf` — OTP/token-verified Bangla acknowledgement PDF.

### Admin Endpoints (`@UseGuards(JwtAuthGuard, RolesGuard, RbacGuard)` + `@Roles(...)` + `@Permissions(...)`)

- `GET /admin/circulars` (`circular.view`) — List circulars + unread new-application count.
- `POST /admin/circulars` / `PUT /admin/circulars/:id` / `POST /admin/circulars/:id/publish` (`circular.manage`) — Create/update/publish (auto-creates 1 `Notice`, syncs `Event` + `ScreeningCriteria`).
- `PUT /admin/circulars/:id/districts` / `PATCH /admin/circulars/:id/districts/:districtId` (`circular.manage`) — Allocate seats, close/reopen/extend a single district.
- `GET /admin/circulars/:id/district-board` (`circular.view`) — District + subject counts (seats, applications, eligible, selected, waitlisted, seats left).
- `GET /admin/circulars/:id/applications` & `GET /admin/circulars/:id/applications/:appId` (`circular.view`) — Inbox (filters: circular, subject, division, district, status, date range, search) + detail drawer (answers, edit diffs, notes).
- `PATCH /admin/circulars/:id/applications/:appId/status` & `POST /admin/circulars/:id/applications/bulk` (`circular.manage`) — Status change with mandatory reason, correction request, bulk select/waitlist/reject/message.
- `POST /admin/circulars/:id/applications/:appId/notes` (`circular.manage`) — Add internal note.
- `POST /admin/circulars/:id/screen` (`circular.manage`) — Run district-quota screening via `ScreeningService`.
- `POST /admin/circulars/:id/notify-districts/preview` & `POST /admin/circulars/:id/notify-districts/send` (`circular.manage`) — Dry-run recipient count + confirmed publish broadcast to imams of allocated districts.
- `GET /admin/circulars/:id/export/csv` & `GET /admin/circulars/:id/export/pdf` (`circular.export`) — Formula-injection-safe CSV & Bangla PDF export per district/subject.

---

## 5. UI Map & Text Wireframes (Bangla via `"circular"` i18n Namespace)

### Public Pages (`apps/web/app/[locale]/circulars/`)

1. **Breaking-News Ticker (R2 — Home Top & `/circulars`):**
   ```text
   [ চলমান বিজ্ঞপ্তি ]  আস-সুন্নাহ ইমাম প্রশিক্ষণ ২০২৬ — আবেদন: ১০–২৫ ডিসেম্বর ২০২৬ (৫ দিন বাকি) [আবেদন করুন →]   |  [⏸ বিরতি]
   ```
   - Respects `prefers-reduced-motion` and `navigator.connection.saveData` (renders static list instead of marquee); pauses on hover/focus/touch; works at `360px`; zero CLS.
2. **Circulars Directory (`/circulars`) & Detail (`/circulars/[slug]`):**
   - Summary, sanitised body, official Bangla PDF download, subject badges, district seat/status table, "আবেদন করুন" CTA.
3. **Dedicated 7-Step Application Form (`/circulars/[slug]/apply`):**
   ```text
   ধাপ ১/৭: আবেদনকারীর তথ্য ও OTP  ->  ধাপ ২: ঠিকানা (বিভাগ>জেলা>উপজেলা>ইউনিয়ন) ও মসজিদ
   -> ধাপ ৩: শিক্ষা ও অভিজ্ঞতা     ->  ধাপ ৪: বিষয় নির্বাচন
   -> ধাপ ৫: কাগজপত্র (ঐচ্ছিক)    ->  ধাপ ৬: অঙ্গীকারনামা   ->  ধাপ ৭: প্রিভিউ ও জমা
   ```
   - Draft persisted locally; inline Bangla errors; success screen with `applicationNo` + acknowledgement PDF button.
4. **Applicant Status & Edit (`/circulars/track`):**
   - OTP / Magic Link login -> status timeline (`জমা হয়েছে` -> `পর্যালোচনাধীন` -> `সংশোধন প্রয়োজন` / `নির্বাচিত` / `অপেক্ষমাণ`) + Edit / Withdraw buttons.

### Admin Pages (`apps/web/app/admin/circulars/`)

1. **Circulars List (`/admin/circulars`):** Status badges, live unread new-application badge, quick publish/ticker toggles.
2. **Circular Builder (`/admin/circulars/new`, `/admin/circulars/[id]`):** Tabs: `মৌলিক তথ্য ও PDF` | `বিষয়সমূহ` | `জেলাভিত্তিক আসন` | `আবেদন ফর্ম` | `আবেদন ইনবক্স` | `জেলা বোর্ড` | `ঘোষণা ও রপ্তানি`.
3. **Applications Inbox & Detail Drawer (`/admin/circulars/[id]?tab=inbox`):** Filters (district, subject, status, date, search), bulk bar, slide-over detail drawer showing answers, edit diffs, internal notes, status + reason form.

---

## 6. Permissions, Security, Notifications, Flag, Migration & Test Plans

- **Permissions & Security:** Seed permissions `circular.view`, `circular.manage`, `circular.export`. Public apply rate-limited + Turnstile CAPTCHA; rich text sanitised via `HtmlSanitizerService`; CSV cells prefixed against `=`, `+`, `-`, `@`; every admin action calls `AuditService` (fail-closed); `stars` and `red_flag` **never** serialized in public/applicant responses.
- **Notifications:** 1 templated message per status transition (`SUBMITTED`, `UNDER_REVIEW`, `NEEDS_CORRECTION`, `SELECTED`, `WAITLISTED`, `NOT_SELECTED`, `WITHDRAWN`) via `NotificationService` + `TemplateService`. Publish notification to allocated-district imams requires dry-run preview + explicit confirmation.
- **Feature Flag (`ENABLE_DISTRICT_CIRCULARS`, default `false`):** Checked in API guard/interceptor (returns `404` when `false`), Next.js routes (`notFound()`), Home ticker slot (`null`), and Nav items (`null`).
- **Migration Plan:** Purely additive migration creating the 7 new tables + 3 enums. Zero data impact on existing rows; reversible by dropping the new tables/enums.
- **Test Plan (TDD Red-Green):**
  - Vitest unit/integration tests in `apps/api/src/circular/tests/` (flag-off 404, unique mobile/circular, district mismatch review flag, quota + waitlist, edit diff versioning, CSV formula neutralization, RBAC 403, audit log fail-closed, zero `stars`/`red_flag` leak).
  - Playwright E2E in `tests/circular/` (admin publish -> auto-Notice -> Home ticker with `360px` & reduced-motion -> 7-step OTP apply -> OTP track/edit/withdraw -> admin inbox/district board/export -> `axe` 0 serious violations).
  - Full Gate: `lint`, `typecheck`, `vitest`, Playwright suite, `test:security`, `guard:anti-mock`, `guard:tests`, `route-guard-inventory`, `openapi:check`, `prisma validate`, `migrate deploy` + `migrate diff --exit-code`, production build.

---

## 7. Risks & Mitigations

| Risk                                                 | Mitigation                                                                                                                                             |
| :--------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accidental impact on existing Events/Home/Auth       | Strict `ENABLE_DISTRICT_CIRCULARS=false` gate, additive tables only, OpenAPI diff + 25-endpoint canary check after every step.                         |
| Stale CDN/SSR cache hiding newly published circulars | Ticker/circular endpoints return `Cache-Control: no-store, max-age=0`; SSR pages use `force-dynamic`.                                                  |
| Formula injection in CSV exports                     | Escape leading `=`, `+`, `-`, `@`, `\t`, `\r` using existing `ExportService` sanitization pattern.                                                     |
| Cross-district quota confusion                       | Enforce `requireProfileDistrictMatch` default; allow cross-district only when circular enables it, auto-flag `districtMismatch=true` for admin review. |

---

## 8. Open Decisions (With Recommended Defaults)

1. **Training Format:** _(Recommended)_ One central training with district quotas, plus optional per-district venue/date/coordinator overrides.
2. **Profile-District Matching:** _(Recommended)_ Applicants apply for their `Profile.districtId` by default; applying to another district is allowed only if `allowCrossDistrictWithReview=true` and is flagged (`districtMismatch=true`) for admin review.
3. **Eligibility Rule:** _(Recommended)_ `category = imam` (imam role/verified status), enforced by `ScreeningService`.
4. **Deadline Policy:** _(Recommended)_ One global circular `applicationWindowEnd` (Asia/Dhaka), with optional per-district `deadlineOverride` extension by admin.
5. **Waitlist Policy:** _(Recommended)_ Per-district waitlist enabled by default (`allowWaitlist=true`).
6. **Official Circular PDF:** _(Recommended)_ Auto-generate a Bangla circular PDF by default, while allowing admins to upload an official PDF override.
7. **Publish Broadcast:** _(Recommended)_ Send publish notifications to imams of allocated districts **only** after an admin dry-run preview and explicit confirmation.
8. **Geographic Granularity:** _(Recommended)_ District-level quotas only for now (no upazila-level quotas).
9. **Ticker + Banner Home Touchpoint:** _(Recommended)_ Mount both the breaking-news ticker and optional circular banner inside a single flagged Home slot in `apps/web/app/[locale]/page.tsx` to satisfy both R2 and Rule B.4.
