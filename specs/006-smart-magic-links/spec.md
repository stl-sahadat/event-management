# Specification: Smart Magic Links

## 1. Overview
Smart Magic Links provide a cryptographically secure, frictionless mechanism for Foundation trainees, imams, and participants to perform specific tasks or initiate authenticated portal sessions directly from SMS or email without passwords.

---

## 2. Link Types & User Stories

### Link Type A: Scoped Action Links (Priority: P1)
**As a** Trainee or Imam,  
**I want to** receive a direct link in SMS to complete a single task (submit a Jummah khutba report, confirm attendance, join a virtual class, or respond to an event poll),  
**So that** I can complete the action with one tap on my mobile device without manual login.

- **Acceptance Criteria:**
  - Action links are strictly bound to a single `scope`:
    - `REPORT_UPLOAD`: Photo and activity report upload.
    - `KHUTBA_CONFIRMATION`: One-tap attendance and topic confirmation.
    - `CLASS_JOIN`: Direct classroom entry with automatic device session issuance.
    - `POLL_RESPONSE`: One-tap survey answer.
  - Links support custom expiration (in days) and optional single-use enforcement (`isSingleUse: true`).
  - Attempting to use a link for a different action is rejected with `400 Bad Request` (`scope mismatch`).

### Link Type B: Session Links (Priority: P1)
**As a** Trainee,  
**I want to** receive a session magic link that logs me into the portal and exchanges for a device session,  
**So that** I can securely access my dashboard across devices.

- **Acceptance Criteria:**
  - Consuming a session link sets a 30-day sliding HTTP-only session cookie (`as_sunnah_trainee_session`) and returns a session token.

### Security & Token Architecture (Priority: P1)
- Tokens are 256-bit cryptographically random strings (`crypto.randomBytes(32).toString('base64url')`).
- Plaintext tokens are **never stored** in the database; only SHA-256 hashes (`tokenHash`) are persisted.
- Brute-force protection: More than 5 failed token lookups within a 15-minute sliding window results in a 15-minute IP lockout (`429 Too Many Requests`).
- Atomic consumption: Single-use links employ Compare-And-Swap (CAS) `updateMany` to prevent concurrent double-consumption race conditions.

### Short URL & Friendly Recovery Pages (Priority: P2)
- Short domain routing: `/l/:code` and `/magic/:code`.
- Click tracking: Records first `clickedAt` and increments `clickCount`.
- Mass Revocation: `revokeAllForProfile` invalidates all active links for a profile across both ID and registered mobile number.
- Friendly Bangla Status Pages: When a link is expired, used, revoked, or rate-limited, the user is redirected to `/bn/magic/status` with an interactive 2-step OTP recovery section to generate a fresh link immediately.

---

## 3. Acceptance Gates
1. **Expired links** are rejected on consumption (`400 Bad Request: Magic link has expired`) and redirect short clicks to `/bn/magic/status?status=expired`.
2. **Forwarded/Reused single-use links** allow first use and reject subsequent attempts (`400 Bad Request: Magic link has already been used`), redirecting to `/bn/magic/status?status=used`.
3. **Wrong-scope requests** (e.g. `KHUTBA_CONFIRMATION` submitted to `REPORT_UPLOAD`) are strictly rejected (`400 Bad Request: Magic link scope mismatch`).
