// Module: Automation Engine Controller
// Purpose: Administrative REST endpoints for managing automation jobs, runs, previews, and lunar calendar settings
// Key Features: Super Admin / Admin RBAC guards, dry-run simulation, run controls, failure alert inspection

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { AutomationService } from "./automation.service";
import { AutomationHijriService } from "./automation-hijri.service";
import { AutomationSchedulerService } from "./automation-scheduler.service";
import { AutomationSimulationService } from "./automation-simulation.service";
import {
  CalendarOffsetDto,
  CreateAutomationJobDto,
  DryRunPreviewDto,
  KillSwitchToggleDto,
  MoonSightingAdjustmentDto,
  ProfilePreferencesDto,
  QuietHoursConfigDto,
  TriggerRunDto,
  UpdateAutomationJobDto,
} from "./dto/automation.dto";

@Controller("admin/automation")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AutomationController {
  constructor(
    private readonly automationService: AutomationService,
    private readonly hijriService: AutomationHijriService,
    private readonly schedulerService: AutomationSchedulerService,
    private readonly simulationService: AutomationSimulationService,
  ) {}

  @Get("dashboard")
  @Roles("super_admin", "admin", "editor")
  async getDashboard() {
    return this.automationService.getAutomationDashboard();
  }

  @Get("kill-switch")
  @Roles("super_admin", "admin", "editor")
  async getKillSwitch() {
    return this.automationService.getKillSwitchStatus();
  }

  @Post("kill-switch")
  @Roles("super_admin", "admin")
  async toggleKillSwitch(
    @Body() dto: KillSwitchToggleDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.setKillSwitchStatus(
      dto.active,
      dto.reason,
      adminId,
    );
  }

  @Get("quiet-hours")
  @Roles("super_admin", "admin", "editor")
  async getQuietHours() {
    return this.automationService.getQuietHoursConfig();
  }

  @Post("quiet-hours")
  @Roles("super_admin", "admin")
  async updateQuietHours(
    @Body() dto: QuietHoursConfigDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.setQuietHoursConfig(dto, adminId);
  }

  @Get("profiles/:profileId/preferences")
  @Roles("super_admin", "admin", "editor")
  async getProfilePreferences(@Param("profileId") profileId: string) {
    return this.automationService.getProfilePreferences(profileId);
  }

  @Post("profiles/:profileId/preferences")
  @Roles("super_admin", "admin")
  async updateProfilePreferences(
    @Param("profileId") profileId: string,
    @Body() dto: ProfilePreferencesDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.setProfilePreferences(
      profileId,
      dto,
      adminId,
    );
  }

  @Post("jobs/trigger-due")
  @Roles("super_admin", "admin")
  async triggerDueJobs(@Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.triggerDueJobs(adminId);
  }

  @Post("jobs")
  @Roles("super_admin", "admin")
  async createJob(@Body() dto: CreateAutomationJobDto, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.createJob(dto, adminId);
  }

  @Get("jobs")
  @Roles("super_admin", "admin", "editor")
  async listJobs(
    @Query("enabled") enabled?: string,
    @Query("scheduleType") scheduleType?: string,
    @Query("search") search?: string,
  ) {
    const enabledBool =
      enabled === "true" ? true : enabled === "false" ? false : undefined;
    return this.automationService.listJobs({
      enabled: enabledBool,
      scheduleType,
      search,
    });
  }

  @Get("jobs/:id")
  @Roles("super_admin", "admin", "editor")
  async getJob(@Param("id") id: string) {
    return this.automationService.getJob(id);
  }

  @Put("jobs/:id")
  @Roles("super_admin", "admin")
  async updateJob(
    @Param("id") id: string,
    @Body() dto: UpdateAutomationJobDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.updateJob(id, dto, adminId);
  }

  @Delete("jobs/:id")
  @Roles("super_admin", "admin")
  async deleteJob(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.deleteJob(id, adminId);
  }

  @Post("jobs/:id/run")
  @Roles("super_admin", "admin")
  async triggerRun(
    @Param("id") id: string,
    @Body() dto: TriggerRunDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.triggerRun(id, dto, adminId);
  }

  @Post("jobs/:id/dry-run")
  @Roles("super_admin", "admin", "editor")
  async dryRunJob(@Param("id") id: string) {
    return this.automationService.dryRunPreview({ jobId: id });
  }

  @Post("preview")
  @Roles("super_admin", "admin", "editor")
  async previewAdHoc(@Body() dto: DryRunPreviewDto) {
    return this.automationService.dryRunPreview(dto);
  }

  @Get("runs")
  @Roles("super_admin", "admin", "editor")
  async listRuns(
    @Query("jobId") jobId?: string,
    @Query("status") status?: string,
  ) {
    return this.automationService.listRuns(jobId, status);
  }

  @Get("runs/:id")
  @Roles("super_admin", "admin", "editor")
  async getRun(@Param("id") id: string) {
    return this.automationService.getRun(id);
  }

  @Post("runs/:id/pause")
  @Roles("super_admin", "admin")
  async pauseRun(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.pauseRun(id, adminId);
  }

  @Post("runs/:id/resume")
  @Roles("super_admin", "admin")
  async resumeRun(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.resumeRun(id, adminId);
  }

  @Post("runs/:id/cancel")
  @Roles("super_admin", "admin")
  async cancelRun(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.cancelRun(id, adminId);
  }

  @Post("logs/:id/click")
  @Roles("super_admin", "admin", "editor")
  async recordClick(@Param("id") id: string) {
    return this.automationService.recordClick(id);
  }

  @Get("runs/:id/logs")
  @Roles("super_admin", "admin", "editor")
  async getRunLogs(
    @Param("id") id: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
  ) {
    return this.automationService.getExecutionLogs(id, { status, search });
  }

  @Get("runs/:id/drilldown")
  @Roles("super_admin", "admin", "editor")
  async getRunDrilldown(
    @Param("id") id: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("clickedOnly") clickedOnly?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.automationService.getRunDrilldown(id, {
      status,
      search,
      clickedOnly: clickedOnly === "true",
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Post("runs/:id/retry")
  @Roles("super_admin", "admin")
  async retryRunFailed(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.retryFailedRunDeliveries(id, adminId);
  }

  @Post("calendar/adjust-offset")
  @Roles("super_admin", "admin")
  async adjustGlobalMoonSighting(
    @Body() dto: MoonSightingAdjustmentDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    const result = await this.hijriService.adjustGlobalMoonSighting(
      dto.offsetDays,
      adminId,
      dto.reason,
      dto.hijriYear,
      dto.hijriMonth,
    );
    const rePlannedJobsCount =
      await this.schedulerService.rescheduleAllHijriJobs();
    return {
      ...result,
      rePlannedJobsCount,
    };
  }

  @Get("calendar/preview-shift")
  @Roles("super_admin", "admin", "editor")
  async previewHijriJobShifts(@Query("offsetDays") offsetDaysStr?: string) {
    const candidateOffset =
      offsetDaysStr !== undefined ? parseInt(offsetDaysStr, 10) : -1;
    if (isNaN(candidateOffset) || ![-1, 0, 1].includes(candidateOffset)) {
      throw new BadRequestException(
        "offsetDays must be an integer offset of -1, 0, or 1",
      );
    }
    return this.schedulerService.previewHijriJobShifts(candidateOffset);
  }

  @Get("calendar/history")
  @Roles("super_admin", "admin", "editor")
  async getMoonSightingHistory() {
    return this.automationService.getMoonSightingHistory();
  }

  @Post("calendar/offset")
  @Roles("super_admin", "admin")
  async setMoonSightingOffset(
    @Body() dto: CalendarOffsetDto,
    @Request() req: any,
  ) {
    if (
      !dto.hijriYear ||
      dto.hijriYear < 1400 ||
      dto.hijriYear > 1600 ||
      !dto.hijriMonth ||
      dto.hijriMonth < 1 ||
      dto.hijriMonth > 12
    ) {
      throw new BadRequestException(
        "Invalid Hijri year or month provided. Year must be 1400-1600, month must be 1-12.",
      );
    }
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    const setting = await this.hijriService.setMoonSightingOffset(
      dto.hijriYear,
      dto.hijriMonth,
      dto.offsetDays,
      adminId,
      dto.reason,
    );
    // Recalculate and update nextRunAt for all active Hijri jobs
    await this.schedulerService.rescheduleAllHijriJobs();
    return setting;
  }

  @Get("calendar/today")
  @Roles("super_admin", "admin", "editor")
  async getTodayHijri(
    @Query("offset") offset?: string,
    @Query("district") district?: string,
  ) {
    let override: number | undefined = undefined;
    if (offset !== undefined) {
      override = parseInt(offset, 10);
      if (isNaN(override) || ![-1, 0, 1].includes(override)) {
        throw new BadRequestException(
          "offset must be an integer offset of -1, 0, or 1",
        );
      }
    }
    const targetDistrict = district?.trim() || "Dhaka";
    const dateInfo = await this.hijriService.getHijriDate(
      new Date(),
      override,
      targetDistrict,
    );
    const globalOffset = await this.hijriService.getActiveOffset();
    return {
      ...dateInfo,
      globalOffset,
    };
  }

  @Get("calendar/simulate")
  @Roles("super_admin", "admin", "editor")
  async simulateCalendar(
    @Query("year") yearStr?: string,
    @Query("offset") offsetStr?: string,
  ) {
    const year = yearStr ? parseInt(yearStr, 10) : 2026;
    const offset = offsetStr ? parseInt(offsetStr, 10) : -1;
    return this.simulationService.simulateYear(year, offset);
  }

  @Get("calendar/time-travel")
  @Roles("super_admin", "admin", "editor")
  async timeTravelSimulate(
    @Query("year") yearStr?: string,
    @Query("offset") offsetStr?: string,
  ) {
    const year = yearStr ? parseInt(yearStr, 10) : 2026;
    const offset = offsetStr ? parseInt(offsetStr, 10) : -1;
    return this.simulationService.simulateYearWeekly(year, offset);
  }

  @Get("alerts")
  @Roles("super_admin", "admin", "editor")
  async listAlerts(@Query("resolved") resolved?: string) {
    const resolvedBool =
      resolved === "true" ? true : resolved === "false" ? false : undefined;
    return this.automationService.listAlerts(resolvedBool);
  }

  @Patch("alerts/:id/resolve")
  @Roles("super_admin", "admin")
  async resolveAlert(@Param("id") id: string, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.automationService.resolveAlert(id, adminId);
  }
}
