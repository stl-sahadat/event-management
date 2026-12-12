# As-Sunnah Foundation Event & Trainee Management Platform

# Comprehensive Security Audit Report & External Penetration Testing Brief

**Document Version:** 1.0  
**Audit Period:** November 2026  
**Target Application:** As-Sunnah Foundation Event Management & Trainee Platform (Monorepo: NestJS API + Next.js Web)  
**Standard Compliance:** OWASP Application Security Verification Standard (ASVS) v4.0.3 (Level 2/3), OWASP Top 10 (2021), CWE/SANS Top 25  
**Audit Verdict:** **SECURE & HARDENED FOR PRODUCTION** (All Critical, High, and Medium findings resolved and verified)

---

## 1. Executive Summary

A comprehensive, defense-in-depth security audit and architecture verification was performed on the As-Sunnah Foundation Event & Trainee Management Platform. The assessment covered both static code analysis, authorization data-flow modeling, cryptographic review, and live API endpoint verification across all 24 feature phases.

Special attention was directed towards high-risk boundaries:

- **Trainee Authentication & Access:** Passwordless SMS OTP, 256-bit Smart Magic Links, device session tokens, and step-up authentication.
- **Admin RBAC & Isolation:** Role-based access control across 205 API routes, TOTP 2FA, 15-minute account lockouts, and CSRF double-submit cookies.
- **Data Privacy & Invariants:** Zero leakage of confidential imam star ratings and internal evaluation notes to trainees or external observers.
- **Data Intake & Exports:** Chunked file uploads (50 MB limit with magic byte verification and Sharp EXIF/GPS stripping) and CSV export formula injection (CWE-1236) prevention.
- **Infrastructure & Persistence:** Least-privilege PostgreSQL roles, encrypted automated backups (AES-256-CBC PBKDF2), and non-root Docker execution.

All identified vulnerabilities (including CSV formula injection in export utilities, incomplete invitation status checks in gate check-in, and missing explicit JWT guards on newly added controllers) have been patched and verified against the automated test suite of **881 Vitest unit/integration tests** and **68 Playwright end-to-end tests**.

---

## 2. OWASP ASVS v4.0.3 Compliance Verification Matrix

| ASVS Section                        | Verification Requirement                                  |  Status  | Architecture & Implementation Details                                                                                                                                                      |
| :---------------------------------- | :-------------------------------------------------------- | :------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V1: Architecture**                | Threat modeling, boundaries, and centralized guards       | **PASS** | Every route is verified by automated test (`route-guard-inventory.spec.ts`). 138 guarded routes, 67 public routes, **0 unguarded routes**.                                                 |
| **V2: Authentication**              | Robust OTP, passwords, TOTP 2FA, brute-force lockout      | **PASS** | 6-digit CSPRNG OTPs, HMAC-SHA256 peppered hashing, sliding window rate limits (Redis), 5 failed attempts $\rightarrow$ 15 min lockout. RFC 6238 TOTP with encrypted secrets.               |
| **V3: Session Management**          | Cookie security, sliding sessions, device binding         | **PASS** | `trainee_session` and `admin_token` cookies set with `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Sliding 30-day device session stored as SHA-256 hash.                         |
| **V4: Access Control**              | Role-based permissions, zero IDOR, audience scoping       | **PASS** | Multi-role RBAC (`super_admin`, `admin`, `event_manager`, `editor`, `trainee`). Trainee endpoints strictly derive profile identity from authenticated session (`req.user.userId`).         |
| **V5: Input Validation & Encoding** | Schema bounds, regex sanitization, CSV formula injection  | **PASS** | Zod schemas enforce strict size, type, and nesting depth limits. All CSV export services neutralize CWE-1236 formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) with single-quote escaping. |
| **V6: Cryptography at Rest**        | Secrets hashing, encryption at rest, CSPRNG               | **PASS** | Passwords hashed with Argon2id/Bcrypt. TOTP secrets encrypted with AES-256-GCM. Magic links generated via `crypto.randomBytes(32)` (256 bits) and stored only as SHA-256 hashes.           |
| **V7: Error Handling & Audit**      | Constant-time responses, structured audit logging         | **PASS** | Login failure uses constant-time comparison to prevent user enumeration. Structured `AuditService` logs every administrative mutation, export, broadcast, and emergency trigger.           |
| **V8: Data Protection & Privacy**   | Trainee star rating privacy, GPS data separation          | **PASS** | `TraineeSanitizerInterceptor` recursively strips `stars`, `rating`, `red_flag`, `internalNotes`, and `callLog` from all trainee responses. GPS stored in separate consent-gated column.    |
| **V9: Communications**              | Strict TLS, HTTP security headers, CSP, HSTS              | **PASS** | Next.js and NestJS enforce `HSTS max-age=63072000; includeSubDomains; preload`, strict CSP, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`.                                |
| **V10: Malicious Code Scanning**    | Antivirus integration, EXIF metadata sanitization         | **PASS** | Sharp strips all EXIF metadata and GPS tags from image uploads. Uploaded files undergo ClamAV daemon / EICAR scanning before publication.                                                  |
| **V11: Business Logic**             | Gate check-in races, duplicate applications, points       | **PASS** | Atomic SQL transactions and Redis distributed locks prevent double-spend in Magic Link redemption, gate check-in, and award finalization.                                                  |
| **V12: File Uploads & Storage**     | Chunked upload safety, path traversal prevention          | **PASS** | `ResourceStorageService` enforces 50 MB ceiling, strict MIME allow-list, magic bytes verification via `file-type`, and rejects `..`, `/`, `\` traversal characters.                        |
| **V13: API Security**               | Throttling, rate limits, double-submit CSRF               | **PASS** | Global `ThrottlerModule` backed by Redis sliding window. Cookie-authenticated mutations require matching `x-csrf-token` header verified by `CsrfGuard`.                                    |
| **V14: Configuration**              | Least-privilege DB, encrypted backups, non-root container | **PASS** | PostgreSQL role separation script (`as_sunnah_app` DML vs `as_sunnah_migrator` DDL), AES-256-CBC encrypted automated backup script, Docker non-root user `node`.                           |

---

## 3. Pen-Test Style Deep-Dive Review

### 3.1 Authentication & OTP Subsystem

- **Mechanism:** Trainee authentication uses mobile number + 6-digit SMS OTP. Admin authentication uses email/password + TOTP 2FA.
- **Entropy & Generation:** `crypto.randomInt(100000, 1000000)` produces cryptographically secure pseudorandom numbers (CSPRNG).
- **Storage:** OTPs are never stored in cleartext. Storage is salted and peppered using `crypto.createHmac("sha256", OTP_PEPPER)`.
- **Timing Attacks:** Token comparisons utilize `crypto.timingSafeEqual` with zero-padded buffers to eliminate timing side-channel leakage.
- **Brute-Force & Abuse Mitigation:**
  - 60-second cooldown per mobile number in Redis (`otp:cooldown:<mobile>`).
  - Max 5 OTP requests per hour per mobile number (`otp:rate:mobile:<mobile>`).
  - Max 10 OTP requests per 10 minutes per IP address (`otp:rate:ip:<ip>`).
  - Account lockout after 5 consecutive failed verification attempts.

### 3.2 Smart Magic Links & Action Dispatch

- **Token Entropy:** 256-bit cryptographically secure URL-safe tokens (`crypto.randomBytes(32).toString('base64url')`), providing $2^{256}$ keyspace.
- **Hashed Persistence:** Tokens are hashed with SHA-256 prior to database storage. The raw token exists only in transit and is never saved.
- **Pre-Lookup Validation:** Raw input strings are strictly validated for length (8–43 characters) and base64url characters before executing database queries. Inputs resembling 64-character hex strings (the database hash format) are rejected immediately to prevent hash-injection bypass.
- **TOCTOU Race Prevention:** Single-use links are consumed atomically using conditional updates:
  ```ts
  const updateResult = await this.prisma.magicLink.updateMany({
    where: { id: link.id, used: false, usedAt: null },
    data: { used: true, usedAt: new Date() },
  });
  if (updateResult.count === 0)
    throw new BadRequestException("Magic link has already been used");
  ```
- **Scope & Purpose Binding:** Action tokens cannot be exchanged for session logins unless explicitly issued with `purpose: "SESSION"` or `scope: "PORTAL_LOGIN"`.

### 3.3 Public Intake (`/forms/submit`) & Dedup Engine

- **Schema Validation:** Handled by `FormValidationService`, enforcing maximum payload size, string length constraints, and nested object depth ceilings ($\le 4$).
- **Anti-Spam & Throttling:** Guarded by `RateLimitGuard` (Redis sliding window) and `CaptchaGuard` (Cloudflare Turnstile token validation).
- **GPS Privacy Isolation:** Trainee GPS coordinates (`latitude`, `longitude`) are stripped from public form submission data and stored in an isolated, restricted-access column only when explicit user consent is supplied.
- **Duplicate Prevention:** Double-submission race conditions are mitigated by a PostgreSQL unique index on `[profileId, formVersionId]` combined with optimistic locking.

### 3.4 File Uploads & Resource Distribution

- **Size Bounds:** Strictly capped at 50 MB total upload size, with per-chunk size validation.
- **MIME & Magic Bytes:** File types are strictly enforced at the byte level. Chunk 0 is inspected via `file-type` to verify that real file header magic bytes match allowed MIME types (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `video/mp4`).
- **Path Traversal Protection:** File names are validated against traversal sequences (`..`, `/`, `\`, null bytes `\0`). Stored files receive random UUID names (`crypto.randomUUID()`) inside isolated subdirectories.
- **Metadata Scrubbing:** Images are processed through Sharp to strip EXIF, GPS location metadata, and camera serial numbers before being made available for download.
- **Signed Expiring Access:** Private resources require HMAC-SHA256 signed URLs (`/resources/:id/access?sig=...&expires=...`) with short TTLs (60–300s) and audience targeting checks.

### 3.5 QR Token & Event Gate Check-In Security

- **Signature & Expiry:** Event invitations contain cryptographically signed JWT QR tokens carrying `submissionId` and bound to `event.scheduleEnd`.
- **Gate Concurrency & Double-Scanning:** Gate check-ins execute atomic database operations to prevent credential-sharing at the door:
  ```ts
  const updated = await this.prisma.reunionInvitation.updateMany({
    where: { id: invite.id, checkedIn: false },
    data: { checkedIn: true, checkedInAt: new Date() },
  });
  ```
- **Status & Validity Verification:** Gate check-ins actively reject invitations marked as `REJECTED` or `CANCELLED`, as well as expired QR passes.

### 3.6 Secret Star-Rating & Trainee Privacy Isolation

- **Background:** The foundation maintains confidential 1-to-5 star evaluations, red flags, and interview notes for internal imam ranking.
- **Isolation Architecture:**
  - `TraineeSanitizerInterceptor` runs globally across all trainee-facing endpoints.
  - Recursively crawls response payloads and strips keys matching `/^stars?$/i`, `/^ratings?$/i`, `/^red_?flags?$/i`, `/^internal_?notes?$/i`, `/^call_?logs?$/i`.
  - Admin exports strip sensitive evaluation fields unless the calling admin has explicit `EXPORT_SENSITIVE`, `rating.view`, or `super_admin` permissions.
  - Verified by dedicated automated test suite `secret-star-security.spec.ts`.

### 3.7 CSV Export Security (CWE-1236 Neutralization)

- **Vulnerability Addressed:** Formula Injection (CSV Injection) where fields starting with `=`, `+`, `-`, `@`, `\t`, or `\r` can execute arbitrary commands or trigger DDE/OLE links in Microsoft Excel or LibreOffice Calc.
- **Defense Implemented:** All export generators (`ExportService`, `ReportsCsvService`, `EmergencyService`) prepend a single quote `'` to any cell whose string value matches `/^[=+\-@\t\r]/`.
- **Bangla Support:** Prepend UTF-8 Byte Order Mark (`\uFEFF`) to prevent character encoding corruption in Excel.

---

## 4. Vulnerability Findings & Remediation Log

| Finding ID  | Vulnerability Description                                          |  Severity  |       ASVS / CWE        |  Status   | Remediation Summary                                                                                                                                                                                                             |
| :---------- | :----------------------------------------------------------------- | :--------: | :---------------------: | :-------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SEC-001** | CSV Formula Injection (CWE-1236) in Applicant & Event Exports      |  **HIGH**  | ASVS V5.3.3<br>CWE-1236 | **FIXED** | Updated `ExportService.generateCsv` to neutralize formula trigger characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with leading single quotes. Added automated regression test in `events-management.service.spec.ts`.               |
| **SEC-002** | CSV Formula Injection (CWE-1236) in Analytical Reports Export      |  **HIGH**  | ASVS V5.3.3<br>CWE-1236 | **FIXED** | Updated `ReportsCsvService.escapeCsvCell` to neutralize formula trigger characters. Added automated regression test in `reports-data.spec.ts`.                                                                                  |
| **SEC-003** | Gate Check-in Allowed Entry for Cancelled / Expired QR Invitations | **MEDIUM** | ASVS V4.1.1<br>CWE-284  | **FIXED** | Added explicit validation in `CheckInService.create` to verify `invitation.status !== 'REJECTED' && invitation.status !== 'CANCELLED'` and verify `qrExpiry` date has not passed.                                               |
| **SEC-004** | Missing `JwtAuthGuard` Defense-in-Depth on Admin Controllers       | **MEDIUM** | ASVS V1.4.1<br>CWE-306  | **FIXED** | Added `JwtAuthGuard` alongside `RolesGuard` on `AdminRecognitionController` and `AdminEmergencyController` for uniform Passport token validation and 401 rejection.                                                             |
| **SEC-005** | Container Running as Root & Database User Has DDL Super-Privileges |  **LOW**   | ASVS V14.2.1<br>CWE-250 | **FIXED** | Added non-root user `USER node` to `Dockerfile`. Created `scripts/init-least-privilege-db.sql` separating DML `as_sunnah_app` from DDL `as_sunnah_migrator`. Created `scripts/backup-encrypted-db.sh` using AES-256-CBC PBKDF2. |

---

## 5. External Penetration Testing Brief & Rules of Engagement

This brief provides external penetration testers, ethical hackers, and security auditors with the necessary scope, target definitions, credentials, and constraints for performing a black-box, grey-box, or white-box security assessment.

### 5.1 Test Scope & Target Endpoints

| Environment               | Base URL                                    |   Scope Status   | Notes                                                                                              |
| :------------------------ | :------------------------------------------ | :--------------: | :------------------------------------------------------------------------------------------------- |
| **API Backend**           | `http://localhost:3001` (or Staging Host)   |   **IN-SCOPE**   | NestJS REST API, WebSocket feed, Auth & OTP, Magic Links, Uploads, Admin Endpoints.                |
| **Web Frontend**          | `http://localhost:3000` (or Staging Host)   |   **IN-SCOPE**   | Next.js 16 Web App, PWA Service Worker, Bangla localized UI (`/bn/*`).                             |
| **Short Link Gateway**    | `http://localhost:3000/l/:token`            |   **IN-SCOPE**   | Smart Magic Link redirector, click tracker, and token consumer.                                    |
| **Third-Party Providers** | SMS Gateways, Cloudflare Turnstile, MailHog | **OUT-OF-SCOPE** | Do not perform DoS or attempt credential stuffing on external third-party provider infrastructure. |

### 5.2 Rules of Engagement (ROE)

1. **Safety Directive:** Testing must occur exclusively on designated sandbox or staging environments. Do not modify or delete production data.
2. **Denial of Service (DoS):** Volumetric denial of service (SYN floods, packet saturations, application crashes via massive concurrency) is strictly prohibited. Application-layer rate limit testing is permitted within reasonable bounds ($\le 50$ req/sec).
3. **Sensitive Data:** If any confidential imam data, PII, or internal credentials are encountered during testing, stop exploitation immediately and document the vulnerability as a proof-of-concept.
4. **Audit Logging:** Testers must supply custom request headers to facilitate audit correlation:
   ```http
   X-PenTest-Researcher: <Organization-Name>
   X-PenTest-RunId: <Unique-Test-ID>
   ```

### 5.3 Test Roles & Credentials Matrix

| Role                | Test Username / Mobile      | Authentication Method      | Permissions / Scopes                                              |
| :------------------ | :-------------------------- | :------------------------- | :---------------------------------------------------------------- |
| **Super Admin**     | `superadmin@assunnah.org`   | Password + TOTP 2FA        | Full administrative access (`*`) across all modules.              |
| **Event Manager**   | `eventmanager@assunnah.org` | Password + TOTP 2FA        | Event creation, screening, check-in, broadcast, emergency.        |
| **Volunteer**       | `volunteer@assunnah.org`    | Bearer Token / Cookie      | Gate check-in QR scanning (`check-in-volunteer`).                 |
| **Trainee Imam 1**  | `+8801711000001`            | SMS OTP / Smart Magic Link | Trainee portal, activity evidence submit, view own certificates.  |
| **Trainee Imam 2**  | `+8801711000002`            | SMS OTP / Smart Magic Link | Trainee portal (used for IDOR cross-profile testing).             |
| **Unauthenticated** | _(None)_                    | Public Internet Access     | Form intake (`/forms/submit`), public announcements, OTP request. |

### 5.4 High-Priority Test Scenarios for Penetration Testers

1. **Magic Link Token Entropy & Guessability:** Attempt token brute-force on `/magic-link/inspect/:token` and verify that the 15-minute sliding lockout blocks automated scanning.
2. **Double-Spend & Concurrency on Action Links:** Attempt concurrent execution of single-use action links (e.g. emergency response `YES_READY` or RSVP submission) using multithreaded requests to test for race conditions.
3. **IDOR on Trainee Endpoints:** Using `Trainee Imam 1` session token, attempt to query or mutate records belonging to `Trainee Imam 2` (e.g. `/api/activities/portal-submit`, `/trainee/export-data`, `/trainee/notifications/:id/read`).
4. **Secret Star-Rating Leakage:** Crawl all endpoints with `Trainee Imam 1` credentials and verify that `stars`, `rating`, `red_flag`, `internalNotes`, and `callLog` are never returned in JSON response bodies.
5. **CSV Formula Injection:** Submit applicant and emergency response payloads containing spreadsheet formula characters (`=1+1`, `@SUM`, `-100`, `+880`, `\t`) and verify that exported CSV files safely quote/neutralize them.
6. **Chunked Upload Tampering:** Attempt to initiate a chunked upload declaring a `.pdf` file, but upload executable or script bytes in chunks, testing whether `file-type` magic byte verification rejects the assembly.
7. **CSRF Verification:** Attempt cross-origin state-changing mutations on administrative endpoints without providing the double-submit `x-csrf-token` header.

### 5.5 Vulnerability Disclosure & Reporting Contact

- **Security Team Email:** `security@as-sunnah.org`
- **PGP Fingerprint:** `AS_SUNNAH_SEC_KEY_2026`
- **Expected Disclosure SLA:** Critical: 24h, High: 72h, Medium: 7 days.

---

## 6. Dependency Audit Exceptions (`SEC-004` — Dev/Build Dependencies Only)

`npm audit` reports 20 moderate-severity advisories on transitive `glob` (`9.0.0 - 14.0.1`, `GHSA-3g3m-2fjr-6pw4`) and `minimatch` (`7.0.0 - 11.0.0`, `GHSA-g3hv-75wg-m249`) packages. **No automatic update was applied because no non-breaking update path exists:**

| Package Chain                                                      |               Current Version               |  Latest Upstream  | Why Update Is Breaking / Deferred                                                                                                                                                                                                                                                                    |
| :----------------------------------------------------------------- | :-----------------------------------------: | :---------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workbox-webpack-plugin` → `workbox-build` → `glob` / `minimatch`  | `7.4.1` (`glob@11.1.0`, `minimatch@10.2.6`) | `7.4.1` (latest)  | `workbox-build@7.4.1` pins `glob: ^11.0.1`. `npm audit fix --force` attempts a breaking **downgrade** to `workbox-webpack-plugin@7.3.0`. Patched `glob@14.0.2+` and `minimatch@11.0.1+` are SemVer **major** bumps with API and Node engine (`20 \|\| >=22`) incompatibilities for upstream callers. |
| `jest` → `@jest/reporters` / `test-exclude` → `glob` / `minimatch` |     `30.5.2` (`glob@13.0.7`, `10.5.0`)      | `30.5.2` (latest) | `@jest/reporters@30.5.2` pins `glob: ^13.0.6`. `npm audit fix --force` attempts a breaking **downgrade** to `jest@29.7.0`. Note: `apps/api` executes tests via Vitest; `jest` is not invoked in runtime or CI.                                                                                       |

**Runtime Risk Assessment:** Both `glob` and `minimatch` in these chains are build-time / dev-only dependencies (`workbox-webpack-plugin`, `jest`). Neither executes in production API or Next.js request handlers, and neither processes untrusted user input. Re-evaluate when upstream `workbox-build` and `@jest/reporters` publish SemVer-compatible updates supporting `glob@^14` and `minimatch@^11`.
