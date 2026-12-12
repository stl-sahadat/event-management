# AI Developer Guide

Operational handbook and persistent architectural reference for engineering teams and AI coding assistants working on the As-Sunnah Foundation Event Management Platform.

---

## 1. Principal Stakeholder & Communication Rules

- **Principal Stakeholder:** Md. Sahadat Hossain (`stl-sahadat`)
- **Preferred Address:** `Sahadat vai` or `Sir`
- **Primary Language:** Respond in Bengali when prompted in Bengali; preserve clear bilingual (Bangla + English + Arabic) support across user-facing routes.
- **Zero-Emoji Policy:** Never include emojis in UI components, headings, buttons, code comments, or documentation files. Use inline vector SVGs (`Iconly3D` / crisp SVG paths) instead.

---

## 2. Core Technical Stack

- **Monorepo Orchestrator:** npm workspaces + Turborepo (`turbo.json`)
- **Frontend (`apps/web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `next-intl` v4, `@ducanh2912/next-pwa`
- **Backend (`apps/api`):** NestJS 11, Express, Prisma ORM (`@prisma/adapter-pg`), Redis (`ioredis`), BullMQ, Helmet, Pino logger
- **Shared Package (`packages/shared`):** Environment production safeguards (`env.validator.ts`), mobile normalization, shared TypeScript contracts
- **Edge Deployment (`apps/web` + `infra/cloudflare-api`):** `@opennextjs/cloudflare` + Cloudflare Workers with Static Assets + Cloudflare D1

---

## 3. Architectural Map

| Path | Responsibility |
| :--- | :--- |
| `apps/web/app/[locale]/` | Multilingual public routes (`/`, `/events`, `/gallery`, `/blog`, `/notice`, `/resources`, `/privacy`, `/terms`, `/about`, `/contact`, `/check-in`, `/verify/[number]`) |
| `apps/web/app/[locale]/trainee/` | Passwordless trainee portal (`dashboard`, `classes`, `resources`, `certificates`, `field-work`, `notifications`, `profile`, `login`) |
| `apps/web/app/admin/` | Administrative portal (`events`, `circulars`, `imams`, `trainers`, `gallery`, `articles`, `notices`, `resources`, `broadcasts`, `reports`, `settings`, `audit-logs`) |
| `apps/web/app/api/[...path]/route.ts` | Unified server-side proxy forwarding `/api/*` requests to `API_URL` across local and Cloudflare edge runtimes |
| `apps/web/components/` | Modular UI blocks grouped by domain (`home/`, `events/`, `gallery/`, `blog/`, `notice/`, `about/`, `admin/`, `ui/`) |
| `apps/api/src/` | NestJS domain modules (`auth`, `events`, `articles`, `notices`, `gallery`, `resources`, `trainers`, `check-in`, `magic-links`, `automation`, `broadcasts`) |
| `infra/cloudflare-api/` | Cloudflare D1 schema (`schema.sql`), live snapshot seed (`seed.sql`), and D1 REST Worker (`src/index.ts`) |

---

## 4. Visual & Routing Conventions

- **Clean Slash Routes:** Default Bangla locale omits `/bn` prefix via Next.js `middleware.ts` and `next.config.ts` rewrites (`/`, `/events`, `/gallery`, `/blog`, `/notice`, `/resources`). English and Arabic use `/en/*` and `/ar/*`.
- **Card System:** Unified `rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]` containers over `--off-white: #F7F9F8`.
- **Interactive Styling:** `.photo-zoom` (`scale(1.06)`) on content photos, `.btn-glint-primary` for primary gradient CTAs, and `.btn-sweep-emerald` for secondary detail actions.

---

## 5. Quality & Verification Workflow

Before committing or deploying any update, execute all verification gates:

```bash
node scripts/anti-mock-guard.js
npm --workspace=apps/web run typecheck
npm --workspace=apps/web run lint -- --quiet
npm --workspace=apps/api run build
npm --workspace=apps/web run build
```
