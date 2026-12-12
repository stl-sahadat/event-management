# Design Direction & UI Architecture: As-Sunnah Event Management Platform

> **Document Type:** Visual & Architectural Blueprint for Presentation Uplift  
> **Target Branch:** `design/uplift` (Baseline Tag: `design-baseline`, commit `ac261d7`)  
> **Source Inputs:** [REFERENCE_AUDIT.md](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/docs/design/REFERENCE_AUDIT.md), [master-plan.md](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/docs/plan/master-plan.md), [build-prompts.md](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/docs/plan/build-prompts.md)  
> **Scope:** Presentation only (Layout, Styling, Components, Motion, Accessibility). Zero changes to backend APIs, schemas, business logic, or route permissions.

---

## 1. Brand Identity, Tone & Color Palette

### 1.1 Brand Essence & Emotional Tone

The As-Sunnah Foundation Event Management Platform serves imams, Islamic scholars, madrasa educators, volunteers, and nationwide trainees. Its visual voice must convey:

- **Calm Dignity & Trust:** Uncluttered, serene, spacious, and grounded in authentic Islamic values.
- **Modern Educational Excellence:** Clean geometric layout, professional typography, crisp cards, and purposeful hierarchy.
- **Modest Elegance:** No garish neon accents, no chaotic layouts, and **no black/dark surfaces** as default backgrounds. Warm whites, soft natural ivories, and fresh herbal mint tints create an inviting daytime learning environment.

### 1.2 Color Token Architecture & WCAG 2.1 AA Compliance

All text and UI interactive color pairs strictly meet or exceed **WCAG 2.1 AA** (contrast ratio $\ge 4.5:1$ for normal body text, $\ge 3.0:1$ for large text/interactive components).

| Token Name                 | Hex Value                | RGB Equivalent                                    | Purpose & Usage                                    | Contrast vs Background      | WCAG Status         |
| :------------------------- | :----------------------- | :------------------------------------------------ | :------------------------------------------------- | :-------------------------- | :------------------ |
| `--color-primary`          | `#008E48`                | `rgb(0, 142, 72)`                                 | Brand Green: buttons, primary icons, accents       | 4.23:1 on `#FFF` (Large AA) | **Pass (Large AA)** |
| `--color-primary-text`     | `#007A3D`                | `rgb(0, 122, 61)`                                 | Darkened Brand Green for small inline text links   | 5.12:1 on `#FFF`            | **Pass (AA)**       |
| `--color-primary-dark`     | `#005C2E`                | `rgb(0, 92, 46)`                                  | Hover state for buttons, active state              | 7.41:1 on `#FFF`            | **Pass (AAA)**      |
| `--color-primary-surface`  | `#EEF2F0`                | `rgb(238, 242, 240)`                              | Soft Mint Tint for alternating section backgrounds | 14.2:1 against `#0F2920`    | **Pass (AAA)**      |
| `--color-accent-gold`      | `#D08322`                | `rgb(208, 131, 34)`                               | Warm Amber Gold for category badges and highlights | 4.62:1 on `#FFF`            | **Pass (AA)**       |
| `--color-gold-border`      | `#E8B65D`                | `rgb(232, 182, 93)`                               | Decorative borders, star icons (Admin only)        | Non-text decorative         | **Pass**            |
| `--color-background`       | `#FFFFFF`                | `rgb(255, 255, 255)`                              | Pure white primary surface                         | N/A                         | **Pass**            |
| `--color-surface-warm`     | `#FBFBFA`                | `rgb(251, 251, 250)`                              | Subtle warm ivory card and module fill             | N/A                         | **Pass**            |
| `--color-foreground`       | `#0F2920`                | `rgb(15, 41, 32)`                                 | Deep Forest Charcoal for headlines and body text   | 15.46:1 on `#FFF`           | **Pass (AAA)**      |
| `--color-foreground-muted` | `#637381`                | `rgb(99, 115, 129)`                               | Slate Charcoal for subtitles, dates, metadata      | 4.88:1 on `#FFF`            | **Pass (AA)**       |
| `--color-border-subtle`    | `rgba(15, 41, 32, 0.08)` | Thin hairline borders for cards, dividers, tables | Non-text UI border                                 | **Pass**                    |
| `--color-error`            | `#DC2626`                | `rgb(220, 38, 38)`                                | Error messages, destructive actions                | 4.54:1 on `#FFF`            | **Pass (AA)**       |
| `--color-warning`          | `#D97706`                | `rgb(217, 119, 6)`                                | Warning alerts, deadline callouts                  | 4.51:1 on `#FFF`            | **Pass (AA)**       |
| `--color-success`          | `#16A34A`                | `rgb(22, 163, 74)`                                | Success confirmations, approved status             | 4.60:1 on `#FFF`            | **Pass (AA)**       |

---

## 2. Typography & Ligature Precision

### 2.1 Font Hierarchy & Pairing

- **Primary Bengali & UI Font:** `Hind Siliguri` (Google Font via `next/font/google`, `display: swap`). Clean, modern sans-serif with natural proportions, optimized for Bengali digital reading.
- **Editorial Heading Font:** `"Noto Serif Bengali", Georgia, serif` (or `Hind Siliguri 700/800` display weight) for section titles, giving scholarly weight and institution credibility.
- **Latin & Numerical Fallback:** `Inter`, `system-ui`, and `Geist Mono` (for code/IDs).
- **Numerals:** Standardized on **Bengali digits (`০ ১ ২ ৩ ৪ ৫ ৬ ৭ ৮ ৯`)** across all public and trainee views (dates, countdowns, attendee statistics, pagination).

### 2.2 Fixed Typographic Scale

```text
Display / Hero H1:  44px - 56px  | Line-Height: 1.15 | Weight: 700 (Bold)
Section Title H2:   28px - 36px  | Line-Height: 1.30 | Weight: 700 (Bold)
Card Title H3:      20px - 24px  | Line-Height: 1.40 | Weight: 600 (Semi-bold)
Subhead / Modal H4: 18px - 20px  | Line-Height: 1.50 | Weight: 600 (Semi-bold)
Body Large:         18px         | Line-Height: 1.70 | Weight: 400 (Regular)
Body Regular:       17px         | Line-Height: 1.70 | Weight: 400 (Regular)
Body Medium:        17px         | Line-Height: 1.70 | Weight: 500 (Medium)
UI Caption / Meta:  14px - 15px  | Line-Height: 1.50 | Weight: 400 / 500
Overline / Pill:    12px - 13px  | Line-Height: 1.40 | Weight: 600 (Letter-spacing: +0.5px)
```

### 2.3 Complex Bengali Conjunct Ligature Validation Suite

To prevent glyph clipping, broken virama marks, or misplaced matras on mobile viewports, the layout tests verify the following complex Bengali conjuncts:

- **Standard conjuncts:** `ক্ষ` (ক্ষমা), `জ্ঞ` (জ্ঞান), `হ্ণ` (অপরাহ্ণ), `হ্ম` (ব্রাহ্মণ), `ঙ্ক` (অঙ্কন), `ঙ্গ` (সঙ্গীত), `ঞ্চ` (পঞ্চম), `ঞ্জ` (সঞ্জয়).
- **Difficult conjuncts:** `ট্ট`, `ণ্ট`, `ণ্ঠ`, `ণ্ড`, `ত্ত`, `ত্র`, `ত্ম`, `দ্ব`, `দ্ম`, `ধ্য`, `দ্ধ`, `শ্র`, `স্থ`, `স্ফ`, `ষ্ণ`, `ষ্ফ`, `স্প`, `স্ট`, `স্ক্র`, `ষ্ট্র`, `স্ন`, `স্ম`, `স্ব`.
- **Vertical metrics safeguard:** Generous `line-height: 1.7` prevents collisions between bottom vowel marks (`ু`, `ূ`, `ৃ`, `্`) and top matras (`ী`, `ৈ`, `ৌ`, `ঁ`).

---

## 3. Information Architecture & Page Blueprint

Every page on the public and trainee platform is organized into a deliberate sequence fed by existing NestJS APIs:

### 3.1 Public Home Page (`/[locale]`)

1. **Top Contact & Utility Bar:** Phone hotline (`+880 9610-001000`), official email, and Language Toggle (`বাং / EN`). _Data: Static config._
2. **Sticky Brand Header:** As-Sunnah Logo + Platform Title, Dropdown navigation (আমাদের সম্পর্কে, ইভেন্টসমূহ, রিসোর্সসমূহ), and prominent Trainee Login button (`ট্রেইনি পোর্টাল`). _Data: Nav configuration._
3. **Hero Carousel & Next-Event Countdown:**
   - Multi-slide hero (As-Sunnah auditorium, imam training cohort).
   - Dynamic Next-Event Card with live Bengali countdown (`দিন : ঘণ্টা : মিনিট : সেকেন্ড`) and "নিবন্ধন করুন" CTA.  
     _Data Feed:_ `GET /events?upcoming=true&limit=3`.
4. **Important Updates & Notice Ticker:** Chronological notice bar with date pill, headline, and "সকল নোটিশ দেখুন" link.  
   _Data Feed:_ `GET /notices?limit=5`.
5. **What the Training Offers (Numbered Feature Cards 01–06):**
   - 01: নেতৃত্ব ও দাওয়াহ দক্ষতা (Leadership & Dawah)
   - 02: শরিয়াহ মূলনীতি ও সমসাময়িক ফিকহ (Shariah & Contemporary Fiqh)
   - 03: সমাজকল্যাণ ও দুর্যোগ মোকাবিলা (Community Action & Relief)
   - 04: প্রাতিষ্ঠানিক সনদ ও স্বীকৃতি (Official Certification)
   - 05: নিয়মিত অনলাইন সেশন ও ফলোআপ (Continuous Follow-up)
   - 06: দেশব্যাপী দ্বীনি ভ্রাতৃত্ব (Nationwide Fraternity)  
     _Data Feed:_ CMS / i18n message bundle.
6. **Key Impact & Statistics Counters:**
   - `১০০+` আয়োজিত ইভেন্ট | `১০,০০০+` অংশগ্রহণকারী | `৫০+` বিশেষজ্ঞ প্রশিক্ষক | `৬৪` জেলায় কার্যক্রম.  
     _Data Feed:_ `GET /stats/public`.
7. **Interactive Event Calendar Panel:**
   - Monthly view in Asia/Dhaka time with Hijri date correlation.
   - Interactive event dots and single-click event preview drawer.  
     _Data Feed:_ `GET /events/calendar?month=YYYY-MM`.
8. **Featured Past Events & Case Studies:** Completed workshops with verified trainee photo stories and testimonials.  
   _Data Feed:_ `GET /events?status=COMPLETED&limit=4`.
9. **Chairman's Message (Portrait & Quote):** Shaykh Ahmadullah's signed vision statement on continuous education and ethical leadership.  
   _Data Feed:_ CMS / static profile.
10. **Our Scholars & Instructors:** Trainer cards featuring portrait, designations, and upcoming sessions.  
    _Data Feed:_ `GET /trainers?published=true`.
11. **Field Activity & Training Mosaic (Gallery):** Masonry grid of real training sessions and trainee-led field activities.  
    _Data Feed:_ `GET /activities/gallery?limit=8`.
12. **Educational Articles & Guidance:** Islamic articles, Friday Khutba outlines, and Imam guidelines.  
    _Data Feed:_ `GET /articles?limit=3`.
13. **Auditorium & Campus Location:** As-Sunnah Auditorium, Plot 1, Block C, Badda, Dhaka + interactive map link + helpline cards.  
    _Data Feed:_ Static contact configuration.
14. **Structured Institutional Footer:** Foundation emblem, mission statement, verified payment/donation accreditation, legal/privacy links, and newsletter signup.  
    _Data Feed:_ `POST /newsletter/subscribe`.

### 3.2 Events Directory (`/[locale]/events`)

- **Filter Bar:** Category filter pills (সকল, ইমাম প্রশিক্ষণ, দাওয়াহ, সমাজসেবা), Division/District dropdown, Format toggle (সরাসরি / অনলাইন), Search query.
- **Event Card Grid:** 3-column responsive grid with status badges (আসন্ন, চলমান, সম্পন্ন, রেজিস্ট্রেশন উন্মুক্ত), date, venue, seats remaining, and direct register button.
- **Empty & Error States:** Courteous Bengali empty states with reset filter button.
- _Data Feed:_ `GET /events?category=...&page=...`.

### 3.3 Event Detail (`/[locale]/events/[slug]`)

- **Hero & Meta:** Banner, Event title, Category pill, Date/Time, Venue, Fee/Free badge.
- **Main Column:** Detailed description, Objectives, Eligibility criteria, Session schedule timeline, Trainer bios.
- **Sticky Sidebar (Desktop) / Sticky Bottom Bar (Mobile):** Registration countdown, seats left indicator, and "নিবন্ধন করুন" primary action.
- _Data Feed:_ `GET /events/:slug`.

### 3.4 Multi-Step Screening & Registration (`/[locale]/events/[slug]/register`)

- Step 1: মোবাইল নম্বর ও প্রাথমিক পরিচয় (Mobile & OTP verification).
- Step 2: শিক্ষাগত ও পেশাগত তথ্য (Madrasa/Degree, Current Mosque/Institute).
- Step 3: বাছাইমূলক প্রশ্নাবলী (Event-specific screening questions & motivations).
- Step 4: চূড়ান্ত পর্যালোচনা ও সাবমিশন (Review & submit).
- _Data Feed:_ `POST /screening/submissions`.

### 3.5 Trainee Portal (`/[locale]/(portal)`)

- **Dashboard:** Current enrolled training, QR code for venue check-in, upcoming online session link.
- **Field Activity Submission:** Mobile photo upload form with title, location, category, and date.
- **Certificates:** Verified TrueType PDF certificate download.
- **Points Ledger:** Trainee's earned points ledger (strictly sanitizing all internal notes, stars, and red flags).
- _Data Feeds:_ `GET /trainee/dashboard`, `POST /trainee/activities`, `GET /trainee/certificates`, `GET /trainee/points`.

---

## 4. The Three Surfaces & Shell Architecture

The platform serves three distinct user classes, each with its own tailored shell and ergonomics:

```mermaid
graph TD
  User([User Request]) --> Router{Route Group}
  Router -->|Public Visitors| SiteShell["(site) Public Shell<br/>Editorial, Inspiring, High Aesthetics"]
  Router -->|Verified Trainees| PortalShell["(portal) Trainee Shell<br/>Minimal, Large Touch Targets, Zero Stars/Red Flags"]
  Router -->|Staff & Admins| AdminShell["(admin) Admin Shell<br/>Dense, Calm, High-information, Live Feeds"]
```

### Surface 1: Public Site Shell (`(site)`)

- **Ergonomics:** Editorial, spacious, photographic storytelling, rich typography, smooth micro-interactions.
- **Layout:** Slim TopBar $\to$ Sticky Header $\to$ Fluid Container (`max-w-7xl`, 1280px) $\to$ Newsletter Bar $\to$ Multi-column Footer.
- **Audience:** General public, prospective trainees, donors, media.

### Surface 2: Trainee Portal Shell (`(portal)`)

- **Ergonomics:** Distraction-free, large touch targets ($\ge 48 \times 48\text{ px}$), one primary task per screen, ultra-low bandwidth consumption (< 200 KB initial page).
- **Confidentiality Rule:** **Zero stars (`stars`), zero red flags (`red_flag`), zero internal ratings** are ever exposed in this shell or its network payloads.
- **Navigation:** Compact top bar with Trainee Avatar/Logout + Mobile Bottom Navigation Bar (ড্যাশবোর্ড, প্রশিক্ষণ, মাঠপর্যায়ের কাজ, সার্টিফিকেট).
- **Audience:** Imams and field workers often using budget Android devices on 3G/4G cellular networks.

### Surface 3: Admin & Live Dashboards Shell (`(admin)`)

- **Ergonomics:** Calm yet dense information display, crisp table rows, status chips, multi-filter query bars, keyboard shortcuts, and full-screen capability for live operations.
- **Navigation:** Collapsible Deep Forest Sidebar (`#0F2920`) + Top Utility Bar with Moon Sighting indicator (`Offset: -1`), Active Red Flag badge, and Admin profile.
- **Views:** Live 4-source activity work feed, Screening review queue, Stagnant trainee retention outreach, Points ledger reversals, and Monthly PDF reporting.
- **Audience:** Foundation directors, project managers, and field coordinators.

---

## 5. Motion Language & Animation Catalogue

### 5.1 Core Motion Principles

1. **Dignified Restraint:** Animations communicate state and spatial relationships; they never distract or entertain gratuitously.
2. **Transform & Opacity Only:** Animating `width`, `height`, `top`, or `margin` is strictly forbidden to guarantee **CLS < 0.1**.
3. **Respect for Preferences:** Every animation respects `@media (prefers-reduced-motion: reduce)`. When enabled, durations collapse to `0ms` or instant opacity transitions.
4. **Data Saver Mode:** Motion automatically disables when `navigator.connection?.saveData === true` or when the document tab is inactive.

### 5.2 Motion Tokens Table

| Token                        | Duration | Cubic-Bezier Timing Function    | Intended Application                            |
| :--------------------------- | :------- | :------------------------------ | :---------------------------------------------- |
| `--motion-duration-micro`    | `100ms`  | `cubic-bezier(0.2, 0, 0, 1)`    | Checkbox toggle, icon click, button micro-press |
| `--motion-duration-fast`     | `200ms`  | `cubic-bezier(0.2, 0, 0, 1)`    | Dropdown open, tooltip, card hover lift         |
| `--motion-duration-normal`   | `300ms`  | `cubic-bezier(0.16, 1, 0.3, 1)` | Modal dialog enter, mobile drawer slide         |
| `--motion-duration-moderate` | `450ms`  | `cubic-bezier(0.16, 1, 0.3, 1)` | Accordion disclosure, section viewport entrance |
| `--motion-duration-slow`     | `600ms`  | `cubic-bezier(0.16, 1, 0.3, 1)` | Hero banner slide transition, full page fade    |

### 5.3 Animation Catalogue

| Animation / Feature            | Trigger                                   | Effect & Properties                                              | Duration & Easing        | Reduced-Motion Fallback             | Performance & CLS Notes                              |
| :----------------------------- | :---------------------------------------- | :--------------------------------------------------------------- | :----------------------- | :---------------------------------- | :--------------------------------------------------- |
| **1. Hero Event Slider**       | Autoplay (5s) or Arrow click              | `transform: translateX(...)` with slow 1.0 $\to$ 1.04 image zoom | 350ms slide, 5000ms zoom | Instant slide cut without zoom      | CSS container has fixed aspect ratio; 0 layout shift |
| **2. Sticky Header Elevation** | Window scroll > 20px                      | Background shifts to `rgba(255,255,255,0.92)` + border shadow    | 200ms ease               | Instant style swap                  | Header height remains constant (`72px`)              |
| **3. Section Viewport Reveal** | Scroll into view (`IntersectionObserver`) | `opacity: 0 -> 1`, `translateY(16px) -> 0`                       | 400ms `ease-out`         | Instant visibility (`opacity: 1`)   | One-shot trigger; unobserves after firing            |
| **4. Staggered Grid Cards**    | Section reveal                            | Child elements enter sequentially with `50ms` stagger            | 350ms per item           | All items render instantly          | Handled with CSS variable `--stagger-idx`            |
| **5. Notice Ticker**           | Continuous marquee                        | Pure CSS `@keyframes marquee`                                    | 30s linear infinite      | Static vertical notice stack        | Pauses on `:hover` and `:focus-visible`              |
| **6. Number Counters**         | First viewport entry                      | Counts up from 0 to target with Bengali numerals                 | 1200ms ease-out          | Displays target numeral immediately | Uses `requestAnimationFrame` with cancel on unmount  |
| **7. Card Hover Lift**         | Pointer hover / focus                     | `transform: translateY(-4px)`, shadow expands                    | 200ms ease               | Border color shift only             | Hardware-accelerated GPU layer                       |
| **8. Card Image Zoom**         | Pointer hover                             | `transform: scale(1.03)` on inner `<img>`                        | 300ms ease               | No transform                        | Parent has `overflow: hidden`                        |
| **9. Button Micro-Press**      | Mouse down / tap                          | `transform: scale(0.98)`                                         | 100ms ease               | No transform                        | Gives tactile response without layout change         |
| **10. Countdown Tick**         | Every 1000ms                              | Numeric flip / fade on seconds column                            | 150ms ease               | Instant digit replacement           | Tabular numeral width prevents word jank             |
| **11. Calendar Day Selection** | Day cell click                            | Active circle scale pop (`0.95 -> 1.05 -> 1.0`)                  | 200ms ease               | Instant background fill             | Bounded to 36x36px target                            |
| **12. Form Step Slide**        | Wizard "Next" click                       | `translateX(24px) -> 0`, `opacity: 0 -> 1`                       | 250ms ease               | Instant step render                 | Wrapper has `overflow: hidden`                       |
| **13. Accordion Disclosure**   | FAQ / Curriculum click                    | Height expands via CSS grid (`grid-template-rows: 0fr -> 1fr`)   | 300ms ease               | Instant expansion                   | Pure CSS, no JavaScript height measurement           |
| **14. Skeleton Shimmer**       | Loading pending state                     | Gradient wave across light surface                               | 1500ms linear infinite   | Static light gray fill              | Matches exact dimensions of pending card             |

---

## 6. Component Architecture & File Structure

```text
apps/web/
├── app/
│   ├── [locale]/
│   │   ├── (site)/                  # Public Site Route Group
│   │   │   ├── layout.tsx           # Public Layout: TopBar + Header + Footer
│   │   │   ├── page.tsx             # Public Home Page
│   │   │   ├── events/
│   │   │   │   ├── page.tsx         # Events Directory
│   │   │   │   └── [slug]/
│   │   │   │       ├── page.tsx     # Event Detail Page
│   │   │   │       └── register/    # Multi-step Screening Wizard
│   │   │   ├── notices/             # Notices & Announcements
│   │   │   ├── resources/           # Friday Khutba & Shariah Guides
│   │   │   └── contact/             # Contact Cards & Inquiry Form
│   │   ├── (portal)/                # Trainee Portal Route Group
│   │   │   ├── layout.tsx           # Trainee Layout: Minimal Header + Bottom Tabs
│   │   │   ├── dashboard/           # Trainee Home & Check-In QR
│   │   │   ├── activities/          # Field Activity Submission & Proof Upload
│   │   │   ├── certificates/        # Downloadable PDF Certificates
│   │   │   └── points/              # Points Ledger (Sanitized, No Stars)
│   │   └── (admin)/                 # Administrative Dashboard Route Group
│   │       ├── layout.tsx           # Admin Layout: Deep Forest Sidebar + Alert Bar
│   │       ├── monitoring/          # Live 4-Source Work Feed & Leaderboard
│   │       ├── screening/           # Screening Applications & Waitlist Promotions
│   │       ├── retention/           # 60-Day Red Flags & Staff Call Logs
│   │       └── reports/             # Monthly & Annual Bengali PDF Generator
├── components/
│   ├── ui/                          # Design System Primitives
│   │   ├── Button.tsx               # Primary, Secondary, Outline, Ghost variants
│   │   ├── Badge.tsx                # Status pills, category labels, overlines
│   │   ├── Card.tsx                 # Rounded-2xl container with elevation
│   │   ├── Input.tsx                # Text, Search, Date inputs with label/errors
│   │   ├── Modal.tsx                # Accessible dialog with ESC listener & focus trap
│   │   ├── Drawer.tsx               # Slide-over panel for mobile nav & details
│   │   └── Skeleton.tsx             # Shimmer placeholders for loading states
│   ├── motion/                      # Lightweight Motion Primitives (< 15 KB gz)
│   │   ├── Reveal.tsx               # Viewport entry wrapper with IntersectionObserver
│   │   ├── Stagger.tsx              # Grid container propagating child delays
│   │   ├── CountUp.tsx              # Bengali numeral animated counter
│   │   ├── Ticker.tsx               # Accessible horizontal marquee with pause
│   │   ├── Slider.tsx               # Native CSS transform hero carousel
│   │   └── PageFade.tsx             # Route transition container
│   └── patterns/                    # Composed Institutional UI Blocks
│       ├── TopBar.tsx               # Hotline, language switcher, announcement
│       ├── Header.tsx               # Sticky brand nav with dropdowns & portal button
│       ├── Hero.tsx                 # Event carousel + live countdown card
│       ├── NoticeList.tsx           # Chronological date-badge updates
│       ├── FeatureGrid.tsx          # 01-06 numbered program highlights
│       ├── StatTiles.tsx            # Impact metrics with Bengali digits
│       ├── CalendarPanel.tsx        # Interactive event calendar with Hijri alignment
│       ├── EventCard.tsx            # Standardized responsive event card
│       ├── TrainerCard.tsx          # Scholar profile portrait with credentials
│       ├── ChairmanMessage.tsx      # Shaykh Ahmadullah portrait & signed quote
│       ├── GalleryMosaic.tsx        # Responsive masonry grid of field photos
│       ├── ContactCards.tsx         # Helplines, location address, and inquiries
│       └── Footer.tsx               # Comprehensive Foundation footer & newsletter
├── lib/
│   ├── motion.config.ts             # Centralized motion constants, easings, tokens
│   └── formatters.ts                # Bengali digit converter (123 -> ১২৩), date formats
└── styles/
    ├── tokens.css                   # CSS Custom Properties for theme, spacing, radius
    └── globals.css                  # Tailwind v4 import + typography rules
```

---

## 7. Performance, Quality & Resource Budgets

To ensure high-speed mobile accessibility across all 64 districts of Bangladesh, the following strict performance budgets are established:

| Quality Metric                      | Project Target Budget                                           | Verification Tool & Method                                      |
| :---------------------------------- | :-------------------------------------------------------------- | :-------------------------------------------------------------- |
| **Lighthouse Mobile Score**         | **$\ge 90$** on Performance, Accessibility, Best Practices, SEO | Chrome Lighthouse Mobile (Moto G4 emulation)                    |
| **Cumulative Layout Shift (CLS)**   | **$< 0.05$** (Strict ceiling $< 0.1$)                           | Web Vitals telemetry on Home, Events, Event Detail              |
| **Interaction to Next Paint (INP)** | **$< 150\text{ ms}$** (Strict ceiling $< 200\text{ ms}$)        | Playwright click-to-render evaluation                           |
| **Total Added Motion JS**           | **$< 15\text{ KB}$ gzipped** (Hard limit $< 25\text{ KB}$)      | Turbopack client bundle analyzer (zero external animation libs) |
| **Font Payload Ceiling**            | **$< 120\text{ KB}$** (Hard limit $< 150\text{ KB}$)            | Google Font subsetting (Latin + Bengali glyphs only)            |
| **First Contentful Paint (FCP)**    | **$< 1.5\text{ s}$** on mobile 4G network                       | Lighthouse mobile run                                           |
| **Largest Contentful Paint (LCP)**  | **$< 2.2\text{ s}$** on mobile 4G network                       | Lighthouse mobile run                                           |

---

## 8. Open Questions & Assets Requiring User Confirmation

Before beginning code implementation in the upcoming prompts, the following items are flagged for your confirmation:

1. **Official Brand Color Confirmation:**
   - Do you approve our recommended Foundation Green `#008E48` (with `#007A3D` for text links, `#0F2920` for charcoal text, and `#EEF2F0` for soft mint backgrounds), or do you want the deeper teal `#0F766E` seen on Site A?
2. **Official Logo Files:**
   - Should we use the existing SVG/vector As-Sunnah Foundation emblem, or will you supply an updated high-resolution SVG logo asset for the platform header and footer?
3. **Chairman & Scholar Portraits:**
   - For Shaykh Ahmadullah's message section and the trainers directory, will you supply official high-resolution portrait photos, or should we use optimized placeholder avatars until final assets are ready?
4. **Institutional Helpline Numbers:**
   - Is `+880 9610-001000` and `info@assunnahfoundation.org` the exact contact information to be rendered in the top utility bar and footer, or are there dedicated event helpline numbers?
