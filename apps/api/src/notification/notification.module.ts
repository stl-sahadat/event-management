// Module: Notification Module
// Purpose: Manage notification templates, queuing, multi-channel delivery (SMS, WhatsApp, Telegram, Email), and Smart Magic Links
// Key Features: BullMQ integration, TemplateService with MagicLink generator, NotificationWebhookController, ChatIdentityService, NotificationReplyService

import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { NotificationService } from "./notification.service";
import { NotificationProcessor } from "./notification.processor";
import { TemplateService } from "./template.service";
import { NotificationFactory } from "./notification.factory";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationController } from "./notification.controller";
import { TemplateManagementController } from "./template-management.controller";
import { NotificationWebhookController } from "./notification-webhook.controller";
import { ChatIdentityService } from "./chat-identity.service";
import { NotificationReplyService } from "./notification-reply.service";
import { WebPushService } from "./web-push.service";
import { MagicLinkModule } from "../magic-link/magic-link.module";

@Module({
  imports: [
    BullModule.registerQueue({
      name: "notifications",
    }),
    MagicLinkModule,
  ],
  controllers: [
    NotificationController,
    TemplateManagementController,
    NotificationWebhookController,
  ],
  providers: [
    NotificationService,
    NotificationProcessor,
    TemplateService,
    NotificationFactory,
    ChatIdentityService,
    NotificationReplyService,
    WebPushService,
    PrismaService,
  ],
  exports: [
    NotificationService,
    TemplateService,
    ChatIdentityService,
    NotificationReplyService,
    WebPushService,
  ],
})
export class NotificationModule {}
