import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { WebPushAdapter } from "./adapters/web-push.adapter";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private readonly adapter = new WebPushAdapter();

  constructor(private readonly prisma: PrismaService) {}

  getPublicKey(): { publicKey: string | null; enabled: boolean } {
    const publicKey = this.adapter.getVapidPublicKey();
    return { publicKey, enabled: Boolean(publicKey) };
  }

  async subscribe(
    profileId: string,
    input: PushSubscriptionInput,
    userAgent?: string,
  ) {
    return this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      update: {
        profileId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: userAgent || null,
        isActive: true,
      },
      create: {
        profileId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: userAgent || null,
        isActive: true,
      },
    });
  }

  async unsubscribe(profileId: string, endpoint: string) {
    await this.prisma.pushSubscription.updateMany({
      where: { profileId, endpoint },
      data: { isActive: false },
    });
    return { success: true };
  }

  async sendToProfile(
    profileId: string,
    payload: { title: string; body: string; url?: string; tag?: string },
  ): Promise<{ sent: number; failed: number }> {
    const subs = await this.prisma.pushSubscription.findMany({
      where: { profileId, isActive: true },
    });

    if (subs.length === 0) {
      return { sent: 0, failed: 0 };
    }

    let sent = 0;
    let failed = 0;

    for (const sub of subs) {
      const res = await this.adapter.sendSubscription(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
        payload,
      );
      if (res.status === "SENT") {
        sent++;
      } else {
        failed++;
        if (res.gone) {
          await this.prisma.pushSubscription.update({
            where: { id: sub.id },
            data: { isActive: false },
          });
        } else {
          this.logger.warn(
            `WebPush failed for profile=${profileId}: ${res.error}`,
          );
        }
      }
    }

    return { sent, failed };
  }
}
