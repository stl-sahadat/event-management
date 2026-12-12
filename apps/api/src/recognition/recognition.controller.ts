// Module: Recognition Controllers
// Purpose: Admin recognition management endpoints and public one-tap reunion RSVP endpoints

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { RecognitionService } from "./recognition.service";
import {
  GenerateSocialCardDto,
  CreateAwardCycleDto,
  FinalizeAwardsDto,
  CreateReunionEventDto,
  DispatchReunionInvitationsDto,
  RespondReunionRsvpDto,
} from "./dto/recognition.dto";

@Controller("admin/recognition")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin", "event_manager")
export class AdminRecognitionController {
  constructor(private readonly recognitionService: RecognitionService) {}

  // 1. Social Promotion Kit
  @Get("outstanding-submissions")
  async getOutstandingSubmissions() {
    return this.recognitionService.getOutstandingSubmissions();
  }

  @Post("social-cards")
  async generateSocialCard(
    @Body() dto: GenerateSocialCardDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.generateSocialCard(dto, adminId);
  }

  @Get("social-cards")
  async getSocialCards() {
    return this.recognitionService.getSocialCards();
  }

  // 2. Every-4-Months Awards
  @Post("award-cycles")
  async createAwardCycle(@Body() dto: CreateAwardCycleDto, @Req() req: any) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.createAwardCycle(dto, adminId);
  }

  @Get("award-cycles")
  async getAwardCycles() {
    return this.recognitionService.getAwardCycles();
  }

  @Get("award-cycles/:id/leaderboard")
  async getCycleLeaderboard(@Param("id") id: string) {
    return this.recognitionService.getCycleLeaderboard(id);
  }

  @Post("award-cycles/:id/finalize")
  async finalizeAwards(
    @Param("id") id: string,
    @Body() dto: FinalizeAwardsDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.finalizeAwards(id, dto, adminId);
  }

  // 3. J-11 Annual Reunion
  @Post("reunions")
  async createReunionEvent(
    @Body() dto: CreateReunionEventDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.createReunionEvent(dto, adminId);
  }

  @Get("reunions")
  async getReunionEvents() {
    return this.recognitionService.getReunionEvents();
  }

  @Get("reunions/:id")
  async getReunionDashboard(@Param("id") id: string) {
    return this.recognitionService.getReunionDashboard(id);
  }

  @Post("reunions/:id/invitations")
  async dispatchInvitations(
    @Param("id") id: string,
    @Body() dto: DispatchReunionInvitationsDto,
    @Req() req: any,
  ) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.dispatchReunionInvitations(id, dto, adminId);
  }

  @Post("reunions/check-in/:qrToken")
  async checkInAttendee(@Param("qrToken") qrToken: string, @Req() req: any) {
    const adminId = req.user?.id || "system-admin";
    return this.recognitionService.checkInReunionAttendee(qrToken, adminId);
  }
}

@Public()
@Controller("recognition")
@UseGuards(RateLimitGuard)
export class PublicRecognitionController {
  constructor(private readonly recognitionService: RecognitionService) {}

  @Get("reunion/rsvp/:token")
  async getReunionRsvpInfo(@Param("token") token: string) {
    return this.recognitionService.getReunionRsvpInfo(token);
  }

  @Post("reunion/rsvp/:token")
  async submitReunionRsvp(
    @Param("token") token: string,
    @Body() dto: RespondReunionRsvpDto,
  ) {
    return this.recognitionService.submitReunionRsvp(token, dto);
  }
}
