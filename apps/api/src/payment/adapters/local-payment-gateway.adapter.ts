// Module: Local Payment Gateway Adapter
// Purpose: Concrete gateway adapter for Bangladeshi payments supporting bKash, Nagad, and cards
// Key Features: Multi-MFS checkout URL creation, IPN callback verification, refund processing, and sandbox simulation.

import {
  IPaymentGatewayAdapter,
  InitiatePaymentInput,
  InitiatePaymentResult,
  VerifyPaymentResult,
  RefundInput,
  RefundResult,
} from "./payment-gateway.interface";

export interface LocalGatewayConfig {
  storeId?: string;
  storePassword?: string;
  baseUrl?: string;
  isLive?: boolean;
  useMock?: boolean;
}

export class LocalPaymentGatewayAdapter implements IPaymentGatewayAdapter {
  private config: LocalGatewayConfig;

  constructor(config?: LocalGatewayConfig) {
    this.config = {
      storeId: config?.storeId || process.env.PAYMENT_GATEWAY_STORE_ID || "",
      storePassword:
        config?.storePassword ||
        process.env.PAYMENT_GATEWAY_STORE_PASSWORD ||
        "",
      baseUrl:
        config?.baseUrl ||
        process.env.PAYMENT_GATEWAY_BASE_URL ||
        "https://sandbox.sslcommerz.com",
      isLive:
        config?.isLive ??
        (process.env.PAYMENT_SANDBOX_MODE === "false" ||
          process.env.NODE_ENV === "production"),
      useMock:
        config?.useMock ??
        (process.env.PAYMENT_MOCK_MODE === "true" ||
          !process.env.PAYMENT_GATEWAY_STORE_ID),
    };
  }

  /**
   * Initiates payment session with gateway and retrieves checkout redirection URL
   */
  async initiatePayment(
    input: InitiatePaymentInput,
  ): Promise<InitiatePaymentResult> {
    // 1. Sandbox simulation mode
    if (this.config.useMock || !this.config.storeId) {
      const simulatedSessionKey = `sim_sess_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const delimiter = input.callbackUrl.includes("?") ? "&" : "?";
      const simulatedGatewayUrl = `${input.callbackUrl}${delimiter}tran_id=${input.transactionId}&status=VALID&val_id=${simulatedSessionKey}&amount=${input.amount}&card_type=${input.paymentMethod || "bkash"}`;

      return {
        success: true,
        gatewayUrl: simulatedGatewayUrl,
        transactionId: input.transactionId,
        sessionKey: simulatedSessionKey,
      };
    }

    // 2. Production HTTP call to gateway API
    const postData = {
      store_id: this.config.storeId,
      store_passwd: this.config.storePassword,
      total_amount: input.amount,
      currency: input.currency || "BDT",
      tran_id: input.transactionId,
      success_url: input.callbackUrl,
      fail_url: input.callbackUrl,
      cancel_url: input.callbackUrl,
      ipn_url: input.callbackUrl,
      cus_name: input.customerName,
      cus_email: input.customerEmail || "applicant@assunnahfoundation.org",
      cus_phone: input.customerMobile,
      product_name: input.eventName,
      product_category: "Event Registration",
      product_profile: "general",
      opt_a: input.paymentMethod || "any",
    };

    try {
      const res = await fetch(`${this.config.baseUrl}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(postData as any).toString(),
      });

      const data = await res.json().catch(() => ({}));

      if (data?.status === "SUCCESS" && data?.GatewayPageURL) {
        return {
          success: true,
          gatewayUrl: data.GatewayPageURL,
          transactionId: input.transactionId,
          sessionKey: data.sessionkey,
        };
      }

      return {
        success: false,
        gatewayUrl: "",
        transactionId: input.transactionId,
        error: data?.failedreason || "Payment initiation failed at gateway",
      };
    } catch (err: any) {
      return {
        success: false,
        gatewayUrl: "",
        transactionId: input.transactionId,
        error: err.message || "Failed to reach payment gateway",
      };
    }
  }

  /**
   * Validates gateway callback/IPN payload and verifies transaction settlement
   */
  async verifyPayment(
    callbackPayload: Record<string, any>,
  ): Promise<VerifyPaymentResult> {
    const tranId =
      callbackPayload.tran_id || callbackPayload.transactionId || "";
    const rawStatus = (callbackPayload.status || "").toUpperCase();
    const valId = callbackPayload.val_id || callbackPayload.bank_tran_id || "";
    const amount = parseFloat(callbackPayload.amount || "0");
    const paymentMethod = (
      callbackPayload.card_type ||
      callbackPayload.paymentMethod ||
      "bkash"
    ).toLowerCase();

    // 1. Sandbox simulation check
    if (this.config.useMock || !this.config.storeId) {
      if (
        rawStatus === "VALID" ||
        rawStatus === "SUCCESS" ||
        rawStatus === "PAID"
      ) {
        return {
          success: true,
          transactionId: tranId,
          amount,
          bankTranId: valId || `sim_bank_${Date.now()}`,
          paymentMethod,
          status: "PAID",
          gatewayResponse: callbackPayload,
        };
      }

      return {
        success: false,
        transactionId: tranId,
        amount,
        status: "FAILED",
        error: callbackPayload.error || "Payment was rejected or cancelled",
        gatewayResponse: callbackPayload,
      };
    }

    // 2. Production server-to-server validation query
    try {
      const verifyUrl = `${this.config.baseUrl}/validator/api/validationserverAPI.php?val_id=${valId}&store_id=${this.config.storeId}&store_passwd=${this.config.storePassword}&format=json`;
      const res = await fetch(verifyUrl);
      const data = await res.json().catch(() => ({}));

      if (data?.status === "VALID" || data?.status === "VALIDATED") {
        return {
          success: true,
          transactionId: data.tran_id || tranId,
          amount: parseFloat(data.amount || String(amount)),
          bankTranId: data.bank_tran_id || valId,
          paymentMethod: (data.card_type || paymentMethod).toLowerCase(),
          status: "PAID",
          gatewayResponse: data,
        };
      }

      return {
        success: false,
        transactionId: tranId,
        amount,
        status: "FAILED",
        error:
          data?.error || "Validation API returned invalid transaction state",
        gatewayResponse: data,
      };
    } catch (err: any) {
      return {
        success: false,
        transactionId: tranId,
        amount,
        status: "FAILED",
        error: err.message || "Failed to contact gateway validation API",
      };
    }
  }

  /**
   * Issues refund through the payment gateway
   */
  async processRefund(input: RefundInput): Promise<RefundResult> {
    // 1. Sandbox simulation
    if (this.config.useMock || !this.config.storeId) {
      return {
        success: true,
        refundId: `ref_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        amount: input.amount,
      };
    }

    // 2. Live gateway refund request
    const postData = {
      store_id: this.config.storeId,
      store_passwd: this.config.storePassword,
      refund_amount: input.amount,
      refund_remarks: input.reason,
      bank_tran_id: input.bankTranId,
      refe_id: input.transactionId,
    };

    try {
      const res = await fetch(
        `${this.config.baseUrl}/validator/api/merchantTransIDvalidationAPI.php`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(postData as any).toString(),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (data?.status === "success" || data?.status === "SUCCESS") {
        return {
          success: true,
          refundId: data.refund_ref_id || `ref_${Date.now()}`,
          amount: input.amount,
        };
      }

      return {
        success: false,
        amount: input.amount,
        error: data?.error_reason || "Gateway rejected refund request",
      };
    } catch (err: any) {
      return {
        success: false,
        amount: input.amount,
        error: err.message || "Refund API connection error",
      };
    }
  }
}
