// Module: Activity Type Service
// Purpose: Manage admin-configured community activity types with points, caps, and evidence types
// Key Features: Default foundational activities, custom activity CRUD, active toggle

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { readPrismaDataJson } from "../common/utils/data-file.util";
import {
  CreateActivityTypeDto,
  UpdateActivityTypeDto,
} from "./dto/activity-type.dto";

interface SeedActivityTypeConfig {
  code: string;
  name: string;
  nameBn: string;
  points: number;
  monthlyCap: number | null;
  evidenceType: string;
  description: string;
}

@Injectable()
export class ActivityTypeService {
  private readonly logger = new Logger(ActivityTypeService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Automatically seeds default foundational activity types if they don't already exist.
   */
  async ensureDefaultActivityTypes(): Promise<void> {
    const definitions = readPrismaDataJson<SeedActivityTypeConfig[]>(
      "activity-types.json",
    );
    for (const def of definitions) {
      await this.prisma.activityTypeConfig.upsert({
        where: { code: def.code },
        create: {
          code: def.code,
          name: def.name,
          nameBn: def.nameBn,
          points: def.points,
          monthlyCap: def.monthlyCap,
          evidenceType: def.evidenceType,
          description: def.description,
          active: true,
        },
        update: {
          name: def.name,
          nameBn: def.nameBn,
          points: def.points,
          monthlyCap: def.monthlyCap,
          evidenceType: def.evidenceType,
          description: def.description,
        },
      });
    }
    this.logger.log("Foundation default activity types ensured.");
  }

  /**
   * Lists all activity types, optionally filtering by active flag.
   */
  async listActivityTypes(activeOnly = false) {
    return this.prisma.activityTypeConfig.findMany({
      where: activeOnly ? { active: true } : {},
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * Retrieves an activity type by its unique uppercase code.
   */
  async getActivityTypeByCode(code: string) {
    const cleanCode = code.trim().toUpperCase();
    return this.prisma.activityTypeConfig.findUnique({
      where: { code: cleanCode },
    });
  }

  /**
   * Retrieves an activity type by its database ID.
   */
  async getActivityTypeById(id: string) {
    const item = await this.prisma.activityTypeConfig.findUnique({
      where: { id },
    });
    if (!item) {
      throw new NotFoundException(`Activity type with ID ${id} not found`);
    }
    return item;
  }

  /**
   * Creates a new custom activity type.
   */
  async createActivityType(dto: CreateActivityTypeDto) {
    if (!dto.code?.trim() || !dto.name?.trim() || !dto.nameBn?.trim()) {
      throw new BadRequestException("code, name, and nameBn are required");
    }
    const cleanCode = dto.code.trim().toUpperCase();

    const existing = await this.prisma.activityTypeConfig.findUnique({
      where: { code: cleanCode },
    });
    if (existing) {
      throw new BadRequestException(
        `Activity type with code "${cleanCode}" already exists`,
      );
    }

    return this.prisma.activityTypeConfig.create({
      data: {
        code: cleanCode,
        name: dto.name.trim(),
        nameBn: dto.nameBn.trim(),
        points: typeof dto.points === "number" ? dto.points : 0,
        monthlyCap: typeof dto.monthlyCap === "number" ? dto.monthlyCap : null,
        evidenceType: dto.evidenceType || "PHOTO",
        active: dto.active !== false,
        description: dto.description?.trim() || null,
      },
    });
  }

  /**
   * Updates an existing activity type definition.
   */
  async updateActivityType(id: string, dto: UpdateActivityTypeDto) {
    await this.getActivityTypeById(id);

    return this.prisma.activityTypeConfig.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        nameBn: dto.nameBn?.trim(),
        points: dto.points,
        monthlyCap: dto.monthlyCap,
        evidenceType: dto.evidenceType,
        active: dto.active,
        description: dto.description?.trim(),
      },
    });
  }

  /**
   * Deactivates an activity type (soft-delete to preserve ledger integrity).
   */
  async deactivateActivityType(id: string) {
    await this.getActivityTypeById(id);
    return this.prisma.activityTypeConfig.update({
      where: { id },
      data: { active: false },
    });
  }
}
