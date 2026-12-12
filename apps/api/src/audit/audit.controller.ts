import { Controller, Get, Query, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { RbacGuard } from "../admin/rbac.guard";
import { Permissions } from "../admin/permissions.decorator";
import { AuditService } from "./audit.service";

@Controller("admin/audit-logs")
@UseGuards(JwtAuthGuard, RolesGuard, RbacGuard)
@Roles("super_admin", "admin", "staff", "editor", "event_manager", "reviewer")
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Permissions("audit.view")
  listAuditLogs(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("actor") actor?: string,
    @Query("action") action?: string,
    @Query("entity") entity?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
  ) {
    return this.auditService.queryLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 25,
      actor,
      action,
      entity,
      dateFrom,
      dateTo,
    });
  }

  @Get("export")
  @Permissions("audit.view")
  async exportAuditLogs(
    @Query("actor") actor: string | undefined,
    @Query("action") action: string | undefined,
    @Query("entity") entity: string | undefined,
    @Query("dateFrom") dateFrom: string | undefined,
    @Query("dateTo") dateTo: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const actorId = req.user?.userId || req.user?.id || "system";
    const csv = await this.auditService.exportLogsCsv(
      { actor, action, entity, dateFrom, dateTo },
      actorId,
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="audit-logs.csv"',
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(`\uFEFF${csv}`);
  }
}
