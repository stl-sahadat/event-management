# Deployment Guide

Operational guide for running the As-Sunnah Foundation Event Management Platform locally, building production bundles, and deploying to Cloudflare.

---

## 1. Environment Variables

Configure `.env` (monorepo root / `apps/api`) and `apps/web/.env.local` based on `.env.example`.

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | API | PostgreSQL connection string |
| `REDIS_HOST`, `REDIS_PORT` | API | Redis cache and BullMQ host configuration |
| `JWT_SECRET`, `OTP_PEPPER`, `RESOURCE_SIGNING_SECRET` | API | Minimum 32-character distinct cryptographic secrets |
| `TOTP_ENCRYPTION_KEY`, `SESSION_SECRET` | API / Web | Required in `NODE_ENV=production` |
| `API_URL`, `NEXT_PUBLIC_API_URL` | Web | Upstream API base URL (`http://127.0.0.1:3005` locally or Cloudflare Worker URL in production) |
| `CLOUDFLARE_DEPLOY` | Web Build | Set to `1` during OpenNext build so `next/image` runs cleanly on edge workers |

---

## 2. Local Production-Mode Execution

```bash
# 1. Verify code quality gates
node scripts/anti-mock-guard.js
npm --workspace=apps/web run typecheck
npm --workspace=apps/web run lint -- --quiet

# 2. Build API and Next.js production bundles
npm --workspace=apps/api run build
npm --workspace=apps/web run build

# 3. Start API (:3005) and Web (:3004 accessible across LAN)
npm --workspace=apps/api run dev
npx --workspace=apps/web next start -H 0.0.0.0 -p 3004
```

---

## 3. Cloudflare Edge Deployment

### Step A: Provision & Seed Cloudflare D1 Edge API (`infra/cloudflare-api`)
```bash
cd infra/cloudflare-api
../../node_modules/.bin/wrangler d1 execute as_sunnah_event_db --remote --file=schema.sql --config=wrangler.jsonc -y
../../node_modules/.bin/wrangler d1 execute as_sunnah_event_db --remote --file=seed.sql --config=wrangler.jsonc -y
../../node_modules/.bin/wrangler deploy --config=wrangler.jsonc
```

### Step B: Build & Deploy `apps/web` via OpenNext Cloudflare
```bash
cd apps/web
CLOUDFLARE_DEPLOY=1 \
  API_URL="https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev" \
  NEXT_PUBLIC_API_URL="https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev" \
  ../../node_modules/.bin/opennextjs-cloudflare build

../../node_modules/.bin/wrangler deploy

# Optional: Refresh Cloudflare Pages clean URL gateway (https://as-sunnah-event-management.pages.dev)
cd ../../infra/cloudflare-pages
../../node_modules/.bin/wrangler pages deploy public --branch=main
```

---

## 4. Post-Deployment Verification Checklist

1. `GET /` (`bn`), `GET /en`, and `GET /ar` return `200 text/html` with localized content and zero `/bn` canonical leaks.
2. `GET /events`, `GET /events/calendar`, and `GET /events/archive` render live event cards and calendar grids.
3. `GET /gallery` and `GET /gallery?tab=videos` render albums, photos, and working inline video triggers.
4. `GET /api/events`, `GET /api/articles`, `GET /api/notices`, and `GET /api/gallery/albums` return `200 application/json` through `/api/[...path]`.
5. All static images under `/images/*`, `/assets/*`, and self-hosted fonts under `/fonts/*` return `200 OK`.
