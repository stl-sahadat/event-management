# Feature Specification: Notification Channel Adapters (WhatsApp Business API & Telegram Bot)

**Feature ID**: `032-notification-channel-adapters`  
**Status**: In Progress  
**Created**: November 23, 2026  
**Scope**: Channel adapters for WhatsApp Business API and Telegram Bot, templated Magic Link CTA buttons, one-tap inbound replies, verified mobile identity mapping, and opt-in/opt-out compliance.

---

## 1. Context & Business Value

The As-Sunnah Foundation currently uses SMS (via SSL Wireless) and Email (via SMTP) for transactional notifications, annual calendar reminders (J-1 to J-12), and emergency disaster mobilization. While SMS is ubiquitous, it incurs telco segment costs and cannot provide interactive rich buttons.

Adding channel adapters for **WhatsApp Business Cloud API** and **Telegram Bot API** enables:

1. **Interactive Templated Messages with Buttons**: Magic Link CTA buttons that take imams directly into the Trainee Portal with a single tap, and quick-reply action buttons.
2. **Instant One-Tap Inbound Actions**: Receiving rapid replies ("Yes" / "No" for emergency mobilization/RSVP, and "Khutba delivered" for weekly J-1 khutba tracking) directly via webhooks.
3. **Identity Mapping via Verified Mobile**: Seamlessly binding WhatsApp numbers (E.164) and Telegram chat identities (via shared verified contact or authentication link) to registered Foundation profiles.
4. **Compliance & Provider Policies**: Respecting 24-hour customer care windows, opt-in/opt-out (`STOP` / `START`) handling, and zero regression to existing core job logic.

---

## 2. User Stories

### User Story 1 (P1): WhatsApp Business API Adapter & Magic Link Buttons

- **As a** Trainee or Imam,
- **I want to** receive Foundation notices and reminders via WhatsApp with interactive Magic Link buttons and quick-reply chips,
- **So that** I can access my trainee portal or confirm actions without typing URLs or waiting for SMS delivery.
- **Acceptance Criteria**:
  - `WhatsAppBusinessAdapter` implements `INotificationAdapter` with templated messaging and interactive button components.
  - Sends interactive CTA button containing the unique Smart Magic Link URL.
  - Supports mock mode (`WHATSAPP_MOCK_MODE=true` or missing credentials) for reliable offline testing.

### User Story 2 (P1): Telegram Bot Adapter with Inline Keyboards

- **As a** Madrasa Teacher or Field Volunteer using Telegram,
- **I want to** receive notifications with inline keyboard buttons for portal access and action confirmations,
- **So that** I can interact with Foundation broadcasts smoothly in areas with limited SMS connectivity.
- **Acceptance Criteria**:
  - `TelegramBotAdapter` implements `INotificationAdapter` supporting Markdown/HTML formatting and `inline_keyboard` (URL buttons and callback buttons).
  - Supports mock mode (`TELEGRAM_MOCK_MODE=true`) for deterministic local and CI testing.

### User Story 3 (P1): Verified Mobile Identity Mapping

- **As a** System Administrator,
- **I want** inbound WhatsApp messages and Telegram chats to be mapped to the trainee's profile by their verified mobile number (`+8801XXXXXXXXX`),
- **So that** all interactions are securely attributed to the correct individual.
- **Acceptance Criteria**:
  - WhatsApp `from` phone numbers are normalized to canonical E.164 and matched to `Profile.mobile`.
  - Telegram users can link their profile by sharing their verified Telegram contact or via an authentication token.
  - Once mapped, `metadata.whatsappId` or `metadata.telegramChatId` is persisted and indexed for direct lookups.

### User Story 4 (P1): Inbound One-Tap Replies & Webhook Handling

- **As a** Trainee,
- **I want to** tap "Yes" or "No" for relief mobilization and "Khutba delivered" after Friday prayer,
- **So that** my status is immediately updated without logging in or filling forms.
- **Acceptance Criteria**:
  - Secure webhook endpoints: `GET/POST /notification/whatsapp/webhook` and `POST /notification/telegram/webhook`.
  - "Yes" / "No" updates corresponding emergency campaign or RSVP records.
  - "Khutba delivered" / "খুতবা সম্পন্ন" records the weekly khutba delivery confirmation and notifies the imam with a thankful confirmation.

### User Story 5 (P2): Opt-in / Opt-out & Provider Policy Enforcement

- **As a** Trainee,
- **I want to** be able to opt out of notifications by texting "STOP" or "অব্যাহতি" and opt back in with "START" or "চালু",
- **So that** my communication preferences are strictly respected.
- **Acceptance Criteria**:
  - Keywords `STOP`, `UNSUBSCRIBE`, `অব্যাহতি`, `বন্ধ` toggle `metadata.channelOptOut`.
  - Automated jobs check opt-out flags before dispatching promotional/automated messages (emergency alerts bypass non-emergency opt-outs).
  - WhatsApp 24-hour service window rules are adhered to.

### User Story 6 (P1): Core Job Logic Non-Regression

- **As a** Platform Maintainer,
- **I want** all existing BullMQ queue jobs (J-1 to J-12), broadcasts, and SMS flows to remain 100% intact,
- **So that** adding new channel adapters introduces zero regressions to the existing 890 tests.
- **Acceptance Criteria**:
  - All 890 existing tests pass.
  - Core job dispatch signatures and contracts remain backwards-compatible.

---

## 3. Out of Scope

- Modifying existing BullMQ queue names or replacing SSL Wireless SMS as the primary fallback.
- Creating native mobile chat clients (communication runs over official WhatsApp and Telegram networks).
