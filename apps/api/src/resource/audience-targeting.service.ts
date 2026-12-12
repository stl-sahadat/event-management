// Module: Audience Targeting Service
// Purpose: Evaluates profile authorization against audience criteria and resolves targeted audiences for notification blasts
// Key Features: Category matching, geographic district filtering, event registration checking, dynamic Prisma query resolution

import { Injectable, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { IAudienceCriteria } from "../../../../packages/shared/src";

export interface AuthorizationEvaluation {
  authorized: boolean;
  reason?: string;
}

@Injectable()
export class AudienceTargetingService {
  constructor(private prisma: PrismaService) {}

  /**
   * Evaluates if a given profile satisfies the audience criteria of a resource
   */
  async isProfileAuthorized(
    profileId: string,
    criteria?: IAudienceCriteria | null,
  ): Promise<AuthorizationEvaluation> {
    if (!profileId) {
      return { authorized: false, reason: "Profile ID is required" };
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      include: {
        district: true,
        submissions: {
          include: {
            formVersion: {
              include: {
                formDefinition: true,
              },
            },
          },
        },
        checkIns: true,
        certificates: true,
      },
    });

    if (!profile) {
      return { authorized: false, reason: "Profile does not exist" };
    }

    if (profile.status !== "ACTIVE") {
      return { authorized: false, reason: "Profile is not active" };
    }

    let parsedCriteria: IAudienceCriteria | null = criteria || null;
    if (typeof parsedCriteria === "string") {
      try {
        parsedCriteria = JSON.parse(parsedCriteria);
      } catch {
        parsedCriteria = null;
      }
    }

    // If criteria is empty, null, or has no restrictions, all active profiles have access
    if (!parsedCriteria || Object.keys(parsedCriteria).length === 0) {
      return { authorized: true };
    }

    const hasCategories =
      Array.isArray(parsedCriteria.categories) &&
      parsedCriteria.categories.length > 0;
    const hasDivisions =
      Array.isArray(parsedCriteria.divisionIds) &&
      parsedCriteria.divisionIds.length > 0;
    const hasDistricts =
      Array.isArray(parsedCriteria.districtIds) &&
      parsedCriteria.districtIds.length > 0;
    const hasUpazilas =
      Array.isArray(parsedCriteria.upazilaIds) &&
      parsedCriteria.upazilaIds.length > 0;
    const hasUnions =
      Array.isArray(parsedCriteria.unionIds) &&
      parsedCriteria.unionIds.length > 0;
    const eventList = [
      ...(Array.isArray(parsedCriteria.eventIds)
        ? parsedCriteria.eventIds
        : []),
      ...(Array.isArray(parsedCriteria.batchIds)
        ? parsedCriteria.batchIds
        : []),
    ];
    const hasEvents = eventList.length > 0;

    // 1. Check category criteria
    if (
      hasCategories &&
      !parsedCriteria.categories!.includes(profile.category as any)
    ) {
      return {
        authorized: false,
        reason: `Profile category '${profile.category}' is not in allowed categories: ${parsedCriteria.categories!.join(", ")}`,
      };
    }

    // 2. Check geographic criteria
    if (hasDivisions) {
      if (
        !profile.divisionId ||
        !parsedCriteria.divisionIds!.includes(profile.divisionId)
      ) {
        return {
          authorized: false,
          reason: `Profile division '${profile.divisionId || "None"}' is not in allowed divisions`,
        };
      }
    }

    if (hasDistricts) {
      if (
        !profile.districtId ||
        !parsedCriteria.districtIds!.includes(profile.districtId)
      ) {
        return {
          authorized: false,
          reason: `Profile district '${profile.districtId || "None"}' is not in allowed districts`,
        };
      }
    }

    if (hasUpazilas) {
      if (
        !profile.upazilaId ||
        !parsedCriteria.upazilaIds!.includes(profile.upazilaId)
      ) {
        return {
          authorized: false,
          reason: `Profile upazila '${profile.upazilaId || "None"}' is not in allowed upazilas`,
        };
      }
    }

    if (hasUnions) {
      if (
        !profile.unionId ||
        !parsedCriteria.unionIds!.includes(profile.unionId)
      ) {
        return {
          authorized: false,
          reason: `Profile union '${profile.unionId || "None"}' is not in allowed unions`,
        };
      }
    }

    // 3. Check event / batch criteria
    if (hasEvents) {
      const submissionEventIds = profile.submissions
        .map((sub) => sub.formVersion?.formDefinition?.eventId)
        .filter((id): id is string => Boolean(id));

      const checkInEventIds = profile.checkIns?.map((ci) => ci.eventId) || [];
      const certificateEventIds =
        profile.certificates?.map((c) => c.eventId) || [];
      const metadataEventIds =
        (profile.metadata as any)?.completedEventIds || [];

      const associatedEventIds = new Set([
        ...submissionEventIds,
        ...checkInEventIds,
        ...certificateEventIds,
        ...metadataEventIds,
      ]);
      const matchesEvent = eventList.some((evId) =>
        associatedEventIds.has(evId),
      );

      if (!matchesEvent) {
        return {
          authorized: false,
          reason:
            "Profile has not registered or participated in any of the targeted events/batches",
        };
      }
    }

    return { authorized: true };
  }

  /**
   * Enforces audience authorization, throwing ForbiddenException on rejection
   */
  async assertProfileAuthorized(
    profileId: string,
    criteria?: IAudienceCriteria | null,
  ): Promise<void> {
    const evaluation = await this.isProfileAuthorized(profileId, criteria);
    if (!evaluation.authorized) {
      throw new ForbiddenException(
        evaluation.reason ||
          "Profile is not authorized to access this resource",
      );
    }
  }

  /**
   * Queries all active profiles in the database that match the given criteria
   */
  async findTargetProfiles(
    criteria?: IAudienceCriteria | null,
  ): Promise<any[]> {
    const whereClause: any = {
      status: "ACTIVE",
    };

    let parsedCriteria: IAudienceCriteria | null = criteria || null;
    if (typeof parsedCriteria === "string") {
      try {
        parsedCriteria = JSON.parse(parsedCriteria);
      } catch {
        parsedCriteria = null;
      }
    }

    if (!parsedCriteria || Object.keys(parsedCriteria).length === 0) {
      return this.prisma.profile.findMany({
        where: whereClause,
      });
    }

    if (
      Array.isArray(parsedCriteria.categories) &&
      parsedCriteria.categories.length > 0
    ) {
      whereClause.category = { in: parsedCriteria.categories };
    }

    if (
      Array.isArray(parsedCriteria.divisionIds) &&
      parsedCriteria.divisionIds.length > 0
    ) {
      whereClause.divisionId = { in: parsedCriteria.divisionIds };
    }

    if (
      Array.isArray(parsedCriteria.districtIds) &&
      parsedCriteria.districtIds.length > 0
    ) {
      whereClause.districtId = { in: parsedCriteria.districtIds };
    }

    if (
      Array.isArray(parsedCriteria.upazilaIds) &&
      parsedCriteria.upazilaIds.length > 0
    ) {
      whereClause.upazilaId = { in: parsedCriteria.upazilaIds };
    }

    if (
      Array.isArray(parsedCriteria.unionIds) &&
      parsedCriteria.unionIds.length > 0
    ) {
      whereClause.unionId = { in: parsedCriteria.unionIds };
    }

    const eventList = [
      ...(Array.isArray(parsedCriteria.eventIds)
        ? parsedCriteria.eventIds
        : []),
      ...(Array.isArray(parsedCriteria.batchIds)
        ? parsedCriteria.batchIds
        : []),
    ];

    if (eventList.length > 0) {
      whereClause.OR = [
        {
          submissions: {
            some: {
              formVersion: {
                formDefinition: {
                  eventId: { in: eventList },
                },
              },
            },
          },
        },
        {
          checkIns: {
            some: {
              eventId: { in: eventList },
            },
          },
        },
        {
          certificates: {
            some: {
              eventId: { in: eventList },
            },
          },
        },
      ];
    }

    return this.prisma.profile.findMany({
      where: whereClause,
    });
  }
}
