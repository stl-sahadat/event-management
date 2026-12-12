# Selection and Notification Engine

## Goal
Build the selection and notification engine for events.

## Scope
- Selection Logic: Finalize selected list, handle quotas, and automated waitlist promotion.
- Notification Engine: Bulk SMS (SSL Wireless) and Email integration.
- Digital QR Pass: Signed, unforgeable QR pass delivered via SMS/Email link.
- Reminders: Automated T-1 day and T-2 hours event reminders.
- Robustness: Idempotent messaging, secure QR tokens (JWT).

## Plan
1. **Schema Update**: Add `EventInvitation` model for QR tracking and invitation status.
2. **Selection Logic**: Add `finalizeSelection` and `promoteWaitlist` methods to `ScreeningService`.
3. **Notification Service**: Extend `NotificationService` to integrate with SSL Wireless.
4. **QR Generation**: Create `QrCodeService` to generate and validate signed JWT QR tokens.
5. **Scheduler**: Implement T-1 and T-2 hour reminders in `EventsScheduler`.
