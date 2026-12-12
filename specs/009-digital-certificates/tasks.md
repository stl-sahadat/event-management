# Tasks: Digital Certificates (ডিজিটাল সনদপত্র ও ভেরিফিকেশন সিস্টেম)

**Feature Branch:** `specs/009-digital-certificates`  
**Related Spec:** `specs/009-digital-certificates/spec.md`  
**Related Plan:** `specs/009-digital-certificates/plan.md`

---

## Phase 1: Database Schema & Migration
- [x] T1.1: Define `CertificateStatus` enum, `CertificateTemplate` model, and `Certificate` model in `prisma/schema.prisma`.
- [x] T1.2: Add relations on `Profile` (`certificates`) and `Event` (`certificates`, `certificateTemplates`).
- [x] T1.3: Run `npx prisma7 db push` and `npx prisma7 generate` to update database schema and Prisma Client.
- [x] T1.4: Add seed data for default As-Sunnah Foundation certificate template.

## Phase 2: PDF Generation Engine & Core Certificate Service
- [x] T2.1: Implement certificate number generator (`ASF-CERT-YYYY-XXXXX`).
- [x] T2.2: Implement template placeholder interpolation supporting Bangla fields (`{{trainee_name}}`, `{{event_title}}`, etc.).
- [x] T2.3: Implement embedded QR code generation linking to `/verify/${certificateNumber}`.
- [x] T2.4: Implement HTML-to-PDF generation engine using headless Chrome with embedded `Noto Sans Bengali` Unicode font for complex Bengali conjuncts (`প্রশিক্ষণ`, `আস-সুন্নাহ`, `সম্মাননা`, `উত্তীর্ণ`, `সার্টিফিকেট`).
- [x] T2.5: Implement bulk issuance for completed event attendees (`/check-in/:eventId/complete` and admin bulk endpoint).
- [x] T2.6: Implement certificate re-issue (increments version, updates date, re-renders PDF) and certificate revoke (marks status `REVOKED`, records reason).
- [x] T2.7: Implement public verification service returning minimal data (`traineeName`, `eventTitle`, `issueDate`, `status`, `revocationReason`).

## Phase 3: API Controller & Trainee Service Integration
- [x] T3.1: Create `CertificateController` with endpoints for admin template CRUD, bulk generation, re-issue, revoke, and public verification `GET /certificates/verify/:number`.
- [x] T3.2: Create PDF stream/download endpoint `GET /certificates/:id/pdf` and `GET /certificates/number/:number/pdf`.
- [x] T3.3: Integrate `TraineeService.getCertificates` with the database `Certificate` model and provide PDF download URL.
- [x] T3.4: Integrate `CheckInService.completeEvent` with `CertificateService.issueEventCertificates`.

## Phase 4: Frontend UI
- [x] T4.1: Create public verification page at `apps/web/app/[locale]/verify/[number]/page.tsx` and configure rewrite `/verify/:number` -> `/bn/verify/:number` in `next.config.ts`.
- [x] T4.2: Update trainee portal certificates page at `apps/web/app/[locale]/trainee/certificates/page.tsx` to display real certificates with direct PDF download.
- [x] T4.3: Create admin certificate management and template configuration page at `apps/web/app/admin/certificates/page.tsx`.
- [x] T4.4: Add navigation link to admin sidebar layout in `apps/web/app/admin/layout.tsx`.

## Phase 5: Verification & Testing
- [x] T5.1: Unit tests for certificate service: number generation, template interpolation, Bengali PDF generation, re-issue, and revoke.
- [x] T5.2: E2E Playwright tests verifying template management, trainee PDF download, and public verification page from QR code link.
