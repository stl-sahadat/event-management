// Module: Events Management
// Purpose: REST controller for per-event management, analytics, streaming exports, inquiries, and notes
// Key Features: RBAC protection, UTF-8 content negotiation, audit-logged export triggers

import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  Req,
  Res,
  Header,
} from "@nestjs/common";
import { Response } from "express";
import { EventsManagementService } from "./events-management.service";
import { EventsService } from "./events.service";
import { CertificateService } from "../certificate/certificate.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("events")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "event_manager")
export class EventsManagementController {
  constructor(
    private readonly mgmtService: EventsManagementService,
    private readonly eventsService: EventsService,
    private readonly certificateService: CertificateService,
  ) {}

  @Get(":id/analytics")
  async getAnalytics(@Param("id") id: string) {
    return this.mgmtService.getAnalytics(id);
  }

  @Get(":id/export/applicants")
  async exportApplicants(
    @Param("id") id: string,
    @Query("format") format: "csv" | "pdf" = "csv",
    @Req() req: any,
    @Res() res: Response,
  ) {
    const adminId = req?.user?.userId || "system-admin";
    const content = await this.mgmtService.exportApplicants(
      id,
      format,
      adminId,
    );

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="applicants-${id}.csv"`,
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    } else {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="applicants-${id}.html"`,
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    return res.send(content);
  }

  @Get(":id/export/selected")
  async exportSelected(
    @Param("id") id: string,
    @Query("format") format: "csv" | "pdf" = "csv",
    @Req() req: any,
    @Res() res: Response,
  ) {
    const adminId = req?.user?.userId || "system-admin";
    const content = await this.mgmtService.exportSelected(id, format, adminId);

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="selected-${id}.csv"`,
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    } else {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="selected-${id}.html"`,
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    return res.send(content);
  }

  @Get(":id/export/attendance")
  async exportAttendance(
    @Param("id") id: string,
    @Query("format") format: "csv" | "pdf" = "csv",
    @Req() req: any,
    @Res() res: Response,
  ) {
    const adminId = req?.user?.userId || "system-admin";
    const content = await this.mgmtService.exportAttendance(
      id,
      format,
      adminId,
    );

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="attendance-${id}.csv"`,
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    } else {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="attendance-${id}.html"`,
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    return res.send(content);
  }

  @Get(":id/inquiries")
  async getInquiries(@Param("id") id: string) {
    return this.mgmtService.getInquiries(id);
  }

  @Get(":id/applicants/:submissionId/notes")
  async getApplicantNotes(@Param("submissionId") submissionId: string) {
    return this.mgmtService.getApplicantNotes(submissionId);
  }

  @Post(":id/applicants/:submissionId/notes")
  async addApplicantNote(
    @Param("submissionId") submissionId: string,
    @Body("note") note: string,
    @Req() req: any,
  ) {
    const authorId = req?.user?.userId || "admin";
    const authorName = req?.user?.name || req?.user?.email || "Admin Staff";
    return this.mgmtService.addApplicantNote(
      submissionId,
      note,
      authorId,
      authorName,
    );
  }

  /**
   * Update session recording link & notes
   */
  @Patch(":id/recording")
  async updateRecording(
    @Param("id") id: string,
    @Body("recordingUrl") recordingUrl: string,
    @Body("recordingNotes") recordingNotes?: string,
  ) {
    return this.eventsService.updateRecording(id, recordingUrl, recordingNotes);
  }

  /**
   * Issue digital certificates to all participants who attended the online session
   */
  @Post(":id/certificates/issue-online")
  async issueOnlineCertificates(@Param("id") id: string, @Req() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || "system-admin";
    return this.certificateService.issueCertificatesForOnlineAttendees(
      id,
      adminId,
    );
  }
}
