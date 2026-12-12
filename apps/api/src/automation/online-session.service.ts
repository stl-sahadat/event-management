// Module: Online Session Management & Automated Attendance Service
// Purpose: Lifecycle management for virtual sessions (Zoom/Google Meet), unique tracked join links, auto-attendance, reminders, and reconciliation
// Key Features: Zero-friction trainee join redirection, repeat click idempotency, T-1d/T-1h reminders, Zoom import cross-check, Asia/Dhaka time handling

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ServiceUnavailableException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { retryAsync } from "../common/utils/retry.util";
import { AudienceBuilderService } from "./audience-builder.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import { NotificationService } from "../notification/notification.service";
import { PointsService } from "../points/points.service";
import { validateMeetingUrl } from "../common/security/meeting-url.util";
import {
  CreateSessionDto,
  UpdateSessionDto,
  DispatchSessionLinksDto,
  ImportZoomAttendanceDto,
  SessionAttendanceSummary,
  SessionRosterItem,
} from "./dto/session.dto";
import { normalizeMobile, NotificationChannel } from "@as-sunnah/shared";

@Injectable()
export class OnlineSessionService {
  private readonly logger = new Logger(OnlineSessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audienceBuilder: AudienceBuilderService,
    private readonly magicLinkService: MagicLinkService,
    private readonly notificationService: NotificationService,
    @Optional() private readonly pointsService?: PointsService,
  ) {}

  /**
   * Format duration in natural Bangla string (e.g., "১ ঘণ্টা ৩০ মিনিট" or "২ ঘণ্টা")
   */
  private formatBanglaDuration(diffMinutes: number): string {
    const hours = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;

    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    const toBn = (n: number) =>
      String(n)
        .split("")
        .map((d) => bnDigits[Number(d)] ?? d)
        .join("");

    if (hours > 0 && mins > 0) {
      return `${toBn(hours)} ঘণ্টা ${toBn(mins)} মিনিট`;
    }
    if (hours > 0) {
      return `${toBn(hours)} ঘণ্টা`;
    }
    return `${toBn(mins)} মিনিট`;
  }

  /**
   * Format Gregorian date into natural Bangla format
   */
  private formatBanglaDate(date: Date): { dateStr: string; timeStr: string } {
    const dhakaOffsetMs = 6 * 60 * 60 * 1000;
    const dhakaDate = new Date(date.getTime() + dhakaOffsetMs);

    const bnMonths = [
      "জানুয়ারি",
      "ফেব্রুয়ারি",
      "মার্চ",
      "এপ্রিল",
      "মে",
      "জুন",
      "জুলাই",
      "আগস্ট",
      "সেপ্টেম্বর",
      "অক্টোবর",
      "নভেম্বর",
      "ডিসেম্বর",
    ];

    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    const toBn = (n: number) =>
      String(n)
        .split("")
        .map((d) => bnDigits[Number(d)] ?? d)
        .join("");

    const day = dhakaDate.getUTCDate();
    const month = bnMonths[dhakaDate.getUTCMonth()];
    const year = dhakaDate.getUTCFullYear();

    const hours = dhakaDate.getUTCHours();
    const minutes = dhakaDate.getUTCMinutes();
    const period = hours >= 12 ? "অপরাহ্ন" : "সকাল";
    const displayHours = hours % 12 || 12;

    const dateStr = `${toBn(day)} ${month} ${toBn(year)}`;
    const timeStr = `${period} ${toBn(displayHours)}:${toBn(minutes).padStart(2, "০")}`;

    return { dateStr, timeStr };
  }

  /**
   * 1. Create a new online class or consultation session
   */
  async createSession(dto: CreateSessionDto) {
    if (!dto.title || !dto.startTime || !dto.endTime || !dto.meetingUrl) {
      throw new BadRequestException(
        "title, startTime, endTime, and meetingUrl are required",
      );
    }

    const safeMeetingUrl = validateMeetingUrl(
      dto.meetingUrl,
      "OnlineSessionService.createSession",
    );

    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new BadRequestException("Invalid startTime or endTime ISO format");
    }

    if (end <= start) {
      throw new BadRequestException("endTime must be strictly after startTime");
    }

    if (
      typeof dto.minimumDurationMinutes === "number" &&
      dto.minimumDurationMinutes < 0
    ) {
      throw new BadRequestException(
        "minimumDurationMinutes cannot be negative",
      );
    }

    const diffMinutes = Math.round(
      (end.getTime() - start.getTime()) / (1000 * 60),
    );
    const duration = this.formatBanglaDuration(diffMinutes);

    const session = await this.prisma.classSession.create({
      data: {
        title: dto.title,
        startTime: start,
        endTime: end,
        duration,
        type: "ONLINE",
        platform: dto.platform || "ZOOM",
        meetingUrl: safeMeetingUrl,
        venue:
          dto.venue ||
          (dto.platform === "GOOGLE_MEET" ? "গুগল মিট" : "জুম অনলাইন"),
        eventId: dto.eventId || null,
        trainerId: dto.trainerId || null,
        sessionCategory: dto.sessionCategory || "SKILL_SESSION",
        minimumDurationMinutes: dto.minimumDurationMinutes || 0,
        audienceFilter: dto.audienceFilter || {},
        status: "SCHEDULED",
      },
    });

    this.logger.log(`Created online session: ${session.title} (${session.id})`);
    return session;
  }

  /**
   * 2. List sessions with filtering and attendance counts
   */
  async listSessions(query?: {
    status?: string;
    sessionCategory?: string;
    eventId?: string;
  }) {
    const where: any = {};
    if (query?.status) where.status = query.status;
    if (query?.sessionCategory) where.sessionCategory = query.sessionCategory;
    if (query?.eventId) where.eventId = query.eventId;

    const sessions = await this.prisma.classSession.findMany({
      where,
      include: {
        event: { select: { id: true, title: true } },
        trainer: { select: { id: true, name: true } },
        attendance: { select: { id: true, status: true } },
      },
      orderBy: { startTime: "desc" },
    });

    return sessions.map((s) => {
      const presentCount = s.attendance.filter(
        (a) => a.status === "PRESENT",
      ).length;
      const absentCount = s.attendance.filter(
        (a) => a.status === "ABSENT",
      ).length;
      return {
        id: s.id,
        title: s.title,
        sessionCategory: s.sessionCategory,
        platform: s.platform,
        meetingUrl: s.meetingUrl,
        startTime: s.startTime,
        endTime: s.endTime,
        duration: s.duration,
        status: s.status,
        venue: s.venue,
        event: s.event,
        trainer: s.trainer,
        minimumDurationMinutes: s.minimumDurationMinutes,
        t1DaySent: s.t1DaySent,
        t1HourSent: s.t1HourSent,
        reconciledAt: s.reconciledAt,
        presentCount,
        absentCount,
      };
    });
  }

  /**
   * 3. Get single session details
   */
  async getSessionById(id: string) {
    const session = await this.prisma.classSession.findUnique({
      where: { id },
      include: {
        event: true,
        trainer: true,
        attendance: {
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
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException(`Session with ID ${id} not found`);
    }

    return session;
  }

  /**
   * 4. Update session
   */
  async updateSession(id: string, dto: UpdateSessionDto) {
    await this.getSessionById(id);

    const updateData: any = { ...dto };
    if (dto.meetingUrl !== undefined) {
      updateData.meetingUrl = validateMeetingUrl(
        dto.meetingUrl,
        "OnlineSessionService.updateSession",
      );
    }
    if (dto.startTime && dto.endTime) {
      const start = new Date(dto.startTime);
      const end = new Date(dto.endTime);
      if (end <= start) {
        throw new BadRequestException("endTime must be after startTime");
      }
      updateData.startTime = start;
      updateData.endTime = end;
      updateData.duration = this.formatBanglaDuration(
        Math.round((end.getTime() - start.getTime()) / (1000 * 60)),
      );
    }

    return this.prisma.classSession.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * 5. Dispatch unique tracked join links to targeted audience
   */
  async dispatchSessionLinks(
    sessionId: string,
    _dto?: DispatchSessionLinksDto,
  ) {
    const session = await this.getSessionById(sessionId);

    // Resolve targeted profiles via audience criteria
    const audienceCriteria = (session.audienceFilter as any) || {};
    const whereClause = this.audienceBuilder.buildWhereClause(audienceCriteria);
    const profiles = await this.prisma.profile.findMany({
      where: whereClause,
      select: { id: true, name: true, mobile: true, email: true },
    });

    if (profiles.length === 0) {
      return {
        success: true,
        message: "No profiles matched target audience criteria",
        dispatchedCount: 0,
        profilesCount: 0,
      };
    }

    const { dateStr, timeStr } = this.formatBanglaDate(session.startTime);
    let dispatchedCount = 0;
    const dispatchErrors: { profileId: string; error: string }[] = [];

    for (const profile of profiles) {
      try {
        // Mint unique Smart Magic Link for this attendee and session
        const magicLink = await this.magicLinkService.createMagicLink({
          profileId: profile.id,
          mobile: profile.mobile,
          purpose: "ACTION",
          scope: "CLASS_JOIN",
          isSingleUse: false, // Critical: trainees must be able to reconnect if disconnected
          expiresInDays: 7,
          metadata: {
            classSessionId: session.id,
            meetingUrl: session.meetingUrl,
            title: session.title,
          },
        });

        // Unique tracked join link routed through our join controller
        const joinLink = `${process.env.APP_BASE_URL || "http://localhost:3000"}/api/sessions/${session.id}/join?token=${magicLink.rawToken}`;

        // Send SMS/Notification with natural Bangla template
        const templateName =
          session.sessionCategory === "SHEIKH_CONSULTATION"
            ? "sheikh_consultation_invite"
            : "session_invite";

        await this.notificationService.send(
          {
            to: profile.mobile,
            templateId: templateName,
            variables: {
              নাম: profile.name || "সম্মানিত সুধী",
              ইভেন্ট: session.title,
              তারিখ: dateStr,
              সময়: timeStr,
              লিংক: joinLink,
            },
          },
          {
            channel: NotificationChannel.SMS,
            priority: "normal",
            idempotencyKey: `session-${session.id}-${profile.id}-${templateName}`,
          },
        );

        dispatchedCount++;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `ALERT: Failed dispatching join link to profile ${profile.id}: ${msg}`,
        );
        dispatchErrors.push({ profileId: profile.id, error: msg });
      }
    }

    if (dispatchedCount === 0 && profiles.length > 0) {
      throw new ServiceUnavailableException(
        `Failed to dispatch online session links to all ${profiles.length} recipient(s)`,
      );
    }

    this.logger.log(
      `Dispatched join links for session ${sessionId}: ${dispatchedCount}/${profiles.length} sent`,
    );

    return {
      success: dispatchErrors.length === 0,
      message: `${dispatchedCount} জনের কাছে অনলাইন ক্লাসের লিংক পাঠানো হয়েছে`,
      dispatchedCount,
      failedCount: dispatchErrors.length,
      errors: dispatchErrors,
      profilesCount: profiles.length,
    };
  }

  /**
   * 6. Trainee clicks their unique join link:
   * Records Attendance (PRESENT) idempotently and returns the real meeting redirect URL.
   */
  async recordAttendanceAndGetRedirectUrl(
    sessionId: string,
    token: string,
  ): Promise<{ meetingUrl: string; profileId: string; joinCount: number }> {
    if (!token) {
      throw new BadRequestException("টোকেন পাওয়া যায়নি");
    }

    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundException("অনলাইন ক্লাসটি পাওয়া যায়নি");
    }

    if (!session.meetingUrl) {
      throw new BadRequestException("মিটিংয়ের লিংক নির্ধারণ করা হয়নি");
    }

    // Inspect token securely via MagicLinkService
    const inspection = await this.magicLinkService.inspectMagicLink(token);

    if (!inspection.valid || !inspection.profileId) {
      throw new BadRequestException(
        inspection.errorMessage || "লিংকটি অবৈধ অথবা মেয়াদ উত্তীর্ণ হয়েছে",
      );
    }

    if (inspection.scope !== "CLASS_JOIN") {
      throw new BadRequestException("অবৈধ লিংকের ধরণ");
    }

    const profileId = inspection.profileId;

    // Idempotent Attendance Recording:
    // Check if Attendance record already exists for this (profileId, classSessionId)
    const existing = await this.prisma.attendance.findUnique({
      where: {
        profileId_classSessionId: {
          profileId,
          classSessionId: sessionId,
        },
      },
    });

    let joinCount = 1;
    const now = new Date();

    if (existing) {
      // Repeated link click: update joinCount and lastJoinedAt, maintain PRESENT status
      joinCount = (existing.joinCount || 1) + 1;
      await this.prisma.attendance.update({
        where: { id: existing.id },
        data: {
          joinCount,
          lastJoinedAt: now,
          status: "PRESENT",
        },
      });

      this.logger.log(
        `Trainee ${profileId} re-joined session ${sessionId} (click count: ${joinCount})`,
      );
    } else {
      // First link click: create Attendance record
      try {
        await this.prisma.attendance.create({
          data: {
            classSessionId: sessionId,
            profileId,
            status: "PRESENT",
            attendedAt: now,
            firstJoinedAt: now,
            lastJoinedAt: now,
            joinCount: 1,
            durationMinutes: 0,
            source: "MAGIC_LINK",
          },
        });

        this.logger.log(
          `Trainee ${profileId} marked PRESENT for session ${sessionId} on first link click`,
        );

        // Phase 6 points hook: automatically award +20 points for online class attendance
        await this.triggerPhase6PointsHook(profileId, session);
      } catch (createErr: any) {
        // Concurrency guard: If a simultaneous click created the record in parallel (P2002)
        if (
          createErr?.code === "P2002" ||
          String(createErr?.message).includes("Unique constraint")
        ) {
          this.logger.warn(
            `Handled concurrent initial click for trainee ${profileId} in session ${sessionId}`,
          );
          const peerCreated = await this.prisma.attendance.findUnique({
            where: {
              profileId_classSessionId: {
                profileId,
                classSessionId: sessionId,
              },
            },
          });
          if (peerCreated) {
            joinCount = (peerCreated.joinCount || 1) + 1;
            await this.prisma.attendance.update({
              where: { id: peerCreated.id },
              data: {
                joinCount,
                lastJoinedAt: now,
                status: "PRESENT",
              },
            });
          }
        } else {
          throw createErr;
        }
      }
    }

    return {
      meetingUrl: session.meetingUrl,
      profileId,
      joinCount,
    };
  }

  /**
   * Phase 6 points ledger trigger hook (awards 20 points for online class attendance)
   */
  private async triggerPhase6PointsHook(profileId: string, session: any) {
    if (this.pointsService) {
      await retryAsync(
        async () => {
          await this.pointsService!.awardOnlineClassAttendance(
            profileId,
            session,
          );
          this.logger.log(
            `[Points Ledger] Successfully awarded 20 points to profile ${profileId} for online class: ${session.title}`,
          );
        },
        {
          retries: 3,
          logger: this.logger,
          context: `OnlineSessionService.awardPoints(profile=${profileId}, session=${session?.id})`,
        },
      );
    } else {
      this.logger.log(
        `[Phase 6 Ledger Hook] Trainee ${profileId} eligible for 20 points for online class: ${session.title}`,
      );
    }
  }

  /**
   * 7. Post-session Attendance Reconciliation:
   * Reconciles targeted audience against attendance records. Marks non-attendees as ABSENT.
   */
  async reconcileSession(sessionId: string): Promise<SessionAttendanceSummary> {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        event: true,
        trainer: true,
      },
    });

    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    // 1. Resolve full targeted audience profiles
    const audienceCriteria = (session.audienceFilter as any) || {};
    const whereClause = this.audienceBuilder.buildWhereClause(audienceCriteria);
    const audienceProfiles = await this.prisma.profile.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        mobile: true,
        category: true,
        district: { select: { name: true } },
      },
    });

    // 2. Fetch all existing attendance records for this session
    const existingAttendance = await this.prisma.attendance.findMany({
      where: { classSessionId: sessionId },
      include: { profile: true },
    });

    const attendanceByProfileId = new Map(
      existingAttendance.map((a) => [a.profileId, a]),
    );

    const minMinutes = session.minimumDurationMinutes || 0;
    const now = new Date();

    // 3. Reconcile every audience member: if no attendance record, record ABSENT
    for (const p of audienceProfiles) {
      if (!attendanceByProfileId.has(p.id)) {
        const absentRecord = await this.prisma.attendance.create({
          data: {
            classSessionId: sessionId,
            profileId: p.id,
            status: "ABSENT",
            attendedAt: null,
            joinCount: 0,
            durationMinutes: 0,
            source: "RECONCILIATION",
          },
          include: { profile: true },
        });
        attendanceByProfileId.set(p.id, absentRecord);
      }
    }

    // 4. Update session status to COMPLETED and set reconciledAt
    await this.prisma.classSession.update({
      where: { id: sessionId },
      data: {
        status: "COMPLETED",
        reconciledAt: now,
      },
    });

    return this.getSessionAttendanceSummary(sessionId);
  }

  /**
   * 8. Import Zoom attendance export to cross-check durations and direct attendees
   */
  async importZoomAttendance(sessionId: string, dto: ImportZoomAttendanceDto) {
    const session = await this.getSessionById(sessionId);
    if (!dto.records || !Array.isArray(dto.records)) {
      throw new BadRequestException("records array is required");
    }

    let matchedCount = 0;
    let unmatchedCount = 0;
    const unmatchedParticipants: any[] = [];

    // Pre-load all profiles to match by mobile, email, or name
    const allProfiles = await this.prisma.profile.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, mobile: true, email: true },
    });

    for (const record of dto.records) {
      let matchedProfile: (typeof allProfiles)[0] | undefined;

      // 1. Match by mobile if present
      if (record.mobile) {
        try {
          const norm = normalizeMobile(record.mobile);
          matchedProfile = allProfiles.find((p) => p.mobile === norm);
        } catch {
          // ignore invalid mobile
        }
      }

      // 2. Match by email
      if (!matchedProfile && record.user_email) {
        const normEmail = record.user_email.trim().toLowerCase();
        matchedProfile = allProfiles.find(
          (p) => p.email && p.email.toLowerCase() === normEmail,
        );
      }

      // 3. Match by full name
      if (!matchedProfile && record.user_name) {
        const normName = record.user_name.trim().toLowerCase();
        matchedProfile = allProfiles.find(
          (p) => p.name && p.name.trim().toLowerCase() === normName,
        );
      }

      if (matchedProfile) {
        matchedCount++;
        const duration = Number(record.duration_minutes) || 0;

        // Upsert attendance record with Zoom duration cross-check
        const existing = await this.prisma.attendance.findUnique({
          where: {
            profileId_classSessionId: {
              profileId: matchedProfile.id,
              classSessionId: sessionId,
            },
          },
        });

        if (existing) {
          await this.prisma.attendance.update({
            where: { id: existing.id },
            data: {
              durationMinutes: Math.max(
                existing.durationMinutes || 0,
                duration,
              ),
              source:
                existing.source === "MAGIC_LINK"
                  ? "MAGIC_LINK+ZOOM"
                  : existing.source,
              status: "PRESENT",
            },
          });
        } else {
          await this.prisma.attendance.create({
            data: {
              classSessionId: sessionId,
              profileId: matchedProfile.id,
              status: "PRESENT",
              attendedAt: new Date(),
              durationMinutes: duration,
              joinCount: 1,
              source: "ZOOM_IMPORT",
            },
          });
        }
      } else {
        unmatchedCount++;
        unmatchedParticipants.push(record);
      }
    }

    this.logger.log(
      `Zoom attendance imported for session ${sessionId}: ${matchedCount} matched, ${unmatchedCount} unmatched`,
    );

    return {
      success: true,
      totalImported: dto.records.length,
      matchedCount,
      unmatchedCount,
      unmatchedParticipants,
    };
  }

  /**
   * 9. Get detailed Present/Absent Attendance Roster and metrics
   */
  async getSessionAttendanceSummary(
    sessionId: string,
  ): Promise<SessionAttendanceSummary> {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        attendance: {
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
          },
          orderBy: [{ status: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    const minMinutes = session.minimumDurationMinutes || 0;
    const roster: SessionRosterItem[] = session.attendance.map((a) => {
      const duration = a.durationMinutes || 0;
      const meetsMinimumDuration =
        minMinutes === 0 ||
        (a.status === "PRESENT" && (duration >= minMinutes || duration === 0));

      let notes = a.notes || undefined;
      if (
        minMinutes > 0 &&
        a.status === "PRESENT" &&
        duration > 0 &&
        duration < minMinutes
      ) {
        notes = `নির্ধারিত সময়ের চেয়ে কম উপস্থিতি (${duration}/${minMinutes} মিনিট)`;
      }

      return {
        profileId: a.profileId,
        name: a.profile.name || "অজ্ঞাত",
        mobile: a.profile.mobile,
        category: a.profile.category || undefined,
        district: a.profile.district?.name || undefined,
        status: a.status as any,
        attendedAt: a.attendedAt ? a.attendedAt.toISOString() : undefined,
        joinCount: a.joinCount,
        firstJoinedAt: a.firstJoinedAt
          ? a.firstJoinedAt.toISOString()
          : undefined,
        lastJoinedAt: a.lastJoinedAt ? a.lastJoinedAt.toISOString() : undefined,
        durationMinutes: duration,
        source: a.source,
        meetsMinimumDuration,
        notes,
      };
    });

    const totalInvited = roster.length;
    const presentCount = roster.filter((r) => r.status === "PRESENT").length;
    const absentCount = roster.filter((r) => r.status === "ABSENT").length;
    const attendanceRate =
      totalInvited > 0 ? Math.round((presentCount / totalInvited) * 100) : 0;

    return {
      sessionId: session.id,
      title: session.title,
      sessionCategory: session.sessionCategory || "SKILL_SESSION",
      platform: session.platform || "ZOOM",
      meetingUrl: session.meetingUrl || "",
      startTime: session.startTime.toISOString(),
      endTime: session.endTime.toISOString(),
      duration: session.duration || "",
      status: session.status,
      minimumDurationMinutes: minMinutes,
      reconciledAt: session.reconciledAt
        ? session.reconciledAt.toISOString()
        : undefined,
      totalInvited,
      presentCount,
      absentCount,
      attendanceRate,
      roster,
    };
  }

  /**
   * 10. Automated Reminder Dispatcher (T-1 Day and T-1 Hour)
   * Dispatches reminders idempotently based on current Asia/Dhaka time.
   */
  async processUpcomingSessionReminders(
    referenceTime: Date = new Date(),
  ): Promise<{ t1DayDispatched: number; t1HourDispatched: number }> {
    const scheduledSessions = await this.prisma.classSession.findMany({
      where: {
        status: "SCHEDULED",
      },
    });

    let t1DayDispatched = 0;
    let t1HourDispatched = 0;

    for (const session of scheduledSessions) {
      const timeUntilStartMs =
        session.startTime.getTime() - referenceTime.getTime();
      const hoursUntilStart = timeUntilStartMs / (1000 * 60 * 60);

      // T-1 Day Reminder: within 24 hours (between 20h and 26h) and not yet sent
      if (
        hoursUntilStart > 0 &&
        hoursUntilStart <= 25 &&
        hoursUntilStart >= 1 &&
        !session.t1DaySent
      ) {
        await this.dispatchSessionReminder(
          session,
          "session_reminder_t_minus_1_day",
        );
        await this.prisma.classSession.update({
          where: { id: session.id },
          data: { t1DaySent: true },
        });
        t1DayDispatched++;
      }

      // T-1 Hour Reminder: within 1 hour (between 0h and 1.5h) and not yet sent
      if (
        hoursUntilStart > 0 &&
        hoursUntilStart <= 1.5 &&
        !session.t1HourSent
      ) {
        await this.dispatchSessionReminder(
          session,
          "session_reminder_t_minus_1_hour",
        );
        await this.prisma.classSession.update({
          where: { id: session.id },
          data: { t1HourSent: true },
        });
        t1HourDispatched++;
      }
    }

    return { t1DayDispatched, t1HourDispatched };
  }

  /**
   * Dispatch specific reminder template to audience
   */
  private async dispatchSessionReminder(
    session: any,
    templateName: string,
  ): Promise<void> {
    const audienceCriteria = (session.audienceFilter as any) || {};
    const whereClause = this.audienceBuilder.buildWhereClause(audienceCriteria);
    const profiles = await this.prisma.profile.findMany({
      where: whereClause,
      select: { id: true, name: true, mobile: true, email: true },
    });

    const { dateStr, timeStr } = this.formatBanglaDate(session.startTime);

    for (const profile of profiles) {
      try {
        const magicLink = await this.magicLinkService.createMagicLink({
          profileId: profile.id,
          mobile: profile.mobile,
          purpose: "ACTION",
          scope: "CLASS_JOIN",
          isSingleUse: false,
          expiresInDays: 7,
          metadata: {
            classSessionId: session.id,
            meetingUrl: session.meetingUrl,
          },
        });

        const joinLink = `${process.env.APP_BASE_URL || "http://localhost:3000"}/api/sessions/${session.id}/join?token=${magicLink.rawToken}`;

        await this.notificationService.send(
          {
            to: profile.mobile,
            templateId: templateName,
            variables: {
              নাম: profile.name || "সম্মানিত সুধী",
              ইভেন্ট: session.title,
              তারিখ: dateStr,
              সময়: timeStr,
              লিংক: joinLink,
            },
          },
          {
            channel: NotificationChannel.SMS,
            priority: "normal",
            idempotencyKey: `session-reminder-${session.id}-${profile.id}-${templateName}`,
          },
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `Failed sending reminder ${templateName} to ${profile.id}: ${msg}`,
        );
      }
    }
  }
}
