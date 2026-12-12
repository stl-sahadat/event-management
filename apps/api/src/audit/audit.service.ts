// Module: Audit
// Purpose: Append-only audit logging service for critical admin and security actions
// Key Features: Strict actor verification (no findFirst fallback), retry + durable fallback spool + fail-closed alert on DB failure

import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import { PrismaService } from "../prisma/prisma.service";
import { escapeCsvCell } from "../common/security/html-escape.util";
import {
  appendDurableFallbackLog,
  retryAsync,
} from "../common/utils/retry.util";

export interface AuditLogQueryOptions {
  page?: number;
  limit?: number;
  actor?: string;
  action?: string;
  entity?: string;
  dateFrom?: string;
  dateTo?: string;
}

const SYSTEM_ACTORS = new Set(["system", "system-admin"]);
const MAX_AUDIT_RETRIES = 3;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private prisma: PrismaService) {}

  private async resolveActorId(adminId: string): Promise<string> {
    if (!adminId || typeof adminId !== "string") {
      throw new BadRequestException("Audit actor ID is required");
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
    });
    if (admin) {
      return admin.id;
    }

    if (!SYSTEM_ACTORS.has(adminId)) {
      throw new BadRequestException(`Unknown audit actor: ${adminId}`);
    }

    const role = await this.prisma.role.upsert({
      where: { name: "system" },
      update: {},
      create: { name: "system" },
    });
    const systemAdmin = await this.prisma.adminUser.upsert({
      where: { email: "system@internal.local" },
      update: {},
      create: { email: "system@internal.local", roleId: role.id },
    });
    return systemAdmin.id;
  }

  private spoolFailedAudit(
    actorId: string,
    action: string,
    details: unknown,
    errorMessage: string,
  ): void {
    try {
      appendDurableFallbackLog(
        "audit-fallback.jsonl",
        {
          actorId,
          action,
          details: details || {},
          error: errorMessage,
        },
        this.logger,
      );
    } catch {
      // Error already logged as CRITICAL by appendDurableFallbackLog
    }
  }

  async logAction(adminId: string, action: string, details?: any) {
    const validAdminId = await this.resolveActorId(adminId);

    let lastErr: unknown;
    for (let attempt = 1; attempt <= MAX_AUDIT_RETRIES; attempt++) {
      try {
        return await this.prisma.auditLog.create({
          data: {
            adminId: validAdminId,
            action,
            details: details || {},
          },
        });
      } catch (err: any) {
        lastErr = err;
        if (attempt < MAX_AUDIT_RETRIES) {
          await new Promise((r) => setTimeout(r, attempt * 50));
        }
      }
    }

    const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
    this.logger.error(
      `ALERT: Audit log write failed after ${MAX_AUDIT_RETRIES} attempts for action=${action}, actor=${validAdminId}: ${errMsg}`,
    );
    this.spoolFailedAudit(validAdminId, action, details, errMsg);
    throw new InternalServerErrorException(
      `Audit log write failed; action '${action}' refused`,
    );
  }

  async log(action: string, details?: any) {
    return this.logAction("system", action, details);
  }

  private buildWhere(options: AuditLogQueryOptions) {
    const where: any = {};

    if (options.actor && options.actor.trim()) {
      const actorTerm = options.actor.trim();
      where.OR = [
        { adminId: { contains: actorTerm, mode: "insensitive" } },
        { admin: { email: { contains: actorTerm, mode: "insensitive" } } },
      ];
    }

    if (options.action && options.action.trim()) {
      where.action = { contains: options.action.trim(), mode: "insensitive" };
    }

    if (options.entity && options.entity.trim()) {
      const entityTerm = options.entity.trim();
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            {
              details: {
                path: ["entityType"],
                string_contains: entityTerm,
              },
            },
            {
              details: {
                path: ["entityId"],
                string_contains: entityTerm,
              },
            },
          ],
        },
      ];
    }

    if (options.dateFrom || options.dateTo) {
      where.createdAt = {};
      if (options.dateFrom) {
        const from = new Date(options.dateFrom);
        if (!Number.isNaN(from.getTime())) {
          where.createdAt.gte = from;
        }
      }
      if (options.dateTo) {
        const rawTo = options.dateTo.includes("T")
          ? options.dateTo
          : `${options.dateTo}T23:59:59.999Z`;
        const to = new Date(rawTo);
        if (!Number.isNaN(to.getTime())) {
          where.createdAt.lte = to;
        }
      }
    }

    return where;
  }

  async queryLogs(options: AuditLogQueryOptions = {}) {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 25));
    const skip = (page - 1) * limit;
    const where = this.buildWhere(options);

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          admin: {
            select: {
              id: true,
              email: true,
              role: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        id: r.id,
        adminId: r.adminId,
        actorEmail: r.admin?.email || r.adminId,
        actorRole: r.admin?.role?.name || "system",
        action: r.action,
        details: r.details,
        createdAt: r.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async exportLogsCsv(
    options: AuditLogQueryOptions,
    actorId: string,
  ): Promise<string> {
    const where = this.buildWhere(options);
    const rows = await this.prisma.auditLog.findMany({
      where,
      include: {
        admin: {
          select: {
            email: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    await this.logAction(actorId, "AUDIT_LOG_EXPORTED", {
      entityType: "AuditLog",
      filters: options,
      rowCount: rows.length,
    });

    const headers = [
      "ID",
      "Timestamp",
      "Actor Email",
      "Actor Role",
      "Action",
      "Entity Type",
      "Entity ID",
      "Details JSON",
    ];
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const r of rows) {
      const detailsObj =
        r.details && typeof r.details === "object" ? (r.details as any) : {};
      lines.push(
        [
          escapeCsvCell(r.id),
          escapeCsvCell(r.createdAt.toISOString()),
          escapeCsvCell(r.admin?.email || r.adminId),
          escapeCsvCell(r.admin?.role?.name || "system"),
          escapeCsvCell(r.action),
          escapeCsvCell(detailsObj.entityType || ""),
          escapeCsvCell(detailsObj.entityId || ""),
          escapeCsvCell(JSON.stringify(detailsObj)),
        ].join(","),
      );
    }

    return lines.join("\n");
  }
}
