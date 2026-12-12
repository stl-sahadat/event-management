# Tasks: Profile Management System

## Phase 1: Database Schema & Audit Logging
- [ ] Task 1.1: Update `prisma/schema.prisma` with `Profile` and `AuditLog` models.
- [ ] Task 1.2: Run migrations.
- [ ] Task 1.3: Create audit logging service/middleware.

## Phase 2: Core Profile API
- [ ] Task 2.1: Build CRUD routes for `/api/profiles`.
- [ ] Task 2.2: Add filtering (category, geo, etc.) and search to `/api/profiles`.

## Phase 3: CSV Import & Profile Merge
- [ ] Task 3.1: Create `/api/imports/upload` endpoint for CSV.
- [ ] Task 3.2: Implement `mobileNormalization` utility.
- [ ] Task 3.3: Implement `duplicateDetection` service.
- [ ] Task 3.4: Create `/api/profiles/merge` endpoint.
- [ ] Task 3.5: Implement geo-matching service and manual-fix endpoint.

## Phase 4: Privacy & Export
- [ ] Task 4.1: Update `/api/exports/profiles` to support RBAC and sensitive field filtering.

## Phase 5: Web UI
- [ ] Task 5.1: Create Profile management page in `apps/web`.
- [ ] Task 5.2: Create Import CSV page in `apps/web`.
- [ ] Task 5.3: Build Manual-fix screen in `apps/web`.
