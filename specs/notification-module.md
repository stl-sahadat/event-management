# Notification Module Specification

## 1. Goal
Build a notification module as a channel-adapter system for managing SMS, Email, and Web Push notifications.

## 2. Adapters
- SSL Wireless SMS: Bangla Unicode, segment counting, delivery-report callback, sender ID.
- Email: SMTP support.
- Web Push: Stub.
- Extensibility: Interface for future WhatsApp/Telegram integration.

## 3. Template System
- Named templates, Bangla text support, variables ({name}, {link}, {event}, {date}).
- Preview functionality, versioning support.

## 4. Queue Management
- BullMQ for queuing.
- Features: rate limiting, retries (exponential back-off), idempotency keys, SMS-to-email fallback, priority lane.

## 5. Delivery Log
- Status tracking: queued, sent, delivered, failed, clicked.
- Provider message IDs.
- Cost estimation per campaign.

## 6. Safety
- Sandbox mode: Allow-list of numbers for staging.
- Dry-run mode: Audience size, sample message without sending.

## 7. Admin UI
- Send test message, view delivery logs.
