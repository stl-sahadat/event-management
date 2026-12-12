# Profile Management System

## Overview
Implement a comprehensive profile management system for the Event Management & Follow-up Platform, covering admin CRUD, batch imports, profile merging, and privacy-aware exports.

## Actors
- Admin: Manages profiles, imports, and merges.
- Export Officer: Export profiles with restricted access to sensitive fields.

## Functional Requirements
- Admin CRUD: View, create, update, delete profiles with filtering (category, geo-location, events attended, status, red flag, stars) and search (name, mobile).
- CSV/Excel Import:
    - UI for column mapping.
    - Mobile normalisation (+8801XXXXXXXXX).
    - Duplicate detection by mobile number.
    - Merge rules for duplicates.
    - Geo matching by name with manual-fix screen.
    - Dry-run report.
- Profile Merge Workflow: Handle mobile number changes (OTP/admin-approved) with audit logging.
- Privacy-aware Export: RBAC-based field exclusion (stars, internal notes).

## Success Criteria
- Imports are completed with >95% accuracy in matching.
- Admin can filter 10,000+ profiles in <2 seconds.
- Audit logs capture all manual overrides, merges, and exports.
- Privacy-aware export correctly restricts sensitive fields for unauthorized roles.

## User Scenarios
- Admin imports 1,000 trainees, identifies 50 duplicates, fixes 10 geo-location mismatches in manual-fix screen.
- Export Officer downloads trainees report; sensitive fields (stars, internal notes) are hidden.
- Trainee changes mobile number; Admin approves merge with audit log created.

## Data Entities
- Profile
    - ID, Name, Mobile, Category, GeoLocation, Status, RedFlag (bool), Stars (int), InternalNotes
- AuditLog
    - ID, Action, Entity, Timestamp, ChangedBy, OldValue, NewValue

## Assumptions
- Mobile numbers are the primary unique identifier.
- OTP verification service is available (assumed).
- RBAC system is available.
