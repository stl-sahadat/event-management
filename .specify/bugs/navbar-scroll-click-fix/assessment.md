# Bug Assessment: Navbar Home/Logo Scroll-to-Top and Menu Click Navigation Fix

- **Slug**: navbar-scroll-click-fix
- **Created**: 2026-11-23T21:14:30+06:00
- **Source**: pasted text and user screenshot media_1795446553228_1c8d3c3e.png
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

The user reported that while navigating on the homepage (scrolled down towards the bottom such as the contact section), clicking the "হোম" (Home) nav item or the As-Sunnah Foundation Logo in the navbar does not scroll back to the top of the page; it does nothing and remains stuck at the current scroll position. The user expects clicking "হোম" or the logo to smoothly scroll back to the very top of the page. Additionally, they requested an audit and fix for all menu bar click interactions and navigation lackings across desktop and mobile.

## Symptom

When the user is at `/` or `/bn` and scrolls down, clicking `<Link href="/bn">` (Home or Logo) is treated as a no-op by Next.js App Router because the target path matches the current path. No scroll reset occurs. Furthermore, anchor targets like `#aims` and `#trainers` were missing their corresponding DOM element IDs on the `/about` page, preventing those menu links from scrolling to their sections.

## Reproduction

1. Open `http://localhost:3000/bn` on desktop or mobile.
2. Scroll down past the hero and calendar to the "যোগাযোগ করুন" (Contact) section.
3. Click "হোম" or click the As-Sunnah Logo in the sticky navbar.
4. Observed: The page does not scroll to top. It remains at the scrolled position.
5. Expected: Smoothly scroll the window to the very top (`top: 0`).

## Root Cause Analysis

1. **Same-Path Navigation No-Op**: In Next.js App Router, clicking a `<Link href="/bn">` when `usePathname()` is already `/bn` triggers no route change or scroll event.
2. **Missing Element IDs for Submenu Anchors**:
   - In `apps/web/app/[locale]/about/page.tsx`, `<section>` elements for "লক্ষ্য ও উদ্দেশ্য" and "প্রশিক্ষকবৃন্দ" lacked `id="aims"` and `id="trainers"`, as well as `scroll-mt-24` offset classes.
3. **Dropdown & Mobile Menu Interaction**:
   - On route change or anchor navigation, open dropdowns or mobile drawers should smoothly close.
   - Anchor links on the active page need smooth programmatic scroll support.
   - Logo in footer and drawer should also support smooth scroll-to-top when on home.

## Proposed Remediation

1. In `apps/web/components/Header.tsx`:
   - Implement `handleHomeClick`: If already on `/bn` or `/`, prevent default event and execute `window.scrollTo({ top: 0, behavior: "smooth" })`, clearing any dangling hash.
   - Attach `handleHomeClick` to the desktop Logo, desktop "হোম" link, mobile drawer Logo/title, and mobile drawer "হোম" link.
   - Add same-page smooth scroll handlers for anchor links (`#calendar`, `#aims`, `#trainers`).
   - Listen for `pathname` changes to automatically close dropdowns and mobile menu.
   - Refine dropdown toggle logic to provide instant, responsive clicks without artificial delay guards.
2. In `apps/web/app/[locale]/about/page.tsx`:
   - Add `id="aims"` and `scroll-mt-24` to the Aims section.
   - Add `id="trainers"` and `scroll-mt-24` to the Trainers section.
3. In `apps/web/components/home/CalendarPanelSection.tsx`:
   - Ensure `scroll-mt-24` is applied to `#calendar` for proper navbar clearance.
4. In `apps/web/components/Footer.tsx`:
   - Make footer institutional logo link to `/bn` with smooth scroll-to-top support on home.

## Files likely to change

- `apps/web/components/Header.tsx`
- `apps/web/app/[locale]/about/page.tsx`
- `apps/web/components/home/CalendarPanelSection.tsx`
- `apps/web/components/Footer.tsx`

## Tests to add or update

- Playwright E2E script simulating scroll-down and click on "হোম" and Logo to verify `window.scrollY === 0`.
- Verify anchor navigation to `#calendar`, `#aims`, and `#trainers`.
