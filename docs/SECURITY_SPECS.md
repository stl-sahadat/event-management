# Security Specifications

Defensive security architecture, authentication boundaries, privacy rules, and automated CI safeguards implemented across the As-Sunnah Foundation Event Management Platform.

---

## 1. Authentication & Session Architecture

- **Admin Portal Authentication:**
  - Credential login validated via Argon2 password hashes (`argon2`).
  - Two-Factor Authentication (TOTP) supported and protected by `TOTP_ENCRYPTION_KEY` / `ADMIN_TOTP_ENCRYPTION_KEY`.
  - Short-lived signed Admin JWT tokens validated via `@nestjs/passport` + `passport-jwt` and strict route guards (`docs/routeguards.md`).
- **Trainee Portal Authentication:**
  - Passwordless verification via rate-limited SMS/mobile OTPs hashed with cryptographic `OTP_PEPPER` (minimum 32 characters in production).
  - 128-bit CSPRNG Smart Magic Links (`MagicLink`) exchanged for persistent `DeviceSession` tokens, supporting individual and global session revocation (`/trainee/profile`).

---

## 2. Confidentiality & Data Minimization

- **Staff Rating Shielding:** Confidential evaluation fields (`stars`, internal review notes) are stripped from public and trainee payloads by DB query omission and `TraineeSanitizerInterceptor`, ensuring participants never inspect internal staff ratings.
- **Certificate Verification:** Public verification (`/verify/[number]`) exposes only verified holder confirmation status, training title, and certificate identifier without leaking private mobile or identity documents.
- **Secret Isolation:** `.gitignore` strictly excludes `.env*` (except `.env.example`), `dump.rdb`, upload artifacts, and local database files from version control.

---

## 3. Startup & Build Security Safeguards

- **Production Environment Validator (`packages/shared/src/env.validator.ts`):**
  - Refuses API or Web startup in `NODE_ENV=production` if required cryptographic secrets are missing, too short, reused across distinct variables, or contain development placeholder values.
  - Rejects `localhost` / `127.0.0.1` API or web URLs in production runtime (`validateWebEnv`).
- **HTTP Hardening:**
  - Express/NestJS enables `helmet` (`crossOriginResourcePolicy: "cross-origin"`) and disables `x-powered-by`.
  - Next.js `middleware.ts` generates per-request cryptographic nonces (`crypto.getRandomValues`) and attaches strict `Content-Security-Policy` headers alongside `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `X-Frame-Options: DENY` headers in `next.config.ts`.
- **Anti-Mock CI Gate (`scripts/anti-mock-guard.js`):**
  - Scans `apps/api/src`, `apps/web`, and `packages` via TypeScript AST parsing to fail builds if hardcoded fake event arrays or placeholder strings exist in application source code.
