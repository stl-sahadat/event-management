# As-Sunnah Foundation Event Management Platform — Design System & Implementation Guide

> **Version:** 1.0.0 (Uplift Finalized)  
> **Status:** Production Ready (`design-uplift-done`)  
> **Compliance:** WCAG 2.1 AA / Section 508 / 100% Tokenized  
> **Primary Audience:** Frontend Developers, UI Designers, QA Engineers

---

## ⭐️ Design Quality Bar (Mandatory for Every Feature Prompt)

Every future feature prompt must satisfy these 7 non-negotiable quality criteria:

1. **Existing Design System Only:** Build all UI using existing component library primitives (`components/ui/`) and motion components (`components/motion/`).
2. **Zero Arbitrary Styles:** Never use arbitrary visual values or raw hex colors (`[#...]`). 100% of styling must use design tokens.
3. **Complete States:** Provide loading skeletons (`Skeleton`), empty states (`EmptyState`), field & form error states, and responsive mobile (360px) layouts.
4. **Bangla-First via i18n:** All user-facing copy must be rendered via i18n dictionaries (`next-intl`), zero hardcoded English text on public or trainee views.
5. **Accessibility Clean:** Zero critical and zero serious `axe-core` violations; 44px (public) / 48px (trainee) touch targets; visible focus rings.
6. **Motion Restraint:** Motion strictly governed by `motion.config.ts`, respecting `prefers-reduced-motion` and `saveData` (composite-only `transform` and `opacity`).
7. **Visual Verification:** Always capture before/after visual snapshots at 360px and 1440px viewports.

---

## 1. Design Tokens (Single Source of Truth)

All styling tokens originate in [`apps/web/styles/tokens.css`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/apps/web/styles/tokens.css) and are mapped into the Tailwind v4 runtime through `@theme inline` in [`apps/web/app/globals.css`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/apps/web/app/globals.css). Hardcoded or arbitrary hex colors (`[#...]`) are strictly prohibited in application code.

### 1.1 Color Palette & Contrast Ratios

| Token Name                  | CSS Variable                | Hex / Value | Tailwind Class                   | Contrast on White / Surface | WCAG Compliance |
| :-------------------------- | :-------------------------- | :---------- | :------------------------------- | :-------------------------- | :-------------- |
| Primary Forest Green        | `--color-primary`           | `#007A3D`   | `bg-primary`, `text-primary`     | 5.45:1 (on White)           | WCAG AA Pass    |
| Primary Dark (Active/Hover) | `--color-primary-dark`      | `#005C2E`   | `bg-primary-dark`                | 7.41:1 (on White)           | WCAG AAA Pass   |
| Primary Deep (Footers)      | `--color-primary-deep`      | `#002B15`   | `bg-primary-deep`                | 13.82:1 (on White)          | WCAG AAA Pass   |
| Primary Surface (Card Tint) | `--color-primary-surface`   | `#EEF2F0`   | `bg-primary-surface`             | —                           | Background      |
| Primary Light (Pill Fill)   | `--color-primary-light`     | `#CEF5E3`   | `bg-primary-light`               | —                           | Pill Fill       |
| Accent Gold (Secondary)     | `--color-secondary`         | `#B45309`   | `bg-secondary`, `text-secondary` | 5.80:1 (on White)           | WCAG AA Pass    |
| Gold Border / Ornament      | `--color-gold-border`       | `#D97706`   | `border-gold-border`             | 3.20:1 (UI Component)       | WCAG AA Pass    |
| Gold Surface Tint           | `--color-gold-surface`      | `#FEF7EC`   | `bg-gold-surface`                | —                           | Surface Fill    |
| Crisp White Background      | `--color-background`        | `#FFFFFF`   | `bg-background`                  | —                           | Base Surface    |
| Warm Ivory Card Fill        | `--color-surface-warm`      | `#FBFBFA`   | `bg-surface-warm`                | —                           | Card Fill       |
| Subtle Grey Section Fill    | `--color-surface-subtle`    | `#F4F6F5`   | `bg-surface-subtle`              | —                           | Section Fill    |
| Deep Forest Charcoal Text   | `--color-foreground`        | `#0F2920`   | `text-foreground`                | 15.46:1 (on White)          | WCAG AAA Pass   |
| Slate Charcoal Subtitles    | `--color-foreground-muted`  | `#4B5563`   | `text-foreground-muted`          | 6.96:1 (on Subtle)          | WCAG AA Pass    |
| Secondary Metadata Text     | `--color-foreground-subtle` | `#4B5563`   | `text-foreground-subtle`         | 5.40:1 (on White)           | WCAG AA Pass    |
| Structural Border           | `--color-border`            | `#E2E8F0`   | `border-border`                  | 3.10:1 (UI Outline)         | WCAG AA Pass    |
| Focus Ring Outline          | `--color-border-focus`      | `#007A3D`   | `ring-primary`                   | > 5.00:1                    | WCAG AA Pass    |

#### Semantic State Tokens

| State                   | Foreground Token           | Surface Token                    | Purpose                                      | Contrast Ratio |
| :---------------------- | :------------------------- | :------------------------------- | :------------------------------------------- | :------------- |
| **Success**             | `text-success` (`#15803D`) | `bg-success-surface` (`#F0FDF4`) | Approvals, Check-in Success, Verified Badges | 4.79:1         |
| **Warning**             | `text-warning` (`#B45309`) | `bg-warning-surface` (`#FFFBEB`) | Closing Soon, Urgent Notices, Expirations    | 4.84:1         |
| **Error / Destructive** | `text-error` (`#B91C1C`)   | `bg-error-surface` (`#FEF2F2`)   | Form Errors, Disqualified, Revoked Sanad     | 5.91:1         |
| **Info**                | `text-info` (`#0369A1`)    | `bg-info-surface` (`#F0F9FF`)    | General Advisories, Documentation Info       | 5.12:1         |

---

### 1.2 Typography & Scale (Bangla-First)

The typography stack is loaded with `next/font/google` with selective weight preloading, `display: swap`, and Bengali subsetting (< 130 KB total font budget).

- **Headings & Display:** `Noto Serif Bengali` / `Hind Siliguri` (Weights 600, 700)
- **Body & UI Text:** `Hind Siliguri` (Weights 400, 500, 600)
- **Numbers / Monospace:** `Inter` (tabular figures `tnum` for timestamps and IDs)
- **Line-Height Rule:** Body text enforces `line-height: 1.7` (e.g. `leading-[1.7]` or `--leading-base: 29px` on `17px` font size) to prevent collisions between Bengali vowel signs (_matras_) and conjuncts (_juktakkhors_ such as ক্ষ, শ্র, দ্ব, ক্র).

| Scale Step      | Font Size   | Line Height    | CSS Variable                | Usage                                        |
| :-------------- | :---------- | :------------- | :-------------------------- | :------------------------------------------- |
| **Display 2XL** | 36px – 48px | 1.2            | `--text-3xl` / `--text-4xl` | Hero Event Headlines, Major Landing Titles   |
| **Heading XL**  | 28px – 32px | 1.3            | `--text-2xl`                | Section Headers, Modal Titles                |
| **Heading LG**  | 20px – 24px | 1.4            | `--text-xl`                 | Card Titles, Drawer Headers                  |
| **Heading MD**  | 18px        | 1.5            | `--text-lg`                 | Sub-card Headers, Stat Tile Labels           |
| **Body Base**   | **17px**    | **1.7 (29px)** | `--text-base`               | **Standard Reading Body, Articles, Notices** |
| **Body SM**     | 14px        | 1.6 (22px)     | `--text-sm`                 | Secondary Metadata, Form Field Labels        |
| **Caption XS**  | 12px        | 1.5 (18px)     | `--text-xs`                 | Badge Text, Footer Legal, Timestamps         |

---

### 1.3 8px Spatial Grid System

All layouts, margins, paddings, and component heights adhere to an 8px base grid (with a 4px half-step for micro-elements):

| Grid Step | Pixel Value | Tailwind Utility           | Standard Usage                               |
| :-------- | :---------- | :------------------------- | :------------------------------------------- |
| `0.5`     | 4px         | `p-1`, `gap-1`             | Micro-padding inside badges and icon buttons |
| `1`       | 8px         | `p-2`, `gap-2`             | Spacing between small tags and input icons   |
| `1.5`     | 12px        | `p-3`, `gap-3`             | Input field internal vertical padding        |
| `2`       | 16px        | `p-4`, `gap-4`             | Standard card internal padding (mobile)      |
| `3`       | 24px        | `p-6`, `gap-6`             | Standard card padding (desktop), grid gaps   |
| `4`       | 32px        | `p-8`, `gap-8`             | Section gap, large feature card spacing      |
| `6`       | 48px        | `py-12`, `mb-12`           | Public section vertical padding (mobile)     |
| `10`      | 80px        | `py-20`, `section-padding` | Public section vertical padding (desktop)    |

---

## 2. Component Library Catalog

All reusable components are located in [`apps/web/components/ui/`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/apps/web/components/ui/) and [`apps/web/components/motion/`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/apps/web/components/motion/).

### 2.1 UI Component Index & Contracts

| Component           | Path                                  | Key Props                                                                                                      | Accessibility Contract                                                        |
| :------------------ | :------------------------------------ | :------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `Button`            | `components/ui/Button.tsx`            | `variant` (`primary`, `secondary`, `outline`, `ghost`, `danger`), `size` (`sm`, `md`, `lg`), `loading`, `icon` | Min height 44px (48px for `lg`), visible focus ring, aria-busy during loading |
| `IconButton`        | `components/ui/IconButton.tsx`        | `icon`, `aria-label`, `variant`, `size`                                                                        | `aria-label` required, min 44x44px touch target                               |
| `Input`             | `components/ui/Input.tsx`             | `label`, `error`, `helperText`, `startIcon`, `endIcon`                                                         | Bound to `id`/`htmlFor`, `aria-invalid`, `aria-describedby`                   |
| `Textarea`          | `components/ui/Textarea.tsx`          | `label`, `error`, `rows`, `charCount`                                                                          | Visible focus outline, character counter announcer                            |
| `Select`            | `components/ui/Select.tsx`            | `options`, `value`, `onChange`, `label`, `error`                                                               | Full keyboard arrow navigation, screen-reader announced                       |
| `Checkbox`          | `components/ui/Checkbox.tsx`          | `checked`, `onChange`, `label`, `error`                                                                        | Native accessible checkbox with styled high-contrast SVG checkmark            |
| `Radio`             | `components/ui/Radio.tsx`             | `name`, `options`, `value`, `onChange`                                                                         | WAI-ARIA radio group keyboard pattern (Arrow keys)                            |
| `Switch`            | `components/ui/Switch.tsx`            | `checked`, `onChange`, `label`                                                                                 | `role="switch"`, `aria-checked`                                               |
| `DatePicker`        | `components/ui/DatePicker.tsx`        | `value`, `onChange`, `minDate`, `maxDate`                                                                      | Tab-navigable calendar grid, Bengali numerals supported                       |
| `Card`              | `components/ui/Card.tsx`              | `variant` (`default`, `elevated`, `outline`, `interactive`), `padding`                                         | Semantic `div` or `article`, subtle border, shadow-card                       |
| `Badge`             | `components/ui/Badge.tsx`             | `variant` (`primary`, `success`, `warning`, `error`, `neutral`), `size`                                        | High-contrast text on tint surface, aria-label                                |
| `Tabs`              | `components/ui/Tabs.tsx`              | `items`, `activeTab`, `onChange`                                                                               | `role="tablist"`, `aria-selected`, Left/Right Arrow nav                       |
| `Modal`             | `components/ui/Modal.tsx`             | `isOpen`, `onClose`, `title`, `children`                                                                       | Focus trap (`useFocusTrap`), `Escape` key close, `role="dialog"`              |
| `Drawer`            | `components/ui/Drawer.tsx`            | `isOpen`, `onClose`, `position` (`left`, `right`, `bottom`)                                                    | Focus trap, mobile swipe-to-dismiss, backdrop click                           |
| `Toast`             | `components/ui/Toast.tsx`             | `type` (`success`, `error`, `info`), `message`, `duration`                                                     | `role="status"` / `aria-live="polite"`                                        |
| `Table`             | `components/ui/Table.tsx`             | `columns`, `data`, `sortColumn`, `onSort`, `stickyHeader`                                                      | `role="table"`, sortable headers with keyboard Enter/Space                    |
| `Pagination`        | `components/ui/Pagination.tsx`        | `currentPage`, `totalPages`, `onPageChange`                                                                    | Bengali digits, aria-current="page", prev/next buttons                        |
| `Breadcrumb`        | `components/ui/Breadcrumb.tsx`        | `items: { label, href }[]`                                                                                     | `nav aria-label="Breadcrumb"`, structured list markup                         |
| `Accordion`         | `components/ui/Accordion.tsx`         | `items: { title, content }[]`, `multiple`                                                                      | CSS Grid row height animation, `aria-expanded`                                |
| `EmptyState`        | `components/ui/EmptyState.tsx`        | `title`, `description`, `icon`, `action`                                                                       | Clean SVG graphic, warm Bengali messaging, action button                      |
| `Skeleton`          | `components/ui/Skeleton.tsx`          | `className`, `variant` (`text`, `circle`, `rect`)                                                              | Subtle shimmer wave, reduced-motion static placeholder                        |
| `Spinner`           | `components/ui/Spinner.tsx`           | `size`, `color`, `label`                                                                                       | `role="status"`, hidden fallback text for screen readers                      |
| `StatTile`          | `components/ui/StatTile.tsx`          | `number`, `label`, `subtext`, `icon`                                                                           | Big readable numbers, Bengali numeral conversion                              |
| `SectionHeader`     | `components/ui/SectionHeader.tsx`     | `badge`, `title`, `subtitle`, `centered`                                                                       | Institutional ornament pill, H2 serif display title                           |
| `PatternBackground` | `components/ui/PatternBackground.tsx` | `opacity`, `variant` (`arabesque`, `geometric`)                                                                | Static vector Islamic geometric repeat, zero CLS                              |

---

### 2.2 Motion Leaf Components

All motion components in `components/motion/` are client leaf components. They do **not** fetch data internally and automatically disable themselves under `prefers-reduced-motion` or `saveData`:

- **`Reveal`**: IntersectionObserver fade-up animation for section entrances.
- **`Stagger`**: Staggers children entrances with 60ms delay intervals.
- **`CountUp`**: Bengali digit numeric incrementer with 1.2s duration and ease-out curves.
- **`Ticker`**: Smooth horizontal marquee or vertical news rotator. Pauses automatically on hover, keyboard focus, and when the browser tab is hidden. Falls back to static accessible list under reduced motion.
- **`Slider`**: Touch and swipe-enabled carousel. Autoplays at 6s intervals with pause-on-hover/focus. **First slide is strictly un-animated on SSR to guarantee optimal Largest Contentful Paint (LCP)**.
- **`PageFade`**: Smooth route transition fade.
- **`ScrollProgress`**: Hardware-accelerated header reading progress bar using `transform: scaleX()` (zero layout repaint).

---

## 3. Motion System & Global Control

### 3.1 Timing & Easings (`apps/web/lib/motion.config.ts`)

| Token     | Duration | Cubic Bezier Curve              | Usage                                      |
| :-------- | :------- | :------------------------------ | :----------------------------------------- |
| `instant` | `0ms`    | `linear`                        | Preferred reduced-motion fallback          |
| `fast`    | `150ms`  | `cubic-bezier(0.4, 0, 0.2, 1)`  | Micro-interactions (hover, active, toggle) |
| `normal`  | `250ms`  | `cubic-bezier(0.4, 0, 0.2, 1)`  | Dropdown menus, drawer transitions, tabs   |
| `relaxed` | `350ms`  | `cubic-bezier(0.0, 0, 0.2, 1)`  | Card reveals, modal zoom, page fades       |
| `slow`    | `600ms`  | `cubic-bezier(0.0, 0, 0.2, 1)`  | Major section scroll reveals               |
| `counter` | `1200ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | StatTile numeric count-up                  |

### 3.2 The Golden Rule of Layout Animations

> [!CAUTION]
> **NEVER animate layout properties.** Properties like `width`, `height`, `margin`, `padding`, `top`, `left`, `bottom`, and `right` trigger browser reflows and degrade performance on low-end mobile devices.
> Strictly animate composite-only properties: **`transform`** (`translate3d`, `scale`) and **`opacity`**.

---

### 3.3 How to Disable Motion Globally

The motion system provides three layers of automated and manual suppression:

#### Layer 1: Native CSS Suppression

In [`apps/web/app/globals.css`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/apps/web/app/globals.css):

```css
@media (prefers-reduced-motion: reduce) {
  *,
  ::before,
  ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

#### Layer 2: The `useMotionOk()` React Hook

In any client component, import `useMotionOk` from `@/lib/motion.config`:

```tsx
import { useMotionOk } from "@/lib/motion.config";

export function AnimatedWidget() {
  const motionOk = useMotionOk();

  if (!motionOk) {
    // Render static, immediate layout
    return <div className="opacity-100 transform-none">...</div>;
  }

  return <div className="transition-all duration-300 ...">...</div>;
}
```

`useMotionOk()` automatically returns `false` if any of the following are true:

1. User OS has `prefers-reduced-motion: reduce`.
2. Browser sends `saveData: true` (Network Data Saver mode).
3. Low-end device detected (`navigator.deviceMemory <= 1` GB or `effectiveType === '2g'`).
4. URL contains query parameter `?saveData=true` or `?motion=false`.

#### Layer 3: Programmatic Global Override

Developers can force motion off across the entire runtime by updating the motion state in `apps/web/lib/motion.config.ts`:

```typescript
export const MOTION_ENABLED = false; // Disables all JS-driven motion hooks
```

---

## 4. Design Do's & Don'ts

### Do:

- **Do use Bengali numerals** (`toBengaliDigits()`) for all counts, dates, prices, seat capacities, and phone numbers in public and trainee experiences.
- **Do ensure visible keyboard focus rings** on all interactive elements: `focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none`.
- **Do adhere to touch target minimums**:
  - Public desktop/tablet: >= **44px** height and width.
  - Trainee portal mobile: >= **48px** height and width for thumb-friendly one-tap use by imams and educators.
- **Do use semantic status badges**: Green for approved/valid, Amber for pending/urgent, Red for closed/revoked.
- **Do load Google Maps and video clips lazily** (click-to-load) to preserve mobile data and initial bundle speed.

### Don't:

- **Never expose internal evaluation metrics**: Trainee portal pages and public views must **NEVER** display secret star ratings (`rating`), flags (`red_flag`), internal notes, or ranking calculations.
- **Never hardcode arbitrary CSS colors**: Never use `text-[#2D5A27]`, `bg-[#FFFDF9]`, or `border-[#E5DFD5]`. Use design tokens (`text-primary`, `bg-surface-warm`, `border-border`).
- **Never animate layout dimensions**: Never animate `height` directly; use CSS Grid `grid-template-rows: 0fr -> 1fr` transitions for accordions and drawers.
- **Never show raw English error strings**: Trainee and public forms must present clear, polite Bengali validation errors (e.g. _"অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর লিখুন"_).

---

## 5. Developer Guide: How to Build a New Page

Follow this template when creating a new page to maintain 100% aesthetic, accessibility, and architectural consistency.

### Step 1: Create the Server Component Page

Place your page under `apps/web/app/[locale]/your-page/page.tsx`:

```tsx
import React from "react";
import { getTranslations } from "next-intl/server";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Card } from "@/components/ui/Card";
import { Stagger } from "@/components/motion/Stagger";
import { Reveal } from "@/components/motion/Reveal";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function NewFeaturePage({ params }: PageProps) {
  const { locale } = await params;
  const t = await getTranslations("NewFeature");

  // Fetch data from NestJS API
  const apiUrl = process.env.API_URL || "http://localhost:3001";
  const res = await fetch(`${apiUrl}/new-feature`, {
    next: { revalidate: 60 },
  });
  const items = res.ok ? await res.json() : [];

  return (
    <div className="section-padding bg-background min-h-screen">
      <div className="container-site">
        {/* 1. Breadcrumbs */}
        <Breadcrumb
          items={[
            { label: "হোম", href: `/${locale}` },
            { label: "নতুন ফিচার", href: `/${locale}/your-page` },
          ]}
        />

        {/* 2. Section Header */}
        <SectionHeader
          badge="আস-সুন্নাহ ফাউন্ডেশন"
          title="নতুন প্রোগ্রামের বিবরণ"
          subtitle="দ্বীনি শিক্ষা ও মানবকল্যাণে আমাদের নতুন উদ্যোগের বিস্তারিত তথ্য জেনে নিন।"
          centered
        />

        {/* 3. Staggered Content Grid */}
        <Stagger
          delayStep={60}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8"
        >
          {items.map((item: any) => (
            <Card
              key={item.id}
              variant="interactive"
              className="p-6 bg-surface-warm border-border flex flex-col justify-between"
            >
              <div>
                <span className="text-xs font-bold text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
                  {item.category}
                </span>
                <h3 className="text-xl font-bold font-serif text-foreground mt-3 mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-foreground-muted leading-relaxed line-clamp-3">
                  {item.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-xs text-foreground-muted font-mono">
                  {item.date}
                </span>
                <a
                  href={`/${locale}/your-page/${item.id}`}
                  className="text-sm font-bold text-primary hover:text-primary-dark transition-colors flex items-center gap-1 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded px-2 py-1 min-h-[44px]"
                >
                  বিস্তারিত →
                </a>
              </div>
            </Card>
          ))}
        </Stagger>
      </div>
    </div>
  );
}
```

---

## 6. Verification & Quality Checklist

Before submitting any new feature or pull request, run the canonical validation commands:

1. **Token Consistency Check:**  
   `grep -rn "\[#" apps/web/app/ apps/web/components/`  
   _(Must return 0 arbitrary hex color matches)._
2. **Accessibility Audit:**  
   `node scripts/audit-axe-full.js`  
   _(Must report 0 critical and 0 serious Axe violations across all public, trainee, and admin pages)._
3. **Type Safety & Linting:**  
   `npm run typecheck && npm run lint`  
   _(Must pass with zero TypeScript errors and zero ESLint warnings)._
4. **End-to-End Suite:**  
   `npx playwright test --config apps/web/playwright.config.ts`  
   _(All 57 test scenarios must pass)._
5. **Backend Regressions:**  
   `npm --prefix apps/api run test -- --run`  
   _(All 852 Vitest unit and integration tests must pass)._
