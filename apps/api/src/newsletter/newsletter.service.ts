import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationService } from "../notification/notification.service";
import { escapeCsvCell } from "../common/security/html-escape.util";
import { NotificationChannel } from "../../../../packages/shared/src";

@Injectable()
export class NewsletterService {
  private readonly logger = new Logger(NewsletterService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private hashToken(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
  }

  async subscribe(input: { email?: string; mobile?: string }) {
    const email = input.email?.trim().toLowerCase() || null;
    const mobile = input.mobile?.trim() || null;

    if (!email && !mobile) {
      throw new BadRequestException("Email or mobile number is required");
    }

    const confirmToken = randomBytes(32).toString("hex");
    const unsubscribeToken = randomBytes(32).toString("hex");
    const confirmTokenHash = this.hashToken(confirmToken);
    const unsubscribeTokenHash = this.hashToken(unsubscribeToken);

    const existing = await this.prisma.newsletterSubscriber.findFirst({
      where: email ? { email } : { mobile: mobile! },
    });

    let subscriber;
    if (existing) {
      subscriber = await this.prisma.newsletterSubscriber.update({
        where: { id: existing.id },
        data: {
          email: email ?? existing.email,
          mobile: mobile ?? existing.mobile,
          status: existing.status === "CONFIRMED" ? "CONFIRMED" : "PENDING",
          confirmTokenHash:
            existing.status === "CONFIRMED" ? null : confirmTokenHash,
          unsubscribeTokenHash,
        },
      });
    } else {
      subscriber = await this.prisma.newsletterSubscriber.create({
        data: {
          email,
          mobile,
          status: "PENDING",
          confirmTokenHash,
          unsubscribeTokenHash,
        },
      });
    }

    const appUrl =
      process.env.APP_URL || process.env.WEB_URL || "http://localhost:3000";
    const confirmUrl = `${appUrl}/api/newsletter/confirm?token=${confirmToken}`;
    const unsubscribeUrl = `${appUrl}/api/newsletter/unsubscribe?token=${unsubscribeToken}`;

    if (this.notificationService) {
      const recipient = email || mobile!;
      const channel = email
        ? NotificationChannel.EMAIL
        : NotificationChannel.SMS;
      await this.notificationService
        .send(
          {
            to: recipient,
            templateId: "NEWSLETTER_CONFIRMATION",
            variables: {
              confirmUrl,
              unsubscribeUrl,
            },
          },
          { channel },
        )
        .catch((err) => {
          this.logger.warn(
            `Newsletter confirmation dispatch queued/mocked fallback: ${err?.message || err}`,
          );
        });
    }

    const result: Record<string, any> = {
      id: subscriber.id,
      status: subscriber.status,
      message:
        subscriber.status === "CONFIRMED"
          ? "Already confirmed"
          : "Confirmation sent; please confirm your subscription",
    };

    if (process.env.NODE_ENV !== "production") {
      result.confirmToken = confirmToken;
      result.unsubscribeToken = unsubscribeToken;
    }

    return result;
  }

  async confirm(token: string) {
    if (!token || typeof token !== "string") {
      throw new BadRequestException("Confirmation token is required");
    }
    const tokenHash = this.hashToken(token.trim());
    const subscriber = await this.prisma.newsletterSubscriber.findUnique({
      where: { confirmTokenHash: tokenHash },
    });
    if (!subscriber) {
      throw new NotFoundException("Invalid or expired confirmation token");
    }

    const updated = await this.prisma.newsletterSubscriber.update({
      where: { id: subscriber.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        confirmTokenHash: null,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      confirmedAt: updated.confirmedAt,
    };
  }

  async unsubscribe(token: string) {
    if (!token || typeof token !== "string") {
      throw new BadRequestException("Unsubscribe token is required");
    }
    const tokenHash = this.hashToken(token.trim());
    const subscriber = await this.prisma.newsletterSubscriber.findUnique({
      where: { unsubscribeTokenHash: tokenHash },
    });
    if (!subscriber) {
      throw new NotFoundException("Invalid unsubscribe token");
    }

    const updated = await this.prisma.newsletterSubscriber.update({
      where: { id: subscriber.id },
      data: {
        status: "UNSUBSCRIBED",
        unsubscribedAt: new Date(),
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      unsubscribedAt: updated.unsubscribedAt,
    };
  }

  async listSubscribers(status?: string) {
    const where =
      status && ["PENDING", "CONFIRMED", "UNSUBSCRIBED"].includes(status)
        ? { status: status as any }
        : undefined;

    const items = await this.prisma.newsletterSubscriber.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        mobile: true,
        status: true,
        confirmedAt: true,
        unsubscribedAt: true,
        createdAt: true,
      },
    });

    return { items, total: items.length };
  }

  async exportSubscribersCsv(status?: string): Promise<string> {
    const { items } = await this.listSubscribers(status);
    const header = [
      "ID",
      "Email",
      "Mobile",
      "Status",
      "ConfirmedAt",
      "UnsubscribedAt",
      "CreatedAt",
    ].join(",");

    const rows = items.map((s) =>
      [
        escapeCsvCell(s.id),
        escapeCsvCell(s.email || ""),
        escapeCsvCell(s.mobile || ""),
        escapeCsvCell(s.status),
        escapeCsvCell(s.confirmedAt ? s.confirmedAt.toISOString() : ""),
        escapeCsvCell(s.unsubscribedAt ? s.unsubscribedAt.toISOString() : ""),
        escapeCsvCell(s.createdAt.toISOString()),
      ].join(","),
    );

    return [header, ...rows].join("\n");
  }
}
