# Feature Specification: Payment Module (bKash / Nagad / Cards)

**Feature ID**: `033-payment-module`  
**Status**: In Progress  
**Created**: November 23, 2026  
**Scope**: Paid event option, payment status in applications, local gateway adapters (bKash, Nagad, cards via SSLCOMMERZ / direct PGW), automated receipt SMS/email, refund operations, and administrative reconciliation reporting. Screening and selection rules remain strictly independent of payment status.

---

## 1. Context & Business Value

While many As-Sunnah Foundation training programs (such as nationwide Imam conferences) are fully sponsored and free of charge, certain specialized workshops, residential courses, and publications require a registration fee or material contribution.

This feature adds an integrated payment processing system tailored to Bangladesh's digital finance ecosystem (bKash, Nagad, Visa, Mastercard, and internet banking) while upholding core Foundation principles:

1. **Paid Event Option**: Administrators can configure an event as free (`isPaid: false`) or paid (`isPaid: true`, `fee: BDT`).
2. **Application Payment Lifecycle**: Applications track their payment status (`UNPAID`, `INITIATED`, `PAID`, `FAILED`, `REFUNDED`) without mixing financial state with academic/screening criteria.
3. **Independent Screening & Meritocracy**: Selection, shortlisting, and quotas are based purely on merit and eligibility criteria, never on payment.
4. **Automated Receipts & Transparency**: Instant receipt notifications via SMS and email with immutable transaction references.
5. **Refunds & Reconciliation**: Full auditability, administrative refund triggers with reasons, and discrepancy-free financial reconciliation reports.

---

## 2. User Stories & Acceptance Criteria

### User Story 1 (P1): Paid Event Configuration

- **As an** Event Manager,
- **I want to** mark an event as paid and specify the registration fee in BDT,
- **So that** applicants are notified of fee requirements upon applying.
- **Acceptance Criteria**:
  - `Event` entity supports `isPaid: boolean` and `fee: number`.
  - When creating or editing an event, `fee` is validated (must be $\ge 0$).
  - Public event view clearly indicates whether an event is free or paid with fee amount in Bengali numerals (`৳৫০০`).

### User Story 2 (P1): Payment Initiation & Gateway Redirection

- **As an** Applicant,
- **I want to** pay my registration fee via bKash, Nagad, or debit/credit card,
- **So that** my registration payment is confirmed securely through official channels.
- **Acceptance Criteria**:
  - `POST /payments/initiate` creates a `PaymentTransaction` with status `INITIATED`.
  - Connects to local gateway adapter (supporting bKash, Nagad, cards) and returns checkout redirection URL.
  - Generates unique, non-colliding transaction ID (`ASF-PAY-YYYYMMDD-XXXX`).
  - Supports sandbox / mock mode for local testing and CI without real credentials.

### User Story 3 (P1): Webhook Callback & Instant Receipt Notifications

- **As an** Applicant,
- **I want to** receive an immediate confirmation SMS/email with a receipt upon successful payment,
- **So that** I have permanent proof of my transaction.
- **Acceptance Criteria**:
  - `POST /payments/callback` and `POST /payments/webhook` securely verify gateway IPN/callback signatures.
  - On payment verification, updates `PaymentTransaction.status = 'PAID'` and `FormSubmission.paymentStatus = 'PAID'`.
  - Dispatches receipt SMS via `NotificationService` containing amount, event title, and transaction ID.

### User Story 4 (P1): Independent Screening Invariant

- **As a** Foundation Trustee,
- **I want** the screening engine and selection rules to operate completely independent of payment status,
- **So that** selection integrity and fair quota distributions remain incorruptible.
- **Acceptance Criteria**:
  - `ScreeningService` evaluates applicant scores and selection purely on form responses and profile criteria.
  - An unpaid applicant can still be screened and shortlisted; payment status is tracked in a separate domain.
  - Verified by dedicated automated tests asserting score invariance regardless of `paymentStatus`.

### User Story 5 (P2): Administrative Refund Operations

- **As a** Finance Administrator,
- **I want to** issue a refund for an unselected or cancelled applicant with a logged reason,
- **So that** funds are returned ethically and documented in audit logs.
- **Acceptance Criteria**:
  - `POST /admin/payments/:id/refund` requires admin authentication.
  - Transitions `PaymentTransaction.status = 'REFUNDED'` and records `refundReason`, `refundedAt`, `refundAdminId`.
  - Dispatches refund notice SMS to applicant.

### User Story 6 (P2): Financial Reconciliation Reports

- **As a** Finance Auditor,
- **I want** a reconciliation report showing total collections, fees, refunds, and gateway breakdown,
- **So that** our accounts balance accurately with bank and MFS statements.
- **Acceptance Criteria**:
  - `GET /admin/payments/reconciliation` returns summary metrics (gross collections, refunds, net revenue, success rates) and gateway breakdown.
  - Supports CSV export with CWE-1236 formula injection escaping.

---

## 3. Out of Scope

- Direct cash collection at physical counter without digital gateway entry.
- International payment gateways (PayPal, Stripe) outside Bangladesh currency regulations.
