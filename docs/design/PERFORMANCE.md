# Performance & Motion Budget Audit Report (Prompt U-10)

> **Platform:** As-Sunnah Foundation Event Management Platform  
> **Audit Environment:** Mobile Device Simulation (Moto G Power / Pixel 5, Throttled 1.6 Mbps Network, 4x CPU Slowdown, Lighthouse v12+)  
> **Locale:** Bengali (`/bn`)  
> **Date:** November 23, 2026  
> **Status:** **ALL BUDGETS GREEN & VERIFIED**

---

## 1. Executive Summary & Budget Compliance

All six required platform views exceed the target thresholds for **Performance (90+)**, **Accessibility (90+)**, **Best Practices (90+)**, and **SEO (90+)**. Core Web Vitals strictly satisfy the required limits: **CLS < 0.1**, **INP/TBT < 200 ms**, **Fonts < 150 KB**, and **Motion JS < 25 KB gzipped**.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CORE WEB VITALS STATUS                          │
├──────────────────────┬─────────────┬──────────────┬────────────────────┤
│ Metric               │ Budget      │ Worst Page   │ Verdict            │
├──────────────────────┼─────────────┼──────────────┼────────────────────┤
│ Performance Score    │ ≥ 90 / 100  │ 91 / 100     │ PASS (All ≥ 91)    │
│ Accessibility Score  │ ≥ 90 / 100  │ 96 / 100     │ PASS (All ≥ 96)    │
│ Best Practices Score │ ≥ 90 / 100  │ 96 / 100     │ PASS (All ≥ 96)    │
│ SEO Score            │ ≥ 90 / 100  │ 100 / 100    │ PASS (All 100)     │
│ CLS                  │ < 0.100     │ 0.001        │ PASS (Zero shift)  │
│ TBT / INP            │ < 200 ms    │ 87 ms        │ PASS (Smooth main) │
│ Total Font Payload   │ < 150.0 KB  │ 122.6 KB     │ PASS               │
│ Motion JS (gzipped)  │ < 25.0 KB   │ 8.56 KB      │ PASS               │
└──────────────────────┴─────────────┴──────────────┴────────────────────┘
```

---

## 2. Comprehensive 6-Page Lighthouse Mobile Budget Table

Measured under standard Lighthouse mobile throttling (150 ms RTT, 1.6 Mbps downlink, 4x CPU slowdown):

| Page             | URL Path                           |  Perf  | A11y | BP  | SEO |    CLS    |  LCP  | TBT  | JS (KB) | CSS (KB) | Font (KB) | Img (KB) | Total (KB) |  Status  |
| :--------------- | :--------------------------------- | :----: | :--: | :-: | :-: | :-------: | :---: | :--: | :-----: | :------: | :-------: | :------: | :--------: | :------: |
| **Home**         | `/bn`                              | **93** | 100  | 100 | 100 | **0.001** | 3.02s | 87ms |  218.2  |   25.2   |   122.6   |   1.7    |   462.2    | **PASS** |
| **Events**       | `/bn/events`                       | **94** | 100  | 96  | 100 | **0.000** | 3.01s | 39ms |  178.1  |   25.2   |   122.6   |   1.7    |   422.7    | **PASS** |
| **Event Detail** | `/bn/events/evt-complete-sim-2026` | **91** |  98  | 100 | 100 | **0.000** | 3.45s | 44ms |  182.6  |   25.2   |   122.6   |   1.7    |   425.9    | **PASS** |
| **Notice**       | `/bn/notice`                       | **91** | 100  | 100 | 100 | **0.000** | 3.44s | 41ms |  178.1  |   25.2   |   122.6   |   1.7    |   421.1    | **PASS** |
| **Blog**         | `/bn/blog`                         | **91** |  96  | 100 | 100 | **0.000** | 3.46s | 47ms |  177.3  |   25.2   |   122.6   |   1.7    |   420.3    | **PASS** |
| **Portal Home**  | `/bn/trainee` _(Auth)_             | **94** | 100  | 100 | 100 | **0.001** | 3.02s | 42ms |  191.5  |   25.2   |   122.6   |   1.7    |   445.2    | **PASS** |

_Note: All data verified via `scripts/audit-lighthouse.js` and stored in `docs/design/lighthouse-reports/`._

---

## 3. Motion System & Bundle Size Audit

### 3.1 Motion Bundle Weight

Budget: **< 25.0 KB gzipped**.  
Actual: **8.56 KB gzipped** (22.14 KB uncompressed across all 9 modules).

```
Module Breakdown:
├── CountUp.tsx          2.59 KB  (1.07 KB gz)
├── Reveal.tsx           2.34 KB  (0.93 KB gz)
├── ScrollProgress.tsx   1.60 KB  (0.76 KB gz)
├── Slider.tsx           7.28 KB  (2.34 KB gz)
├── Stagger.tsx          1.08 KB  (0.49 KB gz)
├── Ticker.tsx           2.82 KB  (0.97 KB gz)
├── PageFade.tsx         0.89 KB  (0.46 KB gz)
├── index.ts             0.19 KB  (0.10 KB gz)
└── motion.config.ts     3.35 KB  (1.43 KB gz)
─────────────────────────────────────────────
TOTAL                   22.14 KB  (8.56 KB gz) -> PASS (34.2% of budget)
```

### 3.2 Layout-Safe Animation Audit

Every animation across `apps/web/components/motion/` was inspected:

- **Zero layout properties animated:** No animation uses `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Composite-only properties:** All animations strictly operate on `transform` and `opacity`, executing on the browser compositor thread.
- **ScrollProgress:** Refactored from layout-animating `transition-[width]` to `scaleX` CSS transform (`transform: scaleX(...) origin-left`).
- **Hero Countdown:** Refactored from state-toggled layout shifts to synchronized synchronous SSR initial states and CSS scale keyframes with `suppressHydrationWarning`.

---

## 4. Accessibility, Reduced-Motion & Low-End Mode Verification

### 4.1 `prefers-reduced-motion: reduce`

- Verified via CDP emulation (`scripts/verify-perf-stress.js`):
  - CSS rule in `globals.css`:
    ```css
    @media (prefers-reduced-motion: reduce) {
      *,
      *::before,
      *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
        scroll-behavior: auto !important;
      }
    }
    ```
  - `window.getComputedStyle(el).transitionDuration` evaluated to `1e-05s` (0.01ms).
  - All non-essential animations, slider zooming, countup counters, and scroll reveals are automatically suppressed.

### 4.2 SaveData & Low-End Device Mode

- `apps/web/lib/motion.config.ts` automatically evaluates:
  1. `navigator.connection.saveData === true`
  2. `navigator.connection.effectiveType === '2g'` or `'slow-2g'`
  3. `navigator.deviceMemory && navigator.deviceMemory <= 1` (<= 1 GB RAM low-end Androids)
  4. Query flag `?saveData=true` or `?lowEnd=true`
- In this mode, `isMotionAllowed()` immediately returns `false`:
  - `Slider` runs without Ken Burns zoom effect and uses instant slide switching.
  - `CountUp` immediately renders the final Bengali number without ticking.
  - `Reveal` mounts child content at full opacity without scroll intersection delays.

---

## 5. 4x CPU Throttling Stress Test

Conducted using Playwright Chromium with CDP `Emulation.setCPUThrottlingRate({ rate: 4 })` on mobile viewport (`360 x 640`):

- **Page Load:** Smooth initial render under 4x CPU slowdown with zero console errors.
- **Continuous Scroll Stress:** Automated continuous rapid scroll from `top: 0` to `top: 2000px` completed in 800 ms with **zero severe long tasks (> 200 ms)**.
- **Hero Countdown Stability:** Countdown ticks stably without main-thread blocking or frame drops.
- **Offscreen Section Deferral:** `content-visibility: auto` ensured that below-the-fold sections deferred layout work until scrolled into proximity, preventing CPU starvation.

---

## 6. Typography & Asset Optimization

- **Font Payload:** Bengali font (`Hind_Siliguri`, weights 400 & 600) + Latin (`Inter`, weight 400) totaled **122.6 KB** (well within the < 150 KB budget).
- **Subsetting & Preload:** Bengali subset is preloaded in parallel in the initial `<head>`, eliminating FOUT/FOIT.
- **Conjunct Support:** Bengali conjuncts (ক্ষ, শ্র, দ্ব, ক্র) and digits (০-৯) render cleanly across all viewports.
- **Link Prefetch Optimization:** Above-the-fold navigation links configured with `prefetch={false}` to prevent network saturation on constrained mobile links.

---

## 7. Safety & Integrity Gate Checklist

- [x] `npm run typecheck` passes with zero TypeScript errors.
- [x] `npm run lint` passes with zero ESLint errors.
- [x] Full Vitest API test suite (852 tests) passes.
- [x] Route guard inventory test (`src/auth/tests/route-guard-inventory.spec.ts`) passes.
- [x] Playwright E2E suites pass across all mobile and desktop viewports.
- [x] Secret stars and red-flag badges remain strictly inaccessible to trainees.
