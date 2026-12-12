// Module: Production Data Module
// Purpose: Configures production data ingestion, reconciliation, pilot onboarding, and rollback
// Key Features: Dependency injection of Prisma, MagicLink, Certificate, and Notification services

import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { MagicLinkModule } from "../../magic-link/magic-link.module";
import { CertificateModule } from "../../certificate/certificate.module";
import { NotificationModule } from "../../notification/notification.module";
import { ProductionDataService } from "./production-data.service";
import { AdminProductionDataController } from "./production-data.controller";

@Module({
  imports: [
    PrismaModule,
    MagicLinkModule,
    CertificateModule,
    NotificationModule,
  ],
  controllers: [AdminProductionDataController],
  providers: [ProductionDataService],
  exports: [ProductionDataService],
})
export class ProductionDataModule {}
