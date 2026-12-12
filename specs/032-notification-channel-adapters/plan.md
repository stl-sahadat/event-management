# Technical Plan: Notification Channel Adapters (WhatsApp & Telegram)

**Feature ID**: `032-notification-channel-adapters`  
**Status**: In Progress  
**Spec Reference**: `specs/032-notification-channel-adapters/spec.md`

---

## 1. System Architecture

```text
                               ┌─────────────────────────────────────────┐
                               │           NotificationService           │
                               └────────────────────┬────────────────────┘
                                                    │
                                     NotificationFactory.getAdapter()
                                                    │
           ┌────────────────────────┬───────────────┴───────────────┬────────────────────────┐
           ▼                        ▼                               ▼                        ▼
  ┌───────────────────┐    ┌─────────────────┐            ┌───────────────────┐    ┌──────────────────┐
  │ SSLWirelessAdapter│    │   SMTPAdapter   │            │WhatsAppBusiness...│    │TelegramBotAdapter│
  │    (SMS Telco)    │    │     (Email)     │            │    (Meta Graph)   │    │  (Telegram API)  │
  └───────────────────┘    └─────────────────┘            └─────────┬─────────┘    └────────┬─────────┘
                                                                    │                       │
                                                      HTTP Post     ▼         HTTP Post     ▼
                                                            WhatsApp Cloud       Telegram Server
                                                                    │                       │
                                                      Webhook In    │         Webhook In    │
                                                                    ▼                       ▼
                                                       ┌────────────────────────────────────────┐
                                                       │      NotificationWebhookController     │
                                                       └───────────────────┬────────────────────┘
                                                                           │
                                                                           ▼
                                                       ┌────────────────────────────────────────┐
                                                       │        NotificationReplyService        │
                                                       │   (Chat Identity, Opt-in, Replies)     │
                                                       └───────────────────┬────────────────────┘
                                                                           │
                                                                           ▼
                                                             Profile / Activity / Relief
```

---

## 2. Component Design & Responsibilities

### 2.1 Shared Interfaces (`packages/shared/src/notification.interface.ts`)

- Extend `NotificationChannel`:
  ```ts
  export enum NotificationChannel {
    SMS = "SMS",
    EMAIL = "EMAIL",
    PUSH = "PUSH",
    WHATSAPP = "WHATSAPP",
    TELEGRAM = "TELEGRAM",
  }
  ```
- Extend `INotificationPayload` to support interactive button specifications:
  ```ts
  export interface INotificationButton {
    type: "url" | "quick_reply";
    text: string;
    url?: string;
    payload?: string;
  }

  export interface INotificationPayload {
    to: string; // phone number (+8801...) or Telegram chat ID
    templateId: string;
    variables: Record<string, string>;
    content?: string;
    buttons?: INotificationButton[];
    priority?: "normal" | "emergency";
  }
  ```

### 2.2 WhatsApp Business Cloud API Adapter (`whatsapp-business.adapter.ts`)

- Target: `https://graph.facebook.com/v19.0/{PHONE_NUMBER_ID}/messages`
- Sends:
  - **Template Message** with dynamic components (Body parameters + CTA URL button for Magic Link).
  - **Interactive Message** with Quick Reply buttons (e.g. `["হ্যাঁ, প্রস্তুত", "অপারগ", "খুতবা সম্পন্ন"]`).
- Mock Mode: When `WHATSAPP_MOCK_MODE=true` or when `WHATSAPP_ACCESS_TOKEN` is unset, logs and returns deterministic success with mock message ID (`wamid.mock_123456789`).

### 2.3 Telegram Bot API Adapter (`telegram-bot.adapter.ts`)

- Target: `https://api.telegram.org/bot{BOT_TOKEN}/sendMessage`
- Sends message with `parse_mode: 'HTML'` and `reply_markup`:
  ```json
  {
    "inline_keyboard": [
      [
        {
          "text": "🔗 ট্রেইনি পোর্টাল ওপেন করুন",
          "url": "https://.../magic/token"
        },
        { "text": "✅ খুতবা সম্পন্ন", "callback_data": "KHUTBA_DELIVERED" }
      ]
    ]
  }
  ```
- Mock Mode: When `TELEGRAM_MOCK_MODE=true` or when `TELEGRAM_BOT_TOKEN` is unset, logs and returns deterministic mock message ID (`tg_mock_12345`).

### 2.4 Chat Identity Mapping Service (`chat-identity.service.ts`)

- **WhatsApp**:
  - Inbound webhook `entry[].changes[].value.messages[].from` is a phone number (e.g., `8801712345678`).
  - Normalizes via `normalizeBangladeshiMobile(from)` $\rightarrow$ `+8801712345678`.
  - Finds `Profile` by `mobile`.
  - Caches/records `whatsappId` in `profile.metadata`.
- **Telegram**:
  - If user sends contact message (`msg.contact.phone_number`), normalizes phone number, verifies matching profile, and saves `telegramChatId: msg.chat.id` in `Profile.metadata`.
  - Alternatively, if user sends `/start link_{token}`, resolves token to profile and saves `telegramChatId`.
  - Maps incoming `chat.id` to profile on all subsequent interactions.

### 2.5 Opt-in / Opt-out Management

- Recognizes inbound commands:
  - `STOP`: `STOP`, `UNSUBSCRIBE`, `অব্যাহতি`, `বন্ধ`
  - `START`: `START`, `OPTIN`, `চালু`
- Updates `Profile.metadata.channelPreferences = { whatsappOptOut: true, ... }`.
- When opted out, automated marketing/reminders skip delivery and log `OPTED_OUT`.
- Emergency disaster mobilizations bypass non-emergency opt-outs to ensure life safety warnings reach all registered relief team members.

### 2.6 One-Tap Inbound Reply Routing (`notification-reply.service.ts`)

- Receives inbound interactive button clicks or text messages:
  1. `"Yes"` / `"হ্যাঁ"` / `"REPLY_YES"`:
     - If active emergency relief campaign exists for the trainee's district, marks `LocalReliefTeamMember.status = 'READY'` or records RSVP acceptance.
     - Confirms via chat: "ধন্যবাদ! আস্-সুন্নাহ ফাউন্ডেশন ত্রাণ ও উদ্ধার তৎপরতায় আপনার অংশগ্রহণ নিশ্চিত করা হয়েছে।"
  2. `"No"` / `"না"` / `"REPLY_NO"`:
     - Records response as unavailable / declined.
     - Confirms: "আপনার বার্তাটি রেকর্ড করা হয়েছে। ধন্যবাদ।"
  3. `"Khutba delivered"` / `"খুতবা সম্পন্ন"` / `"খুতবা দিয়েছি"` / `"KHUTBA_DELIVERED"`:
     - Confirms weekly J-1 khutba completion for the imam's profile for the current week.
     - Creates/updates `ActivitySubmission` or khutba attendance record.
     - Confirms: "আলহামদুলিল্লাহ! আপনার আজকের জুমার খুতবা সম্পন্ন হওয়ার তথ্য রেকর্ড করা হয়েছে। জাযাকাল্লাহু খাইরান।"

### 2.7 Webhooks Controller (`notification-webhook.controller.ts`)

- `GET /notification/whatsapp/webhook`: Meta webhook verification (`hub.mode`, `hub.verify_token`, `hub.challenge`).
- `POST /notification/whatsapp/webhook`: Inbound message & status delivery payloads.
- `POST /notification/telegram/webhook`: Inbound Telegram updates (`message`, `callback_query`).
- Public route handling: Explicitly declared in `route-guard-inventory.spec.ts` `PUBLIC_ROUTES` to preserve 0 unguarded route violations.

---

## 3. Verification Strategy

1. **Unit & Integration Tests**:
   - `whatsapp-business.adapter.spec.ts`: Test WhatsApp template formatting, Magic Link CTA buttons, mock mode, and error handling.
   - `telegram-bot.adapter.spec.ts`: Test Telegram Markdown formatting, inline keyboard generation, and mock mode.
   - `chat-identity.service.spec.ts`: Test mobile normalization, profile mapping, and Telegram contact linkage.
   - `notification-reply.service.spec.ts`: Test "Yes/No", "Khutba delivered", and opt-in/opt-out keywords.
   - `notification-webhook.controller.spec.ts`: Test Meta verification challenge, WhatsApp incoming button payloads, and Telegram webhook payloads.
2. **Regression Testing**:
   - Run full 890-test API suite to guarantee 0 regressions across existing notification, scheduler, and admin suites.
   - Verify 0 route guard violations in `docs/routeguards.md`.
   - Run `npm run typecheck && npm run lint` to guarantee clean code.
