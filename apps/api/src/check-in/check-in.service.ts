// Module: Check-in Service
// Purpose: Business logic for attendee gate scanning, QR verification, and real-time attendance stats
// Key Features: QR token resolution, duplicate check-in prevention, live attendee tally, event completion

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CheckInStatus, CheckInSyncStatus } from "@prisma/client";
import { CertificateService } from "../certificate/certificate.service";
import { TraineeOnboardingService } from "../trainee/trainee-onboarding.service";
import { retryAsync } from "../common/utils/retry.util";

export interface CheckInDto {
  eventId: string;
  gateId?: string;
  profileId?: string;
  qrToken?: string;
  mobile?: string;
  status?: string;
  offlineId?: string;
}

@Injectable()
export class CheckInService {
  private readonly logger = new Logger(CheckInService.name);

  constructor(
    private prisma: PrismaService,
    @Optional()
    private certificateService?: CertificateService,
    @Optional()
    private traineeOnboardingService?: TraineeOnboardingService,
  ) {}

  async create(data: CheckInDto) {
    let resolvedProfileId = data.profileId;

    // Resolve by QR token if provided
    if (data.qrToken) {
      const invitation = await this.prisma.eventInvitation.findUnique({
        where: { qrToken: data.qrToken },
        include: { submission: { include: { profile: true } } },
      });
      if (!invitation) {
        throw new NotFoundException("Invalid or unrecognised QR pass");
      }
      if (invitation.eventId !== data.eventId) {
        throw new BadRequestException("Pass is not valid for this event");
      }
      if (
        invitation.status === "REJECTED" ||
        invitation.status === "CANCELLED"
      ) {
        throw new BadRequestException(
          `Invitation is ${invitation.status.toLowerCase()}`,
        );
      }
      if (invitation.qrExpiry && new Date(invitation.qrExpiry) < new Date()) {
        throw new BadRequestException("QR pass has expired");
      }
      resolvedProfileId =
        invitation.submission?.profileId || (invitation as any).profileId;
    }

    // Resolve by mobile if provided
    let isWalkIn = false;
    if (!resolvedProfileId && data.mobile) {
      let profile = await this.prisma.profile.findUnique({
        where: { mobile: data.mobile },
      });
      if (!profile) {
        // Auto-register walk-in attendee on the spot
        profile = await this.prisma.profile.create({
          data: {
            mobile: data.mobile,
            name: `Walk-in (${data.mobile})`,
            category: "USER",
            status: "ACTIVE",
            metadata: { walkIn: true, eventId: data.eventId },
          },
        });
        isWalkIn = true;
      }
      resolvedProfileId = profile.id;
    }

    if (!resolvedProfileId) {
      throw new BadRequestException(
        "Either profileId, qrToken, or mobile must be provided",
      );
    }

    // Prevent duplicate scans at the gate
    const existing = await this.prisma.checkIn.findUnique({
      where: {
        profileId_eventId: {
          profileId: resolvedProfileId,
          eventId: data.eventId,
        },
      },
      include: { profile: true },
    });

    if (existing) {
      return {
        success: false,
        duplicate: true,
        message: "Attendee has already been checked in",
        checkIn: existing,
      };
    }

    const checkIn = await this.prisma.checkIn.create({
      data: {
        profileId: resolvedProfileId,
        eventId: data.eventId,
        gateId: data.gateId || "Main Gate",
        status:
          (data.status as CheckInStatus) ||
          (isWalkIn ? CheckInStatus.WALK_IN : CheckInStatus.CHECKED_IN),
        syncStatus: CheckInSyncStatus.SYNCED,
        offlineId: data.offlineId,
      },
      include: { profile: true },
    });

    // Mark invitation as ATTENDED
    await this.prisma.eventInvitation.updateMany({
      where: {
        eventId: data.eventId,
        submission: { profileId: resolvedProfileId },
      },
      data: { status: "ATTENDED" },
    });

    // Update attendee tally on the event
    const count = await this.prisma.checkIn.count({
      where: { eventId: data.eventId },
    });
    await this.prisma.event.update({
      where: { id: data.eventId },
      data: { attendeeCount: count },
    });

    return {
      success: true,
      duplicate: false,
      message: "Check-in confirmed successfully",
      checkIn,
    };
  }

  async getStats(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("Event not found");

    const totalInvited = await this.prisma.eventInvitation.count({
      where: { eventId },
    });
    const checkedIn = await this.prisma.checkIn.count({ where: { eventId } });

    return {
      eventId,
      eventTitle: event.title,
      totalSeats: event.seats,
      totalInvited,
      checkedIn,
      remaining: Math.max(0, (event.seats || totalInvited) - checkedIn),
      occupancyPercentage: event.seats
        ? Math.round((checkedIn / event.seats) * 1000) / 10
        : 0,
      state: event.state,
    };
  }

  async completeEvent(eventId: string, reportText?: string) {
    const count = await this.prisma.checkIn.count({ where: { eventId } });
    const event = await this.prisma.event.update({
      where: { id: eventId },
      data: {
        state: "COMPLETED",
        attendeeCount: count,
        reportText:
          reportText ||
          `Event successfully completed. Total attendees verified: ${count}.`,
      },
    });

    if (this.certificateService) {
      await retryAsync(
        () => this.certificateService!.bulkIssueEventCertificates(eventId),
        {
          retries: 2,
          logger: this.logger,
          context: `CheckInService.completeEventCertificates(${eventId})`,
        },
      );
    }

    if (this.traineeOnboardingService) {
      await retryAsync(
        () => this.traineeOnboardingService!.onboardEventParticipants(eventId),
        {
          retries: 2,
          logger: this.logger,
          context: `CheckInService.completeEventOnboarding(${eventId})`,
        },
      );
    }

    return event;
  }

  async completeParticipant(eventId: string, profileId: string) {
    if (this.traineeOnboardingService) {
      return this.traineeOnboardingService.onboardParticipant(
        eventId,
        profileId,
      );
    }
    return { success: true, eventId, profileId };
  }

  async backfillTrainees(dto: any) {
    if (this.traineeOnboardingService) {
      return this.traineeOnboardingService.backfillTrainees(dto);
    }
    throw new BadRequestException(
      "Trainee onboarding service is not available",
    );
  }
}
