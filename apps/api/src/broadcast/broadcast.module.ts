// Module: Regional Broadcasts Module
// Purpose: Encapsulates regional broadcasts services, controllers, and database access
// Key Features: Exports BroadcastService for external invocation; mounts admin & public controllers

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { NotificationModule } from "../notification/notification.module";
import { BroadcastService } from "./broadcast.service";
import {
  AdminBroadcastController,
  PublicBroadcastController,
} from "./broadcast.controller";
import { RedisService } from "../common/redis/redis.service";

@Module({
  imports: [PrismaModule, AuditModule, NotificationModule],
  controllers: [AdminBroadcastController, PublicBroadcastController],
  providers: [BroadcastService, RedisService],
  exports: [BroadcastService],
})
export class BroadcastModule {}
