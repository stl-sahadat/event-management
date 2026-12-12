# Actionable Tasks: Event-Level Management Screens

## Phase 1: Database & Backend Services
- [x] T001: Add `ApplicantNote` model to `prisma/schema.prisma` and run `npx prisma generate`
- [x] T002: Implement `EventsManagementService` with analytics aggregation logic in `apps/api/src/events/events-management.service.ts`
- [x] T003: Implement `ExportService` for UTF-8 CSV and print-ready PDF/HTML format in `apps/api/src/events/export.service.ts`
- [x] T004: Implement `EventsManagementController` with RBAC guards and audit logging in `apps/api/src/events/events-management.controller.ts`

## Phase 2: Frontend Management Components
- [x] T005: Create `EventAnalyticsDashboard` with stats cards and visual breakdowns in `apps/web/components/admin/EventAnalyticsDashboard.tsx`
- [x] T006: Create `EventExports` component for downloading CSV and print-ready Bangla PDF in `apps/web/components/admin/EventExports.tsx`
- [x] T007: Create `EventInquiriesAndNotes` component for handling questions and applicant notes in `apps/web/components/admin/EventInquiriesAndNotes.tsx`
- [x] T008: Build full event management screen at `apps/web/app/admin/events/[id]/page.tsx` with responsive layout and mobile support

## Phase 3: Integration & Verification
- [x] T009: Add unit tests for analytics and export generation in `apps/api/src/events/events-management.service.spec.ts`
- [x] T010: Perform build & lint verification across `apps/api` and `apps/web`
