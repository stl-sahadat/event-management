// Module: Events Module
// Purpose: Feature module for event management, state progression, and exports
// Key Features: BullMQ queues, event state scheduler, analytics, CSV/PDF streaming, QR code service, and virtual meeting provisioner

import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { EventsService } from "./events.service";
import { EventsController } from "./events.controller";
import { EventsProcessor } from "./events.processor";
import { EventsScheduler } from "./events.scheduler";
import { EventsManagementController } from "./events-management.controller";
import { EventsManagementService } from "./events-management.service";
import { ExportService } from "./export.service";
import { QrCodeService } from "./qr.service";
import { MeetingProvisionerService } from "./meeting-provisioner.service";
import { AuditModule } from "../audit/audit.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { NoticeModule } from "../notice/notice.module";
import { CertificateModule } from "../certificate/certificate.module";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { MagicLinkModule } from "../magic-link/magic-link.module";
import { StorageModule } from "../common/storage/storage.module";

@Module({
  imports: [
    BullModule.registerQueue({
      name: "events",
    }),
    AuditModule,
    PrismaModule,
    AuthModule,
    NoticeModule,
    CertificateModule,
    DeviceSessionModule,
    MagicLinkModule,
    StorageModule,
  ],
  controllers: [EventsController, EventsManagementController],
  providers: [
    EventsService,
    EventsProcessor,
    EventsScheduler,
    EventsManagementService,
    ExportService,
    QrCodeService,
    MeetingProvisionerService,
  ],
  exports: [
    EventsService,
    EventsManagementService,
    ExportService,
    QrCodeService,
    MeetingProvisionerService,
  ],
})
export class EventsModule {}
