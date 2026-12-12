// Module: Points Module
// Purpose: NestJS module bundling the immutable ledger engine, activity type manager, and admin controller
// Key Features: Exported for cross-module integration (e.g. online class attendance auto-award, submission approvals)

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { PointsService } from "./points.service";
import { ActivityTypeService } from "./activity-type.service";
import { PointsController } from "./points.controller";

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [PointsController],
  providers: [PointsService, ActivityTypeService],
  exports: [PointsService, ActivityTypeService],
})
export class PointsModule {}
