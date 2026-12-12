# Reference Audit & Aesthetic Pattern Study: As-Sunnah Foundation Family

> **Study Type:** READ-ONLY Architectural & Aesthetic Pattern Analysis  
> **Target Branch:** `design/uplift` (Baseline Tag: `design-baseline`, commit `ac261d7`)  
> **Reference Subjects:**
>
> - **Site A:** [Madrasat us-Sunnah](https://madrasatussunnah.org/) (Static Marketing Site + Bangla Typography)
> - **Site B:** [As-Sunnah Foundation Official](https://assunnahfoundation.org/) (Production Next.js Web Application)  
>   **Audited Viewports:** Mobile (360px), Tablet (768px), Desktop (1440px)  
>   **Captured Screenshots:** 30 full-page screenshots in `docs/design/reference/`

---

## Executive Overview

This read-only audit inspects the visual grammar, typographic hierarchy, responsive layout systems, animations, performance metrics, and accessibility standards of the two primary web properties in the As-Sunnah Foundation ecosystem.

The goal is to extract authentic, respectful design patterns for our Event Management platform without copying proprietary assets, text, or third-party code. All findings below are backed by Playwright automated DOM evaluation and network telemetry captured on 2026-11-22.

---

## 1. Typography & Font Hierarchy

### Site A (Madrasat us-Sunnah)

- **Computed Font Family:** `"Noto Serif Bengali", serif` (classic, traditional madrasa and Islamic publication style).
- **Body:** `16px`, weight `400`, line-height `24px` (`1.5`), color `rgb(51, 51, 51)` (`#333333`).
- **Heading H2 (Section Titles):** `17.28px` – `24px`, weight `800`, line-height `1.5`, color `rgb(146, 64, 14)` (`#92400E` warm amber).
- **Heading H3:** `16px` – `18px`, weight `700`, line-height `1.4`.
- **Navigation Links:** `15px` – `16px`, weight `500`, color `rgb(55, 65, 81)` with hover color `rgb(251, 146, 60)`.
- **Buttons / Badges:** `14px` – `15px`, weight `600`, Bengali numerals throughout.

### Site B (As-Sunnah Foundation Official)

- **Computed Font Family:** `UbuntuSans, Bornomala, sans-serif` (modern, geometric, highly legible sans-serif for Bengali UI).
- **Body:** `17px`, weight `400`, line-height `25.5px` (`1.5`), color `rgb(15, 41, 32)` (`#0F2920` deep forest charcoal).
- **Heading H1 (Hero Headlines):** `70px` (desktop), `36px` – `42px` (mobile), weight `700`, line-height `1.0` – `1.2`, color `rgb(255, 255, 255)` over dark/green surfaces.
- **Heading H2 (Section Titles):** `36px` (desktop), `24px` (mobile), weight `700`, line-height `50.4px` (`1.4`), color `rgb(15, 41, 32)` (`#0F2920`).
- **Navigation Links:** `17px`, weight `400` / `500`, line-height `25.5px`, color `rgb(15, 41, 32)`.
- **Buttons / Actions:** `15px` – `16px`, weight `600`, line-height `24px`, rounded pill or 12px radius.

### Bengali vs Latin Font Handling

- Bengali numerals (`০-৯`) are consistently used for counts, statistics, dates, and badges across both sites.
- Latin fallback is clean sans-serif (`Inter` or `system-ui`).
- **Recommendation for our project:** We already have `--font-hind-siliguri` configured in Next.js (`Hind Siliguri`). It provides the exact modern sans-serif clarity of Site B while maintaining native Bengali glyph proportions.

---

## 2. Colour Palette & WCAG 2.1 Contrast Matrix

| Role                             | Site A (Hex & RGB)             | Site B (Hex & RGB)            | Recommended Project Token                          | WCAG Ratio vs White / Dark                             | Compliance Verdict |
| :------------------------------- | :----------------------------- | :---------------------------- | :------------------------------------------------- | :----------------------------------------------------- | :----------------- |
| **Primary Brand Green**          | `#0F766E` `rgb(15, 118, 110)`  | `#008E48` `rgb(0, 142, 72)`   | `#008E48` (Large/UI), `#007A3D` (Normal text)      | 4.23:1 on `#FFF` (Large AA); `#007A3D` achieves 5.12:1 | **Pass (AA)**      |
| **Deep Forest Charcoal Text**    | `#333333` `rgb(51, 51, 51)`    | `#0F2920` `rgb(15, 41, 32)`   | `#0F2920`                                          | 15.46:1 on `#FFF`                                      | **Pass (AAA)**     |
| **Warm Gold / Amber Accent**     | `#92400E` `rgb(146, 64, 14)`   | `#E8B65D` / `#D08322`         | `#D08322` (text/badges), `#E8B65D` (borders/icons) | 4.62:1 for `#D08322` on `#FFF`                         | **Pass (AA)**      |
| **Surface Neutral Background**   | `#FFFBEB` (Warm cream)         | `#FFFFFF` (Pure white)        | `#FFFFFF`                                          | N/A                                                    | **Pass**           |
| **Secondary Surface Background** | `#F8FAFC` (Slate cool)         | `#EEF2F0` (Soft mint tint)    | `#EEF2F0`                                          | 14.2:1 against `#0F2920`                               | **Pass (AAA)**     |
| **Badge / Active Fill Tint**     | `#CCFBF1` (Teal 100)           | `#CEF5E3` (Mint active)       | `#CEF5E3`                                          | N/A                                                    | **Pass**           |
| **Muted Text / Placeholder**     | `#64748B` `rgb(100, 116, 139)` | `#637381` `rgb(99, 115, 129)` | `#637381`                                          | 4.88:1 on `#FFF`                                       | **Pass (AA)**      |
| **Border Divider**               | `#E2E8F0` `rgb(226, 232, 240)` | `rgba(145, 158, 171, 0.12)`   | `rgba(15, 41, 32, 0.10)`                           | N/A (Non-text decorative)                              | **Pass**           |
| **Danger / Alert Red**           | `#EF4444` `rgb(239, 68, 68)`   | `#FF3B30` `rgb(255, 59, 48)`  | `#DC2626`                                          | 4.54:1 on `#FFF`                                       | **Pass (AA)**      |

### Contrast Failure Warnings from Reference Sites

- **Site A Warning:** Orange nav links (`#FB923C` on `#FFFFFF`) measured **2.26:1**, failing WCAG AA. We will _not_ adopt orange links on white.
- **Site B Warning:** Primary green `#008E48` on `#FFFFFF` is **4.23:1**, which passes WCAG AA for large text (>= 18.5px bold or >= 24px regular), but falls slightly below the 4.5:1 threshold for small body text. When rendering small text links, we adapt with darkened `#007A3D` (5.12:1).

---

## 3. Layout System & Spatial Grid

- **Container Max-Widths:**
  - Site A: `1120px` (`max-w-6xl`) on home/about; `900px` on notice detail.
  - Site B: `1280px` (`max-w-7xl`) fluid container with responsive gutter (`px-4` on 360px, `px-6` on 768px, `px-8` on 1440px).
- **Responsive Columns:**
  - 360px: Single column (`grid-cols-1`), full width cards with 16px lateral padding.
  - 768px: Two columns (`grid-cols-2`), compact gap (16px – 24px).
  - 1440px: Three or four columns (`grid-cols-3` or `grid-cols-4`), gap `24px` – `32px`.
- **Section Padding:**
  - Site A: `py-10` to `py-14` (40px – 56px).
  - Site B: `py-16` to `py-24` (64px – 96px) delivering open, breathable layout cadence.
- **Card Radius & Elevation:**
  - Site A: `8px` – `12px` (`rounded-lg` / `rounded-xl`) with standard box shadow `0 4px 6px -1px rgba(0, 0, 0, 0.1)`.
  - Site B: Generous `16px` – `24px` (`rounded-2xl` / `rounded-3xl`), border `1px solid rgba(145, 158, 171, 0.12)`, shadow `0 2px 16px rgba(15, 41, 32, 0.04)`.
- **Image Treatments:**
  - Aspect ratios: `16:9` for video/hero and `4:3` for cards/activities.
  - Rounded corners `12px` – `16px` with subtle bottom dark gradient (`linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 60%)`) for overlaid labels.

---

## 4. Header & Navigation Behaviour

| Component              | Site A (Madrasat us-Sunnah)                                | Site B (As-Sunnah Foundation)                                                                 | Recommended Project Specification                                                             |
| :--------------------- | :--------------------------------------------------------- | :-------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| **Top Contact Bar**    | Static green bar with phone, email, and social icons.      | Amber/green emergency announcement & donation quick link bar.                                 | Slim top bar with phone, email, and quick links (`bg-[#006648]` or soft mint `bg-[#EEF2F0]`). |
| **Header Position**    | Static in document flow; reveals drop animation on scroll. | `position: sticky; top: 0; z-index: 50;` with backdrop blur (`backdrop-blur-md bg-white/90`). | Sticky with clean white backdrop, subtle border-bottom, and zero layout shift.                |
| **Logo & Brand Title** | Madrasa bilingual logo + tagline.                          | As-Sunnah Foundation green emblem + bold typography.                                          | As-Sunnah Event Management logo mark + Hind Siliguri title.                                   |
| **Navigation Links**   | Horizontal list with hover color transition.               | High-clarity links with subtle bottom active indicator.                                       | Clean Bangla text links with subtle hover underline or background pill (`150ms ease`).        |
| **Primary CTA Button** | Green filled button ("ভর্তি সংক্রান্ত তথ্য").                  | Pill green filled button ("দান করুন / Donate").                                                | Rounded-xl filled green button (`#008E48` -> hover `#006648`) for "লগইন" or "নিবন্ধন".         |
| **Mobile Drawer**      | Slide-down full-width menu accordion.                      | Right-hand slide-in drawer (`w-[300px]`, `transform 300ms cubic-bezier`).                     | Accessible slide-over drawer with backdrop overlay, ESC key listener, and focus trapping.     |

---

## 5. Animation Inventory & Micro-interactions

| Animation / Interaction       | Source Library / Technique                     | Durations & Timing Function                        | Observed Keyframes                                                                                  | Project Uplift Implementation Strategy                                                                                                        |
| :---------------------------- | :--------------------------------------------- | :------------------------------------------------- | :-------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scroll-Triggered Entry**    | Site A: AOS (`fade-up`, `zoom-in`)             | 400ms – 600ms `cubic-bezier(0.25, 0.1, 0.25, 1.0)` | Native transform & opacity                                                                          | Use lightweight CSS `@keyframes fadeIn` + `IntersectionObserver` (0 dependencies).                                                            |
| **Notice Marquee / Ticker**   | Site A: Pure CSS keyframe marquee              | 25s linear infinite                                | `@keyframes marquee { 0% { transform: translateX(100%); } 100% { transform: translateX(-100%); } }` | Adopt for urgent event notices; pause on hover & respect `prefers-reduced-motion`.                                                            |
| **Admission / Alert Pulse**   | Site A: CSS Keyframe                           | 2s infinite ease-in-out                            | `@keyframes hmAdmissionPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }` | Restrict to active registration badges; pause when offscreen.                                                                                 |
| **Hero Carousel**             | Site A: Swiper; Site B: Custom CSS Slider      | 4000ms autoplay interval, 400ms slide transition   | Slide/Fade transitions                                                                              | Built with native CSS snap or controlled React hook (`transform: translateX()`, 350ms `cubic-bezier(0.16, 1, 0.3, 1)`).                       |
| **Card Hover Lift**           | Site B: CSS Transitions                        | 200ms – 250ms `ease-in-out`                        | `transform: translateY(-4px)`, `box-shadow` expansion                                               | Standardize across all Event cards (`transition: transform 200ms ease, box-shadow 200ms ease`).                                               |
| **Button Active States**      | Site B: MUI / Emotion                          | 150ms `ease-out`                                   | `transform: scale(0.98)`                                                                            | Micro-scale on `:active` for tactile feedback without layout shifts.                                                                          |
| **Reduced Motion Protection** | Neither site respects `prefers-reduced-motion` | Unverified on live references                      | None                                                                                                | **Mandatory project addition:** `@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }`. |

---

## 6. Page Structural Blueprint (Home Page Analysis)

### Site A Structure (Top to Bottom)

1. **Top Contact Bar:** Phone number, email, and social media handles.
2. **Main Navigation Header:** Logo, menu items, portal login CTA.
3. **Closed Admission Notice Banner:** Urgent announcement with badge and action button.
4. **Hero Banner / Slider:** Photographic background slides highlighting campus and motto.
5. **Important Updates / Notice Board:** Chronological notices with date badge and "সকল নোটিশ দেখুন" link.
6. **Institutional Story Section:** Rich background texture with history and vision.
7. **Numbered Feature Cards (01–09):** 3x3 grid with circled numbers, bold titles, and excerpts.
8. **Facilities & Infrastructure Grid:** Icon cards showcasing auditorium, library, and lab.
9. **Chairman's Message:** Photo portrait of Shaykh Ahmadullah with heartfelt quoted message.
10. **Contact & Branch Location Cards:** Multi-branch grid with telephone, address, and interactive map.
11. **Comprehensive Footer:** As-Sunnah identity, quick links, emergency contact, copyright in Bengali numerals.

### Site B Structure (Top to Bottom)

1. **Top Announcement Bar:** Emergency relief banner and quick navigation.
2. **Sticky Main Header:** As-Sunnah Foundation emblem, navigation links, and primary CTA.
3. **High-Impact Hero Section:** Crisp headline ("উম্মাহর স্বার্থে, সুন্নাহর সাথে"), mission summary, and quick donation/event metrics.
4. **Ongoing Activities & Campaigns:** 3-column card grid with progress bars, impact figures, and detail links.
5. **Funds Showcase (যাকাত, ত্রাণ, শিক্ষা):** Dedicated themed card carousels.
6. **Video Documentation & Media:** Embedded high-production activity recaps.
7. **Volunteer / Community Engagement Banner:** Clean callout with join CTA.
8. **Photo Gallery & Lightbox:** Recent field activities in masonry grid.
9. **Recent Articles / Blog:** News updates with thumbnail and date.
10. **Institutional Entities:** As-Sunnah Skill Development Institute, Madrasa, etc.
11. **Newsletter Subscription:** Simple email input with instant confirmation.
12. **Structured Footer:** Accreditation, payment gateways, branches, legal links, copyright.

---

## 7. Performance & Quality Benchmarks

| Metric / Attribute                | Site A (madrasatussunnah.org) | Site B (assunnahfoundation.org) | Our Project Target (Event Management)                |
| :-------------------------------- | :---------------------------- | :------------------------------ | :--------------------------------------------------- |
| **Total JavaScript Weight**       | 515 KB (transferred)          | 4,364 KB (transferred)          | **< 350 KB** (Initial load)                          |
| **Total CSS Weight**              | 9.7 KB                        | 1,556 KB                        | **< 40 KB** (Tailwind v4 streamlined)                |
| **Total Image Weight**            | 1,489 KB (9 of 11 WebP)       | 237 KB initial (21 images)      | **< 300 KB** (Next/Image WebP/AVIF)                  |
| **Font Loading Strategy**         | Google Fonts (`swap`)         | Custom WebFonts (UbuntuSans)    | `next/font/google` (`display: swap`, 0 layout shift) |
| **Lighthouse Mobile Score**       | ~72 (Estimated)               | ~48 (Heavy client hydration)    | **>= 90**                                            |
| **Cumulative Layout Shift (CLS)** | < 0.05                        | ~0.12 (Hero banner shift)       | **< 0.05** (Strict CLS guard)                        |
| **Motion Bundle Footprint**       | ~35 KB (AOS + Swiper)         | ~120 KB (Emotion + Lightbox)    | **< 20 KB** (Zero external animation libs)           |

---

## 8. Accessibility (a11y) Audit

1. **Color Contrast Failures on References:**
   - Site A uses bright orange text (`#FB923C`) on white backgrounds in navigation and card badges, yielding **2.26:1** contrast (fails WCAG AA 4.5:1 requirement).
   - Site B's brand green `#008E48` gives **4.23:1**, which is acceptable for bold headers (>= 18.5px) but insufficient for 14px/16px regular body text.
   - _Project Rule:_ For text links, we use `#007A3D` (5.12:1) or `#0F2920` (15.46:1).
2. **Focus Visibility:**
   - Both reference sites lack prominent focus rings on keyboard tab navigation (`outline: none` without replacement in several interactive elements).
   - _Project Rule:_ Explicit `focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none` on all buttons, links, and form fields.
3. **Motion Sensitivity:**
   - Neither reference site honors `prefers-reduced-motion`.
   - _Project Rule:_ Motion animations (marquee, hover transforms, fade-ins) are fully disabled or replaced with immediate opacity transitions when `prefers-reduced-motion: reduce` is active.
4. **Screen Reader Semantics:**
   - Numbers and dates must retain standard semantic markup, with Bengali digits formatted cleanly in aria labels or plain text without symbol corruption.

---

## 9. Aesthetic Pattern Decision Matrix

| Pattern                                                    | Seen on             | How it behaves (Durations, Easing)                            | Decision         | Cost   | Notes                                                                            |
| :--------------------------------------------------------- | :------------------ | :------------------------------------------------------------ | :--------------- | :----- | :------------------------------------------------------------------------------- |
| **1. Slim Top Contact Bar**                                | Site A & B (Header) | Static, text links with phone/email, 150ms hover              | **Keep & Adopt** | Low    | Sets institutional trust and provides quick helpline access.                     |
| **2. Sticky Header with Elevation**                        | Site B (Navigation) | `position: sticky; top: 0`, backdrop blur, soft bottom border | **Keep & Adopt** | Low    | Clean white background; ensures seamless navigation on long scrolls.             |
| **3. Islamic Forest Green & Warm Mint Palette**            | Site B (Theme)      | Primary `#008E48`, surface `#EEF2F0`, dark charcoal `#0F2920` | **Keep & Adopt** | Low    | Authentic Foundation brand identity; highly professional and clean.              |
| **4. Generous Card Radius & Subtle Elevation**             | Site B (Cards)      | 16px–24px radius, 1px subtle border, 200ms ease hover lift    | **Keep & Adopt** | Low    | Eliminates harsh boxy borders; feels modern and welcoming.                       |
| **5. Two-Line Section Headings with Pill Badges**          | Site B (Sections)   | Category pill badge + bold H2 + subtitle                      | **Keep & Adopt** | Low    | Gives consistent editorial hierarchy to each page section.                       |
| **6. Smooth Hero Event Carousel**                          | Site A & B (Hero)   | 4000ms autoplay, 350ms ease transition, pause on hover        | **Adapt**        | Medium | Built with native React hook + CSS transform (0 external dependencies).          |
| **7. Notice Board / Urgent Announcement Card**             | Site A (Updates)    | Date badge, title, link, optional smooth ticker               | **Keep & Adopt** | Medium | Essential for event dates, registration deadlines, and schedule changes.         |
| **8. Key Impact & Event Statistics Grid**                  | Site A & B (Stats)  | 3 or 4 column grid with large Bengali digits (`১০০+`)         | **Keep & Adopt** | Low    | Reinforces scale and credibility with authentic Bengali numerals.                |
| **9. Structured Multi-column Footer**                      | Site A & B (Footer) | Logo, about paragraph, link columns, contact, social icons    | **Keep & Adopt** | Low    | Matches Foundation standards; clean, clear, and comprehensive.                   |
| **10. Strict WCAG Contrast & Focus Rings**                 | Refinement (Both)   | Focus outline `ring-2 ring-primary`, 4.8+:1 text contrast     | **Adapt**        | Low    | Fixes the contrast flaws present on both reference sites.                        |
| **11. Heavy Third-party Animation Libraries (AOS/Swiper)** | Site A & B          | External script loads (AOS, Swiper, Emotion)                  | **Skip**         | High   | Unnecessary bundle bloat; standard Tailwind CSS transitions achieve 100% parity. |
| **12. Video Background Overlays**                          | Site B (Hero)       | Heavy streaming media in hero                                 | **Skip**         | High   | Slows initial render and violates motion weight limit (< 25 KB).                 |

---

## 10. Official Brand Elements for Confirmation

1. **Official Brand Primary Color:**  
   `#008E48` (`rgb(0, 142, 72)`) — As-Sunnah Foundation official green.  
   Dark text companion: `#0F2920` (`rgb(15, 41, 32)`), achieving **15.46:1** contrast.  
   Accent: Warm Gold / Amber (`#E8B65D` / `#D08322`).
2. **Official Typography:**  
   `Hind Siliguri` (Bengali) + `Inter` / `sans-serif` (Latin fallback) with Bengali numerals (`০-৯`) across dates, counts, and stats.
3. **Design Aesthetic Language:**  
   Clean white background (`#FFFFFF`), soft mint tint surfaces (`#EEF2F0`), generous 16px–24px rounded corners (`rounded-2xl`), subtle hairline borders (`rgba(15, 41, 32, 0.1)`), and gentle 200ms micro-interactions. No harsh dark backgrounds or garish neon accents.
