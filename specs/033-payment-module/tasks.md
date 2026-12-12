# Task Breakdown: Feature 033 (Payment Module)

- [ ] **Phase 1: Database Schema & Entity Models**
  - [ ] T001: Extend `Event` (`isPaid`, `fee`), `FormSubmission` (`paymentStatus`), and add `PaymentTransaction`, `PaymentStatus`, and `PaymentGateway` models in `prisma/schema.prisma`
  - [ ] T002: Run `npx prisma7 db push` and `npx prisma7 generate` to synchronize database schema

- [ ] **Phase 2: Payment Gateway Adapters**
  - [ ] T003: [US2] Define gateway interfaces and DTOs in `apps/api/src/payment/adapters/payment-gateway.interface.ts`
  - [ ] T004: [US2] Implement `LocalPaymentGatewayAdapter` supporting bKash, Nagad, cards (SSLCOMMERZ / direct PGW) with sandbox simulation in `apps/api/src/payment/adapters/local-payment-gateway.adapter.ts`
  - [ ] T005: [US2] Implement `PaymentGatewayFactory` in `apps/api/src/payment/payment-gateway.factory.ts`

- [ ] **Phase 3: Payment Service & Receipt Notifications**
  - [ ] T006: [US1, US2] Implement `PaymentService.initiatePayment` for application checkout in `apps/api/src/payment/payment.service.ts`
  - [ ] T007: [US3] Implement `PaymentService.verifyAndCompletePayment` with automated receipt SMS/email dispatch via `NotificationService`
  - [ ] T008: [US5] Implement `PaymentService.processRefund` with audit logging and refund notice SMS
  - [ ] T009: [US6] Implement `PaymentService.getReconciliationReport` and CSV export with CWE-1236 sanitization

- [ ] **Phase 4: Controllers & Route Guard Registration**
  - [ ] T010: [US2, US3] Implement `PaymentController` for public initiation, callbacks, and IPN webhooks in `apps/api/src/payment/payment.controller.ts`
  - [ ] T011: [US5, US6] Implement `AdminPaymentController` for transactions list, refund action, and reconciliation in `apps/api/src/payment/admin-payment.controller.ts`
  - [ ] T012: Register controllers and services in `PaymentModule` and wire into `AppModule`
  - [ ] T013: Register public callback/webhook routes in `apps/api/src/auth/tests/route-guard-inventory.spec.ts` `PUBLIC_ROUTES`

- [ ] **Phase 5: Automated Testing & Screening Invariance Verification**
  - [ ] T014: Author unit test suite `apps/api/src/payment/tests/payment.spec.ts` covering checkout, gateway callbacks, receipt SMS, refunds, and reconciliation
  - [ ] T015: [US4] Author test suite `apps/api/src/payment/tests/payment-screening-invariance.spec.ts` asserting screening scores and outcomes remain 100% invariant to payment status

- [ ] **Phase 6: Quality Gate & Verification**
  - [ ] T016: Run route guard inventory test and update `docs/routeguards.md`
  - [ ] T017: Run full regression test suite (`npm --prefix apps/api run test -- --run`) ensuring all existing 911 tests + new tests pass 100% green
  - [ ] T018: Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
  - [ ] T019: Commit all artifacts and code to `feat/033-payment-module`
