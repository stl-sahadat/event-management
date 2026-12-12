// Module: Trainee Onboarding Service
// Purpose: Automates trainee portal provisioning, certificate issuance, audience-scoped access, and Smart Magic Link onboarding
// Key Features: Event completion trigger, single-participant completion, strict idempotency (zero duplicate messages), and admin backfill engine

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CertificateService } from "../certificate/certificate.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import { NotificationService } from "../notification/notification.service";
import { normalizeMobile } from "../../../../packages/shared/src/mobile.utils";
import { NotificationChannel } from "../../../../packages/shared/src/notification.interface";

export interface BackfillTraineeItem {
  mobile: string;
  name?: string;
  eventId?: string;
  email?: string;
  districtId?: string;
  grade?: string;
}

export interface BackfillDto {
  eventId?: string;
  trainees: BackfillTraineeItem[];
}

export interface OnboardingExecutionResult {
  eventId: string;
  eventTitle: string;
  totalParticipants: number;
  newlyOnboardedCount: number;
  skippedDuplicateCount: number;
  certificatesIssuedCount: number;
  details: Array<{
    profileId: string;
    mobile: string;
    name: string;
    status: "ONBOARDED" | "ALREADY_ONBOARDED" | "FAILED";
    magicLink?: string;
    error?: string;
  }>;
}

@Injectable()
export class TraineeOnboardingService {
  private readonly logger = new Logger(TraineeOnboardingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly certificateService?: CertificateService,
    @Optional()
    private readonly magicLinkService?: MagicLinkService,
    @Optional()
    private readonly notificationService?: NotificationService,
  ) {}

  /**
   * Automatically onboards all verified attendees/graduates when an event is completed.
   * Enforces strict idempotency: sends exactly one onboarding message per person per event cohort.
   */
  async onboardEventParticipants(
    eventId: string,
    options?: { forceSend?: boolean; dryRun?: boolean },
  ): Promise<OnboardingExecutionResult> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new NotFoundException(`Event with ID '${eventId}' not found`);
    }

    // 1. Gather all unique participants from CheckIns, Certificates, and Submissions
    const checkIns = await this.prisma.checkIn.findMany({
      where: { eventId },
      include: { profile: true },
    });

    const certificates = await this.prisma.certificate.findMany({
      where: { eventId },
      include: { profile: true },
    });

    const profileMap = new Map<string, any>();
    for (const ci of checkIns) {
      if (ci.profile) {
        profileMap.set(ci.profile.id, ci.profile);
      }
    }
    for (const cert of certificates) {
      if (cert.profile && !profileMap.has(cert.profile.id)) {
        profileMap.set(cert.profile.id, cert.profile);
      }
    }

    const participants = Array.from(profileMap.values());
    this.logger.log(
      `Found ${participants.length} unique participants to onboard for event ${eventId}`,
    );

    // 2. Ensure digital certificates are issued if CertificateService is available
    let certificatesIssuedCount = 0;
    if (this.certificateService) {
      try {
        const certRes =
          await this.certificateService.bulkIssueEventCertificates(eventId);
        certificatesIssuedCount = certRes.newlyIssuedCount || 0;
      } catch (err: any) {
        this.logger.warn(
          `Certificate issuance on completeEvent warning: ${err?.message}`,
        );
      }
    }

    // 3. Process each participant with strict idempotency
    let newlyOnboardedCount = 0;
    let skippedDuplicateCount = 0;
    const details: OnboardingExecutionResult["details"] = [];

    for (const profile of participants) {
      try {
        const res = await this.onboardProfileForEvent(profile, event, options);
        if (res.skipped) {
          skippedDuplicateCount++;
          details.push({
            profileId: profile.id,
            mobile: profile.mobile,
            name: profile.name || "সম্মানিত ট্রেইনি",
            status: "ALREADY_ONBOARDED",
          });
        } else {
          newlyOnboardedCount++;
          details.push({
            profileId: profile.id,
            mobile: profile.mobile,
            name: profile.name || "সম্মানিত ট্রেইনি",
            status: "ONBOARDED",
            magicLink: res.magicLink,
          });
        }
      } catch (err: any) {
        this.logger.error(
          `Failed to onboard profile ${profile.id} for event ${eventId}:`,
          err,
        );
        details.push({
          profileId: profile.id,
          mobile: profile.mobile,
          name: profile.name || "সম্মানিত ট্রেইনি",
          status: "FAILED",
          error: err.message,
        });
      }
    }

    return {
      eventId,
      eventTitle: event.title,
      totalParticipants: participants.length,
      newlyOnboardedCount,
      skippedDuplicateCount,
      certificatesIssuedCount,
      details,
    };
  }

  /**
   * Onboards a single individual participant who completed an event.
   */
  async onboardParticipant(
    eventId: string,
    profileId: string,
    options?: { forceSend?: boolean },
  ): Promise<{
    success: boolean;
    alreadyOnboarded: boolean;
    profile: any;
    magicLink?: string;
  }> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("Event not found");

    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Profile not found");

    // Ensure CheckIn record exists
    const existingCheckIn = await this.prisma.checkIn.findUnique({
      where: {
        profileId_eventId: { profileId, eventId },
      },
    });

    if (!existingCheckIn) {
      await this.prisma.checkIn.create({
        data: {
          profileId,
          eventId,
          gateId: "Manual-Completion",
          status: "CHECKED_IN",
          syncStatus: "SYNCED",
        },
      });
    }

    // Ensure certificate issued
    if (this.certificateService) {
      const existingCert = await this.prisma.certificate.findUnique({
        where: {
          profileId_eventId: { profileId, eventId },
        },
      });
      if (!existingCert) {
        try {
          await this.certificateService.issueCertificate(profileId, eventId);
        } catch (err: any) {
          this.logger.warn(
            `Certificate issue warning for ${profileId}: ${err?.message}`,
          );
        }
      }
    }

    const res = await this.onboardProfileForEvent(profile, event, options);
    return {
      success: true,
      alreadyOnboarded: Boolean(res.skipped),
      profile,
      magicLink: res.magicLink,
    };
  }

  /**
   * Performs the profile status update and single onboarding message dispatch.
   * Strictly enforces idempotency via NotificationLog idempotencyKey and profile metadata.
   */
  async onboardProfileForEvent(
    profile: any,
    event: any,
    options?: { forceSend?: boolean; dryRun?: boolean },
  ): Promise<{ skipped: boolean; reason?: string; magicLink?: string }> {
    const currentMeta = (profile.metadata as any) || {};
    const completedEventIds: string[] = Array.from(
      new Set([...(currentMeta.completedEventIds || []), event.id]),
    );
    const onboardedEventIds: string[] = currentMeta.onboardedEventIds || [];

    // 1. Strict Idempotency Check:
    // Format: onboarding-${profileId}-${eventId}
    const idempotencyKey = `onboarding-${profile.id}-${event.id}`;
    const alreadyNotified =
      onboardedEventIds.includes(event.id) ||
      Boolean(
        await this.prisma.notificationLog.findFirst({
          where: { idempotencyKey },
        }),
      );

    if (alreadyNotified && !options?.forceSend) {
      // Ensure profile portal access & metadata are in sync even if notification was already sent
      if (
        !profile.portal_enabled ||
        !currentMeta.isTrainee ||
        !currentMeta.completedEventIds?.includes(event.id)
      ) {
        await this.prisma.profile.update({
          where: { id: profile.id },
          data: {
            portal_enabled: true,
            portal_enabled_at: profile.portal_enabled_at || new Date(),
            portal_enabled_reason:
              profile.portal_enabled_reason || "event_completion",
            metadata: {
              ...currentMeta,
              isTrainee: true,
              completedEventIds,
            },
          },
        });
      }
      return { skipped: true, reason: "Already onboarded for this event" };
    }

    // 2. Generate Smart Magic Link for Trainee Portal Access
    const baseUrl = (
      process.env.APP_URL ||
      process.env.WEB_URL ||
      "http://localhost:3000"
    ).replace(/\/$/, "");
    let shortUrl = `${baseUrl}/bn/trainee/dashboard`;
    let rawToken = "";

    if (this.magicLinkService) {
      try {
        const linkResult = await this.magicLinkService.createMagicLink({
          purpose: "SESSION",
          scope: "PORTAL_LOGIN",
          profileId: profile.id,
          mobile: profile.mobile,
          expiresInDays: 30, // 30-day sliding session
          isSingleUse: true,
          channel: "SMS",
          campaign: "event-completion-onboarding",
          metadata: {
            eventId: event.id,
            eventTitle: event.title,
            onboarding: true,
          },
        });
        shortUrl = `${baseUrl}/magic/${linkResult.rawToken}`;
        rawToken = linkResult.rawToken;
      } catch (err: any) {
        this.logger.warn(
          `Magic link generation warning for ${profile.id}: ${err?.message}`,
        );
      }
    }

    // 3. Dispatch single onboarding notification via NotificationService
    if (this.notificationService && !options?.dryRun) {
      const traineeName = profile.name || "সম্মানিত ট্রেইনি";
      const notificationContent = `আসসালামু আলাইকুম ${traineeName}! আপনার '${event.title}' কোর্স সফলভাবে সম্পন্ন হয়েছে। আপনার আস্-সুন্নাহ ট্রেইনি পোর্টাল সক্রিয় করা হয়েছে। পোর্টালে প্রবেশ করতে ক্লিক করুন: ${shortUrl}`;

      try {
        await this.notificationService.send(
          {
            to: profile.mobile,
            templateId: "TRAINEE_PORTAL_ONBOARDING",
            variables: {
              name: traineeName,
              eventTitle: event.title,
              link: shortUrl,
              portalUrl: `${baseUrl}/bn/trainee/dashboard`,
            },
            content: notificationContent,
          },
          {
            channel: NotificationChannel.SMS,
            idempotencyKey,
          },
        );
      } catch (err: any) {
        this.logger.error(
          `Notification dispatch error for profile ${profile.id}:`,
          err,
        );
      }
    }

    // 4. Update Profile Metadata
    const updatedOnboardedEvents = Array.from(
      new Set([...onboardedEventIds, event.id]),
    );
    await this.prisma.profile.update({
      where: { id: profile.id },
      data: {
        category: profile.category || "USER",
        status: "ACTIVE",
        portal_enabled: true,
        portal_enabled_at: profile.portal_enabled_at || new Date(),
        portal_enabled_reason:
          profile.portal_enabled_reason || "event_completion",
        last_activity_at: new Date(),
        metadata: {
          ...currentMeta,
          isTrainee: true,
          onboardedAt: currentMeta.onboardedAt || new Date().toISOString(),
          onboardedEventIds: updatedOnboardedEvents,
          completedEventIds,
        },
      },
    });

    return { skipped: false, magicLink: shortUrl };
  }

  /**
   * Admin Backfill Engine: Bulk imports past graduates from CSV or JSON lists.
   * Upserts profiles, marks completed participation, issues certificates, and triggers single-dispatch onboarding Magic Links.
   */
  async backfillTrainees(dto: BackfillDto): Promise<{
    total: number;
    imported: number;
    certificatesIssued: number;
    onboardingDispatched: number;
    skippedDuplicates: number;
    errors: Array<{ row: number; mobile: string; error: string }>;
  }> {
    if (!dto || !Array.isArray(dto.trainees) || dto.trainees.length === 0) {
      throw new BadRequestException("No trainees provided for backfill import");
    }

    let imported = 0;
    let certificatesIssued = 0;
    let onboardingDispatched = 0;
    let skippedDuplicates = 0;
    const errors: Array<{ row: number; mobile: string; error: string }> = [];

    // Cache events to minimize repeated queries
    const eventCache = new Map<string, any>();

    for (let i = 0; i < dto.trainees.length; i++) {
      const item = dto.trainees[i];
      const rowNum = i + 1;
      const targetEventId = item.eventId || dto.eventId;

      if (!targetEventId) {
        errors.push({
          row: rowNum,
          mobile: item.mobile || "Unknown",
          error: "Missing eventId for trainee import row",
        });
        continue;
      }

      // 1. Validate & Normalize Mobile
      let normalizedMobile = "";
      try {
        normalizedMobile = normalizeMobile(item.mobile);
      } catch (err: any) {
        errors.push({
          row: rowNum,
          mobile: item.mobile || "",
          error: `Mobile number invalid: ${err.message}`,
        });
        continue;
      }

      // 2. Fetch or verify event
      let event = eventCache.get(targetEventId);
      if (!event) {
        event = await this.prisma.event.findUnique({
          where: { id: targetEventId },
        });
        if (!event) {
          errors.push({
            row: rowNum,
            mobile: normalizedMobile,
            error: `Target event '${targetEventId}' does not exist`,
          });
          continue;
        }
        eventCache.set(targetEventId, event);
      }

      try {
        // 3. Upsert Profile
        let profile = await this.prisma.profile.findUnique({
          where: { mobile: normalizedMobile },
        });

        if (!profile) {
          profile = await this.prisma.profile.create({
            data: {
              mobile: normalizedMobile,
              name: item.name || `Trainee (${normalizedMobile})`,
              email: item.email || null,
              districtId: item.districtId || null,
              category: "USER",
              status: "ACTIVE",
              portal_enabled: true,
              portal_enabled_at: new Date(),
              portal_enabled_reason: "backfill",
              metadata: {
                isTrainee: true,
                backfilled: true,
                completedEventIds: [targetEventId],
              },
            },
          });
        } else {
          const meta = (profile.metadata as any) || {};
          const existingCompleted = meta.completedEventIds || [];
          profile = await this.prisma.profile.update({
            where: { id: profile.id },
            data: {
              name: item.name || profile.name,
              email: item.email || profile.email,
              status: "ACTIVE",
              portal_enabled: true,
              portal_enabled_at: profile.portal_enabled_at || new Date(),
              portal_enabled_reason:
                profile.portal_enabled_reason || "backfill",
              metadata: {
                ...meta,
                isTrainee: true,
                completedEventIds: Array.from(
                  new Set([...existingCompleted, targetEventId]),
                ),
              },
            },
          });
        }

        // 4. Upsert CheckIn (Mark Participation Completed)
        await this.prisma.checkIn.upsert({
          where: {
            profileId_eventId: {
              profileId: profile.id,
              eventId: targetEventId,
            },
          },
          update: {
            status: "CHECKED_IN",
            syncStatus: "SYNCED",
          },
          create: {
            profileId: profile.id,
            eventId: targetEventId,
            gateId: "Legacy-Backfill",
            status: "CHECKED_IN",
            syncStatus: "SYNCED",
          },
        });

        // 5. Ensure Certificate is Issued
        if (this.certificateService) {
          const existingCert = await this.prisma.certificate.findUnique({
            where: {
              profileId_eventId: {
                profileId: profile.id,
                eventId: targetEventId,
              },
            },
          });
          if (!existingCert) {
            try {
              await this.certificateService.issueCertificate(
                profile.id,
                targetEventId,
                {
                  grade: item.grade || "উত্তীর্ণ (A+)",
                },
              );
              certificatesIssued++;
            } catch (certErr: any) {
              this.logger.warn(
                `Backfill certificate issuance warning: ${certErr.message}`,
              );
            }
          }
        }

        // 6. Idempotent Onboarding Dispatch
        const onboardRes = await this.onboardProfileForEvent(profile, event);
        if (onboardRes.skipped) {
          skippedDuplicates++;
        } else {
          onboardingDispatched++;
        }

        imported++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          mobile: normalizedMobile,
          error: `Import failed: ${err.message}`,
        });
      }
    }

    return {
      total: dto.trainees.length,
      imported,
      certificatesIssued,
      onboardingDispatched,
      skippedDuplicates,
      errors,
    };
  }
}
