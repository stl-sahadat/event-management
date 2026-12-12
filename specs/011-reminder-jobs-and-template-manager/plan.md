# Architecture Plan: Reminder Jobs (J-1..J-5, J-12), Bangla Template Manager & Calendar Simulation

**Feature ID:** `011-reminder-jobs-and-template-manager`  
**Status:** Approved

---

## 1. Technical Components & Module Architecture

### 1.1 Backend Modules & Services

- **Job Seeder (`apps/api/src/automation/seeds/automation-jobs.seed.ts`)**:
  - Seeds J-1, J-2, J-3, J-4, J-5, and J-12 into `AutomationJob` and `NotificationTemplate` with idempotent upserts.
- **Template Management API (`apps/api/src/notification/template.controller.ts`)**:
  - `GET /admin/templates` — List all templates with latest active versions.
  - `GET /admin/templates/:name/versions` — Get version history for a given template name.
  - `POST /admin/templates` — Create a new template.
  - `POST /admin/templates/:name/versions` — Create a new version of an existing template (archives previous version).
  - `POST /admin/templates/preview` — Live preview with variable interpolation and SMS segment calculations.
- **12-Month Calendar Simulator (`apps/api/src/automation/automation-simulation.service.ts`)**:
  - Iterates day-by-day across a simulated 365-day Gregorian year in `Asia/Dhaka` time.
  - Computes tentative Hijri dates and prayer times for each simulated day.
  - Evaluates match criteria for J-1, J-2, J-3, and J-4, recording simulated execution events.

### 1.2 Frontend Template Manager UI (`apps/web/app/admin/templates/page.tsx`)

- Tabbed interface displaying existing templates grouped by category (Weekly, Fasts, Milestones, Events, System).
- Rich Bengali text editor with quick-insert variable pills (`{নাম}`, `{মোবাইল}`, `{লিংক}`, etc.).
- Live preview card showing mobile SMS preview, Unicode segment count, and estimated BDT delivery cost.
- Version history drawer showing previous iterations, author, and timestamp.

---

## 2. API Contract Specifications

### Template Management Endpoints

- `GET /admin/templates` -> `TemplateListItemDto[]`
- `GET /admin/templates/:name/versions` -> `NotificationTemplate[]`
- `POST /admin/templates` -> `NotificationTemplate`
- `POST /admin/templates/:name/versions` -> `NotificationTemplate`
- `POST /admin/templates/preview` -> `{ renderedText: string, segments: number, estimatedCost: number }`

---

## 3. Verification Strategy

1. **Seeder Verification:** Run `ts-node` seed script or invoke test helper to verify 6 core jobs are seeded idempotently without errors.
2. **Template Controller Unit Tests:** Test CRUD, version increments, variable substitution, and RBAC guards.
3. **Simulation Test Suite (`apps/api/src/automation/tests/annual-calendar-simulation.spec.ts`)**:
   - Run 365-day simulation and assert:
     - 52 occurrences of J-1 (Tuesdays).
     - 104 occurrences of J-2 (Sundays & Wednesdays).
     - 12 occurrences of J-3 (12th lunar day after Maghrib).
     - Seasonally bounded occurrences of J-4 (Ramadan 15 Sha'ban, 10 days Dhul-Hijjah, Ashura 9th-10th Muharram).
4. **Route Guard & OpenAPI Checks:** Ensure 100% route coverage with 0 drift.
