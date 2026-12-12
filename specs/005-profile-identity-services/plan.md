# Technical Plan: Profile Identity Services

## 1. Architecture Overview
```
+-------------------------------------------------------------------------+
|                               Client Layer                              |
|   Admin Portal (Next.js)             Trainee Portal / Public Form (Next)|
+-------------------+-------------------------------------+---------------+
                    | (Bearer JWT)                        | (Session Cookie / Step-Up)
                    v                                     v
+------------------------------------+  +---------------------------------+
|        Admin Security Boundary     |  |    Trainee Security Boundary    |
|  - JwtAuthGuard                    |  |  - TraineeAuthGuard             |
|  - RolesGuard (admin only)         |  |  - DeviceSessionService         |
|  - RbacGuard                       |  |  - Step-Up Token Verifier       |
|  * Rejects role='trainee' & STEP_UP|  |                                 |
+-------------------+----------------+  +-----------------+---------------+
                    |                                     |
                    +------------------+------------------+
                                       |
+--------------------------------------v----------------------------------+
|                            Backend Services                             |
|  - ProfileService (Normalize, Merge, Verified Number Change)            |
|  - OtpService (Rate-limiting, Magic Link, Throttling Audit)             |
|  - DeviceSessionService (30-day Sliding Cookie, Device Registry)        |
+--------------------------------------+----------------------------------+
                                       |
+--------------------------------------v----------------------------------+
|                          Prisma 8 Database                              |
|  Profile, DeviceSession, MobileChangeRequest, OTP, MagicLink, AuditLog  |
+-------------------------------------------------------------------------+
```

## 2. API Contracts & Security Controls
1. **Trainee Authentication & Sessions:**
   - `POST /trainee/auth/verify-otp` -> Returns 30-day sliding session cookie (`as_sunnah_trainee_session`).
   - `GET /trainee/devices` -> Lists active device sessions.
   - `DELETE /trainee/devices/:sessionId` -> Revokes device session.
   - `POST /trainee/devices/sign-out` -> Signs out current device.
2. **Sensitive Operations & Step-Up:**
   - `POST /trainee/auth/step-up/request` -> Dispatches step-up OTP.
   - `POST /trainee/auth/step-up/verify` -> Issues 10-minute single-purpose `stepUpToken`.
   - `POST /trainee/change-mobile/request` -> Requires `x-step-up-token`.
   - `POST /trainee/change-mobile/verify-old` -> Verifies old number OTP.
   - `POST /trainee/change-mobile/verify-new` -> Verifies new number OTP.
   - `POST /trainee/change-mobile/verify` -> Finalizes change.
3. **Admin Merge & Management:**
   - `POST /profiles/merge` -> Merges two profiles (Admin only).
