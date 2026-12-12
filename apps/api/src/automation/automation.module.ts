// Module: Automation Module
// Purpose: Root NestJS module configuring the Automation Engine core services, BullMQ queues, and controllers
// Key Features: Centralized queue registration, dynamic audience resolution, lunar calculations, crash resilience, annual simulation

import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { NotificationModule } from "../notification/notification.module";
import { MagicLinkModule } from "../magic-link/magic-link.module";
import { AudienceBuilderService } from "./audience-builder.service";
import { AutomationTemplateService } from "./automation-template.service";
import { AutomationHijriService } from "./automation-hijri.service";
import { AutomationSchedulerService } from "./automation-scheduler.service";
import { AutomationSimulationService } from "./automation-simulation.service";
import { AutomationService } from "./automation.service";
import { AutomationProcessor } from "./automation.processor";
import { AutomationController } from "./automation.controller";
import { OnlineSessionService } from "./online-session.service";
import { OnlineSessionController } from "./online-session.controller";
import { PrayerTimesModule } from "../common/prayer-times/prayer-times.module";
import { PointsModule } from "../points/points.module";

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    NotificationModule,
    MagicLinkModule,
    PrayerTimesModule,
    PointsModule,
    BullModule.registerQueue({
      name: "automation-engine",
    }),
  ],
  controllers: [AutomationController, OnlineSessionController],
  providers: [
    AudienceBuilderService,
    AutomationTemplateService,
    AutomationHijriService,
    AutomationSchedulerService,
    AutomationSimulationService,
    AutomationService,
    AutomationProcessor,
    OnlineSessionService,
  ],
  exports: [
    AudienceBuilderService,
    AutomationTemplateService,
    AutomationHijriService,
    AutomationSchedulerService,
    AutomationSimulationService,
    AutomationService,
    OnlineSessionService,
  ],
})
export class AutomationModule {}
