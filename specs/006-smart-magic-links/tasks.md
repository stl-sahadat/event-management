# Actionable Tasks: Smart Magic Links

## Phase 1: Models & Cryptographic Hashing
- [x] T001: Implement `MagicLink` model in `prisma/schema.prisma` with `tokenHash`, purpose, scope, click metrics, and single-use flags
- [x] T002: Implement 256-bit cryptographic token generator and SHA-256 hash storage in `MagicLinkService.createMagicLink`

## Phase 2: Core Service & Concurrency Hardening
- [x] T003: Implement atomic CAS consumption (`updateMany`) in `MagicLinkService.consumeMagicLink` to eliminate double-consumption race conditions
- [x] T004: Implement brute-force protection (5 failed attempts per 15 min sliding window) in `MagicLinkService`
- [x] T005: Implement profile and mobile-aware mass revocation in `MagicLinkService.revokeAllForProfile`
- [x] T006: Implement 2-step OTP recovery service in `MagicLinkService.verifyOtpForRecovery`

## Phase 3: Short URL Routing & Template Integration
- [x] T007: Implement `/l/:token` and `/magic/:token` short URL redirector with click tracking in `MagicLinkController`
- [x] T008: Integrate `{link}` placeholder generation into `TemplateService.renderTemplate`

## Phase 4: Frontend Web App Action Pages (`apps/web`)
- [x] T009: Create friendly Bangla status and recovery page (`/bn/magic/status`) with 2-step OTP re-issuance component (`OtpRecoverySection`)
- [x] T010: Create One-Tap Khutba Confirmation page (`/bn/magic/khutba-confirmation`)
- [x] T011: Create One-Tap Poll Response page (`/bn/magic/poll`)
- [x] T012: Create Photo and Report Upload Form page (`/bn/magic/report-upload`)
- [x] T013: Create Virtual Class Join Redirect page (`/bn/magic/class-join`) with device session cookie exchange
- [x] T014: Create short-link client handler at `/bn/magic/[code]/page.tsx`

## Phase 5: Verification & Security Tests
- [x] T015: Automated security tests in `magic-link.security-boundary.spec.ts` (9 tests) verifying strict rejection of expired, forwarded/consumed, and scope-mismatched links
- [x] T016: Unit tests in `magic-link.service.spec.ts` (22 tests) and `magic-link.controller.spec.ts` (10 tests)
- [x] T017: Run all 131 NestJS unit tests and 6 Playwright E2E tests cleanly
