// Module: Trainee Service
// Purpose: Business logic for Trainee Portal: dashboard, trainings, classes, field work, notifications, certificates
// Key Features: Points & Badges gamification (STRICTLY NO star ratings), real-time notifications, offline-ready payloads

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AudienceTargetingService } from "../resource/audience-targeting.service";
import { retryAsync } from "../common/utils/retry.util";

export interface BadgeInfo {
  id: string;
  name: string;
  icon: string;
  description: string;
  earnedAt: string;
}

export interface PointsHistoryItem {
  id: string;
  date: string;
  title: string;
  points: string;
}

export interface FieldWorkSubmission {
  id: string;
  month: string;
  submittedAt: string;
  masjid: string;
  activityType: string;
  attendeesCount: number;
  activityDetails: string;
  fileUrl?: string;
  status: "APPROVED" | "UNDER_REVIEW" | "REJECTED";
  pointsAwarded: number;
  feedback?: string;
  gpsLocation?: {
    latitude: number;
    longitude: number;
    consentGiven: boolean;
    recordedAt: string;
  } | null;
}

export interface TraineeNotification {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "CLASS" | "RESOURCE" | "REPORT" | "POINTS";
  linkUrl: string;
  isRead: boolean;
  createdAt: string;
}

@Injectable()
export class TraineeService {
  constructor(
    private prisma: PrismaService,
    @Optional()
    private audienceTargetingService?: AudienceTargetingService,
  ) {}

  /**
   * Retrieves or initializes profile metadata
   */
  private getProfileMetadata(profile: any): Record<string, any> {
    const raw = profile.metadata;
    if (!raw) return {};
    if (typeof raw === "object") return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  /**
   * Get complete Trainee Portal Dashboard
   * Strict constraint: NO star ratings anywhere; only points and badges!
   */
  async getDashboard(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      include: { district: true },
    });

    if (!profile) {
      throw new NotFoundException("Trainee profile not found");
    }

    const metadata = this.getProfileMetadata(profile);

    // Real points (0 if not set, do NOT invent numbers)
    const totalPoints = profile.total_points || 0;
    const badges: BadgeInfo[] = metadata.badges || [];
    const pointsHistory: PointsHistoryItem[] = metadata.pointsHistory || [];

    // Field work submissions check for current month
    const fieldWorkList: FieldWorkSubmission[] =
      metadata.fieldWorkSubmissions || [];
    const currentMonthSubmission = fieldWorkList.find(
      (f) => f.month === "নভেম্বর ২০২৬",
    );

    const monthlyReportStatus = {
      currentMonth: "নভেম্বর ২০২৬",
      status: currentMonthSubmission
        ? currentMonthSubmission.status
        : "PENDING",
      deadline: "২০২৬-১১-৩০",
      daysRemaining: Math.max(
        0,
        Math.ceil(
          (new Date("2026-11-30").getTime() - Date.now()) / (1000 * 3600 * 24),
        ),
      ),
      pointsEarned: currentMonthSubmission
        ? currentMonthSubmission.pointsAwarded
        : 0,
      isSubmitted: Boolean(currentMonthSubmission),
    };

    // Next upcoming class from real classes schedule
    const classesData = await this.getClasses(profileId);
    const firstUpcoming = classesData.upcomingClasses[0] || null;

    const nextClass = firstUpcoming
      ? {
          id: firstUpcoming.id,
          title: firstUpcoming.title,
          trainingTitle: firstUpcoming.trainingTitle,
          scheduleStart: firstUpcoming.scheduleStart,
          scheduleEnd: firstUpcoming.scheduleEnd,
          type: firstUpcoming.type,
          venue: firstUpcoming.venue,
          joinUrl: firstUpcoming.joinUrl,
          trainer: {
            id: "trainer",
            name: firstUpcoming.trainerName,
            bio: "",
            photoUrl: "/assets/logo.png",
          },
          timeRemaining: new Date(
            firstUpcoming.scheduleStart,
          ).toLocaleDateString("bn-BD", {
            year: "numeric",
            month: "long",
            day: "numeric",
          }),
        }
      : null;

    // Newly released resources
    const recentResources = this.prisma.resource?.findMany
      ? await this.prisma.resource.findMany({
          where: { isPublished: true },
          orderBy: { publishDate: "desc" },
          take: 4,
        })
      : [];

    const resourcesFormatted = recentResources.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      topic: r.topic,
      publishDate: r.publishDate.toISOString(),
      fileUrl: r.fileUrl,
      fileSize: r.fileSize || 250000,
    }));

    // Notification unread count
    const notifications: TraineeNotification[] = metadata.notifications || [];
    const unreadNotificationsCount = notifications.filter(
      (n) => !n.isRead,
    ).length;

    // Enrolled/completed trainings for unified multi-event dashboard
    const trainingsData = await this.getTrainings(profileId);

    return {
      profile: {
        id: profile.id,
        name: profile.name || "সম্মানিত ট্রেইনি",
        mobile: profile.mobile,
        email: profile.email,
        district: profile.district?.nameBn || profile.district?.name || "ঢাকা",
        category: profile.category,
        totalPoints,
      },
      greeting: `আসসালামু আলাইকুম, ${profile.name || "সম্মানিত ট্রেইনি"}! আস্-সুন্নাহ ট্রেইনি পোর্টালে স্বাগতম`,
      nextClass,
      monthlyReportStatus,
      gamification: {
        totalPoints,
        badges,
        pointsHistory,
      },
      newResources: resourcesFormatted,
      trainings: trainingsData.trainings,
      unreadNotificationsCount,
    };
  }

  /**
   * Get enrolled trainings with assigned trainer info
   * Multi-event support: dynamically returns all events attended/completed by the trainee
   */
  async getTrainings(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      include: {
        checkIns: {
          include: {
            event: {
              include: { trainers: true },
            },
          },
        },
        certificates: {
          include: {
            event: {
              include: { trainers: true },
            },
          },
        },
        submissions: {
          include: {
            formVersion: {
              include: {
                formDefinition: {
                  include: {
                    event: {
                      include: { trainers: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException("Trainee not found");
    }

    const eventMap = new Map<
      string,
      { event: any; cert?: any; checkIn?: any }
    >();

    for (const cert of profile.certificates || []) {
      if (cert.event) {
        eventMap.set(cert.event.id, { event: cert.event, cert });
      }
    }

    for (const ci of profile.checkIns || []) {
      if (ci.event) {
        const existing = eventMap.get(ci.event.id);
        if (existing) {
          existing.checkIn = ci;
        } else {
          eventMap.set(ci.event.id, { event: ci.event, checkIn: ci });
        }
      }
    }

    for (const sub of profile.submissions || []) {
      const ev = sub.formVersion?.formDefinition?.event;
      if (ev && !eventMap.has(ev.id)) {
        eventMap.set(ev.id, { event: ev });
      }
    }

    const meta = this.getProfileMetadata(profile);
    const completedEventIds: string[] = meta.completedEventIds || [];
    if (this.prisma.event?.findUnique) {
      for (const evId of completedEventIds) {
        if (!eventMap.has(evId)) {
          const ev = await this.prisma.event.findUnique({
            where: { id: evId },
            include: { trainers: true },
          });
          if (ev) {
            eventMap.set(ev.id, { event: ev });
          }
        }
      }
    }

    if (eventMap.size === 0) {
      return { trainings: [] };
    }

    const trainings = await Promise.all(
      Array.from(eventMap.values()).map(async ({ event, cert }) => {
        const isCompleted =
          event.state === "COMPLETED" ||
          Boolean(cert) ||
          completedEventIds.includes(event.id);
        const isOngoing = event.state === "ONGOING";
        const status = isCompleted ? "সম্পন্ন" : isOngoing ? "চলমান" : "আসন্ন";

        // Query real ClassSession and Attendance counts
        const totalSessions = this.prisma.classSession?.count
          ? await this.prisma.classSession.count({
              where: { eventId: event.id, status: { not: "CANCELLED" } },
            })
          : 0;

        const attendedSessions = this.prisma.attendance?.count
          ? await this.prisma.attendance.count({
              where: {
                profileId,
                classSession: { eventId: event.id },
                status: "PRESENT",
              },
            })
          : 0;

        let progress = 0;
        const totalModules = totalSessions;
        const completedModules = attendedSessions;

        if (totalSessions > 0) {
          progress = Math.min(
            100,
            Math.round((attendedSessions / totalSessions) * 100),
          );
        } else if (isCompleted) {
          progress = 100;
        }

        return {
          id: event.id,
          title: event.title,
          batchName: event.type || "১ম ব্যাচ",
          enrollmentDate: event.createdAt
            ? new Date(event.createdAt).toLocaleDateString("bn-BD", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })
            : "",
          status,
          progress,
          totalModules,
          completedModules,
          venue: event.venue || "আস্-সুন্নাহ মিলনায়তন, ঢাকা",
          schedule: event.duration || "পূর্ণ দিবস",
          trainers:
            event.trainers && event.trainers.length > 0 ? event.trainers : [],
          certificateNumber: cert?.certificateNumber,
          certificateId: cert?.id,
          hasCertificate: Boolean(cert),
        };
      }),
    );

    return { trainings };
  }

  /**
   * Get online and offline classes, recorded lectures, and attendance log from real database records
   */
  async getClasses(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      include: {
        checkIns: true,
        certificates: true,
        submissions: {
          include: {
            formVersion: {
              include: {
                formDefinition: true,
              },
            },
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException("Trainee not found");
    }

    const enrolledEventIds = new Set<string>();
    profile.checkIns?.forEach((ci) => enrolledEventIds.add(ci.eventId));
    profile.certificates?.forEach((c) => enrolledEventIds.add(c.eventId));
    profile.submissions?.forEach((s) => {
      const evId = s.formVersion?.formDefinition?.eventId;
      if (evId) enrolledEventIds.add(evId);
    });
    const meta = this.getProfileMetadata(profile);
    (meta.completedEventIds || []).forEach((id: string) =>
      enrolledEventIds.add(id),
    );
    (meta.onboardedEventIds || []).forEach((id: string) =>
      enrolledEventIds.add(id),
    );

    // 1. Upcoming and live classes from real ClassSession database records
    // Strictly scoped: if not enrolled in any events, return empty list (no cross-event leak)
    const sessions =
      enrolledEventIds.size > 0 && this.prisma.classSession?.findMany
        ? await this.prisma.classSession.findMany({
            where: {
              eventId: { in: Array.from(enrolledEventIds) },
              status: { not: "CANCELLED" },
            },
            include: {
              event: true,
              trainer: true,
            },
            orderBy: {
              startTime: "asc",
            },
          })
        : [];

    const upcomingClasses = sessions.map((s) => ({
      id: s.id,
      title: s.title,
      trainingTitle: s.event?.title || "অনলাইন বিশেষ সেশন",
      batchName: s.event?.type || "১ম ব্যাচ",
      scheduleStart: s.startTime.toISOString(),
      scheduleEnd: s.endTime.toISOString(),
      type: s.type,
      venue:
        s.venue ||
        (s.type === "ONLINE"
          ? "গুগল মিট / আস্-সুন্নাহ ক্যাম্পাস"
          : s.event?.venue || "আস্-সুন্নাহ অডিটোরিয়াম"),
      joinUrl: s.meetingUrl || null,
      trainerName: s.trainer?.name || "প্রশিক্ষক",
      status: s.status,
      duration: s.duration || "১ ঘণ্টা ৩০ মিনিট",
    }));

    // 2. Recorded lectures from real Resource of type VIDEO
    const videoResources = this.prisma.resource?.findMany
      ? await this.prisma.resource.findMany({
          where: {
            type: "VIDEO",
            isPublished: true,
          },
          orderBy: {
            publishDate: "desc",
          },
        })
      : [];

    const recordedClasses = videoResources.map((r) => ({
      id: r.id,
      title: r.title,
      trainingTitle: r.topic || "প্রশিক্ষণ ভিডিও লেকচার",
      recordedAt: r.publishDate
        ? r.publishDate.toISOString().split("T")[0]
        : "",
      duration: "ভিডিও লেকচার",
      videoUrl: r.fileUrl,
      trainerName: "প্রশিক্ষক",
      description: r.topic || r.title,
    }));

    // 3. Real attendance records from Attendance database rows
    const attendanceRecords = this.prisma.attendance?.findMany
      ? await this.prisma.attendance.findMany({
          where: { profileId },
          include: {
            classSession: {
              include: {
                event: true,
              },
            },
          },
          orderBy: {
            classSession: {
              startTime: "desc",
            },
          },
        })
      : [];

    const totalClasses = attendanceRecords.length;
    const attendedCount = attendanceRecords.filter(
      (a) => a.status === "PRESENT",
    ).length;
    const attendanceRate =
      totalClasses > 0 ? Math.round((attendedCount / totalClasses) * 100) : 0;

    const logs = attendanceRecords.map((a) => ({
      id: a.id,
      classTitle: a.classSession?.title || "ক্লাস অধিবেশন",
      date: a.classSession?.startTime
        ? new Date(a.classSession.startTime).toLocaleDateString("bn-BD", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })
        : new Date(a.createdAt).toLocaleDateString("bn-BD"),
      type: a.classSession?.type || "ONLINE",
      status: a.status as "PRESENT" | "ABSENT",
    }));

    const attendance = {
      totalClasses,
      attendedCount,
      attendanceRate,
      logs,
    };

    return {
      upcomingClasses,
      recordedClasses,
      attendance,
    };
  }

  /**
   * Get field work submission records and status
   */
  async getFieldWork(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const history: FieldWorkSubmission[] = metadata.fieldWorkSubmissions || [];

    const currentMonthSubmission = history.find(
      (f) => f.month === "নভেম্বর ২০২৬",
    );

    const totalPointsEarned = history.reduce(
      (sum, s) => (s.status === "APPROVED" ? sum + s.pointsAwarded : sum),
      0,
    );

    return {
      currentStatus: {
        currentMonth: "নভেম্বর ২০২৬",
        deadline: "২০২৬-১১-৩০",
        isSubmitted: Boolean(currentMonthSubmission),
        submissionStatus: currentMonthSubmission
          ? currentMonthSubmission.status
          : "PENDING",
        pointsOnApproval: 50,
      },
      totalPointsEarned,
      history,
    };
  }

  /**
   * Submit new field work report (+50 points awarded)
   */
  async submitFieldWork(
    profileId: string,
    data: {
      month: string;
      masjid: string;
      activityType: string;
      attendeesCount: number;
      activityDetails: string;
      fileUrl?: string;
      notes?: string;
    },
  ) {
    if (!data.masjid || !data.activityDetails || !data.month) {
      throw new BadRequestException(
        "মসজিদের নাম, বিবরণ ও মাস সঠিকভাবে পূরণ করুন",
      );
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const existingHistory: FieldWorkSubmission[] =
      metadata.fieldWorkSubmissions || [];

    // Prevent duplicate/unlimited submissions for the same month
    const hasExistingForMonth = existingHistory.some(
      (item) =>
        item.month === data.month &&
        (item.status === "UNDER_REVIEW" || item.status === "APPROVED"),
    );
    if (hasExistingForMonth) {
      throw new BadRequestException(
        `${data.month} মাসের মাঠকর্ম রিপোর্ট ইতিমধ্যেই জমা দেওয়া হয়েছে।`,
      );
    }

    // Keep GPS only in a separate, access-controlled field if explicitly collected with consent
    const hasConsent = Boolean(
      (data as any).consentGps || (data as any).gpsConsent,
    );
    const rawGps = (data as any).gpsLocation || (data as any).gpsCoordinates;
    let gpsLocation: any = null;
    if (hasConsent && rawGps) {
      const lat = Number(
        rawGps.latitude ?? rawGps.lat ?? (data as any).latitude,
      );
      const lng = Number(
        rawGps.longitude ?? rawGps.lng ?? (data as any).longitude,
      );
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        gpsLocation = {
          latitude: lat,
          longitude: lng,
          consentGiven: true,
          recordedAt: new Date().toISOString(),
        };
      }
    }

    const newSubmission: FieldWorkSubmission = {
      id: `fw-${Date.now()}`,
      month: data.month,
      submittedAt: new Date().toISOString().split("T")[0],
      masjid: data.masjid,
      activityType: data.activityType || "জুমার খুতবা ও আলোচনা",
      attendeesCount: Number(data.attendeesCount) || 100,
      activityDetails: data.activityDetails,
      fileUrl: data.fileUrl || "/uploads/field-reports/submission.pdf",
      status: "UNDER_REVIEW", // Points remain pending until Admin reviews & approves
      pointsAwarded: 0,
      feedback:
        "আপনার মাঠকর্ম রিপোর্ট জমা হয়েছে। অ্যাডমিন যাচাই ও অনুমোদনের পর +৫০ পয়েন্ট যুক্ত হবে।",
      gpsLocation,
    };

    const updatedHistory = [newSubmission, ...existingHistory];

    // Keep total_points unchanged until Admin approves the submission
    const currentPoints = profile.total_points || 0;
    const newTotalPoints = currentPoints;

    // Add notification (pending review)
    const existingNotifications: TraineeNotification[] =
      metadata.notifications || [];
    const updatedNotifications: TraineeNotification[] = [
      {
        id: `notif-${Date.now()}`,
        title: "মাঠকর্ম রিপোর্ট জমা হয়েছে (পর্যালোচনাধীন)",
        message: `${data.month} এর মাঠকর্ম রিপোর্ট অ্যাডমিন অনুমোদনের জন্য পাঠানো হয়েছে।`,
        type: "REPORT",
        linkUrl: "/bn/trainee/field-work",
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      ...existingNotifications,
    ];

    const updatedMetadata = {
      ...metadata,
      fieldWorkSubmissions: updatedHistory,
      notifications: updatedNotifications,
    };

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: updatedMetadata as any,
      },
    });

    // Persist as PENDING in ActivitySubmission so Admin Moderation (/admin/moderation) can review & award points
    if (typeof (this.prisma as any).activitySubmission?.create === "function") {
      const activityTypeEnum =
        data.activityType?.includes("তালিম") ||
        data.activityType?.includes("হালকা")
          ? "HALAQA"
          : "KHUTBA";
      await retryAsync(
        () =>
          (this.prisma as any).activitySubmission.create({
            data: {
              profileId,
              type: activityTypeEnum,
              activityCode: activityTypeEnum,
              title: `${data.masjid} (${data.month})`,
              description: data.activityDetails,
              photoUrl: data.fileUrl || null,
              source: "TRAINEE_PORTAL",
              isMonthlyReport: true,
              reportMonth: data.month,
              status: "PENDING",
              pointsAwarded: 0,
              gpsLocation: gpsLocation || undefined,
              metadata: {
                masjid: data.masjid,
                activityType: data.activityType,
                attendeesCount: Number(data.attendeesCount) || 100,
                portalSubmissionId: newSubmission.id,
                month: data.month,
              },
            },
          }),
        {
          retries: 3,
          logger: new Logger(TraineeService.name),
          context: `TraineeService.submitFieldWork(${profileId})`,
        },
      );
    }

    return {
      success: true,
      submission: newSubmission,
      newTotalPoints,
      message:
        "মাঠকর্ম রিপোর্ট সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর +৫০ পয়েন্ট যুক্ত হবে।",
    };
  }

  /**
   * Withdraw (unsubmit) a pending/rejected field work report so trainee can edit and re-submit.
   * Strictly blocks withdrawal if already APPROVED or points have been awarded.
   */
  async withdrawFieldWork(profileId: string, submissionId: string) {
    if (!submissionId) {
      throw new BadRequestException("রিপোর্ট আইডি সঠিক নয়।");
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const existingHistory: FieldWorkSubmission[] =
      metadata.fieldWorkSubmissions || [];

    const target = existingHistory.find((item) => item.id === submissionId);
    if (!target) {
      throw new NotFoundException("মাঠকর্ম রিপোর্টটি খুঁজে পাওয়া যায়নি।");
    }

    if (target.status === "APPROVED" || (target.pointsAwarded ?? 0) > 0) {
      throw new BadRequestException(
        "অনুমোদিত ও পয়েন্টযুক্ত রিপোর্ট আর আনসাবমিট করা যাবে না।",
      );
    }

    const updatedHistory = existingHistory.filter(
      (item) => item.id !== submissionId,
    );

    const existingNotifications: TraineeNotification[] =
      metadata.notifications || [];
    const updatedNotifications: TraineeNotification[] = [
      {
        id: `notif-${Date.now()}`,
        title: "মাঠকর্ম রিপোর্ট আনসাবমিট করা হয়েছে",
        message: `${target.month} মাসের রিপোর্টটি সংশোধনের জন্য প্রত্যাহার করা হয়েছে।`,
        type: "REPORT",
        linkUrl: "/bn/trainee/field-work",
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      ...existingNotifications,
    ];

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: {
          ...metadata,
          fieldWorkSubmissions: updatedHistory,
          notifications: updatedNotifications,
        } as any,
      },
    });

    // Remove matching PENDING ActivitySubmission record so Admin Moderation stays in sync
    if (
      typeof (this.prisma as any).activitySubmission?.findMany === "function"
    ) {
      await retryAsync(
        async () => {
          const pendingActivities = await (
            this.prisma as any
          ).activitySubmission.findMany({
            where: {
              profileId,
              isMonthlyReport: true,
              status: "PENDING",
            },
          });
          if (Array.isArray(pendingActivities)) {
            const matchingIds = pendingActivities
              .filter(
                (act: any) =>
                  act.metadata?.portalSubmissionId === submissionId ||
                  act.reportMonth === target.month,
              )
              .map((act: any) => act.id);
            if (matchingIds.length > 0) {
              await (this.prisma as any).activitySubmission.deleteMany({
                where: {
                  id: { in: matchingIds },
                  profileId,
                  status: "PENDING",
                },
              });
            }
          }
        },
        {
          retries: 3,
          logger: new Logger(TraineeService.name),
          context: `TraineeService.withdrawFieldWork(${profileId})`,
        },
      );
    }

    return {
      success: true,
      withdrawn: target,
      message: "রিপোর্টটি আনসাবমিট করা হয়েছে। এখন সংশোধন করে পুনরায় জমা দিন।",
    };
  }

  /**
   * Get trainee notifications
   */
  async getNotifications(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const notifications: TraineeNotification[] = metadata.notifications || [];
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return {
      notifications,
      unreadCount,
    };
  }

  /**
   * Mark notification as read
   */
  async markNotificationRead(profileId: string, notificationId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const notifications: TraineeNotification[] = metadata.notifications || [];

    const updated = notifications.map((n) =>
      n.id === notificationId ? { ...n, isRead: true } : n,
    );

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: {
          ...metadata,
          notifications: updated,
        } as any,
      },
    });

    return { success: true };
  }

  /**
   * Mark all notifications as read
   */
  async markAllNotificationsRead(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const metadata = this.getProfileMetadata(profile);
    const notifications: TraineeNotification[] = metadata.notifications || [];

    const updated = notifications.map((n) => ({ ...n, isRead: true }));

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: {
          ...metadata,
          notifications: updated,
        } as any,
      },
    });

    return { success: true };
  }

  /**
   * Get earned certificates for completed courses
   */
  async getCertificates(profileId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("Trainee not found");

    const dbCertificates = this.prisma.certificate?.findMany
      ? await this.prisma.certificate.findMany({
          where: { profileId },
          include: { template: true, event: true },
          orderBy: { issueDate: "desc" },
        })
      : [];

    const certificates = dbCertificates.map((c) => ({
      id: c.id,
      certificateNumber: c.certificateNumber,
      trainingTitle: c.eventTitle,
      traineeName: c.traineeName,
      issueDate: c.issueDate.toLocaleDateString("bn-BD", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      verificationCode: c.certificateNumber,
      grade: c.grade || "উত্তীর্ণ (A+)",
      trainerName: c.template?.signatoryName || "মাওলানা আহমাদুল্লাহ",
      trainerTitle:
        c.template?.signatoryTitle || "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
      qrToken: c.qrToken,
      pdfUrl: `/api/certificates/${c.id}/pdf`,
      hasPass: c.status === "VALID",
      status: c.status,
      revocationReason: c.revocationReason,
    }));

    return { certificates };
  }

  /**
   * Get resources filtered with search and category, strictly scoped by audience criteria when profileId is provided
   */
  async getResources(search?: string, type?: string, profileId?: string) {
    const where: any = { isPublished: true };

    if (type && type !== "ALL") {
      where.type = type;
    }

    if (search && search.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: "insensitive" } },
        { topic: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const items = this.prisma.resource?.findMany
      ? await this.prisma.resource.findMany({
          where,
          orderBy: { publishDate: "desc" },
        })
      : [];

    let filteredItems = items;

    // Filter by profile audience criteria if profileId is provided
    if (profileId) {
      const audienceService =
        this.audienceTargetingService ||
        new AudienceTargetingService(this.prisma);
      const authorizedResults = await Promise.all(
        items.map(async (res) => {
          const evalResult = await audienceService.isProfileAuthorized(
            profileId,
            res.audienceCriteria as any,
          );
          return { res, authorized: evalResult.authorized };
        }),
      );
      filteredItems = authorizedResults
        .filter((r) => r.authorized)
        .map((r) => r.res);
    }

    return {
      items: filteredItems.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        topic: r.topic,
        publishDate: r.publishDate.toISOString(),
        fileUrl: r.fileUrl,
        previewUrl: r.previewUrl,
        checksum: r.checksum || "sha256-default",
        fileSize: r.fileSize || 250000,
        mimeType: r.mimeType || "application/pdf",
      })),
    };
  }
}
