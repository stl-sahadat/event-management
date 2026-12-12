// Module: Dynamic Audience Builder Service
// Purpose: Dynamically evaluate audience criteria at runtime against Profile and participation records
// Key Features: Geospatial cascading filters, star band bounds, tag queries, uploaded list normalization

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AudienceCriteriaDto } from "./dto/automation.dto";
import { Prisma, Profile, ProfileStatus } from "@prisma/client";
import { normalizeMobile } from "@as-sunnah/shared";

@Injectable()
export class AudienceBuilderService {
  private readonly logger = new Logger(AudienceBuilderService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Constructs the Prisma where input clause from runtime audience criteria.
   */
  buildWhereClause(criteria: AudienceCriteriaDto): Prisma.ProfileWhereInput {
    const andConditions: Prisma.ProfileWhereInput[] = [
      { deletedAt: null },
      { mergedIntoId: null },
    ];

    // Status / Activity Status
    if (criteria.activityStatus && criteria.activityStatus.length > 0) {
      andConditions.push({ status: { in: criteria.activityStatus } });
    } else if (!criteria.uploadedList || criteria.uploadedList.length === 0) {
      // Default to ACTIVE trainees unless an explicit uploaded list or activityStatus is specified
      andConditions.push({ status: ProfileStatus.ACTIVE });
    }

    // Explicit Uploaded List (Mobiles, Emails, or Profile UUIDs)
    if (criteria.uploadedList && criteria.uploadedList.length > 0) {
      const profileIds: string[] = [];
      const mobiles: string[] = [];
      const emails: string[] = [];

      for (const raw of criteria.uploadedList) {
        const trimmed = String(raw).trim();
        if (!trimmed) continue;

        // Check if UUID
        if (
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            trimmed,
          )
        ) {
          profileIds.push(trimmed);
        } else if (trimmed.includes("@")) {
          emails.push(trimmed.toLowerCase());
        } else {
          try {
            const normalized = normalizeMobile(trimmed);
            mobiles.push(normalized);
          } catch {
            // Keep raw if not standard BD mobile
            mobiles.push(trimmed);
          }
        }
      }

      const orUpload: Prisma.ProfileWhereInput[] = [];
      if (profileIds.length > 0) {
        orUpload.push({ id: { in: profileIds } });
      }
      if (mobiles.length > 0) {
        orUpload.push({ mobile: { in: mobiles } });
      }
      if (emails.length > 0) {
        orUpload.push({ email: { in: emails } });
      }

      if (orUpload.length > 0) {
        andConditions.push({ OR: orUpload });
      }
    }

    // If 'all' is explicitly true, we don't apply further narrowing except status/uploadedList
    if (criteria.all) {
      return andConditions.length === 1
        ? andConditions[0]
        : { AND: andConditions };
    }

    // Category Filter
    if (criteria.category && criteria.category.length > 0) {
      andConditions.push({ category: { in: criteria.category } });
    }

    // Event Participation / Application Filter
    if (criteria.eventId) {
      andConditions.push({
        OR: [
          {
            submissions: {
              some: {
                formVersion: {
                  formDefinition: {
                    eventId: criteria.eventId,
                  },
                },
              },
            },
          },
          { checkIns: { some: { eventId: criteria.eventId } } },
          {
            attendances: {
              some: { classSession: { eventId: criteria.eventId } },
            },
          },
          { certificates: { some: { eventId: criteria.eventId } } },
        ],
      });
    }

    // Batch / Class Session Attendance Filter
    if (criteria.batchId) {
      andConditions.push({
        attendances: { some: { classSessionId: criteria.batchId } },
      });
    }

    // Geospatial Filters
    if (criteria.divisionId) {
      andConditions.push({ divisionId: criteria.divisionId });
    }
    if (criteria.districtId) {
      andConditions.push({ districtId: criteria.districtId });
    }
    if (Array.isArray(criteria.districtIds)) {
      andConditions.push({ districtId: { in: criteria.districtIds } });
    }
    if (typeof criteria.isVerifiedImam === "boolean") {
      andConditions.push({ is_verified_imam: criteria.isVerifiedImam });
    }
    if (criteria.upazilaId) {
      andConditions.push({ upazilaId: criteria.upazilaId });
    }
    if (criteria.unionId) {
      andConditions.push({ unionId: criteria.unionId });
    }

    // Star Band (Admin Only: 1-5 rating range)
    if (criteria.starBand) {
      let min =
        typeof criteria.starBand.min === "number"
          ? criteria.starBand.min
          : undefined;
      let max =
        typeof criteria.starBand.max === "number"
          ? criteria.starBand.max
          : undefined;

      if (typeof min === "number" && typeof max === "number" && min > max) {
        const temp = min;
        min = max;
        max = temp;
      }

      const starCondition: Prisma.IntFilter = {};
      if (typeof min === "number") {
        starCondition.gte = min;
      }
      if (typeof max === "number") {
        starCondition.lte = max;
      }
      if (Object.keys(starCondition).length > 0) {
        andConditions.push({ stars: starCondition });
      }
    }

    // Red Flag Filter
    if (typeof criteria.redFlag === "boolean") {
      andConditions.push({ red_flag: criteria.redFlag });
    }

    // Inactivity Filter (last_activity_at older than N days)
    if (
      typeof criteria.inactiveDays === "number" &&
      criteria.inactiveDays > 0
    ) {
      const threshold = new Date(Date.now() - criteria.inactiveDays * 86400000);
      andConditions.push({ last_activity_at: { lt: threshold } });
    }

    // Tag Filter
    if (criteria.tags && criteria.tags.length > 0) {
      // Tags stored in metadata JSON { tags: [...] }
      const tagConditions = criteria.tags.map((t) => ({
        metadata: {
          path: ["tags"],
          array_contains: t,
        },
      }));
      andConditions.push({ OR: tagConditions });
    }

    return andConditions.length === 1
      ? andConditions[0]
      : { AND: andConditions };
  }

  /**
   * Evaluates the audience criteria dynamically at runtime and returns all matching profiles.
   */
  async resolveAudience(
    criteria: AudienceCriteriaDto,
    take?: number,
  ): Promise<Profile[]> {
    const where = this.buildWhereClause(criteria);

    const profiles = await this.prisma.profile.findMany({
      where,
      ...(typeof take === "number" ? { take } : {}),
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        category: true,
        status: true,
        last_activity_at: true,
        red_flag: true,
        stars: true,
        total_points: true,
        divisionId: true,
        districtId: true,
        upazilaId: true,
        unionId: true,
        division: { select: { name: true, nameBn: true } },
        district: { select: { name: true, nameBn: true } },
        upazila: { select: { name: true, nameBn: true } },
        union: { select: { name: true, nameBn: true } },
        metadata: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        mergedIntoId: true,
        mergedAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    this.logger.debug(
      `Resolved audience for criteria: found ${profiles.length} profiles`,
    );

    return profiles as unknown as Profile[];
  }

  /**
   * Fast count estimation for preview pipelines without fetching all profile records.
   */
  async estimateAudienceSize(criteria: AudienceCriteriaDto): Promise<number> {
    const where = this.buildWhereClause(criteria);
    return this.prisma.profile.count({ where });
  }
}
