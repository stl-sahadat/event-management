# Actionable Tasks: Profile Identity Services

## Phase 1: Models & Normalization
- [x] T001: Mobile number normalization helper with BD prefix handling (`packages/shared/src/mobile.utils.ts`)
- [x] T002: Add `DeviceSession` and `MobileChangeRequest` models to `prisma/schema.prisma`

## Phase 2: Core Identity & Merge Logic
- [x] T003: Implement `ProfileService.findOrCreateOrMergeProfile` and `mergeProfiles` with self-merge prevention
- [x] T004: Implement dual-verified mobile change workflow with IDOR protections and step-up token requirement

## Phase 3: OTP, Throttling & Audit
- [x] T005: Add multi-tier throttling (hourly per mobile, 10m per IP) with `RATE_LIMITED` audit logs in `OtpService`
- [x] T006: Add long-gap and new-device step-up detection on login

## Phase 4: Device Sessions & Trainee Guard
- [x] T007: Implement `DeviceSessionService` with 30-day sliding cookie, remote device revocation, and step-up JWT tokens
- [x] T008: Implement `TraineeAuthGuard` strictly isolated from admin `JwtAuthGuard`
- [x] T009: Implement `TraineeController` for session, profile, and step-up endpoints

## Phase 5: Security Hardening & Verification
- [x] T010: Harden `JwtStrategy` and `RolesGuard` to reject `role: 'trainee'` and `type: 'STEP_UP'` tokens
- [x] T011: Secure `NotificationController` with `@Roles('admin')`
- [x] T012: Comprehensive security boundary tests in `security-boundary.spec.ts` (21 tests) proving trainee tokens cannot call admin endpoints
- [x] T013: Unit tests across `profile.service.spec.ts`, `device-session.service.spec.ts`, `trainee.controller.spec.ts`, and `otp.service.spec.ts` (89 total tests passing)
