// Module: Profile Service
// Purpose: Manage profile lifecycle, single-profile-per-mobile guarantee, duplicate merge, and verified number changes
// Key Features: Strict uniqueness by mobile, repeat application merge, dual-OTP verified number change, relation reassignment

import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { OtpService } from "../otp/otp.service";
import { normalizeMobile } from "@as-sunnah/shared";
import { z } from "zod";

@Injectable()
export class ProfileService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private otpService: OtpService,
  ) {}

  /**
   * Resolves the complete division > district > upazila > union hierarchy based on any provided ID.
   * If unionId is given, automatically resolves its upazilaId, districtId, and divisionId.
   */
  async resolveGeoHierarchy(input: {
    divisionId?: string | null;
    districtId?: string | null;
    upazilaId?: string | null;
    unionId?: string | null;
  }) {
    let divisionId =
      typeof input.divisionId === "string" ? input.divisionId : null;
    let districtId =
      typeof input.districtId === "string" ? input.districtId : null;
    let upazilaId =
      typeof input.upazilaId === "string" ? input.upazilaId : null;
    let unionId = typeof input.unionId === "string" ? input.unionId : null;

    const findUnit = async (idOrName?: any, type?: string) => {
      if (!idOrName || typeof idOrName !== "string") return null;
      let unit = await this.prisma.geoUnit.findUnique({
        where: { id: idOrName },
        include: {
          parent: {
            include: {
              parent: {
                include: {
                  parent: true,
                },
              },
            },
          },
        },
      });
      if (
        !unit &&
        type &&
        typeof this.prisma.geoUnit.findFirst === "function"
      ) {
        unit = await this.prisma.geoUnit.findFirst({
          where: {
            type,
            OR: [
              { name: { equals: idOrName, mode: "insensitive" } },
              { nameBn: { equals: idOrName } },
            ],
          },
          include: {
            parent: {
              include: {
                parent: {
                  include: {
                    parent: true,
                  },
                },
              },
            },
          },
        });
      }
      return unit;
    };

    if (unionId) {
      const union = await findUnit(unionId, "union");
      if (union) {
        unionId = union.id;
        upazilaId = union.parentId || union.parent?.id || upazilaId;
        districtId = union.parent?.parentId || districtId;
        divisionId = union.parent?.parent?.parentId || divisionId;
      }
    } else if (upazilaId) {
      const upazila = await findUnit(upazilaId, "upazila");
      if (upazila) {
        upazilaId = upazila.id;
        districtId = upazila.parentId || districtId;
        divisionId = upazila.parent?.parentId || divisionId;
      }
    } else if (districtId) {
      const district = await findUnit(districtId, "district");
      if (district) {
        districtId = district.id;
        divisionId = district.parentId || divisionId;
      }
    } else if (divisionId) {
      const division = await findUnit(divisionId, "division");
      if (division) {
        divisionId = division.id;
      }
    }

    return {
      divisionId: divisionId || null,
      districtId: districtId || null,
      upazilaId: upazilaId || null,
      unionId: unionId || null,
    };
  }

  async findAll(params: {
    page: number;
    limit: number;
    search?: string;
    category?: string;
    status?: string;
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
    redFlag?: boolean;
    minStars?: number;
  }) {
    const {
      page,
      limit,
      search,
      category,
      status,
      divisionId,
      districtId,
      upazilaId,
      unionId,
      redFlag,
      minStars,
    } = params;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { mobile: { contains: search, mode: "insensitive" } },
      ];
    }
    if (category) where.category = category as any;
    if (status) where.status = status as any;
    if (divisionId) where.divisionId = divisionId;
    if (districtId) where.districtId = districtId;
    if (upazilaId) where.upazilaId = upazilaId;
    if (unionId) where.unionId = unionId;
    if (redFlag !== undefined) where.red_flag = redFlag;
    if (minStars !== undefined) where.stars = { gte: minStars };

    const [data, total] = await Promise.all([
      this.prisma.profile.findMany({
        where,
        skip,
        take: Number(limit),
        include: {
          division: true,
          district: true,
          upazila: true,
          union: true,
        },
      }),
      this.prisma.profile.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  /**
   * Strictly enforces one profile per mobile number.
   * If a profile with the mobile number already exists, merges incoming non-null data.
   */
  async findOrCreateOrMergeProfile(
    mobile: string,
    data: {
      name?: string;
      email?: string;
      divisionId?: string;
      districtId?: string;
      upazilaId?: string;
      unionId?: string;
      category?: any;
      metadata?: any;
    } = {},
  ) {
    const normalizedMobile = this.normalizeMobile(mobile);

    const resolvedGeo = await this.resolveGeoHierarchy({
      divisionId: data.divisionId,
      districtId: data.districtId,
      upazilaId: data.upazilaId,
      unionId: data.unionId,
    });

    const existing = await this.prisma.profile.findUnique({
      where: { mobile: normalizedMobile },
    });

    if (existing) {
      // Merge logic: keep existing fields unless provided in incoming data
      const mergedMetadata = {
        ...((existing.metadata as any) || {}),
        ...((data.metadata as any) || {}),
      };

      const updateData: any = {
        last_activity_at: new Date(),
        metadata: mergedMetadata,
      };

      if (data.name) updateData.name = data.name;
      if (data.email) {
        const emailTaken = await this.prisma.profile.findUnique({
          where: { email: data.email },
        });
        if (!emailTaken || emailTaken.id === existing.id) {
          updateData.email = data.email;
        }
      }
      if (resolvedGeo.divisionId)
        updateData.divisionId = resolvedGeo.divisionId;
      if (resolvedGeo.districtId)
        updateData.districtId = resolvedGeo.districtId;
      if (resolvedGeo.upazilaId) updateData.upazilaId = resolvedGeo.upazilaId;
      if (resolvedGeo.unionId) updateData.unionId = resolvedGeo.unionId;
      if (data.category && existing.category === "USER")
        updateData.category = data.category;

      return this.prisma.profile.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          division: true,
          district: true,
          upazila: true,
          union: true,
        },
      });
    }

    // Create new profile
    try {
      return await this.prisma.profile.create({
        data: {
          mobile: normalizedMobile,
          name: data.name,
          email: data.email,
          divisionId: resolvedGeo.divisionId,
          districtId: resolvedGeo.districtId,
          upazilaId: resolvedGeo.upazilaId,
          unionId: resolvedGeo.unionId,
          category: data.category || "USER",
          metadata: data.metadata || {},
          last_activity_at: new Date(),
        },
        include: {
          division: true,
          district: true,
          upazila: true,
          union: true,
        },
      });
    } catch (createErr: any) {
      if (createErr?.code === "P2002") {
        const concurrentProfile = await this.prisma.profile.findUnique({
          where: { mobile: normalizedMobile },
          include: {
            division: true,
            district: true,
            upazila: true,
            union: true,
          },
        });
        if (concurrentProfile) return concurrentProfile;
      }
      throw createErr;
    }
  }

  async importProfiles(data: any[], adminId: string, dryRun: boolean = false) {
    const results: {
      imported: number;
      updated: number;
      errors: any[];
      manualFixes: any[];
      total: number;
    } = {
      imported: 0,
      updated: 0,
      errors: [],
      manualFixes: [],
      total: data.length,
    };

    // Pre-fetch all GeoUnits for faster lookup
    const geoUnits = await this.prisma.geoUnit.findMany();

    for (const item of data) {
      try {
        const normalizedMobile = this.normalizeMobile(item.mobile);

        // Basic validation
        if (!normalizedMobile || normalizedMobile.length < 10) {
          results.errors.push({ item, error: "Invalid mobile" });
          continue;
        }

        // Duplicate detection
        const existing = await this.prisma.profile.findUnique({
          where: { mobile: normalizedMobile },
        });

        // Geo matching across all 4 tiers
        let resolvedDivisionId = item.divisionId;
        let resolvedDistrictId = item.districtId;
        let resolvedUpazilaId = item.upazilaId;
        let resolvedUnionId = item.unionId;

        if (item.unionName || item.union) {
          const uName = String(item.unionName || item.union);
          const geo = geoUnits.find(
            (g) =>
              g.type === "union" &&
              (g.name.toLowerCase() === uName.toLowerCase() ||
                (g.nameBn && g.nameBn === uName)),
          );
          if (geo) resolvedUnionId = geo.id;
        }
        if (item.upazilaName || item.upazila) {
          const upaName = String(item.upazilaName || item.upazila);
          const geo = geoUnits.find(
            (g) =>
              g.type === "upazila" &&
              (g.name.toLowerCase() === upaName.toLowerCase() ||
                (g.nameBn && g.nameBn === upaName)),
          );
          if (geo) resolvedUpazilaId = geo.id;
        }
        if (item.districtName || item.district) {
          const distName = String(item.districtName || item.district);
          const geo = geoUnits.find(
            (g) =>
              g.type === "district" &&
              (g.name.toLowerCase() === distName.toLowerCase() ||
                (g.nameBn && g.nameBn === distName)),
          );
          if (geo) {
            resolvedDistrictId = geo.id;
          } else if (!resolvedUnionId && !resolvedUpazilaId) {
            const fix = {
              itemName: item.name || "Unknown",
              itemMobile: normalizedMobile,
              reason: `Unmatched location: ${distName}`,
            };
            results.manualFixes.push(fix);
            if (!dryRun) {
              await this.prisma.manualFix.create({ data: fix });
            }
          }
        }
        if (item.divisionName || item.division) {
          const divName = String(item.divisionName || item.division);
          const geo = geoUnits.find(
            (g) =>
              g.type === "division" &&
              (g.name.toLowerCase() === divName.toLowerCase() ||
                (g.nameBn && g.nameBn === divName)),
          );
          if (geo) resolvedDivisionId = geo.id;
        }

        const resolvedGeo = await this.resolveGeoHierarchy({
          divisionId: resolvedDivisionId,
          districtId: resolvedDistrictId,
          upazilaId: resolvedUpazilaId,
          unionId: resolvedUnionId,
        });

        const profileData = {
          ...item,
          mobile: normalizedMobile,
          divisionId: resolvedGeo.divisionId,
          districtId: resolvedGeo.districtId,
          upazilaId: resolvedGeo.upazilaId,
          unionId: resolvedGeo.unionId,
          portal_enabled: true,
          portal_enabled_at: new Date(),
          portal_enabled_reason: "import",
        };
        delete profileData.is_verified_imam;
        delete profileData.districtName;
        delete profileData.divisionName;
        delete profileData.upazilaName;
        delete profileData.unionName;
        delete profileData.division;
        delete profileData.district;
        delete profileData.upazila;
        delete profileData.union;

        if (existing) {
          if (!dryRun) {
            await this.prisma.profile.update({
              where: { id: existing.id },
              data: profileData,
            });
          }
          results.updated++;
        } else {
          if (!dryRun) {
            await this.prisma.profile.create({
              data: profileData,
            });
          }
          results.imported++;
        }
      } catch (e: any) {
        results.errors.push({ item, error: e?.message || String(e) });
      }
    }

    if (!dryRun) {
      await this.audit.logAction(adminId, "IMPORT_PROFILES", {
        count: data.length,
      });
    }

    return results;
  }

  /**
   * Enables or disables Trainee Portal access for a profile with audit logging.
   * Never modifies is_verified_imam.
   */
  async setPortalAccess(
    profileId: string,
    enabled: boolean,
    reason: string | undefined,
    adminId: string,
  ) {
    const existing = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!existing) {
      throw new NotFoundException("Profile not found");
    }

    const effectiveReason = reason?.trim() || "admin";
    const updated = await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        portal_enabled: enabled,
        portal_enabled_at: enabled ? new Date() : existing.portal_enabled_at,
        portal_enabled_reason: enabled ? effectiveReason : "admin_revoked",
      },
    });

    await this.audit.logAction(
      adminId,
      enabled ? "PORTAL_ACCESS_ENABLED" : "PORTAL_ACCESS_DISABLED",
      {
        profileId,
        mobile: existing.mobile,
        previousPortalEnabled: existing.portal_enabled,
        portalEnabled: enabled,
        reason: effectiveReason,
      },
    );

    return updated;
  }

  /**
   * Merges duplicate profiles or moves data between numbers.
   * Transactionally reassigns certificates, form submissions, check-ins, device sessions,
   * magic links, resource accesses, and mobile change requests.
   * Soft-deletes source profile with mergedIntoId and mergedAt instead of hard deleting.
   * Detects and reports unique-constraint collisions.
   */
  async mergeProfiles(
    sourceMobile: string,
    targetMobile: string,
    adminId: string,
    dryRun: boolean = false,
  ) {
    let normalizedSource: string;
    let normalizedTarget: string;
    try {
      normalizedSource = this.normalizeMobile(sourceMobile);
      normalizedTarget = this.normalizeMobile(targetMobile);
    } catch (err: any) {
      throw new BadRequestException(
        err?.message || "Invalid mobile number format",
      );
    }

    if (normalizedSource === normalizedTarget) {
      throw new BadRequestException("Cannot merge a profile into itself");
    }

    const sourceProfile = await this.prisma.profile.findUnique({
      where: { mobile: normalizedSource },
    });
    if (!sourceProfile) throw new NotFoundException("Source profile not found");

    if (
      sourceProfile.deletedAt ||
      (sourceProfile as any).mergedIntoId ||
      sourceProfile.status === "INACTIVE"
    ) {
      throw new BadRequestException(
        "Source profile has already been deleted or merged",
      );
    }

    const targetProfile = await this.prisma.profile.findUnique({
      where: { mobile: normalizedTarget },
    });

    if (
      targetProfile &&
      (targetProfile.deletedAt ||
        (targetProfile as any).mergedIntoId ||
        targetProfile.status === "INACTIVE")
    ) {
      throw new BadRequestException(
        "Cannot merge into a profile that has been deleted or merged",
      );
    }

    if (targetProfile && sourceProfile.id === targetProfile.id) {
      throw new BadRequestException("Cannot merge a profile into itself");
    }

    if (!targetProfile) {
      const counts = {
        certificates: 0,
        submissions: 0,
        checkIns: 0,
        deviceSessions: 0,
        magicLinks: 0,
        resourceAccesses: 0,
        mobileChangeRequests: 0,
      };

      if (dryRun) {
        return {
          success: true,
          dryRun: true,
          message:
            "Dry run completed: target profile does not exist; source mobile would be updated",
          sourceId: sourceProfile.id,
          targetId: null,
          counts,
          conflicts: [],
        };
      }

      await this.prisma.$transaction(async (tx: any) => {
        await tx.profile.update({
          where: { id: sourceProfile.id },
          data: { mobile: normalizedTarget, last_activity_at: new Date() },
        });
      });

      await this.audit.logAction(adminId, "MERGE_PROFILES", {
        sourceId: sourceProfile.id,
        targetId: null,
        sourceMobile: normalizedSource,
        targetMobile: normalizedTarget,
        counts,
        conflicts: [],
      });

      return {
        success: true,
        dryRun: false,
        message: "Profiles merged successfully",
        sourceId: sourceProfile.id,
        targetId: null,
        counts,
        conflicts: [],
      };
    }

    // Target profile exists: inspect relations, plan migration, and detect unique-constraint collisions
    const inspectPlan = async (client: any) => {
      // 1. Certificates
      const sourceCertificates =
        (await client.certificate?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];
      const targetCertificates =
        (await client.certificate?.findMany?.({
          where: { profileId: targetProfile.id },
        })) || [];
      const targetCertByEvent = new Map<string, any>(
        targetCertificates.map((c: any) => [c.eventId, c]),
      );

      const certificatesToMove: any[] = [];
      const certificateConflicts: any[] = [];

      for (const sc of sourceCertificates) {
        if (targetCertByEvent.has(sc.eventId)) {
          const tc = targetCertByEvent.get(sc.eventId);
          certificateConflicts.push({
            type: "CERTIFICATE_EVENT_COLLISION",
            table: "Certificate",
            sourceRecordId: sc.id,
            targetRecordId: tc?.id,
            identifier: sc.eventId,
            resolution:
              "Target certificate preserved; source certificate retained on merged source profile",
            details: {
              sourceCertificateNumber: sc.certificateNumber,
              targetCertificateNumber: tc?.certificateNumber,
              eventTitle: sc.eventTitle,
            },
          });
        } else {
          certificatesToMove.push(sc);
        }
      }

      // 2. CheckIns
      const sourceCheckIns =
        (await client.checkIn?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];
      const targetCheckIns =
        (await client.checkIn?.findMany?.({
          where: { profileId: targetProfile.id },
        })) || [];
      const targetCheckInByEvent = new Map<string, any>(
        targetCheckIns.map((c: any) => [c.eventId, c]),
      );

      const checkInsToMove: any[] = [];
      const checkInConflicts: any[] = [];

      for (const sc of sourceCheckIns) {
        if (targetCheckInByEvent.has(sc.eventId)) {
          const tc = targetCheckInByEvent.get(sc.eventId);
          checkInConflicts.push({
            type: "CHECKIN_EVENT_COLLISION",
            table: "CheckIn",
            sourceRecordId: sc.id,
            targetRecordId: tc?.id,
            identifier: sc.eventId,
            resolution:
              "Target check-in preserved; duplicate source check-in retained on merged source profile",
            details: {
              sourceCheckInTime: sc.checkInTime,
              targetCheckInTime: tc?.checkInTime,
            },
          });
        } else {
          checkInsToMove.push(sc);
        }
      }

      // 3. FormSubmissions
      const sourceSubmissions =
        (await client.formSubmission?.findMany?.({
          where: { profileId: sourceProfile.id },
          include: {
            formVersion: {
              include: {
                formDefinition: true,
              },
            },
          },
        })) || [];
      const targetSubmissions =
        (await client.formSubmission?.findMany?.({
          where: { profileId: targetProfile.id },
          include: {
            formVersion: {
              include: {
                formDefinition: true,
              },
            },
          },
        })) || [];

      const targetSubByEvent = new Map<string, any>(
        targetSubmissions.map((s: any) => [
          s.formVersion?.formDefinition?.eventId || s.formVersionId || s.id,
          s,
        ]),
      );

      const submissionsToMove: any[] = [];
      const submissionConflicts: any[] = [];

      for (const ss of sourceSubmissions) {
        const eventKey =
          ss.formVersion?.formDefinition?.eventId || ss.formVersionId || ss.id;
        if (targetSubByEvent.has(eventKey)) {
          const ts = targetSubByEvent.get(eventKey);
          submissionConflicts.push({
            type: "FORM_SUBMISSION_EVENT_COLLISION",
            table: "FormSubmission",
            sourceRecordId: ss.id,
            targetRecordId: ts?.id,
            identifier: eventKey,
            resolution:
              "Target submission preserved; duplicate source submission retained on merged source profile",
            details: {
              sourceCreatedAt: ss.createdAt,
              targetCreatedAt: ts?.createdAt,
            },
          });
        } else {
          submissionsToMove.push(ss);
        }
      }

      // 4. DeviceSessions
      const sourceSessions =
        (await client.deviceSession?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];

      // 5. MobileChangeRequests
      const sourceChangeRequests =
        (await client.mobileChangeRequest?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];

      // 6. MagicLinks
      const sourceMagicLinks =
        (await client.magicLink?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];

      // 7. ResourceAccesses
      const sourceResourceAccesses =
        (await client.resourceAccess?.findMany?.({
          where: { profileId: sourceProfile.id },
        })) || [];

      const counts = {
        certificates: certificatesToMove.length,
        submissions: submissionsToMove.length,
        checkIns: checkInsToMove.length,
        deviceSessions: sourceSessions.length,
        magicLinks: sourceMagicLinks.length,
        resourceAccesses: sourceResourceAccesses.length,
        mobileChangeRequests: sourceChangeRequests.length,
      };

      const conflicts = [
        ...certificateConflicts,
        ...checkInConflicts,
        ...submissionConflicts,
      ];

      return {
        certificatesToMove,
        checkInsToMove,
        submissionsToMove,
        sourceSessions,
        sourceChangeRequests,
        sourceMagicLinks,
        sourceResourceAccesses,
        counts,
        conflicts,
      };
    };

    if (dryRun) {
      const plan = await inspectPlan(this.prisma);
      return {
        success: true,
        dryRun: true,
        message: "Dry run simulation completed successfully",
        sourceId: sourceProfile.id,
        targetId: targetProfile.id,
        counts: plan.counts,
        conflicts: plan.conflicts,
      };
    }

    let planResult: any;
    await this.prisma.$transaction(async (tx: any) => {
      // Re-verify source and target profiles within transaction boundary for race condition protection
      const freshSource = await tx.profile.findUnique({
        where: { id: sourceProfile.id },
      });
      if (
        freshSource === null ||
        (freshSource &&
          (freshSource.deletedAt ||
            (freshSource as any).mergedIntoId ||
            freshSource.status === "INACTIVE"))
      ) {
        throw new BadRequestException(
          "Source profile has already been deleted or merged",
        );
      }
      const freshTarget = await tx.profile.findUnique({
        where: { id: targetProfile.id },
      });
      if (
        freshTarget === null ||
        (freshTarget &&
          (freshTarget.deletedAt ||
            (freshTarget as any).mergedIntoId ||
            freshTarget.status === "INACTIVE"))
      ) {
        throw new BadRequestException(
          "Target profile has already been deleted or merged",
        );
      }

      planResult = await inspectPlan(tx);

      // 1. Reassign Certificates
      for (const sc of planResult.certificatesToMove) {
        await tx.certificate.update({
          where: { id: sc.id },
          data: { profileId: targetProfile.id },
        });
      }

      // 2. Reassign CheckIns
      for (const sc of planResult.checkInsToMove) {
        await tx.checkIn.update({
          where: { id: sc.id },
          data: { profileId: targetProfile.id },
        });
      }

      // 3. Reassign FormSubmissions
      if (
        planResult.conflicts.filter((c: any) => c.table === "FormSubmission")
          .length === 0
      ) {
        await tx.formSubmission.updateMany({
          where: { profileId: sourceProfile.id },
          data: { profileId: targetProfile.id },
        });
      } else {
        for (const ss of planResult.submissionsToMove) {
          await tx.formSubmission.update({
            where: { id: ss.id },
            data: { profileId: targetProfile.id },
          });
        }
      }

      // 4. Reassign DeviceSessions
      await tx.deviceSession.updateMany({
        where: { profileId: sourceProfile.id },
        data: { profileId: targetProfile.id },
      });

      // 5. Reassign MobileChangeRequests
      if (tx.mobileChangeRequest?.updateMany) {
        await tx.mobileChangeRequest.updateMany({
          where: { profileId: sourceProfile.id },
          data: { profileId: targetProfile.id },
        });
      }

      // 6. Reassign MagicLinks
      if (tx.magicLink?.updateMany) {
        await tx.magicLink.updateMany({
          where: { profileId: sourceProfile.id },
          data: { profileId: targetProfile.id },
        });
      }

      // 7. Reassign ResourceAccesses
      if (tx.resourceAccess?.updateMany) {
        await tx.resourceAccess.updateMany({
          where: { profileId: sourceProfile.id },
          data: { profileId: targetProfile.id },
        });
      }

      // 8. Merge points, stars, red_flag, and metadata, and backfill null target profile fields
      await tx.profile.update({
        where: { id: targetProfile.id },
        data: {
          name: targetProfile.name || sourceProfile.name,
          divisionId: targetProfile.divisionId || sourceProfile.divisionId,
          districtId: targetProfile.districtId || sourceProfile.districtId,
          upazilaId: targetProfile.upazilaId || sourceProfile.upazilaId,
          unionId: targetProfile.unionId || sourceProfile.unionId,
          red_flag: Boolean(targetProfile.red_flag || sourceProfile.red_flag),
          total_points:
            (targetProfile.total_points || 0) +
            (sourceProfile.total_points || 0),
          stars: Math.max(targetProfile.stars || 0, sourceProfile.stars || 0),
          metadata: {
            ...((sourceProfile.metadata as any) || {}),
            ...((targetProfile.metadata as any) || {}),
          },
          last_activity_at: new Date(),
        },
      });

      // 9. Soft-delete source profile with mergedIntoId and mergedAt (DO NOT hard-delete)
      const mergeTimestamp = new Date();
      await tx.profile.update({
        where: { id: sourceProfile.id },
        data: {
          status: "INACTIVE",
          mergedIntoId: targetProfile.id,
          mergedAt: mergeTimestamp,
          deletedAt: mergeTimestamp,
          last_activity_at: mergeTimestamp,
        },
      });

      // 10. Flatten previous merges pointing to sourceProfile to point directly to targetProfile
      if (tx.profile.updateMany) {
        await tx.profile.updateMany({
          where: { mergedIntoId: sourceProfile.id },
          data: { mergedIntoId: targetProfile.id },
        });
      }
    });

    await this.audit.logAction(adminId, "MERGE_PROFILES", {
      sourceId: sourceProfile.id,
      targetId: targetProfile.id,
      sourceMobile: normalizedSource,
      targetMobile: normalizedTarget,
      counts: planResult.counts,
      conflicts: planResult.conflicts,
    });

    return {
      success: true,
      dryRun: false,
      message: "Profiles merged successfully",
      sourceId: sourceProfile.id,
      targetId: targetProfile.id,
      counts: planResult.counts,
      conflicts: planResult.conflicts,
    };
  }

  /**
   * Initiates a verified number change workflow requiring OTP validation on both old and new numbers.
   */
  async requestMobileChange(
    profileId: string,
    newMobile: string,
    ipAddress: string,
    userAgent?: string,
    stepUpToken?: string,
  ) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Profile not found");

    const normalizedNewMobile = this.normalizeMobile(newMobile);
    if (normalizedNewMobile === profile.mobile) {
      throw new BadRequestException(
        "New mobile number cannot be the same as current number",
      );
    }

    // Check if new mobile is already taken by another profile
    const existing = await this.prisma.profile.findUnique({
      where: { mobile: normalizedNewMobile },
    });
    if (existing) {
      throw new ConflictException(
        "New mobile number is already registered to another profile",
      );
    }

    // Create a pending MobileChangeRequest valid for 15 minutes
    const expiresAt = new Date(Date.now() + 15 * 60000);
    const request = await this.prisma.mobileChangeRequest.create({
      data: {
        profileId,
        oldMobile: profile.mobile,
        newMobile: normalizedNewMobile,
        expiresAt,
        status: "PENDING",
        stepUpToken: stepUpToken || null,
      },
    });

    // Send OTP to old number
    await this.otpService.sendOtp(
      profile.mobile,
      ipAddress,
      "NUMBER_CHANGE_OLD",
      userAgent,
    );

    // Send OTP to new number
    await this.otpService.sendOtp(
      normalizedNewMobile,
      ipAddress,
      "NUMBER_CHANGE_NEW",
      userAgent,
    );

    return {
      requestId: request.id,
      oldMobile: profile.mobile,
      newMobile: normalizedNewMobile,
      expiresAt: request.expiresAt,
      message: "OTPs dispatched to both old and new mobile numbers",
    };
  }

  /**
   * Verifies old mobile OTP for a mobile change request.
   */
  async verifyOldMobileChange(
    requestId: string,
    code: string,
    ipAddress: string,
    userAgent?: string,
    expectedProfileId?: string,
  ) {
    const request = await this.prisma.mobileChangeRequest.findUnique({
      where: { id: requestId },
    });
    if (
      !request ||
      request.status !== "PENDING" ||
      request.expiresAt <= new Date()
    ) {
      throw new BadRequestException("Invalid or expired mobile change request");
    }
    if (expectedProfileId && request.profileId !== expectedProfileId) {
      throw new ForbiddenException(
        "Unauthorized access to mobile change request",
      );
    }

    // Verify OTP on old mobile
    await this.otpService.verifyOtp(
      request.oldMobile,
      code,
      ipAddress,
      userAgent,
      "NUMBER_CHANGE_OLD",
    );

    const updated = await this.prisma.mobileChangeRequest.update({
      where: { id: requestId },
      data: { oldVerified: true },
    });

    if (updated.newVerified) {
      return this.finalizeMobileChange(updated);
    }

    return {
      requestId: updated.id,
      oldVerified: true,
      newVerified: updated.newVerified,
      status: updated.status,
      message: "Old mobile number verified. Please verify new mobile number.",
    };
  }

  /**
   * Verifies new mobile OTP for a mobile change request.
   */
  async verifyNewMobileChange(
    requestId: string,
    code: string,
    ipAddress: string,
    userAgent?: string,
    expectedProfileId?: string,
  ) {
    const request = await this.prisma.mobileChangeRequest.findUnique({
      where: { id: requestId },
    });
    if (
      !request ||
      request.status !== "PENDING" ||
      request.expiresAt <= new Date()
    ) {
      throw new BadRequestException("Invalid or expired mobile change request");
    }
    if (expectedProfileId && request.profileId !== expectedProfileId) {
      throw new ForbiddenException(
        "Unauthorized access to mobile change request",
      );
    }

    // Verify OTP on new mobile
    await this.otpService.verifyOtp(
      request.newMobile,
      code,
      ipAddress,
      userAgent,
      "NUMBER_CHANGE_NEW",
    );

    const updated = await this.prisma.mobileChangeRequest.update({
      where: { id: requestId },
      data: { newVerified: true },
    });

    if (updated.oldVerified) {
      return this.finalizeMobileChange(updated);
    }

    return {
      requestId: updated.id,
      oldVerified: updated.oldVerified,
      newVerified: true,
      status: updated.status,
      message: "New mobile number verified. Please verify old mobile number.",
    };
  }

  /**
   * Verifies both old and new OTPs in one operation and finalizes the mobile change.
   */
  async verifyAndFinalizeMobileChange(
    requestId: string,
    oldCode: string,
    newCode: string,
    ipAddress: string,
    userAgent?: string,
    expectedProfileId?: string,
  ) {
    const request = await this.prisma.mobileChangeRequest.findUnique({
      where: { id: requestId },
    });
    if (
      !request ||
      request.status !== "PENDING" ||
      request.expiresAt <= new Date()
    ) {
      throw new BadRequestException("Invalid or expired mobile change request");
    }
    if (expectedProfileId && request.profileId !== expectedProfileId) {
      throw new ForbiddenException(
        "Unauthorized access to mobile change request",
      );
    }

    // Verify both OTPs
    await this.otpService.verifyOtp(
      request.oldMobile,
      oldCode,
      ipAddress,
      userAgent,
      "NUMBER_CHANGE_OLD",
    );
    await this.otpService.verifyOtp(
      request.newMobile,
      newCode,
      ipAddress,
      userAgent,
      "NUMBER_CHANGE_NEW",
    );

    const updated = await this.prisma.mobileChangeRequest.update({
      where: { id: requestId },
      data: { oldVerified: true, newVerified: true },
    });

    return this.finalizeMobileChange(updated);
  }

  private async finalizeMobileChange(request: any) {
    const taken = await this.prisma.profile.findUnique({
      where: { mobile: request.newMobile },
    });
    if (taken && taken.id !== request.profileId) {
      throw new ConflictException(
        "New mobile number is already registered to another profile",
      );
    }

    // 1. Update Profile mobile
    await this.prisma.profile.update({
      where: { id: request.profileId },
      data: {
        mobile: request.newMobile,
        last_activity_at: new Date(),
      },
    });

    // 2. Mark request as COMPLETED
    await this.prisma.mobileChangeRequest.update({
      where: { id: request.id },
      data: { status: "COMPLETED" },
    });

    // 3. Cancel any other pending requests for this profile
    await this.prisma.mobileChangeRequest.updateMany({
      where: {
        profileId: request.profileId,
        id: { not: request.id },
        status: "PENDING",
      },
      data: { status: "CANCELLED" },
    });

    // 4. Audit log
    await this.audit.logAction("system", "MOBILE_NUMBER_CHANGED", {
      profileId: request.profileId,
      oldMobile: request.oldMobile,
      newMobile: request.newMobile,
    });

    return {
      success: true,
      status: "COMPLETED",
      mobile: request.newMobile,
      message: "Mobile number successfully verified and changed",
    };
  }

  async exportProfiles(filters: any, adminId: string) {
    const filterSchema = z.object({
      category: z.string().optional(),
      status: z.string().optional(),
    });

    const validatedFilters = filterSchema.parse(filters);

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
      include: { role: { include: { permissions: true } } },
    });

    const userPermissions = admin?.role.permissions.map((p) => p.name) || [];

    const profiles = await this.prisma.profile.findMany({
      where: validatedFilters as any,
    });

    const canExportSensitive =
      userPermissions.includes("EXPORT_SENSITIVE") ||
      userPermissions.includes("rating.view") ||
      userPermissions.includes("super_admin");

    const data = profiles.map((p) => {
      if (canExportSensitive) return p;
      const { stars, metadata, ...sanitized } = p;
      return sanitized;
    });

    await this.audit.logAction(adminId, "EXPORT_PROFILES", {
      filters: validatedFilters,
      count: data.length,
    });
    return data;
  }

  normalizeMobile(mobile: string): string {
    return normalizeMobile(mobile);
  }
}
