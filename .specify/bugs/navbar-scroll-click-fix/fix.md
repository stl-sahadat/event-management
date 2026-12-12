# Bug Fix: Navbar Home/Logo Scroll-to-Top and Menu Click Navigation Fix

- **Slug**: navbar-scroll-click-fix
- **Fixed**: 2026-11-23T21:27:00+06:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Resolved the issue where clicking the "হোম" (Home) nav item or institutional Logo while already on the home page did not scroll to the top of the page. Implemented universal smooth scroll-to-top and same-page anchor resolution for desktop and mobile navigation bars, added missing element anchors (`#aims`, `#trainers`) on the About page, and refined dropdown click responsiveness.

## Changes

| File                                                | Change   | Notes                                                                                                                                                 |
| --------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/components/Header.tsx`                    | modified | Added `handleNavClick` for smooth scroll-to-top on Home/Logo, anchor scrolling, route change drawer/dropdown auto-close, and refined `toggleDropdown` |
| `apps/web/app/[locale]/about/page.tsx`              | modified | Added missing `id="aims"` and `id="trainers"` anchors with `scroll-mt-28` offset                                                                      |
| `apps/web/components/home/CalendarPanelSection.tsx` | modified | Added `scroll-mt-28` header offset for smooth anchor jumps                                                                                            |
| `apps/web/components/Footer.tsx`                    | modified | Wrapped institutional footer logo in Link with smooth scroll-to-top handler on Home                                                                   |

## Local Verification

- Commands run:
  - `npm --prefix apps/web run typecheck` → 0 errors
  - `npm --prefix apps/web run lint` → 0 errors, 0 warnings
  - `npm --prefix apps/web run build` → compiled successfully in Turbopack
  - Playwright E2E automation script:
    - Desktop scroll down 2500px -> click Home -> verified `window.scrollY === 0`
    - Desktop scroll down 2500px -> click Logo -> verified `window.scrollY === 0`
    - Dropdown menu -> click "লক্ষ্য ও উদ্দেশ্য" -> verified navigated to `/bn/about#aims` and `#aims` element in DOM
    - Mobile drawer -> scroll down 2200px -> tap Home -> verified drawer closed and `window.scrollY === 0`
    - Mobile drawer -> tap Logo -> verified drawer closed and `window.scrollY === 0`

## Deviations from Assessment

None.
