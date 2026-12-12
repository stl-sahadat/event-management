# Task Breakdown: Feature 032 (Notification Channel Adapters)

- [ ] **Phase 1: Shared Contracts & Module Setup**
  - [ ] T001: Extend `NotificationChannel` (`WHATSAPP`, `TELEGRAM`) and `INotificationPayload` with interactive button types in `packages/shared/src/notification.interface.ts`
  - [ ] T002: Build `@as-sunnah/shared` package and verify export signatures

- [ ] **Phase 2: Channel Adapters Implementation**
  - [ ] T003: [US1] Implement `WhatsAppBusinessAdapter` supporting Meta Cloud API, Magic Link CTA buttons, quick replies, and mock mode in `apps/api/src/notification/adapters/whatsapp-business.adapter.ts`
  - [ ] T004: [US2] Implement `TelegramBotAdapter` supporting Telegram Bot API, inline keyboards with Magic Link URLs and callback actions, and mock mode in `apps/api/src/notification/adapters/telegram-bot.adapter.ts`
  - [ ] T005: [US1, US2] Update `NotificationFactory` to resolve `WHATSAPP` and `TELEGRAM` channels in `apps/api/src/notification/notification.factory.ts`

- [ ] **Phase 3: Chat Identity Mapping & Inbound Reply Processing**
  - [ ] T006: [US3] Implement `ChatIdentityService` for verified mobile number mapping, WhatsApp phone matching, and Telegram contact linkage in `apps/api/src/notification/chat-identity.service.ts`
  - [ ] T007: [US4, US5] Implement `NotificationReplyService` for one-tap replies (Yes/No, Khutba delivered) and opt-in/opt-out (`STOP`/`START`) in `apps/api/src/notification/notification-reply.service.ts`

- [ ] **Phase 4: Webhook Controller & Route Security**
  - [ ] T008: [US4] Implement `NotificationWebhookController` for Meta verification challenge and incoming WhatsApp/Telegram webhooks in `apps/api/src/notification/notification-webhook.controller.ts`
  - [ ] T009: [US4] Register webhook endpoints in `apps/api/src/auth/tests/route-guard-inventory.spec.ts` `PUBLIC_ROUTES` ensuring zero unguarded route violations
  - [ ] T010: Register adapters and services in `NotificationModule` (`apps/api/src/notification/notification.module.ts`)

- [ ] **Phase 5: Notification Service Integration**
  - [ ] T011: [US5, US6] Update `NotificationService.send()` to verify opt-out status, support multi-channel routing, and preserve core job logic in `apps/api/src/notification/notification.service.ts`

- [ ] **Phase 6: Automated Testing & Quality Gate**
  - [ ] T012: Author comprehensive unit test suite `apps/api/src/notification/tests/channel-adapters.spec.ts` covering WhatsApp, Telegram, identity mapping, one-tap replies, and opt-outs
  - [ ] T013: Run route guard inventory test and update `docs/routeguards.md`
  - [ ] T014: Run full regression test suite (`npm --prefix apps/api run test -- --run`) ensuring all existing 890 tests + new tests pass 100% green
  - [ ] T015: Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
  - [ ] T016: Commit all artifacts and code to `feat/032-notification-channel-adapters`
