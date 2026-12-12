import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { Public } from "../auth/public.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { RbacGuard } from "../admin/rbac.guard";
import { Permissions } from "../admin/permissions.decorator";
import { CircularFeatureGuard } from "./circular-feature.guard";
import { CircularService } from "./circular.service";
import {
  AddApplicationNoteDto,
  AnnounceCircularDto,
  ApplyCircularDto,
  BulkApplicationActionDto,
  CreateCircularDto,
  CreateCircularRemindersDto,
  CsvDistrictsDto,
  ExtendDeadlineDto,
  OverrideCircularApplicationDto,
  PromoteWaitlistDto,
  RunCircularScreeningDto,
  SendSelectionMessagesDto,
  ToggleReminderDto,
  TrackEditDto,
  TrackRequestOtpDto,
  TrackVerifyDto,
  UpdateApplicationStatusDto,
  UpdateCircularDto,
  UpsertDistrictsDto,
  UpsertSubjectsDto,
} from "./dto/circular.dto";

@ApiTags("circulars")
@Controller("circulars")
@UseGuards(CircularFeatureGuard)
export class CircularController {
  constructor(private readonly circularService: CircularService) {}

  @Public()
  @Get("_flag")
  @ApiOperation({
    summary: "Check whether district circulars feature is enabled",
  })
  @ApiResponse({ status: 200, description: "Feature enabled" })
  @ApiResponse({ status: 404, description: "Feature disabled" })
  getFeatureFlag() {
    return { enabled: true };
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Get("ticker")
  @ApiOperation({
    summary: "Get breaking-news ticker items for active circulars",
  })
  getTicker() {
    return this.circularService.getTicker();
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Get()
  @ApiOperation({ summary: "List published district-wise circulars" })
  listPublic() {
    return this.circularService.listPublic();
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Get(":slug")
  @ApiOperation({ summary: "Get published circular detail and district board" })
  getPublicDetail(@Param("slug") slug: string) {
    return this.circularService.getPublicDetail(slug);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get(":slug/pdf")
  @ApiOperation({ summary: "Download Bangla official circular PDF" })
  async getCircularPdf(@Param("slug") slug: string, @Res() res: Response) {
    const buffer = await this.circularService.getCircularPdfBuffer(slug);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="circular-${slug}.pdf"`,
    );
    res.send(buffer);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get(":slug/acknowledgement-pdf")
  @ApiOperation({
    summary:
      "Download Bangla application acknowledgement PDF (HMAC token verified)",
  })
  async getAcknowledgementPdf(
    @Param("slug") slug: string,
    @Query("applicationNo") applicationNo: string,
    @Query("token") token: string,
    @Res() res: Response,
  ) {
    const buffer = await this.circularService.getAcknowledgementPdfBuffer(
      slug,
      applicationNo,
      token,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="acknowledgement-${applicationNo.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf"`,
    );
    res.send(buffer);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post(":slug/apply")
  @ApiOperation({
    summary: "Submit district-wise circular application (no login)",
  })
  apply(
    @Param("slug") slug: string,
    @Body() dto: ApplyCircularDto,
    @Req() req: Request,
  ) {
    return this.circularService.apply(slug, dto, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("track/request-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Request OTP to track circular application" })
  requestTrackingOtp(@Body() dto: TrackRequestOtpDto, @Req() req: Request) {
    return this.circularService.requestTrackingOtp(dto, req.ip || "127.0.0.1");
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("track/status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify OTP and get circular application status" })
  getTrackingStatus(@Body() dto: TrackVerifyDto, @Req() req: Request) {
    return this.circularService.getTrackingStatus(dto, req.ip || "127.0.0.1");
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Patch("track/edit")
  @ApiOperation({
    summary: "Verify OTP and edit editable circular application",
  })
  editApplication(@Body() dto: TrackEditDto, @Req() req: Request) {
    return this.circularService.editApplication(dto, req.ip || "127.0.0.1");
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("track/withdraw")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify OTP and withdraw circular application" })
  withdrawApplication(@Body() dto: TrackVerifyDto, @Req() req: Request) {
    return this.circularService.withdrawApplication(dto, req.ip || "127.0.0.1");
  }
}

@ApiTags("admin-circulars")
@ApiBearerAuth()
@Controller("admin/circulars")
@UseGuards(CircularFeatureGuard, JwtAuthGuard, RolesGuard, RbacGuard)
@Roles("super_admin", "admin", "event_manager", "staff")
export class AdminCircularController {
  constructor(private readonly circularService: CircularService) {}

  private actorId(req: any): string {
    return req.user?.sub || req.user?.id || "system";
  }

  @Get()
  @Permissions("circular.view")
  @ApiOperation({ summary: "List all circulars for admin" })
  listAdmin() {
    return this.circularService.listAdmin();
  }

  @Get(":id")
  @Permissions("circular.view")
  @ApiOperation({ summary: "Get single circular detail for admin" })
  getAdminOne(@Param("id") id: string) {
    return this.circularService.getAdminOne(id);
  }

  @Post()
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Create draft district-wise circular" })
  create(@Body() dto: CreateCircularDto, @Req() req: any) {
    return this.circularService.create(dto, this.actorId(req));
  }

  @Put(":id")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Update circular details" })
  update(
    @Param("id") id: string,
    @Body() dto: UpdateCircularDto,
    @Req() req: any,
  ) {
    return this.circularService.update(id, dto, this.actorId(req));
  }

  @Put(":id/subjects")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Upsert training subjects for circular" })
  upsertSubjects(
    @Param("id") id: string,
    @Body() dto: UpsertSubjectsDto,
    @Req() req: any,
  ) {
    return this.circularService.upsertSubjects(id, dto, this.actorId(req));
  }

  @Put(":id/districts")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Bulk upsert district allocations" })
  upsertDistricts(
    @Param("id") id: string,
    @Body() dto: UpsertDistrictsDto,
    @Req() req: any,
  ) {
    return this.circularService.upsertDistricts(id, dto, this.actorId(req));
  }

  @Post(":id/districts/csv")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Bulk upsert district allocations from CSV rows" })
  upsertDistrictsCsv(
    @Param("id") id: string,
    @Body() dto: CsvDistrictsDto,
    @Req() req: any,
  ) {
    return this.circularService.upsertDistrictsFromCsv(
      id,
      dto.csv,
      this.actorId(req),
    );
  }

  @Post(":id/publish")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({
    summary: "Publish circular (idempotent; auto-creates Notice & Event)",
  })
  publish(@Param("id") id: string, @Req() req: any) {
    return this.circularService.publish(id, this.actorId(req));
  }

  @Post(":id/unpublish")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Unpublish circular back to DRAFT" })
  unpublish(@Param("id") id: string, @Req() req: any) {
    return this.circularService.unpublish(id, this.actorId(req));
  }

  @Post(":id/close")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Close entire circular" })
  closeCircular(@Param("id") id: string, @Req() req: any) {
    return this.circularService.closeCircular(id, this.actorId(req));
  }

  @Post(":id/districts/:districtId/close")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Close a single district allocation" })
  closeDistrict(
    @Param("id") id: string,
    @Param("districtId") districtId: string,
    @Req() req: any,
  ) {
    return this.circularService.setDistrictStatus(
      id,
      districtId,
      "CLOSED",
      this.actorId(req),
    );
  }

  @Post(":id/districts/:districtId/reopen")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Reopen a single district allocation" })
  reopenDistrict(
    @Param("id") id: string,
    @Param("districtId") districtId: string,
    @Req() req: any,
  ) {
    return this.circularService.setDistrictStatus(
      id,
      districtId,
      "OPEN",
      this.actorId(req),
    );
  }

  @Patch(":id/districts/:districtId/extend")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Extend deadline for a single district" })
  extendDistrict(
    @Param("id") id: string,
    @Param("districtId") districtId: string,
    @Body() dto: ExtendDeadlineDto,
    @Req() req: any,
  ) {
    return this.circularService.extendDistrictDeadline(
      id,
      districtId,
      dto.deadlineOverride,
      this.actorId(req),
    );
  }

  @Post(":id/duplicate")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Duplicate circular with district allocations" })
  duplicate(@Param("id") id: string, @Req() req: any) {
    return this.circularService.duplicate(id, this.actorId(req));
  }

  @Get(":id/district-summary")
  @Permissions("circular.view")
  @ApiOperation({
    summary: "Get per-district seats, screening, and selection summary",
  })
  getDistrictSummary(@Param("id") id: string) {
    return this.circularService.getDistrictSummary(id);
  }

  @Get(":id/applications")
  @Permissions("circular.view")
  @ApiOperation({
    summary: "List circular applications filtered by district/status/subject",
  })
  listApplications(
    @Param("id") id: string,
    @Query("districtId") districtId?: string,
    @Query("status") status?: string,
    @Query("subjectId") subjectId?: string,
    @Query("search") search?: string,
  ) {
    return this.circularService.listApplications(id, {
      districtId,
      status,
      subjectId,
      search,
    });
  }

  @Get(":id/applications/:appId")
  @Permissions("circular.view")
  @ApiOperation({ summary: "Get application detail with edit diffs and notes" })
  getApplicationDetail(@Param("id") id: string, @Param("appId") appId: string) {
    return this.circularService.getApplicationDetail(id, appId);
  }

  @Patch(":id/applications/:appId/status")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Update application status with mandatory reason" })
  updateApplicationStatus(
    @Param("id") id: string,
    @Param("appId") appId: string,
    @Body() dto: UpdateApplicationStatusDto,
    @Req() req: any,
  ) {
    return this.circularService.updateApplicationStatus(
      id,
      appId,
      dto,
      this.actorId(req),
    );
  }

  @Post(":id/applications/bulk")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Bulk action on circular applications" })
  bulkAction(
    @Param("id") id: string,
    @Body() dto: BulkApplicationActionDto,
    @Req() req: any,
  ) {
    return this.circularService.bulkAction(id, dto, this.actorId(req));
  }

  @Post(":id/applications/:appId/notes")
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Add internal admin note to circular application" })
  addNote(
    @Param("id") id: string,
    @Param("appId") appId: string,
    @Body() dto: AddApplicationNoteDto,
    @Req() req: any,
  ) {
    return this.circularService.addNote(id, appId, dto, this.actorId(req));
  }

  @Post(":id/screen")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Run district screening via ScreeningService" })
  runScreening(
    @Param("id") id: string,
    @Body() dto: RunCircularScreeningDto,
    @Req() req: any,
  ) {
    return this.circularService.runDistrictScreening(
      id,
      this.actorId(req),
      dto,
    );
  }

  @Post(":id/applications/:appId/override")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({
    summary: "Admin override of screening outcome with mandatory reason",
  })
  overrideApplication(
    @Param("id") id: string,
    @Param("appId") appId: string,
    @Body() dto: OverrideCircularApplicationDto,
    @Req() req: any,
  ) {
    return this.circularService.overrideApplicationOutcome(
      id,
      appId,
      dto,
      this.actorId(req),
    );
  }

  @Post(":id/districts/:districtId/promote")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({
    summary: "Promote next waitlisted applicant in a district with QR & SMS",
  })
  promoteWaitlist(
    @Param("id") id: string,
    @Param("districtId") districtId: string,
    @Body() dto: PromoteWaitlistDto,
    @Req() req: any,
  ) {
    return this.circularService.promoteDistrictWaitlist(
      id,
      districtId,
      dto,
      this.actorId(req),
    );
  }

  @Post(":id/messages/selection")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({
    summary: "Dry-run or idempotently send selection/waitlist/reject SMS",
  })
  sendSelectionMessages(
    @Param("id") id: string,
    @Body() dto: SendSelectionMessagesDto,
    @Req() req: any,
  ) {
    return this.circularService.sendSelectionMessages(
      id,
      dto,
      this.actorId(req),
    );
  }

  @Get(":id/reports/summary")
  @Permissions("circular.view")
  @ApiOperation({
    summary: "Database-backed district and circular summary counts",
  })
  getReportsSummary(@Param("id") id: string) {
    return this.circularService.getReportsSummary(id);
  }

  @Get(":id/reports/district-summary/pdf")
  @Permissions("circular.export")
  @ApiOperation({ summary: "One-click district summary Bangla PDF" })
  async exportDistrictSummaryPdf(
    @Param("id") id: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const pdf = await this.circularService.exportDistrictSummaryPdf(
      id,
      this.actorId(req),
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="circular-${id}-district-summary.pdf"`,
    );
    res.send(pdf);
  }

  @Get(":id/export/csv")
  @Permissions("circular.export")
  @ApiOperation({
    summary:
      "Export formula-safe CSV (applicants, selected, waitlist, attendance)",
  })
  async exportCsv(
    @Param("id") id: string,
    @Query("districtId") districtId: string | undefined,
    @Query("type") type: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const csv = await this.circularService.exportCsv(
      id,
      districtId,
      this.actorId(req),
      type || "applicants",
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="circular-${id}-${type || "applicants"}.csv"`,
    );
    res.send(csv);
  }

  @Get(":id/export/pdf")
  @Permissions("circular.export")
  @ApiOperation({
    summary: "Export Bangla PDF (applicants, selected, waitlist, attendance)",
  })
  async exportPdf(
    @Param("id") id: string,
    @Query("districtId") districtId: string | undefined,
    @Query("type") type: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const pdf = await this.circularService.exportReportPdf(
      id,
      type || "applicants",
      districtId,
      this.actorId(req),
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="circular-${id}-${type || "applicants"}.pdf"`,
    );
    res.send(pdf);
  }

  @Post(":id/announce")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({
    summary:
      "Dry-run or idempotently announce circular to verified imams in allocated districts",
  })
  announce(
    @Param("id") id: string,
    @Body() dto: AnnounceCircularDto,
    @Req() req: any,
  ) {
    return this.circularService.announceToAllocatedImams(
      id,
      dto,
      this.actorId(req),
    );
  }

  @Post(":id/reminders")
  @Permissions("circular.manage")
  @ApiOperation({
    summary:
      "Create deadline reminder AutomationJobs for open circular districts",
  })
  createReminders(
    @Param("id") id: string,
    @Body() dto: CreateCircularRemindersDto,
    @Req() req: any,
  ) {
    return this.circularService.createDeadlineReminders(
      id,
      dto,
      this.actorId(req),
    );
  }

  @Get(":id/reminders")
  @Permissions("circular.view")
  @ApiOperation({ summary: "List reminder AutomationJobs for a circular" })
  listReminders(@Param("id") id: string) {
    return this.circularService.listReminders(id);
  }

  @Patch(":id/reminders/:jobId")
  @Permissions("circular.manage")
  @ApiOperation({
    summary: "Pause or resume a circular reminder AutomationJob",
  })
  toggleReminder(
    @Param("id") id: string,
    @Param("jobId") jobId: string,
    @Body() dto: ToggleReminderDto,
    @Req() req: any,
  ) {
    return this.circularService.toggleReminder(
      id,
      jobId,
      dto.enabled,
      this.actorId(req),
    );
  }

  @Post(":id/reminders/:jobId/trigger")
  @HttpCode(HttpStatus.OK)
  @Permissions("circular.manage")
  @ApiOperation({ summary: "Trigger a circular reminder AutomationJob run" })
  triggerReminder(
    @Param("id") id: string,
    @Param("jobId") jobId: string,
    @Req() req: any,
  ) {
    return this.circularService.triggerReminder(id, jobId, this.actorId(req));
  }
}
