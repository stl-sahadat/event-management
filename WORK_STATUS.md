# WORK STATUS — EVAN MANAGEMENT (`sahadat`)

> AI Token-Saver Continuity Map: Read ONLY this file first. Jump straight to exact file paths & commands below without scanning the codebase.

## Live Environments & Device
- **Cloudflare Pages (Live Web):** `https://as-sunnah-event-management.pages.dev` (Worker `858c688a-5dad-499d-b257-ccd335a725aa`)
- **Cloudflare Edge API:** `https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev` (Version `94d23df3-5370-439a-904f-0781beb7b32e`)
- **Localhost / LAN:** `http://localhost:3004` / `http://10.13.130.119:3004` (NestJS API `:3005`)
- **USB Android Test Device (`adb`):** `754851d7` (`23122PCD1I`, `1220x2712`, `adb -s 754851d7 reverse tcp:3004 tcp:3004`)
- **GitHub Repo (`origin main`):** `https://github.com/stl-sahadat/event-management`

## Quick-Lookup Architecture Map (Read Only Needed Target)
- **Layout, Fonts & SSR Messages:** `sahadat/apps/web/app/[locale]/layout.tsx` (active-locale-only JSON), `sahadat/apps/web/components/LocaleSwitchProvider.tsx`
- **Global CSS & 2GB RAM Mobile GPU Rules:** `sahadat/apps/web/app/globals.css` (strips mobile `backdrop-blur-*`, idle animations, permanent `will-change`; uses `content-visibility: auto`)
- **Motion / Low-RAM Gate:** `sahadat/apps/web/lib/motion.config.ts` (`deviceMemory <= 2` = light mode), `sahadat/apps/web/components/motion/Reveal.tsx`, `Stagger.tsx`, `Ticker.tsx`
- **Main Header / Drawer / Hero / Notice Ticker:** `sahadat/apps/web/components/Header.tsx`, `Hero.tsx`, `NoticeTickerSection.tsx`
- **Events & Event Detail:** `sahadat/apps/web/app/[locale]/events/page.tsx`, `events/[id]/page.tsx`, `components/events/EventSubNav.tsx`, `EventsArchiveClient.tsx`
- **Gallery (Photos & Swipeable Years Videos):** `sahadat/apps/web/components/gallery/GalleryClient.tsx`
- **Notice Board:** `sahadat/apps/web/components/notice/NoticeListClient.tsx` (no category filter, unified list, unboxed inline links)
- **QR Check-in & Gate Auth:** `sahadat/apps/web/app/[locale]/check-in/page.tsx` (Bangla UI, custom As-Sunnah gate dropdown, Gate Operator login/logout)
- **Trainee Portal & Error UI:** `sahadat/apps/web/app/[locale]/trainee/layout.tsx` (mobile `"মূল সাইট"` button + dual-tone footer SVGs), `page.tsx`, `classes/page.tsx`, `profile/page.tsx`, `login/page.tsx`, `[locale]/error.tsx`, `app/global-error.tsx`
- **Edge API (D1 Worker):** `sahadat/infra/cloudflare-api/src/index.ts`

## Completed Milestones
- Fixed `/trainee` crash (`isSubmitted`), points sync (`১৮০ পয়েন্ট`), `/trainee/profile` identity + trainings + devices, `/trainee/classes` 1-line non-cramped tabs, mobile `"মূল সাইট"` header button, dual-tone bottom nav icons.
- Fixed mobile home notice ticker (rectangular card, zero dots), `/events` duplicate subnav, `/events/archive` left alignment, `/gallery` swipeable year row, `/notice` filter removal, `/check-in` Bangla localization + custom gate popup + operator login/logout.
- **2GB RAM Performance Optimization:** Deleted 12 unused `public/` assets, compressed JPEGs (`37M -> 4.2M`), trimmed SSR i18n JSON (`~53KB` saved), disabled heavy mobile blurs & GPU layers.

## Exact Commands (Run From `sahadat/`)
- **Checks:** `node scripts/anti-mock-guard.js && cd apps/web && npx tsc --noEmit && npx eslint --quiet app components lib`
- **Deploy Edge API:** `cd infra/cloudflare-api && ../../node_modules/.bin/wrangler deploy --config=wrangler.jsonc`
- **Deploy Web Worker:** `cd apps/web && CLOUDFLARE_DEPLOY=1 API_URL=https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev NEXT_PUBLIC_API_URL=https://as-sunnah-event-api.on-page-demo-ecommerce-website-01.workers.dev ../../node_modules/.bin/opennextjs-cloudflare build && ../../node_modules/.bin/wrangler deploy`
- **Localhost Rebuild & Start:** `cd apps/web && npm run build && npx next start -H 0.0.0.0 -p 3004`

## Pending Decisions (Execute Only When User Confirms)
1. **Event Detail Back Link & Apply Popup (`apps/web/app/[locale]/events/[id]/page.tsx`):** Move `"← সকল ইভেন্টে ফিরে যান"` up near banner top + open Slide-Up/Modal form on `"এখনই আবেদন করুন"` click.
2. **Standalone Trainee Signup Queue:** Optional dedicated registration form submitting to Admin `Pending Approval` before OTP login.
