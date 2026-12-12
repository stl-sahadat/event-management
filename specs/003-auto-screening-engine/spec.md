# Auto-Screening Engine and Admin UI

## Overview
Implement an automated screening engine to process 5,000 event applications in under 30 seconds and an Admin UI to manage applications, including overrides and audit logs.

## Actors
- Admin: Manages events, defines criteria, reviews screenings, handles overrides.
- System: Automatically screens applications against defined criteria, calculates ranking, generates outcomes.

## Functional Requirements
- Criteria Builder:
    - Per-event rules for:
        - Age (based on DOB in profile)
        - Education (field validation)
        - District quotas (GeoUnit check)
        - Past participation (include/exclude list)
        - Role
        - Custom answer rules (form field mapping, operators like ==, >, <, contains, value).
    - Support AND/OR group logic for complex rules.
- Screening Engine:
    - Process 5,000 applications in under 30 seconds.
    - Outcomes: Eligible, Not eligible (with Bangla/English reason code), Waitlist.
    - Ranking algorithm for eligible applicants based on points/stars.
- Admin UI:
    - Fast applicant list view with filters.
    - Bulk select applications for status updates.
    - Detail drawer for individual applicant data and history.
    - Notes field for admin comments.
    - Audit-logged overrides for any status change.
    - Diff view for re-screening results.
- Performance:
    - Backend: Optimized query performance (bulk operations, indexed lookups) for 5k/30s requirement.

## Success Criteria
- Automated screening runs for 5,000 records in under 30 seconds.
- Screening results (Eligible/Not Eligible/Waitlist) match manual validation in tests.
- All admin overrides are logged in `AuditLog` with original and new status, reason, and admin ID.
- Admin can review, filter, and override applications seamlessly.

## User Scenarios
- Admin defines criteria (e.g., Age 18-30 AND District = "Dhaka") for an upcoming event.
- System processes 5,000 applications; generates outcomes and ranks them.
- Admin views the list, filters by "Not Eligible", adds notes, and overrides an applicant to "Eligible".
- Audit logs capture the override action accurately.

## Data Entities
- ScreeningCriteria (new): ID, EventId, Rules (JSON).
- Application (new/extension): Extends FormSubmission with screening state, rank, points, reason codes.
- AuditLog (existing): Extend with specific screening/override actions.

## Assumptions
- PostgreSQL indexes are sufficient for the performance requirement.
- Existing Profile/GeoUnit data is reliable.
