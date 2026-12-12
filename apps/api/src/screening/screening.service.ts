// Module: Screening Service
// Purpose: Business logic for evaluating submissions against criteria, past-participation rules,
//          district quotas, waitlist promotions, diff generation, and audit-logged overrides.
// Key Features: Bulk screening execution, ranking calculation, QR token generation, sandbox SMS notification logging,
//               district quota waitlist placement, safe re-screening diff, admin override audit logging.

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CriteriaService } from "./criteria.service";
import { QrCodeService } from "../events/qr.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";

export interface ReScreenOptions {
  preserveOverrides?: boolean;
  dryRun?: boolean;
}

export interface OverrideDto {
  outcome: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST" | string;
  reason: string;
  adminId?: string;
}

@Injectable()
export class ScreeningService {
  private auditServiceInstance: AuditService;

  constructor(
    private prisma: PrismaService,
    private criteriaService: CriteriaService,
    private qrCodeService: QrCodeService,
    @Optional() private auditService?: AuditService,
    @Optional() private notificationService?: NotificationService,
  ) {
    this.auditServiceInstance = auditService || new AuditService(prisma);
  }

  /**
   * Evaluates all submissions for an event against defined screening criteria,
   * past-participation rules, and district quotas.
   * Returns summary counts and detailed transition diff if re-screening.
   */
  async processScreening(eventId: string, options?: ReScreenOptions) {
    const criteria = await this.prisma.screeningCriteria.findUnique({
      where: { eventId },
      include: { event: true },
    });
    if (!criteria) {
      throw new NotFoundException("Screening criteria not found for event");
    }

    const applications = await this.prisma.formSubmission.findMany({
      where: { formVersion: { formDefinition: { eventId } } },
      include: {
        profile: {
          include: {
            district: true,
            checkIns: { include: { event: true } },
            certificates: true,
            attendances: {
              include: { classSession: { include: { event: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const existingResults = await this.prisma.screeningResult.findMany({
      where: {
        formSubmission: { formVersion: { formDefinition: { eventId } } },
      },
    });
    const existingMap = new Map(
      existingResults.map((r) => [r.formSubmissionId, r]),
    );

    // 1. Initial rule evaluation
    const evaluatedResults = applications.map((app) => {
      const evaluationData = {
        ...(typeof app.data === "object" && app.data !== null ? app.data : {}),
        profile: app.profile,
        checkIns: app.profile?.checkIns,
        certificates: app.profile?.certificates,
        attendances: app.profile?.attendances,
        district:
          app.profile?.district?.name ||
          (typeof app.data === "object" &&
          app.data !== null &&
          !Array.isArray(app.data)
            ? (app.data as Record<string, any>).district
            : undefined),
      };

      const evaluation = this.criteriaService.evaluate(
        evaluationData,
        criteria,
        { event: criteria.event },
      );

      return {
        formSubmissionId: app.id,
        applicantName: app.profile?.name || "",
        mobile: app.profile?.mobile || "",
        outcome: evaluation.eligible ? "ELIGIBLE" : "NOT_ELIGIBLE",
        reasonCode: evaluation.reasonCode || null,
        reasonEn: evaluation.reasonEn || null,
        reasonBn: evaluation.reasonBn || null,
        points: evaluation.points || 0,
        rank: null as number | null,
        district: evaluationData.district,
        data: app.data,
        profile: app.profile,
        isOverridden: false,
        overriddenBy: null as string | null,
        overrideReason: null as string | null,
        overriddenAt: null as Date | null,
        originalOutcome: null as string | null,
      };
    });

    // 2. Preserve Admin Overrides if requested (defaults to true)
    const preserveOverrides = options?.preserveOverrides !== false;
    if (preserveOverrides && existingMap.size > 0) {
      for (const r of evaluatedResults) {
        const existing = existingMap.get(r.formSubmissionId);
        if (existing?.isOverridden) {
          r.originalOutcome = r.outcome;
          r.outcome = existing.outcome;
          r.reasonCode = existing.reasonCode || "ADMIN_OVERRIDE";
          r.reasonEn = existing.reasonEn;
          r.reasonBn = existing.reasonBn;
          r.isOverridden = true;
          r.overriddenBy = existing.overriddenBy;
          r.overrideReason = existing.overrideReason;
          r.overriddenAt = existing.overriddenAt;
        }
      }
    }

    // 3. District Quotas & Waitlist evaluation
    const rules = (criteria.rules as any) || {};
    const quotaConfig =
      rules.districtQuotas ||
      rules.districtQuota ||
      rules.quotas?.district ||
      rules.maxPerDistrict ||
      (criteria as any).districtQuotas;

    if (quotaConfig) {
      this.criteriaService.applyDistrictQuotas(evaluatedResults, quotaConfig);
    } else {
      // Normal ranking among eligible candidates
      const eligibleResults = evaluatedResults
        .filter((r) => r.outcome === "ELIGIBLE")
        .sort((a, b) => b.points - a.points);

      eligibleResults.forEach((r, index) => {
        r.rank = index + 1;
      });

      // Non-eligible candidates have rank null
      evaluatedResults.forEach((r) => {
        if (r.outcome !== "ELIGIBLE" && r.outcome !== "WAITLIST") {
          r.rank = null;
        }
      });
    }

    // 4. Compute Diff (who moved from where to where)
    const moved: Array<{
      formSubmissionId: string;
      applicantName?: string;
      mobile?: string;
      from: string;
      to: string;
      fromRank?: number | null;
      toRank?: number | null;
      fromPoints?: number | null;
      toPoints?: number | null;
      reasonCode?: string | null;
    }> = [];

    let eligibleToWaitlist = 0;
    let waitlistToEligible = 0;
    let eligibleToNotEligible = 0;
    let notEligibleToEligible = 0;
    let waitlistToNotEligible = 0;
    let notEligibleToWaitlist = 0;

    for (const r of evaluatedResults) {
      const prev = existingMap.get(r.formSubmissionId);
      if (prev && prev.outcome !== r.outcome) {
        moved.push({
          formSubmissionId: r.formSubmissionId,
          applicantName: r.applicantName,
          mobile: r.mobile,
          from: prev.outcome,
          to: r.outcome,
          fromRank: prev.rank,
          toRank: r.rank,
          fromPoints: prev.points,
          toPoints: r.points,
          reasonCode: r.reasonCode,
        });

        if (prev.outcome === "ELIGIBLE" && r.outcome === "WAITLIST")
          eligibleToWaitlist++;
        else if (prev.outcome === "WAITLIST" && r.outcome === "ELIGIBLE")
          waitlistToEligible++;
        else if (prev.outcome === "ELIGIBLE" && r.outcome === "NOT_ELIGIBLE")
          eligibleToNotEligible++;
        else if (prev.outcome === "NOT_ELIGIBLE" && r.outcome === "ELIGIBLE")
          notEligibleToEligible++;
        else if (prev.outcome === "WAITLIST" && r.outcome === "NOT_ELIGIBLE")
          waitlistToNotEligible++;
        else if (prev.outcome === "NOT_ELIGIBLE" && r.outcome === "WAITLIST")
          notEligibleToWaitlist++;
      }
    }

    // 5. Persist Results (unless dryRun: true)
    if (!options?.dryRun) {
      if (existingResults.length === 0) {
        // Fast path for initial bulk screening
        await this.prisma.screeningResult.createMany({
          data: evaluatedResults.map((r) => ({
            formSubmissionId: r.formSubmissionId,
            outcome: r.outcome,
            reasonCode: r.reasonCode,
            reasonEn: r.reasonEn,
            reasonBn: r.reasonBn,
            points: r.points,
            rank: r.rank,
            isOverridden: r.isOverridden,
            overriddenBy: r.overriddenBy,
            overrideReason: r.overrideReason,
            overriddenAt: r.overriddenAt,
            originalOutcome: r.originalOutcome,
          })),
        });
      } else {
        // Chunked upsert to handle updates safely under connection pool bounds
        const CHUNK_SIZE = 500;
        for (let i = 0; i < evaluatedResults.length; i += CHUNK_SIZE) {
          const chunk = evaluatedResults.slice(i, i + CHUNK_SIZE);
          await this.prisma.$transaction(
            chunk.map((r) =>
              this.prisma.screeningResult.upsert({
                where: { formSubmissionId: r.formSubmissionId },
                update: {
                  outcome: r.outcome,
                  reasonCode: r.reasonCode,
                  reasonEn: r.reasonEn,
                  reasonBn: r.reasonBn,
                  points: r.points,
                  rank: r.rank,
                  isOverridden: r.isOverridden,
                  overriddenBy: r.overriddenBy,
                  overrideReason: r.overrideReason,
                  overriddenAt: r.overriddenAt,
                  originalOutcome: r.originalOutcome,
                },
                create: {
                  formSubmissionId: r.formSubmissionId,
                  outcome: r.outcome,
                  reasonCode: r.reasonCode,
                  reasonEn: r.reasonEn,
                  reasonBn: r.reasonBn,
                  points: r.points,
                  rank: r.rank,
                  isOverridden: r.isOverridden,
                  overriddenBy: r.overriddenBy,
                  overrideReason: r.overrideReason,
                  overriddenAt: r.overriddenAt,
                  originalOutcome: r.originalOutcome,
                },
              }),
            ),
          );
        }
      }
    }

    const eligibleCount = evaluatedResults.filter(
      (r) => r.outcome === "ELIGIBLE",
    ).length;
    const waitlistCount = evaluatedResults.filter(
      (r) => r.outcome === "WAITLIST",
    ).length;
    const notEligibleCount = evaluatedResults.filter(
      (r) => r.outcome === "NOT_ELIGIBLE",
    ).length;

    return {
      total: evaluatedResults.length,
      eligible: eligibleCount,
      waitlist: waitlistCount,
      notEligible: notEligibleCount,
      diff: {
        totalMoved: moved.length,
        unchanged: evaluatedResults.length - moved.length,
        moved,
        summary: {
          eligibleToWaitlist,
          waitlistToEligible,
          eligibleToNotEligible,
          notEligibleToEligible,
          waitlistToNotEligible,
          notEligibleToWaitlist,
        },
      },
    };
  }

  /**
   * Safely re-runs screening after rule changes and returns the diff.
   */
  async reScreen(eventId: string, options?: ReScreenOptions) {
    return this.processScreening(eventId, options);
  }

  /**
   * Promotes the next waitlisted applicant in rank order to ELIGIBLE,
   * generates their digital QR pass, and dispatches a selection confirmation SMS (idempotently).
   */
  async promoteWaitlist(eventId: string, submissionId?: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("Event not found");

    if (submissionId) {
      // Check if submission is already promoted to ELIGIBLE
      const alreadyPromoted = await this.prisma.screeningResult.findFirst({
        where: {
          formSubmissionId: submissionId,
          outcome: "ELIGIBLE",
          formSubmission: { formVersion: { formDefinition: { eventId } } },
        },
        include: {
          formSubmission: { include: { profile: true } },
        },
      });

      if (alreadyPromoted) {
        const existingInvitation = await this.prisma.eventInvitation.findUnique(
          {
            where: { submissionId },
          },
        );
        return {
          promoted: true,
          candidate: {
            formSubmissionId: alreadyPromoted.formSubmissionId,
            profileId: alreadyPromoted.formSubmission.profileId,
            mobile: alreadyPromoted.formSubmission.profile?.mobile,
            name: alreadyPromoted.formSubmission.profile?.name,
            rank: alreadyPromoted.rank,
          },
          invitation: existingInvitation,
          messageSent: false,
          idempotent: true,
        };
      }
    }

    const whereClause: any = {
      outcome: "WAITLIST",
      formSubmission: { formVersion: { formDefinition: { eventId } } },
    };
    if (submissionId) {
      whereClause.formSubmissionId = submissionId;
    }

    const candidate = await this.prisma.screeningResult.findFirst({
      where: whereClause,
      include: {
        formSubmission: {
          include: { profile: true },
        },
      },
      orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
    });

    if (!candidate) {
      return {
        promoted: false,
        message: "No waitlisted applicants found",
      };
    }

    // Determine the next rank among currently eligible candidates
    const maxRankResult = await this.prisma.screeningResult.findFirst({
      where: {
        outcome: "ELIGIBLE",
        formSubmission: { formVersion: { formDefinition: { eventId } } },
      },
      orderBy: { rank: "desc" },
    });
    const newRank = (maxRankResult?.rank || 0) + 1;

    // Promote candidate to ELIGIBLE
    const updated = await this.prisma.screeningResult.update({
      where: { formSubmissionId: candidate.formSubmissionId },
      data: {
        outcome: "ELIGIBLE",
        rank: newRank,
        originalOutcome: candidate.originalOutcome || "WAITLIST",
        reasonCode: "PROMOTED_FROM_WAITLIST",
        reasonEn: "Promoted from waitlist to eligible",
        reasonBn: "অপেক্ষমাণ তালিকা থেকে উত্তীর্ণ করা হয়েছে",
      },
    });

    // Idempotent invitation creation
    let invitation = await this.prisma.eventInvitation.findUnique({
      where: { submissionId: candidate.formSubmissionId },
    });

    if (!invitation) {
      invitation = await this.prisma.eventInvitation.create({
        data: {
          submissionId: candidate.formSubmissionId,
          eventId,
          qrToken: this.qrCodeService.generateQrToken(
            candidate.formSubmissionId,
          ),
          qrExpiry: event.scheduleEnd,
          status: "INVITED",
        },
      });
    }

    // Idempotent notification dispatch: guarantees exactly one selection message
    const idempotencyKey = `sel-sms-${eventId}-${candidate.formSubmissionId}`;
    const existingNotification = await this.prisma.notificationLog.findUnique({
      where: { idempotencyKey },
    });

    let messageSent = false;
    if (!existingNotification) {
      await this.prisma.notificationLog.create({
        data: {
          templateId: "SELECTION_CONFIRMATION",
          receiverId: candidate.formSubmission.profile.mobile,
          channel: "SMS",
          status: "SENT",
          providerId: `sandbox-sms-${candidate.formSubmissionId.slice(0, 8)}`,
          idempotencyKey,
        },
      });
      messageSent = true;
    }

    return {
      promoted: true,
      candidate: {
        formSubmissionId: candidate.formSubmissionId,
        profileId: candidate.formSubmission.profileId,
        mobile: candidate.formSubmission.profile.mobile,
        name: candidate.formSubmission.profile.name,
        rank: newRank,
      },
      invitation,
      messageSent,
      idempotent: !messageSent,
    };
  }

  /**
   * Overrides the outcome of any applicant with a mandatory reason.
   * Records the override to the central AuditLog and preserves who changed what.
   */
  async overrideOutcome(
    eventId: string,
    submissionId: string,
    dto: OverrideDto,
    adminUser?: { id: string; email?: string },
  ) {
    if (
      !dto.reason ||
      typeof dto.reason !== "string" ||
      dto.reason.trim().length === 0
    ) {
      throw new BadRequestException("Mandatory override reason is required");
    }

    const validOutcomes = ["ELIGIBLE", "NOT_ELIGIBLE", "WAITLIST"];
    const targetOutcome = dto.outcome?.toUpperCase();
    if (!validOutcomes.includes(targetOutcome)) {
      throw new BadRequestException(
        `Invalid outcome '${dto.outcome}'. Must be ELIGIBLE, NOT_ELIGIBLE, or WAITLIST`,
      );
    }

    let existing = await this.prisma.screeningResult.findUnique({
      where: { formSubmissionId: submissionId },
      include: {
        formSubmission: {
          include: {
            profile: true,
            formVersion: { include: { formDefinition: true } },
          },
        },
      },
    });

    const isExistingInDb = Boolean(existing);
    let targetCandidate: {
      formSubmissionId: string;
      outcome: string;
      originalOutcome?: string | null;
      rank?: number | null;
      points?: number | null;
      formSubmission?: any;
    };

    if (existing) {
      targetCandidate = existing;
    } else {
      const submission = await this.prisma.formSubmission.findUnique({
        where: { id: submissionId },
        include: {
          profile: true,
          formVersion: { include: { formDefinition: true } },
        },
      });
      if (!submission) {
        throw new NotFoundException("Screening result or submission not found");
      }
      targetCandidate = {
        formSubmissionId: submissionId,
        outcome: "PENDING",
        originalOutcome: "PENDING",
        rank: null,
        points: 0,
        formSubmission: submission,
      };
    }

    const resolvedEventId =
      eventId ||
      targetCandidate.formSubmission?.formVersion?.formDefinition?.eventId;

    const effectiveEventId =
      resolvedEventId ||
      targetCandidate?.formSubmission?.formVersion?.formDefinition?.eventId ||
      "";

    const adminId = adminUser?.id || dto.adminId || "system";
    const adminEmail = adminUser?.email || "admin@assunnah.org";

    // 1. Write every override to the central audit log
    await this.auditServiceInstance.logAction(adminId, "SCREENING_OVERRIDE", {
      formSubmissionId: submissionId,
      eventId: effectiveEventId,
      previousOutcome: targetCandidate.outcome,
      newOutcome: targetOutcome,
      reason: dto.reason.trim(),
      adminId,
      adminEmail,
      applicantMobile: targetCandidate.formSubmission?.profile?.mobile,
      timestamp: new Date().toISOString(),
    });

    // Determine appropriate rank
    let targetRank = targetCandidate.rank;
    if (
      targetOutcome === "ELIGIBLE" &&
      (!targetRank || targetCandidate.outcome !== "ELIGIBLE")
    ) {
      const maxRankResult = await this.prisma.screeningResult.findFirst({
        where: {
          outcome: "ELIGIBLE",
          formSubmission: {
            formVersion: { formDefinition: { eventId: effectiveEventId } },
          },
        },
        orderBy: { rank: "desc" },
      });
      targetRank = (maxRankResult?.rank || 0) + 1;
    } else if (
      targetOutcome === "WAITLIST" &&
      (!targetRank || targetCandidate.outcome !== "WAITLIST")
    ) {
      const maxRankResult = await this.prisma.screeningResult.findFirst({
        where: {
          outcome: "WAITLIST",
          formSubmission: {
            formVersion: { formDefinition: { eventId: effectiveEventId } },
          },
        },
        orderBy: { rank: "desc" },
      });
      targetRank = (maxRankResult?.rank || 0) + 1;
    } else if (targetOutcome === "NOT_ELIGIBLE") {
      targetRank = null;
    }

    // 2. Persist ScreeningResult with override attribution
    const updated = isExistingInDb
      ? await this.prisma.screeningResult.update({
          where: { formSubmissionId: submissionId },
          data: {
            outcome: targetOutcome,
            rank: targetRank,
            isOverridden: true,
            overriddenBy: adminId,
            overrideReason: dto.reason.trim(),
            overriddenAt: new Date(),
            originalOutcome:
              targetCandidate.originalOutcome || targetCandidate.outcome,
            reasonCode: "ADMIN_OVERRIDE",
            reasonEn: `Admin override: ${dto.reason.trim()}`,
            reasonBn: `অ্যাডমিন পরিবর্তন: ${dto.reason.trim()}`,
          },
        })
      : await this.prisma.screeningResult.create({
          data: {
            formSubmissionId: submissionId,
            outcome: targetOutcome,
            rank: targetRank,
            points: targetCandidate.points || 0,
            isOverridden: true,
            overriddenBy: adminId,
            overrideReason: dto.reason.trim(),
            overriddenAt: new Date(),
            originalOutcome: targetCandidate.outcome || "PENDING",
            reasonCode: "ADMIN_OVERRIDE",
            reasonEn: `Admin override: ${dto.reason.trim()}`,
            reasonBn: `অ্যাডমিন পরিবর্তন: ${dto.reason.trim()}`,
          },
        });

    return {
      success: true,
      formSubmissionId: submissionId,
      previousOutcome: targetCandidate.outcome,
      newOutcome: targetOutcome,
      reason: dto.reason.trim(),
      changedBy: {
        adminId,
        email: adminEmail,
      },
      changedAt: updated.overriddenAt,
      result: updated,
    };
  }

  /**
   * Retrieves all overrides for an event, showing who changed what.
   */
  async getOverrides(eventId: string) {
    const overrides = await this.prisma.screeningResult.findMany({
      where: {
        isOverridden: true,
        formSubmission: { formVersion: { formDefinition: { eventId } } },
      },
      include: {
        formSubmission: {
          include: { profile: true },
        },
      },
      orderBy: { overriddenAt: "desc" },
    });

    if (overrides.length === 0) {
      return [];
    }

    const adminIds = Array.from(
      new Set(overrides.map((o) => o.overriddenBy).filter(Boolean) as string[]),
    );

    const adminUsers =
      adminIds.length > 0 && this.prisma.adminUser
        ? await this.prisma.adminUser.findMany({
            where: { id: { in: adminIds } },
            select: { id: true, email: true },
          })
        : [];
    const adminMap = new Map(adminUsers.map((a) => [a.id, a]));

    const auditLogs = await this.prisma.auditLog.findMany({
      where: { action: "SCREENING_OVERRIDE" },
      include: { admin: true },
      orderBy: { createdAt: "desc" },
    });

    return overrides.map((o) => {
      const adminRecord = o.overriddenBy
        ? adminMap.get(o.overriddenBy)
        : undefined;
      const match = auditLogs.find(
        (a: any) => a.details?.formSubmissionId === o.formSubmissionId,
      );
      return {
        submissionId: o.formSubmissionId,
        applicantName: o.formSubmission?.profile?.name,
        mobile: o.formSubmission?.profile?.mobile,
        originalOutcome: o.originalOutcome,
        currentOutcome: o.outcome,
        reason: o.overrideReason,
        changedBy: {
          adminId: o.overriddenBy,
          email:
            adminRecord?.email ||
            match?.admin?.email ||
            (match?.details as any)?.adminEmail ||
            "Admin",
        },
        changedAt: o.overriddenAt,
      };
    });
  }

  async finalizeSelection(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("Event not found");

    // Only select eligible candidates sorted by rank
    const results = await this.prisma.screeningResult.findMany({
      where: {
        formSubmission: { formVersion: { formDefinition: { eventId } } },
        outcome: "ELIGIBLE",
      },
      include: {
        formSubmission: {
          include: { profile: true },
        },
      },
      orderBy: { rank: "asc" },
    });

    const selected = results.slice(0, event.seats);

    // Idempotency check: Get existing invitations
    const existingInvitations = await this.prisma.eventInvitation.findMany({
      where: {
        eventId,
        submissionId: { in: selected.map((s) => s.formSubmissionId) },
      },
    });
    const existingSubmissionIds = new Set(
      existingInvitations.map((i) => i.submissionId),
    );
    const toCreate = selected.filter(
      (s) => !existingSubmissionIds.has(s.formSubmissionId),
    );

    if (toCreate.length > 0) {
      await this.prisma.eventInvitation.createMany({
        data: toCreate.map((s) => ({
          submissionId: s.formSubmissionId,
          eventId,
          qrToken: this.qrCodeService.generateQrToken(s.formSubmissionId),
          qrExpiry: event.scheduleEnd,
          status: "INVITED",
        })),
      });

      // Log sandbox SMS notification for each selected applicant
      await this.prisma.notificationLog.createMany({
        data: toCreate.map((s) => ({
          templateId: "SELECTION_CONFIRMATION",
          receiverId: s.formSubmission.profile.mobile,
          channel: "SMS",
          status: "SENT",
          providerId: `sandbox-sms-${s.formSubmissionId.slice(0, 8)}`,
          idempotencyKey: `sel-sms-${eventId}-${s.formSubmissionId}`,
        })),
        skipDuplicates: true,
      });
    }

    return {
      selectedCount: selected.length,
      newInvitationsCount: toCreate.length,
    };
  }

  async getResults(eventId: string) {
    return this.prisma.screeningResult.findMany({
      where: {
        formSubmission: { formVersion: { formDefinition: { eventId } } },
      },
      include: {
        formSubmission: {
          include: {
            profile: true,
            invitation: true,
          },
        },
      },
      orderBy: [{ outcome: "asc" }, { rank: "asc" }],
    });
  }

  async getCriteria(eventId: string) {
    const existing = await this.prisma.screeningCriteria.findUnique({
      where: { eventId },
    });
    return existing || { eventId, rules: { logic: "AND", rules: [] } };
  }

  async saveCriteria(
    eventId: string,
    rules: Record<string, any>,
    user?: { id?: string; userId?: string; sub?: string },
  ) {
    const saved = await this.prisma.screeningCriteria.upsert({
      where: { eventId },
      update: { rules },
      create: { eventId, rules },
    });

    const actorId = user?.userId || user?.id || user?.sub || "system";
    await this.auditServiceInstance.logAction(
      actorId,
      "SCREENING_CRITERIA_UPDATED",
      {
        entityType: "ScreeningCriteria",
        entityId: saved.id,
        eventId,
      },
    );

    return saved;
  }

  async sendBulkMessage(
    eventId: string,
    dto: {
      outcome: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST";
      messageTemplate?: string;
      dryRun?: boolean;
      submissionIds?: string[];
    },
    user?: { id?: string; userId?: string; sub?: string },
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, title: true },
    });
    if (!event) {
      throw new NotFoundException("Event not found");
    }

    const where: any = {
      outcome: dto.outcome,
      formSubmission: { formVersion: { formDefinition: { eventId } } },
    };
    if (Array.isArray(dto.submissionIds) && dto.submissionIds.length > 0) {
      where.formSubmissionId = { in: dto.submissionIds };
    }

    const results = await this.prisma.screeningResult.findMany({
      where,
      include: {
        formSubmission: {
          include: { profile: true },
        },
      },
    });

    // Deduplicate by mobile / profileId (1 message per person)
    const uniqueRecipients = new Map<
      string,
      { profileId: string; mobile: string; name: string; submissionId: string }
    >();
    for (const r of results) {
      const prof = r.formSubmission?.profile;
      if (!prof?.mobile) continue;
      if (!uniqueRecipients.has(prof.mobile)) {
        uniqueRecipients.set(prof.mobile, {
          profileId: prof.id,
          mobile: prof.mobile,
          name: prof.name || "আবেদনকারী",
          submissionId: r.formSubmissionId,
        });
      }
    }

    const defaultTemplates: Record<string, string> = {
      ELIGIBLE: `আসসালামু আলাইকুম {{name}}, "${event.title}" প্রশিক্ষণে আপনি প্রাথমিকভাবে নির্বাচিত হয়েছেন।`,
      WAITLIST: `আসসালামু আলাইকুম {{name}}, "${event.title}" প্রশিক্ষণে আপনি অপেক্ষমাণ তালিকায় (Waitlist) রয়েছেন।`,
      NOT_ELIGIBLE: `আসসালামু আলাইকুম {{name}}, "${event.title}" প্রশিক্ষণের নির্ধারিত মানদণ্ড পূরণ না হওয়ায় আবেদনটি গৃহীত হয়নি।`,
    };

    const template =
      dto.messageTemplate?.trim() || defaultTemplates[dto.outcome];
    const sampleName =
      Array.from(uniqueRecipients.values())[0]?.name || "মুহাম্মদ আব্দুল্লাহ";
    const sampleText = template.replace(/\{\{name\}\}/g, sampleName);

    const audienceSize = uniqueRecipients.size;
    // Unicode Bangla SMS = 70 chars/segment (67 concatenated)
    const estimatedSegments =
      sampleText.length <= 70 ? 1 : Math.ceil(sampleText.length / 67);
    const estimatedCostBdt =
      Math.round(audienceSize * estimatedSegments * 0.35 * 100) / 100;

    if (dto.dryRun) {
      return {
        dryRun: true,
        outcome: dto.outcome,
        audienceSize,
        sampleText,
        estimatedSegments,
        estimatedCostBdt,
      };
    }

    const recipients = Array.from(uniqueRecipients.values());
    let sentCount = 0;
    let deliveryStatus = "QUEUED";

    if (recipients.length > 0) {
      if (this.notificationService) {
        const bulkRes = await this.notificationService.sendSmsBulk(
          recipients.map((r) => r.mobile).filter(Boolean),
          sampleText,
        );
        sentCount = bulkRes.sent;
        deliveryStatus = bulkRes.failed === 0 ? "DISPATCHED" : "PARTIAL";
      } else {
        const logs = recipients.map((rec) => ({
          receiverId: rec.profileId,
          templateId: `SCREENING_${dto.outcome}`,
          channel: "SMS",
          status: "QUEUED",
          providerId: `scr-bulk-${eventId.slice(0, 8)}-${rec.profileId.slice(0, 8)}`,
          cost: estimatedSegments * 0.35,
          idempotencyKey: `bulk-scr-${eventId}-${dto.outcome}-${rec.profileId}`,
        }));

        const created = await this.prisma.notificationLog.createMany({
          data: logs,
          skipDuplicates: true,
        });
        sentCount = created.count;
      }
    }

    const actorId = user?.userId || user?.id || user?.sub || "system";
    await this.auditServiceInstance.logAction(
      actorId,
      "SCREENING_BULK_MESSAGE",
      {
        entityType: "Event",
        entityId: eventId,
        outcome: dto.outcome,
        audienceSize,
        sentCount,
      },
    );

    return {
      dryRun: false,
      outcome: dto.outcome,
      audienceSize,
      sentCount,
      skippedDuplicates: audienceSize - sentCount,
      sampleText,
      estimatedSegments,
      estimatedCostBdt,
      deliveryStatus,
    };
  }
}
