// Module: Screening Controller
// Purpose: REST endpoints for screening criteria, execution, re-screening with diff, waitlist promotion,
//          admin outcome overrides, bulk messaging, and audit log tracking.

import {
  Controller,
  Post,
  Put,
  Get,
  Param,
  Body,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ScreeningService } from "./screening.service";
import {
  BulkScreeningMessageDto,
  PromoteWaitlistDto,
  ReScreenDto,
  SaveCriteriaDto,
  ScreeningOverrideDto,
} from "./dto/screening.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("screening")
export class ScreeningController {
  constructor(private readonly screeningService: ScreeningService) {}

  @Get(":eventId/criteria")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async getCriteria(@Param("eventId") eventId: string) {
    return this.screeningService.getCriteria(eventId);
  }

  @Put(":eventId/criteria")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async saveCriteria(
    @Param("eventId") eventId: string,
    @Body() body: SaveCriteriaDto,
    @Req() req: any,
  ) {
    return this.screeningService.saveCriteria(eventId, body.rules, req.user);
  }

  @Post(":eventId/process")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async processScreening(
    @Param("eventId") eventId: string,
    @Body() options?: ReScreenDto,
  ) {
    const result = await this.screeningService.processScreening(
      eventId,
      options,
    );
    return {
      success: true,
      message: options?.dryRun
        ? "Screening dry-run preview completed"
        : "Screening process completed",
      ...result,
    };
  }

  @Post(":eventId/re-screen")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async reScreen(
    @Param("eventId") eventId: string,
    @Body() options?: ReScreenDto,
  ) {
    const result = await this.screeningService.reScreen(eventId, options);
    return {
      success: true,
      message: "Re-screening completed successfully",
      ...result,
    };
  }

  @Post(":eventId/finalize")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async finalizeSelection(@Param("eventId") eventId: string) {
    const result = await this.screeningService.finalizeSelection(eventId);
    return {
      success: true,
      message: "Selection finalized and invitations created",
      ...result,
    };
  }

  @Post(":eventId/promote-waitlist")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async promoteWaitlist(
    @Param("eventId") eventId: string,
    @Body() body?: PromoteWaitlistDto,
  ) {
    return this.screeningService.promoteWaitlist(eventId, body?.submissionId);
  }

  @Post(":eventId/override")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async overrideOutcome(
    @Param("eventId") eventId: string,
    @Body() body: ScreeningOverrideDto,
    @Req() req: any,
  ) {
    return this.screeningService.overrideOutcome(
      eventId,
      body.submissionId || "",
      body,
      req.user,
    );
  }

  @Post("submissions/:submissionId/override")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async overrideSubmissionOutcome(
    @Param("submissionId") submissionId: string,
    @Body() body: ScreeningOverrideDto,
    @Req() req: any,
  ) {
    return this.screeningService.overrideOutcome(
      body.eventId || "",
      submissionId,
      body,
      req.user,
    );
  }

  @Get(":eventId/overrides")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async getOverrides(@Param("eventId") eventId: string) {
    return this.screeningService.getOverrides(eventId);
  }

  @Get(":eventId/results")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async getResults(@Param("eventId") eventId: string) {
    return this.screeningService.getResults(eventId);
  }

  @Post(":eventId/bulk-message")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async sendBulkMessage(
    @Param("eventId") eventId: string,
    @Body() body: BulkScreeningMessageDto,
    @Req() req: any,
  ) {
    return this.screeningService.sendBulkMessage(eventId, body, req.user);
  }
}
