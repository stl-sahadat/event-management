import {
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { TemplateService } from "./template.service";
import { retryAsync } from "../common/utils/retry.util";
import {
  INotificationPayload,
  INotificationButton,
  NotificationChannel,
  estimateCampaignCost,
  CampaignCostEstimate,
  normalizeMobile,
} from "../../../../packages/shared/src";
import { NotificationFactory } from "./notification.factory";
import { WebPushService } from "./web-push.service";
import {
  SSLWirelessAdapter,
  BulkSendOptions,
  BulkSendResult,
  BalanceCheckResult,
} from "./adapters/ssl-wireless.adapter";

export interface NotificationOptions {
  channel: NotificationChannel;
  priority?: "normal" | "emergency";
  dryRun?: boolean;
  idempotencyKey?: string;
}

export interface EstimateCampaignDto {
  text: string;
  recipientCount: number;
  costPerSegment?: number;
}

export interface DeliveryReportPayload {
  csms_id?: string;
  csmsId?: string;
  batch_csms_id?: string;
  reference_id?: string;
  referenceId?: string;
  msisdn?: string;
  status?: string;
  sms_status?: string;
  delivery_time?: string;
  [key: string]: any;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectQueue("notifications") private notificationQueue: Queue,
    private prisma: PrismaService,
    private templateService: TemplateService,
    @Optional() private webPushService?: WebPushService,
  ) {}

  async send(payload: INotificationPayload, options: NotificationOptions) {
    if (options.dryRun) {
      const template = await this.templateService.getTemplate(
        payload.templateId,
      );
      return {
        message: "Dry run",
        content: this.templateService.resolveVariables(
          template,
          payload.variables,
        ),
      };
    }

    // Opt-out policy check (Respect opt-out unless message priority is emergency)
    if (
      options.priority !== "emergency" &&
      payload.to &&
      typeof this.prisma?.profile?.findUnique === "function"
    ) {
      let canonical: string | null = null;
      try {
        canonical = payload.to.startsWith("+")
          ? payload.to
          : payload.to.startsWith("01") || payload.to.startsWith("8801")
            ? normalizeMobile(payload.to)
            : null;
      } catch {
        canonical = null;
      }

      if (canonical) {
        const profile = await retryAsync(
          () =>
            this.prisma.profile.findUnique({
              where: { mobile: canonical },
              select: { metadata: true },
            }),
          {
            retries: 3,
            logger: this.logger,
            context: `NotificationService.optOutLookup(${canonical})`,
          },
        );
        const meta = (profile?.metadata as any) || {};
        const channelKey = `${options.channel.toLowerCase()}OptOut`;
        if (meta.channelPreferences?.[channelKey] === true) {
          return {
            message: `Recipient has opted out of ${options.channel}`,
            skipped: true,
            optedOut: true,
          };
        }
      }
    }

    const template = await this.templateService.getTemplate(payload.templateId);
    const templateBody =
      template?.body || payload.content || `Confirmation: {confirmationNumber}`;
    const content = this.templateService.resolveVariables(
      templateBody,
      payload.variables || {},
    );

    // Idempotency check
    const idempotencyKey =
      options.idempotencyKey ||
      `${payload.templateId}-${payload.to}-${Date.now()}`;

    if (options.idempotencyKey) {
      const existing = await this.prisma.notificationLog.findUnique({
        where: { idempotencyKey: options.idempotencyKey },
      });
      if (existing) {
        return {
          message: "Already sent (idempotent)",
          skipped: true,
          notification: existing,
        };
      }
    }

    try {
      await this.prisma.notificationLog.create({
        data: {
          templateId: payload.templateId,
          receiverId: payload.to,
          channel: options.channel,
          status: "QUEUED",
          idempotencyKey,
        },
      });
    } catch (err: any) {
      if (err?.code === "P2002") {
        // Unique constraint violation on idempotencyKey
        return { message: "Already sent (idempotent)", skipped: true };
      }
      throw err;
    }

    try {
      await retryAsync(
        () =>
          this.notificationQueue.add(
            "send",
            {
              payload,
              content,
              channel: options.channel,
              idempotencyKey,
            },
            {
              priority: options.priority === "emergency" ? 1 : 10,
            },
          ),
        {
          retries: 3,
          logger: this.logger,
          context: `NotificationService.enqueue(${idempotencyKey})`,
        },
      );
    } catch (queueErr: unknown) {
      const errMsg =
        queueErr instanceof Error ? queueErr.message : String(queueErr);
      if (typeof this.prisma.notificationLog?.updateMany === "function") {
        await this.prisma.notificationLog.updateMany({
          where: { idempotencyKey },
          data: { status: "FAILED" },
        });
      }
      throw new ServiceUnavailableException(
        `Notification queue unavailable (${errMsg})`,
      );
    }

    if (
      this.webPushService &&
      (options.channel === NotificationChannel.PUSH ||
        options.channel === NotificationChannel.SMS) &&
      payload.to &&
      typeof this.prisma?.profile?.findUnique === "function"
    ) {
      let canonical: string | null = null;
      try {
        canonical = payload.to.startsWith("+")
          ? payload.to
          : payload.to.startsWith("01") || payload.to.startsWith("8801")
            ? normalizeMobile(payload.to)
            : null;
      } catch {
        canonical = null;
      }
      if (canonical) {
        this.prisma.profile
          .findUnique({ where: { mobile: canonical }, select: { id: true } })
          .then((prof) => {
            if (prof?.id) {
              return this.webPushService!.sendToProfile(prof.id, {
                title: payload.variables?.subject || "আস-সুন্নাহ ফাউন্ডেশন",
                body: content,
                url: payload.variables?.url || "/bn/trainee/notifications",
                tag: payload.templateId,
              });
            }
          })
          .catch(() => {});
      }
    }

    return { message: "Queued", content, idempotencyKey, skipped: false };
  }

  /**
   * Estimates SMS segments and monetary cost for a campaign.
   */
  estimateCampaignCost(dto: EstimateCampaignDto): CampaignCostEstimate {
    return estimateCampaignCost(
      dto.text,
      dto.recipientCount,
      dto.costPerSegment,
    );
  }

  /**
   * Queries balance and currency from SSL Wireless SMS gateway.
   */
  async getSmsBalance(): Promise<BalanceCheckResult> {
    const adapter = NotificationFactory.getAdapter(
      NotificationChannel.SMS,
    ) as SSLWirelessAdapter;
    return adapter.checkBalance();
  }

  /**
   * Dispatches bulk SMS to multiple recipients via SSL Wireless adapter.
   */
  async sendSmsBulk(
    recipients: string[],
    text: string,
    options?: BulkSendOptions,
  ): Promise<BulkSendResult> {
    const adapter = NotificationFactory.getAdapter(
      NotificationChannel.SMS,
    ) as SSLWirelessAdapter;
    return adapter.sendBulk(recipients, text, options);
  }

  /**
   * Dispatches an interactive WhatsApp message with optional Magic Link or Quick Reply buttons.
   */
  async sendWhatsApp(
    to: string,
    content: string,
    buttons?: INotificationButton[],
    options?: Partial<NotificationOptions>,
  ) {
    return this.send(
      {
        to,
        templateId: "WHATSAPP_INTERACTIVE",
        variables: { body: content },
        content,
        buttons,
      },
      {
        channel: NotificationChannel.WHATSAPP,
        ...options,
      },
    );
  }

  /**
   * Dispatches a Telegram message with optional Inline Keyboard (Magic Link URLs / callback actions).
   */
  async sendTelegram(
    chatId: string,
    content: string,
    buttons?: INotificationButton[],
    options?: Partial<NotificationOptions>,
  ) {
    return this.send(
      {
        to: chatId,
        templateId: "TELEGRAM_INTERACTIVE",
        variables: { body: content },
        content,
        buttons,
      },
      {
        channel: NotificationChannel.TELEGRAM,
        ...options,
      },
    );
  }

  /**
   * Verifies shared-secret and records delivery reports from SSL Wireless gateway callback webhook.
   */
  async handleDeliveryReport(
    payload: DeliveryReportPayload[],
    incomingSecret?: string,
  ): Promise<{
    count: number;
    results: Array<{
      success: boolean;
      message: string;
      status: string;
      logId?: string;
    }>;
  }>;
  async handleDeliveryReport(
    payload: DeliveryReportPayload,
    incomingSecret?: string,
  ): Promise<{
    success: boolean;
    message: string;
    status: string;
    logId?: string;
  }>;
  async handleDeliveryReport(
    payload: DeliveryReportPayload | DeliveryReportPayload[],
    incomingSecret?: string,
  ): Promise<any> {
    const configuredSecret = process.env.SSL_WIRELESS_CALLBACK_SECRET;

    if (!configuredSecret || !incomingSecret) {
      throw new UnauthorizedException(
        "Invalid delivery report callback secret",
      );
    }

    // Hash both secrets using SHA-256 so buffers are always equal length (32 bytes),
    // eliminating timing side-channels and length leakage.
    const hashA = crypto.createHash("sha256").update(incomingSecret).digest();
    const hashB = crypto.createHash("sha256").update(configuredSecret).digest();

    if (!crypto.timingSafeEqual(hashA, hashB)) {
      throw new UnauthorizedException(
        "Invalid delivery report callback secret",
      );
    }

    const reports = Array.isArray(payload) ? payload : [payload];
    const results: Array<{
      success: boolean;
      message: string;
      status: string;
      logId?: string;
    }> = [];

    for (const report of reports) {
      const csmsId = report.csms_id || report.csmsId || report.batch_csms_id;
      const referenceId = report.reference_id || report.referenceId;
      const rawStatus = String(
        report.status || report.sms_status || "",
      ).toUpperCase();

      let finalStatus = "DELIVERED";
      if (
        rawStatus.includes("FAIL") ||
        rawStatus.includes("UNDELIV") ||
        rawStatus.includes("REJECT") ||
        rawStatus.includes("EXPIRE")
      ) {
        finalStatus = "FAILED";
      } else if (
        rawStatus.includes("DELIVER") ||
        rawStatus.includes("SUCCESS")
      ) {
        finalStatus = "DELIVERED";
      } else if (rawStatus) {
        finalStatus = rawStatus;
      }

      const orConditions: any[] = [];
      if (csmsId) {
        orConditions.push({ idempotencyKey: csmsId });
      }
      if (referenceId) {
        orConditions.push({ providerId: referenceId });
      }

      // Safeguard against Prisma Argument 'OR' cannot be empty runtime error
      if (orConditions.length === 0) {
        results.push({
          success: false,
          message: "No csms_id or reference_id provided in delivery report",
          status: finalStatus,
        });
        continue;
      }

      const log = await this.prisma.notificationLog.findFirst({
        where: {
          OR: orConditions,
        },
      });

      if (log) {
        await this.prisma.notificationLog.update({
          where: { id: log.id },
          data: {
            status: finalStatus,
            updatedAt: new Date(),
          },
        });
        results.push({
          success: true,
          message: "Delivery report recorded",
          status: finalStatus,
          logId: log.id,
        });
      } else {
        results.push({
          success: true,
          message: "Delivery report acknowledged (log not found)",
          status: finalStatus,
        });
      }
    }

    return Array.isArray(payload)
      ? { count: results.length, results }
      : results[0];
  }

  /**
   * High-throughput bulk campaign queue dispatch (e.g. 50,000 messages)
   * Enqueues in chunks of 1,000 using BullMQ addBulk for maximum throughput.
   */
  async enqueueBulkCampaign(
    items: Array<{
      to: string;
      content: string;
      channel?: NotificationChannel;
      templateId?: string;
    }>,
    batchSize = 1000,
  ): Promise<{ enqueued: number; batches: number }> {
    const channel = NotificationChannel.SMS;
    let totalEnqueued = 0;
    let batchCount = 0;

    for (let i = 0; i < items.length; i += batchSize) {
      const slice = items.slice(i, i + batchSize);
      const jobs = slice.map((item, idx) => {
        const idempotencyKey = `bulk-${Date.now()}-${i + idx}-${crypto.randomBytes(4).toString("hex")}`;
        return {
          name: "send",
          data: {
            payload: {
              to: item.to,
              templateId: item.templateId || "general-broadcast",
              content: item.content,
            },
            content: item.content,
            channel: item.channel || channel,
            idempotencyKey,
          },
          opts: {
            priority: 10,
            removeOnComplete: true,
            removeOnFail: 100,
          },
        };
      });

      if (this.notificationQueue?.addBulk) {
        await this.notificationQueue.addBulk(jobs);
      }
      totalEnqueued += slice.length;
      batchCount++;
    }

    return { enqueued: totalEnqueued, batches: batchCount };
  }
}
