# Engineering Constitution

## 1. Project Governance

- **Development Philosophy:** Spec-Driven Development (SDD). No code written without a corresponding spec, plan, and task breakdown.
- **Languages:** TypeScript (Strict mode).
- **Core Principles:** Modular architecture, Bangla-first UI (Public), Security-first design (RBAC).

## 2. Coding Rules

- **Modular Development:**
  - Break every page/feature into small, independent, reusable components.
  - Separate business logic, API services, hooks, and utilities.
  - Avoid excessively large files (100–250 lines target per component).
- **Header Notes:** Every file must start with a header note detailing: Module, Purpose, and Key Features.
- **No Unnecessary Rewrite:** Do not rewrite working code without technical justification.
- **Relation Management:** Do not modify unrelated files.

## 3. Quality & Verification

- **Test Before Proceeding:** After implementing any component:
  - Run relevant unit/integration tests.
  - Verify TypeScript/Console errors.
  - Check responsive behavior.
- **Atomic Tasks:** Tasks should be independent, testable, and affect 1-3 files.

## 4. Security Standards

- **OWASP Compliance:** HTTPS, secure cookies, input validation, parameterised queries.
- **Auditability:** Immutability for points ledger; audit log for all admin actions.

## 5. Design Quality Bar (Mandatory for Every Feature)

- **Design System Fidelity:** Build all UI using the existing design system components (`apps/web/components/ui/`) and motion primitives (`apps/web/components/motion/`), following `docs/design/DESIGN_GUIDE.md`.
- **Zero Token Violations:** Do not add visual styles or arbitrary hex colors outside the established design tokens (`apps/web/styles/tokens.css`).
- **Comprehensive States:** Provide loading skeletons (`Skeleton`), empty states (`EmptyState`), field & form error states, and responsive mobile (360 px) layouts.
- **Bangla-First i18n:** Bangla copy only through i18n dictionaries (`messages/bn.json` / `next-intl`); zero hardcoded raw English strings on public or trainee-facing pages.
- **Accessibility Gate:** Accessibility clean with `axe-core` zero serious and zero critical violations. Universal visible focus rings (`focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none`).
- **Motion Restraint:** Motion only through `motion.config.ts` respecting `prefers-reduced-motion` and `saveData` (composite-only `transform` and `opacity`; zero layout dimension animation).
- **Visual Evidence:** Add before/after screenshots at 360px and 1440px viewports for review.

## 6. Strict Scope Isolation & Non-Regression Law (Memory Directive)

- **Prompt-Only Scope Boundary:** Strictly do NOT modify, touch, refactor, or delete any code or files outside the exact scope of the active prompt.
- **Zero Feature Regressions:** Under no circumstances shall features, endpoints, tests, or UI from previous phases (Phase 1–6, Design Uplift) be broken, altered, or removed.
- **Baseline Invariance:** All 909 existing tests (852 Vitest + 57 Playwright) across 85 test specification files must remain 100% green and intact at every step.
- **Absolute Preservation:** Never rewrite working functionality or "improve" unrelated modules without an explicit user command.
