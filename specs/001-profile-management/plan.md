# Implementation Plan: Profile Management System

## Phase 1: Database Schema & Audit Logging
- [ ] Define Profile & AuditLog models in `prisma/schema.prisma`.
- [ ] Implement audit logging utility/middleware for API requests.

## Phase 2: Core Profile API
- [ ] Implement CRUD endpoints for profiles.
- [ ] Add filtering and search functionality to the API.

## Phase 3: CSV Import & Profile Merge
- [ ] Implement CSV parsing and validation logic.
- [ ] Implement mobile number normalization service.
- [ ] Develop duplicate detection & merge logic.
- [ ] Create manual-fix service for geo-matching.
- [ ] Implement dry-run import report functionality.
- [ ] Implement profile merge workflow with audit logging.

## Phase 4: Privacy & Export
- [ ] Implement RBAC-aware export functionality.
- [ ] Ensure sensitive fields are excluded for restricted roles.

## Phase 5: Web UI
- [ ] Create profile list & detail view with filters/pagination.
- [ ] Implement CSV import UI with mapping interface.
- [ ] Build manual-fix screen for geo-mismatches.

## Phase 6: Testing
- [ ] Unit tests for import, normalization, and merge logic.
- [ ] Integration tests for API endpoints.
- [ ] E2E test with 1,000-row sample.
