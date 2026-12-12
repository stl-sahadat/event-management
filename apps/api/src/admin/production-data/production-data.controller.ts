// Module: Admin Production Data & Cutover Controller
// Purpose: Super Admin endpoints for production trainee ingestion, reconciliation reporting, pilot onboarding in waves, atomic rollback, and cutover checklist
// Key Features: Super Admin authorization, rate limits, CSV export with formula injection sanitization, and audit logging

import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  Req,
  Header,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard";
import { RolesGuard } from "../../auth/roles.guard";
import { Roles } from "../../auth/roles.decorator";
import { RateLimitGuard } from "../../common/throttler/rate-limit.guard";
import { ProductionDataService } from "./production-data.service";
import {
  ImportProductionDataDto,
  PilotOnboardingDto,
  RollbackBatchDto,
} from "./dto/production-data.dto";

@Controller("admin/production-data")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("super_admin")
export class AdminProductionDataController {
  constructor(private readonly productionDataService: ProductionDataService) {}

  /**
   * Triggers trainee roster import, de-duplication, GeoUnit mapping, and historical participation backfill
   */
  @Post("import")
  async importTrainees(@Body() dto: ImportProductionDataDto, @Req() req: any) {
    const adminUser = req.user
      ? { id: req.user.id || req.user.sub, email: req.user.email }
      : undefined;
    return this.productionDataService.importTrainees(dto, adminUser);
  }

  /**
   * Retrieves the latest reconciliation report with statistics and anomalies
   */
  @Get("reconciliation-report")
  @Roles("super_admin", "admin")
  async getReconciliationReport(@Query("batchId") batchId?: string) {
    return this.productionDataService.getLatestReconciliationReport(batchId);
  }

  /**
   * Exports reconciliation anomalies as sanitized CSV (CWE-1236 immune)
   */
  @Get("reconciliation-report/csv")
  @Roles("super_admin", "admin")
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header(
    "Content-Disposition",
    'attachment; filename="reconciliation-report.csv"',
  )
  async exportReconciliationCsv(@Query("batchId") batchId?: string) {
    return this.productionDataService.exportReconciliationCsv(batchId);
  }

  /**
   * Onboards the pilot group (50-100 imams in 2-3 districts) in waves with Smart Magic Links and Bangla guides
   */
  @Post("pilot-onboarding")
  async onboardPilotGroup(@Body() dto: PilotOnboardingDto, @Req() req: any) {
    const adminUser = req.user
      ? { id: req.user.id || req.user.sub, email: req.user.email }
      : undefined;
    return this.productionDataService.onboardPilotGroup(dto, adminUser);
  }

  /**
   * Atomically reverts an imported batch using batchId without touching other profiles
   */
  @Post("rollback")
  async rollbackBatch(@Body() dto: RollbackBatchDto, @Req() req: any) {
    const adminUser = req.user
      ? { id: req.user.id || req.user.sub, email: req.user.email }
      : undefined;
    return this.productionDataService.rollbackBatch(dto, adminUser);
  }

  /**
   * Retrieves live production readiness score and cutover checklist
   */
  @Get("cutover-checklist")
  @Roles("super_admin", "admin")
  async getCutoverChecklist() {
    return this.productionDataService.getCutoverChecklist();
  }
}
