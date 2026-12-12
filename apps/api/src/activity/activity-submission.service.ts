// Module: Activity Submission Service
// Purpose: Core lifecycle management for trainee activity submissions via Magic Link and Portal
// Key Features: Automated verification pipeline, perceptual hash duplicate detection, instant point posting, monthly reports

import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { retryAsync } from "../common/utils/retry.util";
import { ImageVerificationService } from "./image-verification.service";
import { PointsService } from "../points/points.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";
import { DomainEventsService } from "../common/events/domain-events.service";
import { StorageService } from "../common/storage/storage.service";
import { randomUUID } from "node:crypto";
import {
  SubmitActivityDto,
  SubmitViaMagicLinkDto,
  ActivitySubmissionResult,
  SubmissionQueryDto,
  ReviewSubmissionDto,
} from "./dto/activity-submission.dto";
import {
  CancelSubmissionDto,
  BulkActionDto,
  RandomSampleDto,
  RandomSampleItem,
} from "./dto/moderation.dto";
import { ActivityType } from "@prisma/client";

@Injectable()
export class ActivitySubmissionService {
  private readonly logger = new Logger(ActivitySubmissionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly imageService: ImageVerificationService,
    private readonly pointsService: PointsService,
    private readonly magicLinkService: MagicLinkService,
    private readonly auditService: AuditService,
    @Optional() private readonly notificationService?: NotificationService,
    @Optional()
    private readonly feedService?: DomainEventsService,
    @Optional() private readonly storageService?: StorageService,
  ) {}

  /**
   * 1. Submit activity evidence via zero-friction Smart Magic Link
   */
  async submitViaMagicLink(
    dto: SubmitViaMagicLinkDto,
  ): Promise<ActivitySubmissionResult> {
    if (!dto.token) {
      throw new BadRequestException("Magic Link token is required");
    }

    const inspection = await this.magicLinkService.inspectMagicLink(dto.token);
    if (!inspection || !inspection.valid) {
      throw new BadRequestException(
        "Invalid, expired, or already used Magic Link token",
      );
    }

    const profileId = inspection.profileId;
    if (!profileId) {
      throw new BadRequestException(
        "Magic Link token is not bound to a valid trainee profile",
      );
    }

    // Pre-selected activity from link metadata if not explicitly provided in body
    const linkMetadata = (inspection.metadata as any) || {};
    const activityCode =
      dto.activityCode || linkMetadata.activityCode || "CLEANUP_CAMPAIGN";

    return this.processSubmission(
      profileId,
      {
        ...dto,
        activityCode,
      },
      "MAGIC_LINK",
    );
  }

  /**
   * 2. Submit activity evidence via authenticated Trainee Portal
   */
  async submitViaPortal(
    profileId: string,
    dto: SubmitActivityDto,
  ): Promise<ActivitySubmissionResult> {
    if (!profileId) {
      throw new BadRequestException("Profile ID is required");
    }
    return this.processSubmission(profileId, dto, "PORTAL");
  }

  /**
   * Core verification and submission execution pipeline
   */
  private async processSubmission(
    profileId: string,
    dto: SubmitActivityDto,
    source: string,
  ): Promise<ActivitySubmissionResult> {
    // 1. Verify trainee profile exists
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) {
      throw new NotFoundException(`Profile with ID ${profileId} not found`);
    }

    // 2. Verify Activity Type configuration
    const actCode = (dto.activityCode || "CLEANUP_CAMPAIGN")
      .trim()
      .toUpperCase();
    const activityConfig = await this.prisma.activityTypeConfig.findUnique({
      where: { code: actCode },
    });

    if (!activityConfig || activityConfig.active === false) {
      throw new BadRequestException(
        `Activity type "${actCode}" is currently inactive or not found`,
      );
    }

    // 3. Validate Photos Payload
    if (!dto.photos || dto.photos.length === 0) {
      throw new BadRequestException("At least one photo evidence is required");
    }

    const suspiciousReasons: string[] = [];
    const verifiedPhotos: {
      buffer: Buffer;
      pHash: string;
      width: number;
      height: number;
      sizeBytes: number;
      mimeType: string;
      exifDate?: Date;
      url: string;
    }[] = [];

    // Query existing photo hashes in the system to detect cross-trainee duplicate reuse
    const existingPhotos = await this.prisma.submissionPhoto.findMany({
      select: {
        id: true,
        pHash: true,
        submissionId: true,
      },
    });

    const MAX_BASE64_CHARS = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 256;
    const storage = this.storageService || new StorageService();

    for (let i = 0; i < dto.photos.length; i++) {
      const item = dto.photos[i];
      if (!item.data) {
        throw new BadRequestException(
          `Photo #${i + 1} has empty image payload`,
        );
      }

      if (item.data.length > MAX_BASE64_CHARS) {
        throw new BadRequestException(
          `Photo #${i + 1} rejected: payload exceeds 10MB limit`,
        );
      }

      // Clean base64 string (only allow raster image data URLs or raw base64)
      if (
        /^data:/i.test(item.data) &&
        !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(item.data)
      ) {
        throw new BadRequestException(
          `Photo #${i + 1} rejected: unsupported image MIME type`,
        );
      }
      const cleanBase64 = item.data.replace(
        /^data:image\/(jpeg|jpg|png|webp);base64,/i,
        "",
      );
      const rawBuffer = Buffer.from(cleanBase64, "base64");

      const valResult = await this.imageService.validateImage(rawBuffer);
      if (!valResult.isValid) {
        throw new BadRequestException(
          `Photo #${i + 1} rejected: ${valResult.reason}`,
        );
      }

      // Strip EXIF/GPS/IPTC/XMP metadata before storing
      const sanitizedBuffer = await this.imageService.sanitizeImage(
        rawBuffer,
        valResult.format,
      );
      const ext =
        valResult.format === "png"
          ? "png"
          : valResult.format === "webp"
            ? "webp"
            : "jpg";
      const mimeType =
        ext === "png"
          ? "image/png"
          : ext === "webp"
            ? "image/webp"
            : "image/jpeg";
      const storageKey = `submissions/${profileId}/${randomUUID()}.${ext}`;
      const stored = await storage.putObject(
        storageKey,
        sanitizedBuffer,
        mimeType,
      );

      const pHash = valResult.pHash!;

      // Duplicate detection against all historical photos in database
      let duplicateFound = false;
      for (const existing of existingPhotos) {
        if (this.imageService.isDuplicate(pHash, existing.pHash)) {
          duplicateFound = true;
          this.logger.warn(
            `Duplicate photo detected for trainee ${profileId}! Matches submission ${existing.submissionId} (pHash: ${pHash} ~ ${existing.pHash})`,
          );
          if (!suspiciousReasons.includes("DUPLICATE_PHOTO_DETECTED")) {
            suspiciousReasons.push("DUPLICATE_PHOTO_DETECTED");
          }
          break;
        }
      }

      // EXIF date verification
      if (valResult.exifDate && !valResult.isExifPlausible) {
        if (!suspiciousReasons.includes("UNPLAUSIBLE_EXIF_DATE")) {
          suspiciousReasons.push("UNPLAUSIBLE_EXIF_DATE");
        }
      }

      verifiedPhotos.push({
        buffer: sanitizedBuffer,
        pHash,
        width: valResult.width || 0,
        height: valResult.height || 0,
        sizeBytes: sanitizedBuffer.length,
        mimeType,
        exifDate: valResult.exifDate,
        url: stored.key || storageKey,
      });
    }

    // 4. Safety & Content Screening on Description
    if (dto.description) {
      const screenResult = this.imageService.screenContent(dto.description);
      if (!screenResult.isClean) {
        for (const flag of screenResult.flags) {
          if (!suspiciousReasons.includes(flag)) {
            suspiciousReasons.push(flag);
          }
        }
      }
    }

    const isSuspicious = suspiciousReasons.length > 0;
    const initialStatus = isSuspicious ? "NEEDS_REVIEW" : "APPROVED";
    let pointsAwarded = 0;

    // Map Prisma enum ActivityType fallback
    let enumType: ActivityType = ActivityType.OTHER;
    if (Object.values(ActivityType).includes(actCode as any)) {
      enumType = actCode as ActivityType;
    }

    const title =
      dto.title ||
      activityConfig.nameBn ||
      activityConfig.name ||
      "কার্যক্রম প্রমাণপত্র";

    // 5. Atomic Persistence Transaction
    const submission = await this.prisma.$transaction(async (tx: any) => {
      const primaryPhoto = verifiedPhotos[0];

      const created = await tx.activitySubmission.create({
        data: {
          profileId,
          type: enumType,
          activityCode: actCode,
          title,
          description: dto.description || null,
          photoUrl: primaryPhoto.url,
          pHash: primaryPhoto.pHash,
          isSuspicious,
          suspiciousReasons: suspiciousReasons,
          autoVerified: !isSuspicious,
          source,
          isMonthlyReport: !!dto.isMonthlyReport,
          reportMonth: dto.reportMonth || null,
          capturedAt:
            primaryPhoto.exifDate ||
            (dto.capturedAt ? new Date(dto.capturedAt) : new Date()),
          latitude: typeof dto.latitude === "number" ? dto.latitude : null,
          longitude: typeof dto.longitude === "number" ? dto.longitude : null,
          accuracy: typeof dto.accuracy === "number" ? dto.accuracy : null,
          status: initialStatus,
          pointsAwarded: 0,
        },
      });

      // Persist photos with indexed pHash
      for (const vp of verifiedPhotos) {
        await tx.submissionPhoto.create({
          data: {
            submissionId: created.id,
            url: vp.url,
            pHash: vp.pHash,
            width: vp.width,
            height: vp.height,
            sizeBytes: vp.sizeBytes,
            mimeType: vp.mimeType,
            exifDate: vp.exifDate || null,
          },
        });
      }

      return created;
    });

    // 6. Post Points immediately after submission row is committed (so PointLedger FK succeeds)
    if (initialStatus === "APPROVED" && submission?.id) {
      await retryAsync(
        async () => {
          const ledgerEntry = await this.pointsService.awardPoints({
            profileId,
            activityCode: actCode,
            points: activityConfig.points,
            submissionId: submission.id,
            reason: `অটো-ভেরিফাইড কার্যক্রম: ${title}`,
            createdById: "AUTO_VERIFICATION_SYSTEM",
          });

          pointsAwarded = ledgerEntry.points;

          await this.prisma.activitySubmission.update({
            where: { id: submission.id },
            data: {
              pointsAwarded,
              reviewedBy: "AUTO_SYSTEM",
              reviewedAt: new Date(),
            },
          });
        },
        {
          retries: 3,
          logger: this.logger,
          context: `ActivitySubmissionService.awardPoints(${submission.id})`,
        },
      );
    }

    // Auto-clear red flag and record activity on verified submission response
    if (typeof this.prisma?.profile?.update === "function") {
      await retryAsync(
        () =>
          this.prisma.profile.update({
            where: { id: profileId },
            data: {
              last_activity_at: new Date(),
              red_flag: false,
            },
          }),
        {
          retries: 3,
          logger: this.logger,
          context: `ActivitySubmissionService.clearRedFlag(${profileId})`,
        },
      );
    }

    // Broadcast to Layer 3 Live Feed
    if (
      this.feedService &&
      typeof this.feedService.broadcastSubmission === "function"
    ) {
      try {
        const prof = await this.prisma.profile?.findUnique?.({
          where: { id: profileId },
          select: {
            name: true,
            category: true,
            total_points: true,
            district: { select: { name: true, nameBn: true } },
            division: { select: { name: true, nameBn: true } },
          },
        });
        this.feedService.broadcastSubmission({
          id: submission.id,
          profileId,
          traineeName: prof?.name || "অজ্ঞাত সদস্য",
          photoUrl: submission.photoUrl || (verifiedPhotos[0]?.url ?? null),
          district:
            prof?.district?.nameBn || prof?.district?.name || "বাংলাদেশ",
          division: prof?.division?.nameBn || prof?.division?.name || "সাধারণ",
          category: prof?.category || "USER",
          activityCode: actCode,
          activityNameBn: title,
          activityNameEn: enumType,
          pointsAwarded,
          currentPoints: prof?.total_points || pointsAwarded,
          createdAt:
            submission.createdAt?.toISOString?.() || new Date().toISOString(),
          status: initialStatus,
          feedHidden: false,
        });
      } catch (broadcastErr: any) {
        this.logger.warn(
          `Failed to broadcast live feed submission: ${broadcastErr.message}`,
        );
      }
    }

    let messageBn = "আপনার কার্যক্রম সফলভাবে জমা হয়েছে এবং পয়েন্ট যুক্ত হয়েছে।";
    if (isSuspicious) {
      messageBn = "কার্যক্রম জমা হয়েছে। পর্যালোচনার পর পয়েন্ট অনুমোদন করা হবে।";
    }

    return {
      success: true,
      submissionId: submission.id,
      status: initialStatus,
      pointsAwarded,
      isSuspicious,
      suspiciousReasons,
      messageBn,
    };
  }

  /**
   * 3. Admin review action for flagged or pending submissions
   */
  async reviewSubmission(
    id: string,
    adminId: string,
    dto: ReviewSubmissionDto,
  ) {
    const submission = await this.prisma.activitySubmission.findUnique({
      where: { id },
      include: { profile: true },
    });

    if (!submission) {
      throw new NotFoundException(`Submission ${id} not found`);
    }

    if (submission.status === "APPROVED") {
      throw new BadRequestException("Submission is already approved");
    }

    if (dto.approved) {
      // Fetch points config (default 50 for Trainee Portal monthly field-work reports)
      const actConfig = await this.prisma.activityTypeConfig.findUnique({
        where: { code: submission.activityCode || "CLEANUP_CAMPAIGN" },
      });
      const points = actConfig
        ? actConfig.points
        : submission.source === "TRAINEE_PORTAL"
          ? 50
          : 20;

      const ledger = await this.pointsService.awardPoints({
        profileId: submission.profileId,
        activityCode: submission.activityCode || "CLEANUP_CAMPAIGN",
        points,
        submissionId: submission.id,
        reason: dto.reason || `এডমিন অনুমোদন: ${submission.title}`,
        createdById: adminId,
      });

      const updated = await this.prisma.activitySubmission.update({
        where: { id },
        data: {
          status: "APPROVED",
          pointsAwarded: ledger.points,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: null,
        },
      });

      // Sync Trainee Portal metadata if this came from /bn/trainee/field-work
      await this.syncPortalFieldWorkMetadata(
        submission,
        "APPROVED",
        ledger.points,
        `মাশাআল্লাহ! অ্যাডমিন কর্তৃক আপনার মাঠকর্ম রিপোর্ট অনুমোদিত হয়েছে এবং +${ledger.points} পয়েন্ট যুক্ত হয়েছে।`,
      );

      return updated;
    } else {
      const updated = await this.prisma.activitySubmission.update({
        where: { id },
        data: {
          status: "REJECTED",
          pointsAwarded: 0,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: dto.reason || "এডমিন কর্তৃক বাতিল করা হয়েছে",
        },
      });

      await this.syncPortalFieldWorkMetadata(
        submission,
        "REJECTED",
        0,
        dto.reason || "অ্যাডমিন কর্তৃক বাতিল করা হয়েছে",
      );

      return updated;
    }
  }

  private async syncPortalFieldWorkMetadata(
    submission: any,
    nextStatus: "APPROVED" | "REJECTED",
    pointsAwarded: number,
    feedback: string,
  ) {
    const subMeta = (submission.metadata as Record<string, any>) || {};
    const portalId = subMeta.portalSubmissionId;
    if (!portalId && submission.source !== "TRAINEE_PORTAL") return;

    const profile = submission.profile;
    const metadata = ((profile?.metadata as Record<string, any>) || {}) as any;
    const existingHistory = Array.isArray(metadata.fieldWorkSubmissions)
      ? metadata.fieldWorkSubmissions
      : [];

    const updatedHistory = existingHistory.map((item: any) =>
      portalId && item.id === portalId
        ? { ...item, status: nextStatus, pointsAwarded, feedback }
        : item,
    );

    const updatedPointsHistory =
      nextStatus === "APPROVED"
        ? [
            {
              id: `ph-${Date.now()}`,
              date: new Date().toISOString().split("T")[0],
              title:
                `${submission.reportMonth || ""} মাঠকর্ম রিপোর্ট অনুমোদন`.trim(),
              points: `+${pointsAwarded}`,
            },
            ...(Array.isArray(metadata.pointsHistory)
              ? metadata.pointsHistory
              : []),
          ]
        : metadata.pointsHistory || [];

    const updatedNotifications = [
      {
        id: `notif-${Date.now()}`,
        title:
          nextStatus === "APPROVED"
            ? `মাঠকর্ম রিপোর্ট অনুমোদিত হয়েছে (+${pointsAwarded} পয়েন্ট)`
            : "মাঠকর্ম রিপোর্ট পর্যালোচনা সম্পন্ন",
        message: feedback,
        type: nextStatus === "APPROVED" ? "POINTS" : "REPORT",
        linkUrl: "/bn/trainee/field-work",
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      ...(Array.isArray(metadata.notifications) ? metadata.notifications : []),
    ];

    if (typeof this.prisma?.profile?.update !== "function") return;
    await retryAsync(
      () =>
        this.prisma.profile.update({
          where: { id: submission.profileId },
          data: {
            metadata: {
              ...metadata,
              fieldWorkSubmissions: updatedHistory,
              pointsHistory: updatedPointsHistory,
              notifications: updatedNotifications,
            } as any,
          },
        }),
      {
        retries: 3,
        logger: this.logger,
        context: `ActivitySubmissionService.syncPortalMetadata(${submission.id})`,
      },
    );
  }

  /**
   * 4. Query submissions with filters and pagination
   */
  async listSubmissions(query: SubmissionQueryDto = {}) {
    const where: any = {};
    if (query.profileId) where.profileId = query.profileId;
    if (query.activityCode)
      where.activityCode = query.activityCode.trim().toUpperCase();
    if (query.status) where.status = query.status;
    if (typeof query.isSuspicious === "boolean")
      where.isSuspicious = query.isSuspicious;
    if (query.month) where.reportMonth = query.month;

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 50));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.activitySubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          profile: {
            select: { id: true, name: true, mobile: true, category: true },
          },
          photos: true,
        },
      }),
      this.prisma.activitySubmission.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * 5. Cancel submission, reverse points, and politely notify trainee
   */
  async cancelSubmission(
    id: string,
    adminId: string,
    dto: CancelSubmissionDto,
  ) {
    if (!dto.reason || dto.reason.trim().length === 0) {
      throw new BadRequestException("Cancellation reason is required");
    }

    const submission = await this.prisma.activitySubmission.findUnique({
      where: { id },
      include: {
        profile: true,
        pointLedgerEntries: true,
      },
    });

    if (!submission) {
      throw new NotFoundException(`Submission ${id} not found`);
    }

    if (submission.status === "CANCELLED") {
      throw new BadRequestException("Submission is already cancelled");
    }

    let totalPointsReversed = 0;

    await this.prisma.$transaction(async (tx: any) => {
      // Find all positive non-reversal point ledger entries for this submission
      const positiveEntries = await tx.pointLedger.findMany({
        where: {
          submissionId: id,
          isReversal: false,
        },
      });

      for (const entry of positiveEntries) {
        // Execute compensating reversal
        await this.pointsService.reversePoints(entry.id, dto.reason, adminId);
        totalPointsReversed += entry.points;
      }

      // Mark submission as CANCELLED with 0 points
      await tx.activitySubmission.update({
        where: { id },
        data: {
          status: "CANCELLED",
          pointsAwarded: 0,
          rejectionReason: dto.reason,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      });
    });

    // Record Audit Log
    await this.auditService.logAction(
      adminId,
      "ACTIVITY_SUBMISSION_CANCELLED",
      {
        submissionId: id,
        profileId: submission.profileId,
        pointsReversed: totalPointsReversed,
        reason: dto.reason,
      },
    );

    // Polite Bangla notification
    if (
      dto.notifyTrainee !== false &&
      this.notificationService &&
      submission.profile?.mobile
    ) {
      try {
        const message = `আসসালামু আলাইকুম, ফাউন্ডেশনের অডিট যাচাইয়ে আপনার দাখিলকৃত কার্যক্রমের ছবি বাতিল করা হয়েছে। কারণ: ${dto.reason}।`;
        await this.notificationService.send(
          {
            to: submission.profile.mobile,
            body: message,
            content: message,
            templateId: "ACTIVITY_SUBMISSION_CANCELLED",
          } as any,
          { channel: "SMS" as any } as any,
        );
      } catch (err: any) {
        this.logger.warn(`Failed to dispatch cancellation SMS: ${err.message}`);
      }
    }

    return this.prisma.activitySubmission.findUnique({
      where: { id },
      include: { profile: true },
    });
  }

  /**
   * 6. Query priority 'Needs Review' queue
   */
  async getNeedsReviewQueue(query: SubmissionQueryDto = {}) {
    const where: any = {
      OR: [{ status: "NEEDS_REVIEW" }, { isSuspicious: true }],
    };
    if (query.activityCode)
      where.activityCode = query.activityCode.trim().toUpperCase();

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 50));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.activitySubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          profile: {
            select: {
              id: true,
              name: true,
              mobile: true,
              category: true,
              district: { select: { name: true } },
            },
          },
          photos: true,
        },
      }),
      this.prisma.activitySubmission.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * 7. Bulk moderation action (Approve or Cancel multiple submissions)
   */
  async bulkAction(adminId: string, dto: BulkActionDto) {
    if (!dto.submissionIds || dto.submissionIds.length === 0) {
      throw new BadRequestException("submissionIds array is required");
    }

    let processedCount = 0;
    const errors: { id: string; error: string }[] = [];

    for (const subId of dto.submissionIds) {
      try {
        if (dto.action === "APPROVE") {
          await this.reviewSubmission(subId, adminId, {
            approved: true,
            reason: dto.reason || "এডমিন কর্তৃক বাল্ক অনুমোদন",
          });
        } else if (dto.action === "CANCEL") {
          await this.cancelSubmission(subId, adminId, {
            reason: dto.reason || "এডমিন কর্তৃক বাল্ক বাতিল",
            notifyTrainee: dto.notifyTrainee,
          });
        }
        processedCount++;
      } catch (err: any) {
        errors.push({ id: subId, error: err.message });
      }
    }

    return {
      success: errors.length === 0 && processedCount > 0,
      action: dto.action,
      processedCount,
      failedCount: errors.length,
      errors,
    };
  }

  /**
   * 8. Random sampling selection for telephone call-back verification
   */
  async generateRandomSample(adminId: string, dto: RandomSampleDto) {
    const where: any = {};
    if (dto.status) where.status = dto.status;
    if (dto.activityCode)
      where.activityCode = dto.activityCode.trim().toUpperCase();

    const pool = await this.prisma.activitySubmission.findMany({
      where,
      include: {
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            district: { select: { name: true } },
          },
        },
      },
    });

    if (pool.length === 0) {
      return { sampleCount: 0, totalPoolCount: 0, items: [] };
    }

    // Determine sample size
    let k = dto.sampleSize || 10;
    if (dto.percentage) {
      k = Math.max(1, Math.round((pool.length * dto.percentage) / 100));
    }
    k = Math.min(k, pool.length);

    // Cryptographic / pseudo-random shuffle (Fisher-Yates)
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const selected = shuffled.slice(0, k);

    const items: RandomSampleItem[] = selected.map((s) => ({
      submissionId: s.id,
      profileId: s.profileId,
      traineeName: s.profile?.name || "নাম পাওয়া যায়নি",
      mobile: s.profile?.mobile || "",
      district: (s.profile as any)?.district?.name || undefined,
      activityCode: s.activityCode || "OTHER",
      title: s.title,
      photoUrl: s.photoUrl || undefined,
      pointsAwarded: s.pointsAwarded,
      submittedAt: s.createdAt,
    }));

    await this.auditService.logAction(
      adminId,
      "ACTIVITY_CALLBACK_SAMPLE_GENERATED",
      {
        sampleSize: k,
        totalPoolCount: pool.length,
        statusFilter: dto.status || "APPROVED",
        activityCode: dto.activityCode,
        sampledIds: items.map((i) => i.submissionId),
      },
    );

    return {
      sampleCount: items.length,
      totalPoolCount: pool.length,
      items,
    };
  }
}
