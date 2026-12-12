// Reports Module
// Bundles PDF generation, CSV exports, J-10 review packs, cohort analytics, district benchmarks, message effectiveness, and board reports

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { NotificationModule } from "../notification/notification.module";
import { PointsModule } from "../points/points.module";
import { ReportsDataService } from "./reports-data.service";
import { ReportsPdfService } from "./reports-pdf.service";
import { ReportsCsvService } from "./reports-csv.service";
import { ReviewPackService } from "./review-pack.service";
import { CohortAnalyticsService } from "./cohort-analytics.service";
import { DistrictComparisonService } from "./district-comparison.service";
import { MessageEffectivenessService } from "./message-effectiveness.service";
import { BoardReportService } from "./board-report.service";
import { ReportsController } from "./reports.controller";

@Module({
  imports: [PrismaModule, AuditModule, NotificationModule, PointsModule],
  controllers: [ReportsController],
  providers: [
    ReportsDataService,
    ReportsPdfService,
    ReportsCsvService,
    ReviewPackService,
    CohortAnalyticsService,
    DistrictComparisonService,
    MessageEffectivenessService,
    BoardReportService,
  ],
  exports: [
    ReportsDataService,
    ReportsPdfService,
    ReportsCsvService,
    ReviewPackService,
    CohortAnalyticsService,
    DistrictComparisonService,
    MessageEffectivenessService,
    BoardReportService,
  ],
})
export class ReportsModule {}
