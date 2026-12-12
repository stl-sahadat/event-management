# Technical Plan: Payment Module (bKash / Nagad / Cards)

**Feature ID**: `033-payment-module`  
**Status**: In Progress  
**Spec Reference**: `specs/033-payment-module/spec.md`

---

## 1. System Architecture

```text
               ┌────────────────────────────────────────────────────────┐
               │                    PaymentService                      │
               └───────────────────────────┬────────────────────────────┘
                                           │
                            PaymentGatewayFactory.getAdapter()
                                           │
                      ┌────────────────────┴────────────────────┐
                      ▼                                         ▼
            ┌───────────────────┐                     ┌───────────────────┐
            │LocalGatewayAdapter│                     │ Sandbox / Mock    │
            │(bKash/Nagad/Cards)│                     │ Simulation Mode   │
            └─────────┬─────────┘                     └───────────────────┘
                      │
           Checkout Redirection / IPN Webhook
                      │
                      ▼
         ┌─────────────────────────┐
         │ PaymentWebhookController│
         └────────────┬────────────┘
                      │
         ┌────────────┴────────────┐
         ▼                         ▼
┌──────────────────┐      ┌──────────────────────────┐
│PaymentTransaction│      │   NotificationService    │
│  State Mutation  │      │(Receipt SMS/Email Receipt│
└──────────────────┘      └──────────────────────────┘
```

---

## 2. Database Schema Extension (`prisma/schema.prisma`)

```prisma
enum PaymentStatus {
  UNPAID
  INITIATED
  PAID
  FAILED
  REFUNDED
}

enum PaymentGateway {
  SSLCOMMERZ
  BKASH
  NAGAD
  SHURJOPAY
}

model PaymentTransaction {
  id              String         @id @default(uuid())
  transactionId   String         @unique // e.g. "ASF-PAY-20261123-1A2B3C"
  submissionId    String?
  submission      FormSubmission? @relation(fields: [submissionId], references: [id], onDelete: SetNull)
  eventId         String
  event           Event          @relation(fields: [eventId], references: [id], onDelete: Cascade)
  profileId       String
  profile         Profile        @relation(fields: [profileId], references: [id], onDelete: Cascade)
  amount          Float
  currency        String         @default("BDT")
  gateway         PaymentGateway @default(BKASH)
  paymentMethod   String?        // "bkash", "nagad", "visa", "mastercard"
  status          PaymentStatus  @default(INITIATED)
  bankTranId      String?
  gatewayResponse Json?
  paidAt          DateTime?
  refundedAt      DateTime?
  refundReason    String?
  refundAdminId   String?
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt

  @@index([submissionId])
  @@index([eventId])
  @@index([profileId])
  @@index([status])
  @@index([gateway])
  @@index([createdAt])
}
```

On `Event`:

```prisma
  isPaid            Boolean     @default(false)
  fee               Float       @default(0)
  payments          PaymentTransaction[]
```

On `FormSubmission`:

```prisma
  paymentStatus     PaymentStatus @default(UNPAID)
  paymentTransactions PaymentTransaction[]
```

On `Profile`:

```prisma
  payments          PaymentTransaction[]
```

---

## 3. Gateway Adapter Interface (`payment-gateway.interface.ts`)

```ts
export interface InitiatePaymentInput {
  transactionId: string;
  amount: number;
  currency: string;
  customerName: string;
  customerEmail?: string;
  customerMobile: string;
  eventName: string;
  callbackUrl: string;
  paymentMethod?: string;
}

export interface InitiatePaymentResult {
  success: boolean;
  gatewayUrl: string;
  transactionId: string;
  sessionKey?: string;
  error?: string;
}

export interface VerifyPaymentResult {
  success: boolean;
  transactionId: string;
  amount: number;
  bankTranId?: string;
  paymentMethod?: string;
  status: "PAID" | "FAILED";
  rawResponse?: any;
  error?: string;
}

export interface RefundResult {
  success: boolean;
  refundId?: string;
  amount: number;
  error?: string;
}

export interface IPaymentGatewayAdapter {
  initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verifyPayment(
    callbackPayload: Record<string, any>,
  ): Promise<VerifyPaymentResult>;
  processRefund(
    transactionId: string,
    amount: number,
    reason: string,
  ): Promise<RefundResult>;
}
```

---

## 4. API Endpoints Design

1. **Public / Applicant Endpoints**:
   - `POST /payments/initiate`: Initiates checkout session for an application.
   - `POST /payments/callback`: Gateway redirect after completion.
   - `POST /payments/webhook` (IPN): Instant Payment Notification from gateway server.
   - `GET /payments/status/:transactionId`: Polling/status check endpoint for frontend.
2. **Administrative Endpoints (`@Roles('admin', 'super_admin')`)**:
   - `GET /admin/payments`: Paginated transaction list with filters (status, gateway, event, search).
   - `POST /admin/payments/:id/refund`: Initiates refund with reason and logs audit event.
   - `GET /admin/payments/reconciliation`: Summary analytics, MFS breakdowns, discrepancy detection.
   - `GET /admin/payments/reconciliation/export`: CSV export with formula injection sanitization.

---

## 5. Screening Invariance Assurance

- In `screening.service.ts`:
  Screening criteria evaluates scoring rules, quotas, applicant categories, and auto-decision thresholds.
  Zero references to `paymentStatus` are introduced into screening evaluation functions.
- The unit test suite will assert:
  Two identical submissions—one `UNPAID` and one `PAID`—produce identical screening scores and outcomes.

---

## 6. Verification Plan

1. **Prisma Migration**: Run `npx prisma7 db push` and `npx prisma7 generate` to apply schema additions.
2. **Unit & Integration Tests**:
   - `payment-gateway.adapter.spec.ts`: Test local gateway initiation, callback verification, and refund in sandbox mode.
   - `payment.service.spec.ts`: Test payment initiation, receipt dispatch, refund state mutation, and reconciliation aggregations.
   - `payment-screening-invariance.spec.ts`: Assert screening scores are 100% invariant to payment status.
3. **Route Guard Inventory**: Register public webhook/callback endpoints in `route-guard-inventory.spec.ts` ensuring 0 violations.
4. **Monorepo Tests & Quality**: Run full Vitest suite (911+ tests), `npm run typecheck`, and `npm run lint`.
