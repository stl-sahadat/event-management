# Feature Spec: Per-Event Application Form Builder

## Overview
Build a per-event application form builder in the admin dashboard, allowing admins to create, preview, and manage complex application forms for events.

## Goals
- Admins can create forms with various field types.
- Admin features: Required flags, Bangla helper text, drag-and-drop ordering, conditional visibility rules, built-in core fields support.
- Data management: Form versioning to prevent corruption of old submission data, store answers as JSONB with indexed core columns.
- UI: Admin can build a form in under 10 minutes, responsive mobile-first rendering.
- Tech Stack: NestJS (API), Next.js (Admin UI), Prisma (Postgres/JSONB).
- Engineering: Modular architecture, strict audit logs, Bangla-first localization.

## Non-Goals
- Complex form submission workflows (e.g., approval pipelines) in this phase.

## Field Types
- Short text, Long text, Number, Dropdown, Multi-select, Radio, Checkbox, Date, Yes/No, District selector, File upload (limited), Consent checkbox.

## Data Management
- Store submission data in `FormSubmission.data` (JSONB).
- Form versioning: `FormVersion` tracks the schema structure at the time of submission.
