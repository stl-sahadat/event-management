// Module: Screening Module
// Purpose: Feature module for automated applicant screening and selection
// Key Features: Rule evaluation, applicant ranking, QR invitation generation

import { Module } from "@nestjs/common";
import { ScreeningService } from "./screening.service";
import { CriteriaService } from "./criteria.service";
import { ScreeningController } from "./screening.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { EventsModule } from "../events/events.module";
import { NotificationModule } from "../notification/notification.module";

@Module({
  imports: [AuditModule, PrismaModule, EventsModule, NotificationModule],
  providers: [ScreeningService, CriteriaService],
  controllers: [ScreeningController],
  exports: [ScreeningService, CriteriaService],
})
export class ScreeningModule {}
