# As-Sunnah Foundation Event Management Platform

Enterprise-grade, Bangla-first event, training workshop, khutbah library, auditorium check-in, and automated follow-up platform built for **As-Sunnah Foundation**. Powered by **Next.js 16 (App Router)**, strict **TypeScript**, **Tailwind CSS v4**, **NestJS 11**, **Prisma ORM**, **PostgreSQL**, **Redis / BullMQ**, and **Cloudflare Workers + D1 Edge Runtime**.

---

## Technical Documentation Index

| Document | Responsibility |
| :--- | :--- |
| [docs/AI_DEVELOPER_GUIDE.md](./docs/AI_DEVELOPER_GUIDE.md) | Stakeholder profile, engineering rules, repository map, and AI onboarding |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Monorepo system topology, Next.js SSR, NestJS modules, and Cloudflare edge architecture |
| [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) | PostgreSQL Prisma ORM schema, Cloudflare D1 edge schema, and entity relationships |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | Local development, Docker services, production gates, and Cloudflare edge deployment |
| [docs/SECURITY_SPECS.md](./docs/SECURITY_SPECS.md) | Admin JWT + TOTP 2FA, passwordless trainee OTP/magic links, CSP, and anti-mock CI guards |

---

## Key Architectural Highlights

1. **Multilingual Public Portal (Bangla, English, Arabic):** Clean root URLs (`/`, `/events`, `/gallery`, `/blog`, `/notice`, `/resources`, `/about`, `/contact`) plus `/en/*` and `/ar/*` localized routing with self-hosted Bangla, English, and Arabic fonts (`Noto Sans Bengali`, `Bornomala`, `Hind Siliguri`, `Noto Serif`, `UbuntuSans`, `PublicSans`, `Amiri`).
2. **Event & Circular Lifecycle Management:** Upcoming events calendar (Gregorian and Hijri), past training archive, online application forms with status tracking, and auditorium QR pass check-in (`/check-in`).
3. **Trainee & Administrative Portals:** Passwordless trainee onboarding via OTP and 128-bit CSPRNG smart magic links (`/trainee/*`, `/magic/*`), alongside role-gated administration (`/admin/*`) with TOTP two-factor authentication.
4. **Media Gallery & Digital Khutbah Library:** Categorized photo albums, inline + theater YouTube video playback, 10-item incremental pagination, and searchable PDF khutbah/resource library (`/resources`).
5. **Cloudflare Edge Ready:** Preconfigured with `@opennextjs/cloudflare` (`apps/web`) and a dedicated Cloudflare Workers + D1 Edge API (`infra/cloudflare-api`) for global edge delivery.

---

## Repository Directory Tree

```text
event-management/
|-- README.md                         Executive overview, quick start, documentation index
|-- package.json                      Turborepo monorepo workspace root scripts
|-- prisma.config.ts                  Prisma configuration
|-- prisma/
|   |-- schema.prisma                 PostgreSQL data model definitions
|   |-- migrations/                   SQL database migrations
|   |-- data/                         Administrative hierarchy dataset (Division -> Union)
|   |-- seed.ts                       Baseline database seed script
|-- apps/
|   |-- api/                          NestJS 11 API + BullMQ background worker
|   |-- web/                          Next.js 16 App Router frontend + OpenNext Cloudflare config
|-- packages/
|   |-- shared/                       Shared DTOs, mobile E.164 normalizer, env validator
|-- infra/
|   |-- cloudflare-api/               Cloudflare Workers + D1 Edge REST API (schema, seed, worker)
|-- docs/
|   |-- AI_DEVELOPER_GUIDE.md
|   |-- ARCHITECTURE.md
|   |-- DATABASE_SCHEMA.md
|   |-- DEPLOYMENT_GUIDE.md
|   |-- SECURITY_SPECS.md
|-- scripts/                          Anti-mock CI guard, OpenAPI generator, DB backup/restore
|-- tests/                            End-to-end and security Playwright suites
```

---

## Quick Start

### Prerequisites
- Node.js `>= 20`
- PostgreSQL `15+` and Redis `7+` (or Docker Compose)

### Local Development
```bash
# 1. Install dependencies
npm install

# 2. Copy environment template and configure secrets
cp .env.example .env

# 3. Start PostgreSQL and Redis containers (optional if installed locally)
docker compose up -d postgres redis

# 4. Run database migrations and seed data
npx prisma generate
npx ts-node prisma/seed.ts

# 5. Start API (port 3005) and Web (port 3004)
npm run dev
```

### Live Cloudflare Edge Endpoints
- **Clean Public Portal (Cloudflare Pages):** `https://as-sunnah-event-management.pages.dev`
- **Web Worker Backend (`@opennextjs/cloudflare`):** `https://as-sunnah-event-management.on-page-demo-ecommerce-website-01.workers.dev`
- **Edge API Worker (`D1`):** `https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev`

### Verification & Edge Deployment
```bash
# Verify anti-mock guard, typecheck, lint, and production build
node scripts/anti-mock-guard.js
npm --workspace=apps/web run typecheck
npm --workspace=apps/web run lint -- --quiet
npm --workspace=apps/api run build
npm --workspace=apps/web run build
```

---

## License & Ownership

Copyright (c) 2026 As-Sunnah Foundation & Md. Sahadat Hossain. All rights reserved.
