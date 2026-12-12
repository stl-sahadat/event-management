// Module: Emergency Controllers
// Purpose: Admin command endpoints and public high-speed one-tap magic response endpoints

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Res,
  Header,
} from "@nestjs/common";
import { Response } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { EmergencyService } from "./emergency.service";
import {
  CreateEmergencyCampaignDto,
  RespondEmergencyDto,
  SendReminderDto,
  FollowUpBroadcastDto,
} from "./dto/emergency.dto";
import { EmergencyStatus } from "@prisma/client";

@Controller("admin/emergency")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin", "event_manager")
export class AdminEmergencyController {
  constructor(private readonly emergencyService: EmergencyService) {}

  @Post("campaigns")
  async createCampaign(
    @Body() dto: CreateEmergencyCampaignDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.emergencyService.createCampaign(dto, adminId);
  }

  @Get("campaigns")
  async getCampaigns(@Query("status") status?: EmergencyStatus) {
    return this.emergencyService.getCampaigns(status);
  }

  @Get("campaigns/:id")
  async getCampaignDashboard(@Param("id") id: string) {
    return this.emergencyService.getCampaignDashboard(id);
  }

  @Post("campaigns/:id/reminders")
  async sendReminders(
    @Param("id") id: string,
    @Body() dto: SendReminderDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.emergencyService.sendRemindersToNonResponders(id, adminId, dto);
  }

  @Post("campaigns/:id/follow-up")
  async sendFollowUp(
    @Param("id") id: string,
    @Body() dto: FollowUpBroadcastDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.emergencyService.sendFollowUpToReliefTeam(id, adminId, dto);
  }

  @Get("campaigns/:id/export")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async exportCsv(@Param("id") id: string, @Res() res: Response) {
    const csvData = await this.emergencyService.exportReliefTeamCsv(id);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="as-sunnah-relief-team-${id}.csv"`,
    );
    res.send(csvData);
  }
}

@Public()
@Controller("emergency")
export class PublicEmergencyController {
  constructor(private readonly emergencyService: EmergencyService) {}

  @Get("respond/:token")
  async getMagicResponseInfo(@Param("token") token: string) {
    return this.emergencyService.getMagicResponseInfo(token);
  }

  @Post("respond/:token")
  async submitResponse(
    @Param("token") token: string,
    @Body() dto: RespondEmergencyDto,
  ) {
    return this.emergencyService.submitResponse(token, dto);
  }
}
