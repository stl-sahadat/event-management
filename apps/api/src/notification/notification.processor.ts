import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { NotificationFactory } from "./notification.factory";
import { PrismaService } from "../prisma/prisma.service";

import { calculateSegments } from "@as-sunnah/shared";

@Processor("notifications", { concurrency: 25 })
export class NotificationProcessor extends WorkerHost {
  constructor(
    private factory: NotificationFactory,
    private prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job): Promise<any> {
    const { payload, content, channel, idempotencyKey } = job.data;
    const adapter = NotificationFactory.getAdapter(channel);

    try {
      const response = await adapter.send({ ...payload, content });
      if (response.status === "FAILED") {
        throw new Error(response.error || "Gateway rejected SMS delivery");
      }

      let cost: number | undefined;
      if (channel === "SMS") {
        const text = content || payload.content || "";
        const segments = calculateSegments(text);
        const costPerSegment = Number(process.env.SMS_COST_PER_SEGMENT) || 0.35;
        cost = Math.round(segments * costPerSegment * 100) / 100;
      }

      await this.prisma.notificationLog.update({
        where: { idempotencyKey },
        data: {
          status: "SENT",
          providerId: response.messageId,
          ...(cost !== undefined ? { cost } : {}),
        },
      });
    } catch (error) {
      await this.prisma.notificationLog.update({
        where: { idempotencyKey },
        data: { status: "FAILED" },
      });

      // Fallback logic
      if (channel === "SMS") {
        // ... implement fallback
      }
      throw error;
    }
  }
}
