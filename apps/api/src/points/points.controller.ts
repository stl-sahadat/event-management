// Module: Points Engine Controller
// Purpose: Administrative REST endpoints for managing activity definitions, awarding points, reversing entries, and querying aggregations
// Key Features: Super Admin / Admin RBAC guards, immutable ledger audit, periodic aggregations (monthly, 4-month termester, yearly)

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { PointsService } from "./points.service";
import { ActivityTypeService } from "./activity-type.service";
import {
  AwardPointsDto,
  ReversePointsDto,
  PointLedgerQueryDto,
  AggregationQueryDto,
} from "./dto/points.dto";
import {
  CreateActivityTypeDto,
  UpdateActivityTypeDto,
} from "./dto/activity-type.dto";

@Controller("admin/points")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PointsController {
  constructor(
    private readonly pointsService: PointsService,
    private readonly activityTypeService: ActivityTypeService,
  ) {}

  // 1. Activity Types Management
  @Get("activity-types")
  @Roles("super_admin", "admin", "editor")
  async listActivityTypes() {
    return this.activityTypeService.listActivityTypes();
  }

  @Post("activity-types")
  @Roles("super_admin", "admin")
  async createActivityType(@Body() dto: CreateActivityTypeDto) {
    if (
      !dto.code ||
      !dto.name ||
      !dto.nameBn ||
      typeof dto.points !== "number"
    ) {
      throw new BadRequestException(
        "code, name, nameBn, and points are required",
      );
    }
    return this.activityTypeService.createActivityType(dto);
  }

  @Patch("activity-types/:id")
  @Roles("super_admin", "admin")
  async updateActivityType(
    @Param("id") id: string,
    @Body() dto: UpdateActivityTypeDto,
  ) {
    return this.activityTypeService.updateActivityType(id, dto);
  }

  // 2. Award / Adjust Points
  @Post("award")
  @Roles("super_admin", "admin")
  async awardPoints(@Body() dto: AwardPointsDto, @Request() req: any) {
    if (!dto.profileId || !dto.activityCode || !dto.reason) {
      throw new BadRequestException(
        "profileId, activityCode, and reason are required",
      );
    }
    const adminId =
      req?.user?.userId || req?.user?.id || req?.user?.email || "admin";
    return this.pointsService.awardPoints({
      profileId: dto.profileId,
      activityCode: dto.activityCode,
      points: dto.points,
      reason: dto.reason,
      submissionId: dto.submissionId,
      classSessionId: dto.classSessionId,
      createdById: adminId,
    });
  }

  // 3. Compensating Reversals
  @Post("ledger/:id/reverse")
  @Roles("super_admin", "admin")
  async reversePoints(
    @Param("id") id: string,
    @Body() dto: ReversePointsDto,
    @Request() req: any,
  ) {
    if (!dto.reason) {
      throw new BadRequestException("Cancellation reason is required");
    }
    const adminId =
      req?.user?.userId || req?.user?.id || req?.user?.email || "admin";
    return this.pointsService.reversePoints(id, dto.reason, adminId);
  }

  // 4. Query Ledger Entries (Audit & History)
  @Get("ledger")
  @Roles("super_admin", "admin", "editor")
  async getLedgerEntries(@Query() query: PointLedgerQueryDto) {
    return this.pointsService.getLedgerEntries(query);
  }

  // 5. Periodic Aggregations (Monthly, 4-Month Termester, Yearly)
  @Get("aggregations")
  @Roles("super_admin", "admin", "editor")
  async getAggregatedPoints(@Query() query: AggregationQueryDto) {
    if (!query.type) {
      throw new BadRequestException(
        "Aggregation type (MONTHLY, TERMESTER, or YEARLY) is required",
      );
    }
    return this.pointsService.getAggregatedPoints(query);
  }
}
