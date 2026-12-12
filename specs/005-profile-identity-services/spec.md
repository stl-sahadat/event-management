# Specification: Profile Identity Services

## 1. Overview
Profile Identity Services provides unified, secure, mobile-first trainee identity management for the As-Sunnah Foundation Event Management Platform. It ensures strict identity uniqueness, secure authentication without passwords, persistent sliding sessions, and isolation between trainee operations and administrative controls.

---

## 2. User Stories

### Story 1: One Profile Per Mobile & Merge Resolution (Priority: P1)
**As a** Trainee/Applicant,  
**I want to** have a single, unified profile associated with my mobile phone number,  
**So that** my registrations, certificates, points, and event history are consolidated across all foundation programs without duplicate profiles.

- **Acceptance Criteria:**
  - **Given** an applicant submits a form with a previously registered mobile number,  
    **When** the submission is processed,  
    **Then** the existing profile is matched and updated, rather than creating a duplicate.
  - **Given** two distinct profiles that need consolidation,  
    **When** an administrator or verified system flow triggers a merge,  
    **Then** submissions, check-ins, invitations, and metadata from the source are transferred to the target, and the source is safely deleted without data loss. Merging a profile into itself is rejected with `400 Bad Request`.

### Story 2: Dual-Verified Mobile Number Change (Priority: P1)
**As an** Authenticated Trainee,  
**I want to** update my registered mobile number through a secure verification workflow,  
**So that** I maintain access to my account when changing phone carriers while preventing unauthorized account takeover.

- **Acceptance Criteria:**
  - **Given** a trainee requests a mobile number change,  
    **When** initiating the request,  
    **Then** a Step-Up OTP token is verified, and verification codes are dispatched to both old and new numbers.
  - **Given** OTP codes are confirmed for both numbers,  
    **When** finalized,  
    **Then** the profile's mobile number is updated to the new normalized number, and pending requests are resolved.

### Story 3: Hardened OTP & Magic Link Service (Priority: P1)
**As a** Trainee or Public Applicant,  
**I want to** log in or autofill application forms via OTP or Magic Link,  
**So that** I do not need to memorize passwords.

- **Acceptance Criteria:**
  - **Given** requests for OTP or Magic Links,  
    **When** rate limits are exceeded (max 5/hr per mobile, max 10/10min per IP),  
    **Then** requests are blocked with `429 Too Many Requests` and logged as `RATE_LIMITED` in audit tables.
  - **Given** an OTP is verified,  
    **When** the user is authenticated,  
    **Then** a 30-day sliding HTTP-only session cookie is issued.

### Story 4: Device Sessions & Step-Up Security (Priority: P2)
**As a** Trainee,  
**I want to** inspect active device sessions and sign out remotely from unfamiliar devices,  
**So that** I can protect my account if a phone or laptop is lost or shared.

- **Acceptance Criteria:**
  - Active sessions track User-Agent, IP, and last activity timestamp.
  - Sensitive operations (changing mobile, exporting personal data, accessing from a new device after a long gap) require a valid short-lived Step-Up token.

### Story 5: Trainee vs Admin Auth Guard Isolation (Priority: P1)
**As a** System Security Architect,  
**I want** trainee APIs to use `TraineeAuthGuard` strictly isolated from admin `JwtAuthGuard` and `RolesGuard`,  
**So that** trainee credentials can NEVER access administrative or management endpoints.

- **Acceptance Criteria:**
  - Security tests explicitly verify that trainee tokens, step-up tokens, and trainee session cookies receive `401 Unauthorized` or `403 Forbidden` on all admin endpoints.

---

## 3. Security Boundary Definition
- **Admin Endpoints:** Require `JwtAuthGuard`, `RolesGuard`, and `RbacGuard`. Reject any token with `role: 'trainee'` or `type: 'STEP_UP'`.
- **Trainee Endpoints:** Protected by `TraineeAuthGuard` validating opaque sliding session cookies.
