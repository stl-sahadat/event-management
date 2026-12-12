// Module: Emergency Module
// Purpose: Encapsulates emergency relief campaign management, priority messaging, and one-tap poll responses

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { NotificationModule } from "../notification/notification.module";
import { EmergencyService } from "./emergency.service";
import {
  AdminEmergencyController,
  PublicEmergencyController,
} from "./emergency.controller";

@Module({
  imports: [PrismaModule, AuditModule, NotificationModule],
  controllers: [AdminEmergencyController, PublicEmergencyController],
  providers: [EmergencyService],
  exports: [EmergencyService],
})
export class EmergencyModule {}
