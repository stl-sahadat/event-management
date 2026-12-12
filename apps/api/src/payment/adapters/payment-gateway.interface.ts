// Module: Payment Gateway Interface
// Purpose: Define standardized contracts for Bangladeshi local payment gateways (bKash, Nagad, Cards)
// Key Features: Unified initiation, signature/hash verification, refund processing, and transaction status normalization.

export interface InitiatePaymentInput {
  transactionId: string;
  amount: number;
  currency?: string;
  customerName: string;
  customerEmail?: string;
  customerMobile: string;
  eventName: string;
  callbackUrl: string;
  paymentMethod?: string; // 'bkash' | 'nagad' | 'card' | 'any'
  metadata?: Record<string, any>;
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
  gatewayResponse?: any;
  error?: string;
}

export interface RefundInput {
  transactionId: string;
  bankTranId?: string;
  amount: number;
  reason: string;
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
  processRefund(input: RefundInput): Promise<RefundResult>;
}
