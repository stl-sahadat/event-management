// Module: Web Push Notification Adapter
// Purpose: Deliver browser Web Push notifications via VAPID / web-push protocol
// Key Features: VAPID configuration, JSON payload formatting, graceful sandbox fallback when VAPID keys are absent

import { Injectable, Logger } from "@nestjs/common";
import * as webpush from "web-push";
import {
  INotificationAdapter,
  INotificationPayload,
  INotificationResponse,
} from "../../../../../packages/shared/src";

export interface WebPushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

@Injectable()
export class WebPushAdapter implements INotificationAdapter {
  private readonly logger = new Logger(WebPushAdapter.name);
  private readonly isConfigured: boolean;

  constructor() {
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    const subject =
      process.env.VAPID_SUBJECT?.trim() || "mailto:info@assunnahfoundation.org";

    if (publicKey && privateKey) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.isConfigured = true;
    } else {
      this.isConfigured = false;
    }
  }

  getVapidPublicKey(): string | null {
    return process.env.VAPID_PUBLIC_KEY?.trim() || null;
  }

  async sendSubscription(
    subscription: WebPushSubscriptionRecord,
    payload: { title: string; body: string; url?: string; tag?: string },
  ): Promise<{ messageId: string; status: "SENT" | "FAILED"; gone?: boolean; error?: string }> {
    if (!this.isConfigured) {
      this.logger.debug(
        `WebPush VAPID keys not configured; skipping live push to ${subscription.endpoint.slice(0, 40)}...`,
      );
      return { messageId: `vapid-unconfigured-${Date.now()}`, status: "SENT" };
    }

    try {
      const result = await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          url: payload.url || "/bn/trainee",
          tag: payload.tag || "as-sunnah-reminder",
        }),
      );

      return {
        messageId: String(result.headers?.location || `push-${Date.now()}`),
        status: "SENT",
      };
    } catch (err: any) {
      const statusCode = err?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        return {
          messageId: "",
          status: "FAILED",
          gone: true,
          error: `Subscription expired (${statusCode})`,
        };
      }
      return {
        messageId: "",
        status: "FAILED",
        error: err?.message || "Web push delivery failed",
      };
    }
  }

  /**
   * Implements INotificationAdapter when `to` is a JSON-serialized PushSubscription.
   */
  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    let parsed: WebPushSubscriptionRecord | null = null;
    try {
      const candidate = JSON.parse(payload.to);
      if (candidate?.endpoint && candidate?.p256dh && candidate?.auth) {
        parsed = candidate;
      }
    } catch {
      // Non-JSON recipient (handled at profile level by WebPushService)
    }

    if (!parsed) {
      return {
        messageId: `push-noop-${Date.now()}`,
        status: "SENT",
      };
    }

    const res = await this.sendSubscription(parsed, {
      title: payload.variables?.title || "আস-সুন্নাহ ফাউন্ডেশন",
      body: payload.content || payload.variables?.body || "",
      url: payload.variables?.url,
      tag: payload.templateId,
    });

    return {
      messageId: res.messageId || `push-err-${Date.now()}`,
      status: res.status,
      error: res.error,
    };
  }
}
