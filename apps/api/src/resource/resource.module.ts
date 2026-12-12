// Module: Resource Module
// Purpose: Configures dependency injection for the Resource Library and Khutba Distribution Engine
// Key Features: Centralized provider registration, shared export of security and calendar services

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationModule } from "../notification/notification.module";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { ResourceController } from "./resource.controller";
import { ResourceService } from "./resource.service";
import { ResourceStorageService } from "./resource-storage.service";
import { SignedUrlService } from "./signed-url.service";
import { AudienceTargetingService } from "./audience-targeting.service";
import { KhutbaCalendarService } from "./khutba-calendar.service";
import { PdfPreviewService } from "./pdf-preview.service";
import { VirusScannerService } from "./virus-scanner.service";

@Module({
  imports: [PrismaModule, NotificationModule, DeviceSessionModule],
  controllers: [ResourceController],
  providers: [
    ResourceService,
    ResourceStorageService,
    SignedUrlService,
    AudienceTargetingService,
    KhutbaCalendarService,
    PdfPreviewService,
    VirusScannerService,
  ],
  exports: [
    ResourceService,
    ResourceStorageService,
    SignedUrlService,
    AudienceTargetingService,
    KhutbaCalendarService,
    PdfPreviewService,
    VirusScannerService,
  ],
})
export class ResourceModule {}
