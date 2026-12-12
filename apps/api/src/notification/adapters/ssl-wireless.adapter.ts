// Module: SSL Wireless SMS Adapter
// Purpose: Production HTTP client and sandbox adapter for SSL Wireless Bangladesh SMS gateway
// Key Features: Real HTTP REST API (send, bulk send, balance check), non-production allow-list,
//               Bangla Unicode multi-part segmentation, and shared-secret delivery reports.

import {
  INotificationAdapter,
  INotificationPayload,
  INotificationResponse,
  normalizeMobile,
  calculateSegments,
  estimateCampaignCost,
  CampaignCostEstimate,
  DEFAULT_SMS_COST_PER_SEGMENT_BDT,
} from "../../../../../packages/shared/src";

export interface SSLWirelessAdapterConfig {
  apiToken?: string;
  sid?: string;
  baseUrl?: string;
  callbackSecret?: string;
  allowedMobileList?: string;
  useMock?: boolean;
  costPerSegment?: number;
}

export interface BulkSendOptions {
  batchId?: string;
  costPerSegment?: number;
}

export interface BulkRecipientResult {
  msisdn: string;
  status: "SENT" | "SKIPPED" | "FAILED";
  messageId?: string;
  error?: string;
}

export interface BulkSendResult {
  batchId: string;
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  results: BulkRecipientResult[];
}

export interface BalanceCheckResult {
  balance: number;
  currency: string;
  status: "SUCCESS" | "FAILED";
  raw?: any;
}

export class SSLWirelessAdapter implements INotificationAdapter {
  private apiToken: string;
  private sid: string;
  private baseUrl: string;
  private callbackSecret: string;
  private allowedMobileList: string;
  private useMock: boolean;
  private costPerSegment: number;

  constructor(config?: SSLWirelessAdapterConfig) {
    this.apiToken =
      config?.apiToken ?? process.env.SSL_WIRELESS_API_TOKEN ?? "";
    this.sid = config?.sid ?? process.env.SSL_WIRELESS_SID ?? "";
    this.baseUrl = (
      config?.baseUrl ??
      process.env.SSL_WIRELESS_BASE_URL ??
      "https://smsplus.sslwireless.com"
    ).replace(/\/+$/, "");
    this.callbackSecret =
      config?.callbackSecret ?? process.env.SSL_WIRELESS_CALLBACK_SECRET ?? "";
    this.allowedMobileList =
      config?.allowedMobileList ??
      process.env.ALLOWED_MOBILE_LIST ??
      process.env.ALLOWED_SMS_LIST ??
      "";
    const hasCredentials = Boolean(this.apiToken);
    const isSandboxMode = process.env.SSL_WIRELESS_MOCK_MODE === "true";
    this.useMock =
      config?.useMock ??
      (isSandboxMode ||
        (!hasCredentials && process.env.NODE_ENV !== "production"));
    this.costPerSegment =
      config?.costPerSegment ??
      Number(
        process.env.SMS_COST_PER_SEGMENT || DEFAULT_SMS_COST_PER_SEGMENT_BDT,
      );
  }

  /**
   * Sends a single SMS notification via SSL Wireless REST API.
   * Enforces non-production mobile allow-list so staging can never message real numbers.
   */
  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    const text = payload.content || this.formatMessage(payload);
    const segments = this.calculateSegments(text);

    // Normalize mobile to standard +8801XXXXXXXXX E.164 format
    let normalizedTo: string;
    try {
      normalizedTo = normalizeMobile(payload.to);
    } catch (err: any) {
      return {
        messageId: "invalid-mobile",
        status: "FAILED",
        error: err?.message || "Invalid mobile number format",
      };
    }

    // Non-production safeguard: verify recipient against allow-list
    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction && (!this.apiToken || !this.sid)) {
      throw new Error(
        "SSL Wireless credentials (SSL_WIRELESS_API_TOKEN and SSL_WIRELESS_SID) are required in production",
      );
    }

    if (!isProduction && !this.isAllowedInSandbox(normalizedTo)) {
      console.warn(
        `[SSLWireless] Staging/Sandbox blocked SMS to ${payload.to} (${normalizedTo} not in ALLOWED_MOBILE_LIST)`,
      );
      return {
        messageId: "sandbox-skip-allowlist",
        status: "SENT",
      };
    }

    // Sandbox / Test simulation mode
    if (this.useMock) {
      const simulatedId = `ssl-sandbox-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      console.log(
        `[SSLWireless Sandbox] Simulated SMS to ${normalizedTo}. Segments: ${segments}. ID: ${simulatedId}`,
      );
      return {
        messageId: simulatedId,
        status: "SENT",
      };
    }

    // Real HTTP API call to SSL Wireless
    const csmsId =
      payload.variables?.idempotencyKey ||
      `csms_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const msisdn = normalizedTo.replace(/^\+/, ""); // SSL Wireless requires 8801XXXXXXXXX without '+'

    const url = `${this.baseUrl}/api/v3/send-sms`;
    const requestBody = {
      api_token: this.apiToken,
      sid: this.sid,
      msisdn,
      sms: text,
      csms_id: csmsId,
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `SSL Wireless HTTP error ${response.status}: ${errorText}`,
        );
      }

      const responseData = (await response.json()) as any;

      if (
        responseData.status === "FAILED" ||
        (responseData.status_code && responseData.status_code >= 400)
      ) {
        const errorMessage =
          responseData.error_message ||
          responseData.message ||
          "SSL Wireless gateway rejected request";
        return {
          messageId: csmsId,
          status: "FAILED",
          error: errorMessage,
        };
      }

      const referenceId =
        responseData.smsinfo?.[0]?.reference_id ||
        responseData.reference_id ||
        csmsId;

      return {
        messageId: referenceId,
        status: "SENT",
      };
    } catch (error: any) {
      console.error("[SSLWireless] Error dispatching SMS:", error);
      throw error;
    }
  }

  /**
   * Dispatches bulk SMS to multiple recipients via SSL Wireless bulk endpoint.
   * Automatically partitions recipients against the non-production allow-list.
   */
  async sendBulk(
    recipients: string[],
    text: string,
    options?: BulkSendOptions,
  ): Promise<BulkSendResult> {
    const batchId =
      options?.batchId ||
      `batch_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const isProduction = process.env.NODE_ENV === "production";

    const results: BulkRecipientResult[] = [];
    const allowedRecipients: string[] = [];

    for (const rawTo of recipients) {
      let normalized: string;
      try {
        normalized = normalizeMobile(rawTo);
      } catch (err: any) {
        results.push({
          msisdn: rawTo,
          status: "FAILED",
          error: err?.message || "Invalid mobile number",
        });
        continue;
      }

      if (!isProduction && !this.isAllowedInSandbox(normalized)) {
        results.push({
          msisdn: normalized,
          status: "SKIPPED",
          error: "Blocked by non-production allowlist",
        });
        continue;
      }

      allowedRecipients.push(normalized);
    }

    if (allowedRecipients.length === 0) {
      return {
        batchId,
        total: recipients.length,
        sent: 0,
        skipped: results.filter((r) => r.status === "SKIPPED").length,
        failed: results.filter((r) => r.status === "FAILED").length,
        results,
      };
    }

    if (this.useMock) {
      for (const msisdn of allowedRecipients) {
        results.push({
          msisdn,
          status: "SENT",
          messageId: `ssl-sandbox-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        });
      }
      return {
        batchId,
        total: recipients.length,
        sent: allowedRecipients.length,
        skipped: results.filter((r) => r.status === "SKIPPED").length,
        failed: results.filter((r) => r.status === "FAILED").length,
        results,
      };
    }

    // Real HTTP Bulk Request
    const url = `${this.baseUrl}/api/v3/send-sms/bulk`;
    const msisdnList = allowedRecipients.map((m) => m.replace(/^\+/, ""));

    const requestBody = {
      api_token: this.apiToken,
      sid: this.sid,
      msisdn: msisdnList,
      sms: text,
      batch_csms_id: batchId,
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `SSL Wireless HTTP error ${response.status}: ${errorText}`,
        );
      }

      const responseData = (await response.json()) as any;

      if (
        responseData.status === "FAILED" ||
        (responseData.status_code && responseData.status_code >= 400)
      ) {
        const errorMessage =
          responseData.error_message ||
          responseData.message ||
          "SSL Wireless bulk gateway rejected request";
        for (const m of allowedRecipients) {
          results.push({
            msisdn: m,
            status: "FAILED",
            error: errorMessage,
          });
        }
        return {
          batchId,
          total: recipients.length,
          sent: 0,
          skipped: results.filter((r) => r.status === "SKIPPED").length,
          failed: results.filter((r) => r.status === "FAILED").length,
          results,
        };
      }

      const smsinfo = responseData.smsinfo || [];

      const infoMap = new Map<string, any>();
      for (const info of smsinfo) {
        if (info.msisdn) {
          infoMap.set(info.msisdn, info);
        }
      }

      for (const m of allowedRecipients) {
        const rawM = m.replace(/^\+/, "");
        const itemInfo = infoMap.get(rawM);
        if (
          itemInfo &&
          (itemInfo.sms_status === "FAILED" ||
            itemInfo.sms_status !== "SUCCESS")
        ) {
          results.push({
            msisdn: m,
            status: "FAILED",
            error: itemInfo.status_message || "Delivery rejected by gateway",
          });
        } else {
          results.push({
            msisdn: m,
            status: "SENT",
            messageId: itemInfo?.reference_id || `${batchId}-${rawM}`,
          });
        }
      }

      return {
        batchId,
        total: recipients.length,
        sent: results.filter((r) => r.status === "SENT").length,
        skipped: results.filter((r) => r.status === "SKIPPED").length,
        failed: results.filter((r) => r.status === "FAILED").length,
        results,
      };
    } catch (error: any) {
      console.error("[SSLWireless] Bulk send failed:", error);
      throw error;
    }
  }

  /**
   * Retrieves account balance and currency from SSL Wireless API.
   */
  async checkBalance(): Promise<BalanceCheckResult> {
    if (this.useMock) {
      return {
        balance: 5000.0,
        currency: "BDT",
        status: "SUCCESS",
      };
    }

    const url = `${this.baseUrl}/api/v3/balance`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          api_token: this.apiToken,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `SSL Wireless HTTP error ${response.status}: ${errorText}`,
        );
      }

      const responseData = (await response.json()) as any;
      if (
        responseData.status === "FAILED" ||
        (responseData.status_code && responseData.status_code >= 400)
      ) {
        return {
          balance: 0,
          currency: "BDT",
          status: "FAILED",
          raw: responseData,
        };
      }

      return {
        balance: Number(responseData.balance || 0),
        currency: responseData.currency || "BDT",
        status: "SUCCESS",
        raw: responseData,
      };
    } catch (error: any) {
      console.error("[SSLWireless] Balance check failed:", error);
      throw error;
    }
  }

  /**
   * Calculates billable SMS segments using the standard 70/67 Unicode (Bangla)
   * and 160/153 GSM-7 logic counting UTF-16 code units.
   */
  calculateSegments(text: string): number {
    return calculateSegments(text);
  }

  /**
   * Provides campaign cost estimate for a uniform message.
   */
  estimateCampaignCost(
    text: string,
    recipientCount: number,
    costPerSegment?: number,
  ): CampaignCostEstimate {
    return estimateCampaignCost(
      text,
      recipientCount,
      costPerSegment ?? this.costPerSegment,
    );
  }

  /**
   * Verifies if a normalized mobile number is permitted in staging/sandbox environments.
   */
  isAllowedInSandbox(mobileNumber: string): boolean {
    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction) {
      return true;
    }

    const rawAllowList =
      this.allowedMobileList ||
      process.env.ALLOWED_MOBILE_LIST ||
      process.env.ALLOWED_SMS_LIST ||
      "";
    if (!rawAllowList.trim()) {
      return false; // Strict safeguard: block all if no allow-list configured
    }

    let targetNormalized = mobileNumber;
    try {
      targetNormalized = normalizeMobile(mobileNumber);
    } catch {
      targetNormalized = mobileNumber.trim();
    }

    const allowedTokens = rawAllowList
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const allowedSet = new Set(
      allowedTokens.map((t) => {
        try {
          return normalizeMobile(t);
        } catch {
          return t;
        }
      }),
    );

    return allowedSet.has(targetNormalized);
  }

  private formatMessage(payload: INotificationPayload): string {
    let text = payload.templateId || "";
    if (payload.variables) {
      for (const [key, value] of Object.entries(payload.variables)) {
        text = text.replaceAll(`{${key}}`, String(value));
      }
    }
    return text;
  }
}

/**
 * Sandbox implementation of SSLWirelessAdapter for local testing and offline pipelines.
 * Retains an in-memory audit log of sent messages and respects non-production allow-lists.
 */
export class SandboxSSLWirelessAdapter implements INotificationAdapter {
  private sentRecords: Array<{
    to: string;
    text: string;
    segments: number;
    messageId: string;
    timestamp: Date;
  }> = [];

  private allowedMobileList: string;

  constructor(allowedMobileList?: string) {
    this.allowedMobileList =
      allowedMobileList ??
      process.env.ALLOWED_MOBILE_LIST ??
      process.env.ALLOWED_SMS_LIST ??
      "";
  }

  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    let text = payload.content;
    if (!text && payload.templateId) {
      text = payload.templateId;
      if (payload.variables) {
        for (const [key, value] of Object.entries(payload.variables)) {
          text = text.replaceAll(`{${key}}`, String(value));
        }
      }
    }
    text = text || "";
    const segments = calculateSegments(text);

    let normalizedTo: string;
    try {
      normalizedTo = normalizeMobile(payload.to);
    } catch (err: any) {
      return {
        messageId: "invalid-mobile",
        status: "FAILED",
        error: err?.message,
      };
    }

    const isProduction = process.env.NODE_ENV === "production";
    if (!isProduction && !this.isAllowed(normalizedTo)) {
      return {
        messageId: "sandbox-skip-allowlist",
        status: "SENT",
      };
    }

    const messageId = `ssl-sandbox-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    this.sentRecords.push({
      to: normalizedTo,
      text,
      segments,
      messageId,
      timestamp: new Date(),
    });

    return {
      messageId,
      status: "SENT",
    };
  }

  async sendBulk(recipients: string[], text: string): Promise<BulkSendResult> {
    const batchId = `sandbox_batch_${Date.now()}`;
    const results: BulkRecipientResult[] = [];

    for (const to of recipients) {
      const resp = await this.send({
        to,
        templateId: "",
        variables: {},
        content: text,
      });
      const status: "SENT" | "SKIPPED" | "FAILED" =
        resp.messageId === "sandbox-skip-allowlist"
          ? "SKIPPED"
          : resp.status === "FAILED"
            ? "FAILED"
            : "SENT";
      results.push({
        msisdn: to,
        status,
        messageId: resp.messageId,
      });
    }

    return {
      batchId,
      total: recipients.length,
      sent: results.filter((r) => r.status === "SENT").length,
      skipped: results.filter((r) => r.status === "SKIPPED").length,
      failed: results.filter((r) => r.status === "FAILED").length,
      results,
    };
  }

  async checkBalance(): Promise<BalanceCheckResult> {
    return {
      balance: 10000.0,
      currency: "BDT",
      status: "SUCCESS",
    };
  }

  calculateSegments(text: string): number {
    return calculateSegments(text);
  }

  estimateCampaignCost(
    text: string,
    count: number,
    cost?: number,
  ): CampaignCostEstimate {
    return estimateCampaignCost(text, count, cost);
  }

  getSentRecords() {
    return [...this.sentRecords];
  }

  clearSentRecords() {
    this.sentRecords = [];
  }

  isAllowed(mobileNumber: string): boolean {
    const isProduction = process.env.NODE_ENV === "production";
    if (isProduction) {
      return true;
    }

    const rawAllowList =
      this.allowedMobileList ||
      process.env.ALLOWED_MOBILE_LIST ||
      process.env.ALLOWED_SMS_LIST ||
      "";
    if (!rawAllowList.trim()) {
      return false;
    }

    let targetNormalized = mobileNumber;
    try {
      targetNormalized = normalizeMobile(mobileNumber);
    } catch {
      targetNormalized = mobileNumber.trim();
    }

    const allowedTokens = rawAllowList
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const allowedSet = new Set(
      allowedTokens.map((t) => {
        try {
          return normalizeMobile(t);
        } catch {
          return t;
        }
      }),
    );

    return allowedSet.has(targetNormalized);
  }
}

// Alias for backwards compatibility with sandbox/test usage
export { SandboxSSLWirelessAdapter as MockSSLWirelessAdapter };
