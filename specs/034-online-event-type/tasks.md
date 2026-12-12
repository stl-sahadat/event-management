# Tasks: 034 Online Event Type

- [ ] **Phase 1: Database Schema & Synchronization**
  - [ ] T001: Extend `Event` model in `prisma/schema.prisma` with `isOnline`, `meetingPlatform`, `meetingUrl`, `meetingPassword`, `autoCreateMeeting`, `recordingUrl`, `recordingNotes`
  - [ ] T002: Run `npx prisma7 db push && npx prisma7 generate` to update PostgreSQL and client types

- [ ] **Phase 2: Meeting Provisioner & Event Integration**
  - [ ] T003: Implement `MeetingProvisionerService` in `apps/api/src/events/meeting-provisioner.service.ts` supporting Jitsi, Zoom, and Meet room provisioning
  - [ ] T004: Enhance `EventsService` and `EventsManagementService` to auto-provision virtual rooms on online event creation/update and manage `recordingUrl`
  - [ ] T005: Register `MeetingProvisionerService` in `EventsModule`

- [ ] **Phase 3: Online Attendance & Trainee Portal Access**
  - [ ] T006: Implement tracked join endpoint (`GET /events/:id/join`) in `EventsController` for auto-attendance logging and live room redirection
  - [ ] T007: Expose `recordingUrl` and meeting join details in trainee portal event view for enrolled participants

- [ ] **Phase 4: Digital Certificate Issuance for Online Participants**
  - [ ] T008: Implement `issueOnlineEventCertificates` in `CertificateService` and expose admin trigger endpoint in `EventsManagementController` or `CertificateController`

- [ ] **Phase 5: Automated Testing & Verification**
  - [ ] T009: Author unit and integration tests `apps/api/src/events/tests/online-event.spec.ts` covering meeting auto-creation, attendance recording, recording access, and certificate generation
  - [ ] T010: Update route guard inventory test `apps/api/src/auth/tests/route-guard-inventory.spec.ts` and regenerate `docs/routeguards.md`
  - [ ] T011: Run anti-mock guard check (`node scripts/anti-mock-guard.js`)
  - [ ] T012: Run full regression test suite ensuring 100% green tests
  - [ ] T013: Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
  - [ ] T014: Commit all artifacts and code to `feat/034-online-event-type`
