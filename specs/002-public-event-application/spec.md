# Public Event Application Flow

## Overview
Implement a public-facing application flow for events on the As-Sunnah Foundation Event Management Platform. This includes an "Apply" flow that handles new and returning applicants, form submission with drafts, and confirmation via SMS, all adhering to security and rate-limiting rules.

## Actors
- Applicant: Public user applying for an event (new or returning).
- System: Handles OTP validation, form processing, rate limiting, and SMS confirmation.

## Functional Requirements
- Apply Flow:
    - "Apply" button triggers application form (no login required for initial access).
    - If new applicant, fill and submit form.
    - If returning applicant, mobile + 6-digit OTP verification.
    - OTP validation: 5-minute expiry, max 5 attempts, resend throttle, per-number and per-IP rate limiting.
    - Returning applicants get profile info auto-filled upon OTP verification.
- Submission Logic:
    - Create/update profile by mobile.
    - Create application entry (`FormSubmission`).
    - Return confirmation number.
    - Send SMS confirmation (via BullMQ).
- Validation:
    - One application per mobile per event.
    - Blocked after deadline/closed.
    - Invisible captcha for spam prevention.
- Robustness:
    - Client-side save-draft (local storage) for flaky network resilience.
- Server-side:
    - Consistent validation.
    - Rate limiting per number and IP.

## Success Criteria
- Applicant can complete application flow (new or returning) in under 5 minutes.
- System handles 100+ concurrent applications during peak.
- Flaky network test (drop/resume) confirms exactly one application submission.
- All applications are validated against deadline and mobile-per-event constraints.

## User Scenarios
- New user clicks "Apply", fills form, submits, receives SMS confirmation.
- Returning user clicks "Apply", enters mobile, verifies OTP, form auto-fills, submits.
- User on unstable connection closes browser, re-opens; draft restores and user submits successfully.

## Data Entities
- Profile (already exists)
- OTP (new): ID, Mobile, Code (hashed), Expiry, Attempts
- FormSubmission (already exists)

## Assumptions
- Mobile numbers are the primary unique identifier.
- BullMQ/SMS service is available.
- Invisible captcha service is available.
