// Reports & Analytics Controller
// Endpoints: One-click Monthly & Annual PDF, UTF-8 BOM CSV exports, J-10 4-Monthly review packs, Cohort Analytics, District Benchmarks, Message Effectiveness, and Board Summary Reports

import {
  Controller,
  Get,
  Post,
  Put,
  Query,
  Body,
  Res,
  Req,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { Response } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { ReportsDataService } from "./reports-data.service";
import { ReportsPdfService } from "./reports-pdf.service";
import { ReportsCsvService } from "./reports-csv.service";
import { ReviewPackService } from "./review-pack.service";
import { CohortAnalyticsService } from "./cohort-analytics.service";
import { DistrictComparisonService } from "./district-comparison.service";
import { MessageEffectivenessService } from "./message-effectiveness.service";
import { BoardReportService } from "./board-report.service";
import {
  ReportQueryDto,
  EmailDispatchDto,
  UpdateReportSettingsDto,
  TriggerJ10Dto,
} from "./dto/reports.dto";

@Controller("admin/reports")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class ReportsController {
  constructor(
    private readonly dataService: ReportsDataService,
    private readonly pdfService: ReportsPdfService,
    private readonly csvService: ReportsCsvService,
    private readonly reviewPackService: ReviewPackService,
    private readonly cohortService: CohortAnalyticsService,
    private readonly districtService: DistrictComparisonService,
    private readonly messageService: MessageEffectivenessService,
    private readonly boardReportService: BoardReportService,
  ) {}

  /**
   * 1. Get raw aggregated report JSON (for UI preview & dashboard)
   */
  @Get("data")
  async getReportData(@Query() query: ReportQueryDto) {
    if (!query.period) {
      throw new BadRequestException(
        "Period parameter is required (e.g. 2026-11 or 2026)",
      );
    }
    return this.dataService.getReportData(
      query.type || "MONTHLY",
      query.period,
    );
  }

  /**
   * 2. Download high-fidelity Bangla PDF report
   */
  @Get("pdf")
  async downloadReportPdf(
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    if (!query.period) {
      throw new BadRequestException(
        "Period parameter is required (e.g. 2026-11 or 2026)",
      );
    }

    const type = query.type || "MONTHLY";
    const reportData = await this.dataService.getReportData(type, query.period);
    const pdfBuffer = await this.pdfService.generateReportPdf(reportData);

    const filename = `as-sunnah-${type.toLowerCase()}-report-${query.period}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.end(pdfBuffer);
  }

  /**
   * 3. Export permissioned and audit-logged CSV with UTF-8 BOM
   */
  @Get("csv")
  async exportReportCsv(
    @Query() query: ReportQueryDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    if (!query.period) {
      throw new BadRequestException(
        "Period parameter is required (e.g. 2026-11 or 2026)",
      );
    }

    const type = query.type || "MONTHLY";
    const reportData = await this.dataService.getReportData(type, query.period);
    const adminId = req.user?.id || req.user?.sub;

    const csvContent = await this.csvService.generateCsv(reportData, req.user);

    const filename = `as-sunnah-${type.toLowerCase()}-report-${query.period}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csvContent);
  }

  /**
   * 4. Email Report Dispatch
   */
  @Post("email")
  async dispatchReportEmail(@Body() dto: EmailDispatchDto, @Req() req: any) {
    if (!dto.period) {
      throw new BadRequestException("Period is required for email dispatch");
    }
    const adminId = req.user?.id || req.user?.sub;
    return this.reviewPackService.dispatchReportEmail(dto, adminId);
  }

  /**
   * 5. J-10 4-Monthly Leadership Review Packs
   */
  @Get("j10/review-packs")
  async getReviewPacks(@Query("page") page = 1, @Query("limit") limit = 20) {
    return this.reviewPackService.getReviewPacks(Number(page), Number(limit));
  }

  @Post("j10/trigger")
  async triggerJ10(@Body() dto: TriggerJ10Dto) {
    return this.reviewPackService.generateReviewPack(dto.termesterKey);
  }

  /**
   * 6. Report Email Settings
   */
  @Get("settings")
  async getSettings() {
    return this.reviewPackService.getEmailSettings();
  }

  @Put("settings")
  async updateSettings(@Body() dto: UpdateReportSettingsDto) {
    return this.reviewPackService.updateEmailSettings(dto);
  }

  /**
   * 7. Cohort Analytics (Retention by Batch / Quarter)
   */
  @Get("cohorts")
  async getCohortAnalytics() {
    return this.cohortService.getCohortAnalytics();
  }

  /**
   * 8. Cross-District Performance Benchmarks & Comparisons
   */
  @Get("district-comparison")
  async getDistrictComparison() {
    return this.districtService.getDistrictComparison();
  }

  /**
   * 9. Message Effectiveness & Send Timing Optimization
   */
  @Get("message-effectiveness")
  async getMessageEffectiveness() {
    return this.messageService.getMessageEffectiveness();
  }

  /**
   * 10. Board Report (Unified Executive Dashboard JSON)
   */
  @Get("board-summary")
  async getBoardSummary() {
    return this.boardReportService.getBoardReportData();
  }

  /**
   * 11. Board Report PDF Export
   */
  @Get("board-summary/pdf")
  async exportBoardReportPdf(@Res() res: Response) {
    const pdfBuffer = await this.boardReportService.generateBoardReportPdf();
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="as-sunnah-board-report-${dateStr}.pdf"`,
    );
    res.setHeader("Content-Length", pdfBuffer.length);
    res.end(pdfBuffer);
  }

  /**
   * 12. Board Report CSV Export (with CWE-1236 Formula Sanitization & UTF-8 BOM)
   */
  @Get("board-summary/csv")
  async exportBoardReportCsv(@Res() res: Response) {
    const csvContent = await this.boardReportService.exportBoardReportCsv();
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="as-sunnah-board-report-${dateStr}.csv"`,
    );
    res.send(csvContent);
  }
}
