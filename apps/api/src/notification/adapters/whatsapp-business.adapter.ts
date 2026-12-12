// Module: WhatsApp Business Cloud API Adapter
// Purpose: Multi-channel messaging via Meta WhatsApp Business Cloud API
// Key Features: Templated messages, interactive Magic Link CTA buttons, quick replies,
//               HMAC SHA-256 webhook signature verification, and sandbox mock mode.

import * as crypto from "crypto";
import {
  INotificationAdapter,
  INotificationPayload,
  INotificationResponse,
  normalizeMobile,
} from "@as-sunnah/shared";

export interface WhatsAppAdapterConfig {
  phoneNumberId?: string;
  accessToken?: string;
  businessAccountId?: string;
  apiVersion?: string;
  baseUrl?: string;
  webhookVerifyToken?: string;
  appSecret?: string;
  useMock?: boolean;
}

export class WhatsAppBusinessAdapter implements INotificationAdapter {
  private config: WhatsAppAdapterConfig;

  constructor(config?: WhatsAppAdapterConfig) {
    this.config = {
      phoneNumberId:
        config?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      accessToken:
        config?.accessToken || process.env.WHATSAPP_ACCESS_TOKEN || "",
      businessAccountId:
        config?.businessAccountId ||
        process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ||
        "",
      apiVersion:
        config?.apiVersion || process.env.WHATSAPP_API_VERSION || "v19.0",
      baseUrl:
        config?.baseUrl ||
        process.env.WHATSAPP_BASE_URL ||
        "https://graph.facebook.com",
      webhookVerifyToken:
        config?.webhookVerifyToken ||
        process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ||
        "",
      appSecret: config?.appSecret || process.env.WHATSAPP_APP_SECRET || "",
      useMock:
        config?.useMock ??
        (process.env.WHATSAPP_MOCK_MODE === "true" ||
          !process.env.WHATSAPP_ACCESS_TOKEN),
    };
  }

  /**
   * Normalizes mobile number to WhatsApp recipient format (digits only, e.g. 88017XXXXXXXX)
   */
  public normalizeRecipient(phone: string): string {
    const canonical = normalizeMobile(phone);
    return canonical.replace(/^\+/, "");
  }

  /**
   * Send notification via WhatsApp Business Cloud API
   */
  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    const recipient = this.normalizeRecipient(payload.to);
    const textContent =
      payload.content ||
      payload.variables?.body ||
      payload.variables?.content ||
      "";

    // 1. Mock Mode (Sandbox / Local Dev / CI)
    if (this.config.useMock || !this.config.accessToken) {
      const simulatedId = `wamid.sandbox_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      return {
        messageId: simulatedId,
        status: "SENT",
      };
    }

    // 2. Build WhatsApp Cloud API Payload
    const url = `${this.config.baseUrl}/${this.config.apiVersion}/${this.config.phoneNumberId}/messages`;
    let requestBody: any;

    const urlButton = payload.buttons?.find((b) => b.type === "url");
    const quickReplies = payload.buttons?.filter(
      (b) => b.type === "quick_reply",
    );

    if (urlButton) {
      // Interactive CTA URL Message (e.g. Magic Link button)
      requestBody = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "interactive",
        interactive: {
          type: "cta_url",
          body: {
            text: textContent,
          },
          action: {
            name: "cta_url",
            parameters: {
              display_text: urlButton.text,
              url: urlButton.url || "",
            },
          },
        },
      };
    } else if (quickReplies && quickReplies.length > 0) {
      // Interactive Quick Reply Buttons (Max 3 buttons supported by WhatsApp)
      requestBody = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "interactive",
        interactive: {
          type: "button",
          body: {
            text: textContent,
          },
          action: {
            buttons: quickReplies.slice(0, 3).map((btn, idx) => ({
              type: "reply",
              reply: {
                id: btn.payload || `BTN_${idx}_${btn.text}`,
                title: btn.text.substring(0, 20), // WhatsApp title limit is 20 chars
              },
            })),
          },
        },
      };
    } else {
      // Standard Text Message
      requestBody = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: {
          preview_url: true,
          body: textContent,
        },
      };
    }

    // 3. Dispatch HTTP Request to Meta Graph API
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errorMsg =
          data?.error?.message ||
          `WhatsApp API returned HTTP ${res.status}: ${res.statusText}`;
        return {
          messageId: "",
          status: "FAILED",
          error: errorMsg,
        };
      }

      const messageId = data?.messages?.[0]?.id || `wamid.${Date.now()}`;

      return {
        messageId,
        status: "SENT",
      };
    } catch (err: any) {
      return {
        messageId: "",
        status: "FAILED",
        error: err.message || "Failed to dispatch WhatsApp message",
      };
    }
  }

  /**
   * Validates Meta X-Hub-Signature-256 for inbound webhook requests
   */
  public verifyWebhookSignature(
    rawPayload: string,
    signatureHeader?: string,
  ): boolean {
    if (!this.config.appSecret) {
      // If app secret is not configured, pass in mock mode, reject in live
      return this.config.useMock || false;
    }
    if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
      return false;
    }

    const expectedSignature = signatureHeader.substring(7);
    const calculated = crypto
      .createHmac("sha256", this.config.appSecret)
      .update(rawPayload, "utf8")
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "hex");
    const calculatedBuf = Buffer.from(calculated, "hex");

    if (expectedBuf.length !== calculatedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, calculatedBuf);
  }

  public getVerifyToken(): string {
    return this.config.webhookVerifyToken || "";
  }
}
