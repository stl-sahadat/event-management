# Tasks: Check-in PWA

## Phase 1: Setup
- [ ] T001 Initialize PWA/Next.js/NestJS project structure (if necessary)
- [ ] T002 Configure localforage and IndexedDB access in src/lib/db.ts
- [ ] T003 Setup Workbox for Service Worker in next.config.js

## Phase 2: Foundational
- [ ] T004 Implement Prisma model for CheckIn in prisma/schema.prisma
- [ ] T005 [P] Create API endpoint to receive check-in data in apps/api/src/check-in/check-in.controller.ts
- [ ] T006 [P] Implement sync service to upload queued scans in apps/api/src/sync/sync.service.ts

## Phase 3: QR Scanner (US1)
- [ ] T007 [P] Implement QR scanner component using html5-qrcode in apps/web/src/components/QRScanner.tsx
- [ ] T008 [P] Implement success/error feedback UI in apps/web/src/components/ScanResult.tsx

## Phase 4: Offline-First & Sync (US2)
- [ ] T009 Implement local queueing logic in apps/web/src/hooks/useScanQueue.ts
- [ ] T010 Implement background sync service worker in apps/web/src/service-worker.ts

## Phase 5: Manual Check-in (US3)
- [ ] T011 [P] Implement manual check-in form in apps/web/src/components/ManualCheckInForm.tsx
- [ ] T012 Implement check-in API endpoint in apps/api/src/check-in/check-in.service.ts

## Phase 6: Monitoring & Completion (US4)
- [ ] T013 Implement live counters in apps/web/src/components/Dashboard.tsx
- [ ] T014 Implement attendance report export in apps/api/src/reports/reports.controller.ts
- [ ] T015 Implement event completion logic in apps/api/src/events/events.service.ts

## Final Phase: Polish
- [ ] T016 Perform cross-cutting performance optimizations for low-end Android.
- [ ] T017 Final audit log check for security endpoints.
