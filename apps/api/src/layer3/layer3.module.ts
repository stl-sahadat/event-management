// Module: Layer 3 Executive Command Center Module
// Bundles Live Feed SSE, Leaderboard, Strategic KPI Widgets, and District Activity

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { PointsModule } from "../points/points.module";
import { ActivityModule } from "../activity/activity.module";
import { DomainEventsModule } from "../common/events/domain-events.module";
import { Layer3FeedService } from "./layer3-feed.service";
import { Layer3DashboardService } from "./layer3-dashboard.service";
import { Layer3Controller } from "./layer3.controller";

@Module({
  imports: [PrismaModule, PointsModule, ActivityModule, DomainEventsModule],
  controllers: [Layer3Controller],
  providers: [Layer3FeedService, Layer3DashboardService],
  exports: [Layer3FeedService, Layer3DashboardService],
})
export class Layer3Module {}
