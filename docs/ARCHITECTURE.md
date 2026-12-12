# System Architecture

Comprehensive architectural overview of the As-Sunnah Foundation Event Management Platform across local full-stack execution and Cloudflare edge hosting.

---

## 1. High-Level System Topology

```text
+-------------------------------------------------------------------+
|                        Client Browser / PWA                       |
|        (Desktop, Mobile Web, Auditorium Gate QR Scanner)          |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                   Next.js 16 App Router (apps/web)                |
|  - Locale Routing (bn default, /en, /ar via next-intl)            |
|  - Security Headers & Nonce CSP (middleware.ts)                   |
|  - Server Proxy Route (/api/[...path]/route.ts)                   |
+-----------------+---------------------------------+---------------+
                  |                                 |
      (Local / VPS Mode)                 (Cloudflare Edge Mode)
                  |                                 |
                  v                                 v
+-----------------------------------+  +----------------------------+
|   NestJS 11 API (apps/api :3005)  |  |  Cloudflare Edge Worker    |
|   - Express + Helmet + Compression|  |  (infra/cloudflare-api)    |
|   - BullMQ Worker (src/worker.ts) |  |  - REST JSON API           |
+--------+-----------------+--------+  +--------------+-------------+
         |                 |                          |
         v                 v                          v
+----------------+ +---------------+   +----------------------------+
| PostgreSQL 15  | | Redis 7       |   | Cloudflare D1 (SQLite Edge)|
| (Prisma ORM)   | | (Queues/OTP)  |   | (as_sunnah_event_db)       |
+----------------+ +---------------+   +----------------------------+
```

---

## 2. Frontend Subsystem (`apps/web`)

- **App Router Layout:** `app/[locale]/layout.tsx` configures self-hosted font CSS, `NextIntlClientProvider` (`Asia/Dhaka` timezone), global header (`Header.tsx`), global footer (`Footer.tsx`), and `<ScrollToTopButton />`.
- **Interactive Modules:**
  - `Hero.tsx`: Multi-slide sanctuary background carousel, pointed-arch Mihrab card, live next-event countdown, and quick event shortcut pill.
  - `GalleryClient.tsx`: Photo and video gallery with non-sticky synchronized category sidebar, year filter, 1-click inline YouTube player + modal lightbox, and 10-item incremental pagination.
  - `EventsCalendarClient.tsx`: Interactive Hijri & Gregorian monthly calendar paired with category/status filters and downloadable `.ics` / Google Calendar integrations.
  - `TraineePortal` (`/trainee/*`): Protected session portal with classes, PDF resources, field-work activity reporting, notifications, and certificates.
- **API Resolution:** Server components read `process.env.API_URL || process.env.NEXT_PUBLIC_API_URL`. Client components call relative `/api/*` endpoints routed through `app/api/[...path]/route.ts`.

---

## 3. Backend Subsystem (`apps/api`)

- **Framework:** NestJS 11 with global `ValidationPipe`, `nestjs-pino` structured logging, `@nestjs/throttler` Redis rate limiting, and Swagger OpenAPI generation (`scripts/generate-openapi.ts`).
- **Background Processing (`apps/api/src/worker.ts`):** BullMQ job queues manage scheduled reminders, bulk SMS/notification broadcasts, and automation recovery on startup.
- **Startup Guardrails:** `validateEnv()` validates required database, Redis, JWT, OTP, and storage settings before listening on port `3005` (or configured `PORT`).

---

## 4. Cloudflare Edge Integration

- **Adapter:** `@opennextjs/cloudflare` compiles `apps/web` into `.open-next/worker.js` and static `.open-next/assets`.
- **Edge Data Tier (`infra/cloudflare-api`):** Connects to Cloudflare D1 (`as_sunnah_event_db`) so all public events, articles, notices, gallery albums/videos, trainers, resources, geo hierarchy units, newsletter signups, and contact messages remain live without relying on a local PostgreSQL host.
