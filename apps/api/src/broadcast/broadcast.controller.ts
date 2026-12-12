// Module: Regional Broadcasts Controller
// Purpose: Administrative broadcast composing, preview, rate limits, and public RSVP handling
// Key Features: RBAC guarded admin endpoints, live audience estimation, safe dry-run, one-tap RSVP

import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { BroadcastService } from "./broadcast.service";
import {
  CreateBroadcastDto,
  QueryAudienceDto,
  PreviewBroadcastDto,
  RsvpResponseDto,
  BroadcastFilterDto,
} from "./dto/broadcast.dto";

@Controller("admin/broadcasts")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin", "event_manager")
export class AdminBroadcastController {
  constructor(private readonly broadcastService: BroadcastService) {}

  /**
   * 1. Query Audience Count & Summary
   */
  @Get("audience-count")
  async getAudienceCount(@Query() query: QueryAudienceDto) {
    return this.broadcastService.getAudienceCount(query);
  }

  /**
   * 2. Live Message Preview & Cost Calculation
   */
  @Post("preview")
  previewBroadcast(@Body() body: PreviewBroadcastDto) {
    return this.broadcastService.previewBroadcast(body);
  }

  /**
   * 3. Send / Execute Broadcast (Dry-Run or Live)
   */
  @Post("send")
  async sendBroadcast(@Body() body: CreateBroadcastDto, @Req() req: Request) {
    const adminId =
      (req as any).user?.id || (req as any).user?.sub || "admin-system";
    return this.broadcastService.sendBroadcast(body, adminId);
  }

  /**
   * 4. List Historical Broadcasts
   */
  @Get()
  async listBroadcasts(@Query() filters: BroadcastFilterDto) {
    return this.broadcastService.listBroadcasts(filters);
  }

  /**
   * 5. Get Broadcast Details & Delivery Report
   */
  @Get(":id")
  async getBroadcastById(@Param("id") id: string) {
    return this.broadcastService.getBroadcastById(id);
  }
}

@Public()
@Controller("broadcasts")
export class PublicBroadcastController {
  constructor(private readonly broadcastService: BroadcastService) {}

  /**
   * Public: Query Broadcast details for One-Tap RSVP
   */
  @Get("rsvp/:token")
  async getRsvpInfo(@Param("token") token: string) {
    return this.broadcastService.getRsvpInfo(token);
  }

  /**
   * Public: Submit One-Tap RSVP (Accepted / Declined)
   */
  @Post("rsvp/:token")
  async submitRsvp(
    @Param("token") token: string,
    @Body() body: RsvpResponseDto,
  ) {
    return this.broadcastService.submitRsvp(token, body);
  }
}
