// Controller for Layer 3 Foundation Command Center & Executive Console
// Routes: Live Feed SSE, moderation controls, auto-ranking leaderboard, strategic KPI widgets, and district activity

import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Param,
  Sse,
  UseGuards,
  Req,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Layer3FeedService } from "./layer3-feed.service";
import { Layer3DashboardService } from "./layer3-dashboard.service";
import {
  FeedHistoryQueryDto,
  HideFeedItemDto,
  CancelFeedItemDto,
  LeaderboardQueryDto,
} from "./dto/layer3.dto";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

@Controller("admin/layer3")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class Layer3Controller {
  constructor(
    private readonly feedService: Layer3FeedService,
    private readonly dashboardService: Layer3DashboardService,
  ) {}

  /**
   * 1. Real-time Server-Sent Events (SSE) Live Work Feed
   */
  @Sse("feed/stream")
  feedStream(): Observable<{ data: any; type?: string; id?: string }> {
    return this.feedService.getFeedStream().pipe(
      map((event) => ({
        data: event.data,
        type: event.type,
        id: event.id,
      })),
    );
  }

  /**
   * 2. Initial live feed history for dashboard hydration
   */
  @Get("feed/history")
  async getFeedHistory(@Query() query: FeedHistoryQueryDto) {
    return this.feedService.getRecentHistory(query);
  }

  /**
   * 3. Hide / Unhide item from live work feed
   */
  @Patch("feed/:id/hide")
  async hideFeedItem(@Param("id") id: string, @Body() dto: HideFeedItemDto) {
    return this.feedService.hideFeedItem(id, dto.hidden);
  }

  /**
   * 4. Cancel submission from live feed with automatic point reversal
   */
  @Post("feed/:id/cancel")
  async cancelFeedItem(
    @Param("id") id: string,
    @Body() dto: CancelFeedItemDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || req.user?.sub || "ADMIN_CONSOLE";
    return this.feedService.cancelFeedItem(id, dto.reason, adminId);
  }

  /**
   * 5. Multi-Horizon Leaderboard (Month, 4 Months, Year)
   * Stars are automatically redacted if user lacks rating.view permission
   */
  @Get("leaderboard")
  async getLeaderboard(@Query() query: LeaderboardQueryDto, @Req() req: any) {
    return this.dashboardService.getLeaderboard(query, req.user);
  }

  /**
   * 6. Strategic Executive KPI & Operations Widgets
   */
  @Get("widgets")
  async getWidgets() {
    return this.dashboardService.getWidgets();
  }

  /**
   * 7. District Activity Breakdown & Heatmap Data
   */
  @Get("district-activity")
  async getDistrictActivity() {
    return this.dashboardService.getDistrictActivity();
  }
}
