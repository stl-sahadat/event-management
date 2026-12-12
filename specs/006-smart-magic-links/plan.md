# Technical Plan: Smart Magic Links

## 1. Architecture Overview
```
Incoming Request (/l/:token or /magic/:token)
                 |
                 v
   +------------------------------+
   |   Brute-Force & IP Throttler |  (Max 5 fails / 15m) -> /magic/status?status=rate_limited
   +--------------+---------------+
                  |
                  v
   +------------------------------+
   | Hash Token (SHA-256)         |
   | DB Lookup by tokenHash       |
   +--------------+---------------+
                  |
        +---------+---------+
        |                   |
    [Invalid/Expired/Used] [Valid Active]
        |                   |
        v                   +-------------------------------+
   Redirect to              |                               |
   /bn/magic/status         | (PURPOSE == 'SESSION')        | (PURPOSE == 'ACTION')
   (with OTP recovery)      v                               v
                     Issue Device Session          Redirect to Action Page:
                     Set 30-Day Cookie             - /magic/khutba-confirmation
                     Redirect to /trainee/portal   - /magic/poll
                                                   - /magic/report-upload
                                                   - /magic/class-join
```

## 2. Cryptographic & Database Design
1. **Prisma Model `MagicLink`:**
   - `id`: String (UUID)
   - `tokenHash`: String @unique (SHA-256)
   - `profileId`: String? (FK to `Profile`)
   - `mobile`: String?
   - `purpose`: String (`ACTION` | `SESSION`)
   - `scope`: String (`REPORT_UPLOAD` | `KHUTBA_CONFIRMATION` | `CLASS_JOIN` | `POLL_RESPONSE` | `PORTAL_LOGIN`)
   - `expiresAt`: DateTime
   - `used`: Boolean @default(false)
   - `usedAt`: DateTime?
   - `clickedAt`: DateTime?
   - `clickCount`: Int @default(0)
   - `channel`: String? (`SMS` | `EMAIL` | `WHATSAPP`)
   - `campaign`: String?
   - `isSingleUse`: Boolean @default(true)
   - `isRevoked`: Boolean @default(false)
   - `metadata`: Json?

## 3. Template Engine Integration
In `TemplateService.renderTemplate(template, variables)`:
- If template contains `{link}`, a scoped smart magic link is dynamically generated using the recipient profile and context parameters and substituted seamlessly into the message payload.
