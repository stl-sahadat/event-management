// Module: Telegram Bot API Adapter
// Purpose: Multi-channel messaging via Telegram Bot API
// Key Features: HTML formatting, inline keyboard buttons (Magic Link URLs & callback queries),
//               webhook secret token validation, and sandbox mock mode.

import {
  INotificationAdapter,
  INotificationPayload,
  INotificationResponse,
} from "@as-sunnah/shared";

export interface TelegramAdapterConfig {
  botToken?: string;
  baseUrl?: string;
  webhookSecret?: string;
  useMock?: boolean;
}

export class TelegramBotAdapter implements INotificationAdapter {
  private config: TelegramAdapterConfig;

  constructor(config?: TelegramAdapterConfig) {
    this.config = {
      botToken: config?.botToken || process.env.TELEGRAM_BOT_TOKEN || "",
      baseUrl:
        config?.baseUrl ||
        process.env.TELEGRAM_BASE_URL ||
        "https://api.telegram.org",
      webhookSecret:
        config?.webhookSecret || process.env.TELEGRAM_WEBHOOK_SECRET || "",
      useMock:
        config?.useMock ??
        (process.env.TELEGRAM_MOCK_MODE === "true" ||
          !process.env.TELEGRAM_BOT_TOKEN),
    };
  }

  /**
   * Send notification via Telegram Bot API
   */
  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    const chatId = payload.to;
    const textContent =
      payload.content ||
      payload.variables?.body ||
      payload.variables?.content ||
      "";

    // 1. Mock Mode (Sandbox / Local Dev / CI)
    if (this.config.useMock || !this.config.botToken) {
      const simulatedId = `tg_sandbox_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      return {
        messageId: simulatedId,
        status: "SENT",
      };
    }

    // 2. Build Telegram Inline Keyboard if buttons are present
    let replyMarkup: any = undefined;
    if (payload.buttons && payload.buttons.length > 0) {
      const inlineKeyboardRows: any[][] = [];
      const currentRow: any[] = [];

      for (const btn of payload.buttons) {
        if (btn.type === "url" && btn.url) {
          currentRow.push({
            text: btn.text,
            url: btn.url,
          });
        } else {
          currentRow.push({
            text: btn.text,
            callback_data: btn.payload || btn.text,
          });
        }
      }

      if (currentRow.length > 0) {
        inlineKeyboardRows.push(currentRow);
      }

      replyMarkup = {
        inline_keyboard: inlineKeyboardRows,
      };
    }

    // 3. Dispatch HTTP Request to Telegram Bot API
    const url = `${this.config.baseUrl}/bot${this.config.botToken}/sendMessage`;
    const requestBody: any = {
      chat_id: chatId,
      text: textContent,
      parse_mode: "HTML",
      disable_web_page_preview: false,
    };

    if (replyMarkup) {
      requestBody.reply_markup = replyMarkup;
    }

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.ok) {
        const errorDesc =
          data?.description ||
          `Telegram API returned HTTP ${res.status}: ${res.statusText}`;
        return {
          messageId: "",
          status: "FAILED",
          error: errorDesc,
        };
      }

      const messageId = String(data?.result?.message_id || Date.now());
      return {
        messageId,
        status: "SENT",
      };
    } catch (err: any) {
      return {
        messageId: "",
        status: "FAILED",
        error: err.message || "Failed to dispatch Telegram message",
      };
    }
  }

  /**
   * Validates X-Telegram-Bot-Api-Secret-Token on incoming webhook updates
   */
  public verifyWebhookSecret(tokenHeader?: string): boolean {
    if (!this.config.webhookSecret) {
      return this.config.useMock || false;
    }
    return tokenHeader === this.config.webhookSecret;
  }
}
