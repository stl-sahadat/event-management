// Module: Activity Module
// Purpose: Bundles the activity submission engine, image verification, and controllers
// Key Features: Exported for cross-module integration with MagicLink, Points, and Trainee modules

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { PointsModule } from "../points/points.module";
import { MagicLinkModule } from "../magic-link/magic-link.module";
import { NotificationModule } from "../notification/notification.module";
import { DomainEventsModule } from "../common/events/domain-events.module";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { StorageModule } from "../common/storage/storage.module";
import { ImageVerificationService } from "./image-verification.service";
import { ActivitySubmissionService } from "./activity-submission.service";
import { ActivitySubmissionController } from "./activity-submission.controller";

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    PointsModule,
    MagicLinkModule,
    NotificationModule,
    DomainEventsModule,
    DeviceSessionModule,
    StorageModule,
  ],
  controllers: [ActivitySubmissionController],
  providers: [ImageVerificationService, ActivitySubmissionService],
  exports: [ImageVerificationService, ActivitySubmissionService],
})
export class ActivityModule {}
