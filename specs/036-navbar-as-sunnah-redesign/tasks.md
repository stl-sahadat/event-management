# Tasks: 036 - As-Sunnah Foundation Official Navbar & Font Redesign

## Phase 1: Setup & Assets

- [x] T001: Download and verify official `Bornomala` & `UbuntuSans` font files into `apps/web/public/fonts/`
- [x] T002: Add `@font-face` definitions in `apps/web/app/globals.css` and update `--font-family-sans` in `apps/web/styles/tokens.css`
- [x] T003: Create official As-Sunnah Foundation vector SVG component in `apps/web/components/AsSunnahLogo.tsx`

## Phase 2: Header Component Redesign

- [x] T004: Implement floating pill navigation shell and styling in `apps/web/components/Header.tsx`
- [x] T005: Add desktop navigation links with active green bottom underline indicator
- [x] T006: Add segmented language toggle `[ বাং | EN ]` with active mint badge
- [x] T007: Add amber profile icon button linking to trainee portal
- [x] T008: Add green primary CTA button (`#008E48`)
- [x] T009: Implement responsive mobile floating bar and drawer menu

## Phase 3: Verification & Quality Assurance

- [x] T010: Verify desktop and mobile rendering at 1440px and 360px viewports
- [x] T011: Run typecheck (`npm run typecheck`) and fix any issues (0 errors)
- [x] T012: Run lint (`npm run lint`) and ensure 0 lint errors (0 errors)
- [x] T013: Run automated test suite (`npm --prefix apps/api run test -- --run`) to ensure 0 regressions (937/937 passed)
- [x] T014: Capture screenshot evidence comparing with official As-Sunnah website
