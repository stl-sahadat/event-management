import { describe, it, expect, vi, afterEach } from "vitest";
import {
  InternalServerErrorException,
  ServiceUnavailableException,
} from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import { AuditService } from "../../audit/audit.service";
import { ScreeningService } from "../../screening/screening.service";
import { EventsService } from "../../events/events.service";
import { ReportsDataService } from "../../reports/reports-data.service";
import { ReportsCsvService } from "../../reports/reports-csv.service";
import { ReviewPackService } from "../../reports/review-pack.service";
import { PaymentService } from "../../payment/payment.service";
import { CertificateService } from "../../certificate/certificate.service";
import { OtpService } from "../../otp/otp.service";
import { NotificationService } from "../../notification/notification.service";
import { ActivitySubmissionService } from "../../activity/activity-submission.service";
import { MagicLinkService } from "../../magic-link/magic-link.service";
import { OnlineSessionService } from "../../automation/online-session.service";
import { EncryptionService } from "../../auth/encryption.service";
import { ResourceService } from "../../resource/resource.service";
import { AutomationService } from "../../automation/automation.service";
import { TraineeService } from "../../trainee/trainee.service";
import { StarRatingService } from "../../ratings/star-rating.service";
import { RetentionService } from "../../retention/retention.service";
import { CheckInService } from "../../check-in/check-in.service";
import { PaymentGateway, PaymentStatus } from "@prisma/client";
import { NotificationChannel } from "@as-sunnah/shared";

describe("Step 4: No Swallowed Errors (Retry + Fail-Closed / Durable Fallback + ALERT)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. ScreeningService saveCriteria & sendBulkMessage fail closed with AuditService retry+spool on audit DB error", async () => {
    const prisma: any = {
      adminUser: {
        findUnique: vi.fn().mockResolvedValue({ id: "admin-1" }),
      },
      auditLog: {
        create: vi.fn().mockRejectedValue(new Error("Audit DB down")),
      },
      screeningCriteria: {
        upsert: vi.fn().mockResolvedValue({ id: "crit-1", eventId: "evt-1" }),
      },
      event: {
        findUnique: vi.fn().mockResolvedValue({ id: "evt-1", title: "Evt" }),
      },
      screeningResult: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([]),
      },
      notificationLog: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const audit = new AuditService(prisma);
    const svc = new ScreeningService(prisma, {} as any, {} as any, audit);

    await expect(
      svc.saveCriteria("evt-1", { logic: "AND", rules: [] }, { id: "admin-1" }),
    ).rejects.toThrow(InternalServerErrorException);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(3);

    prisma.auditLog.create.mockClear();
    await expect(
      svc.sendBulkMessage(
        "evt-1",
        { outcome: "ELIGIBLE", dryRun: false },
        { id: "admin-1" },
      ),
    ).rejects.toThrow(InternalServerErrorException);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(3);
  });

  it("2. EventsService publish & create retry and surface audit, notice, and meetingProvisioner errors", async () => {
    const noticeService: any = {
      createForPublishedEvent: vi
        .fn()
        .mockRejectedValue(new Error("Notice DB offline")),
    };
    const meetingProvisioner: any = {
      provisionMeeting: vi.fn().mockRejectedValue(new Error("Zoom API 503")),
    };
    const auditService: any = {
      logAction: vi
        .fn()
        .mockRejectedValue(new InternalServerErrorException("Audit failed")),
    };
    const redisService: any = {
      del: vi.fn().mockResolvedValue(1),
    };
    const prisma: any = {
      event: {
        create: vi.fn().mockResolvedValue({
          id: "evt-1",
          title: "Online Workshop",
          eventType: "ONLINE",
          isOnline: true,
          state: "DRAFT",
          scheduleStart: new Date(),
          scheduleEnd: new Date(),
        }),
        findUnique: vi.fn().mockResolvedValue({
          id: "evt-1",
          title: "Workshop",
          state: "DRAFT",
        }),
        update: vi.fn().mockResolvedValue({
          id: "evt-1",
          title: "Workshop",
          state: "UPCOMING",
        }),
      },
      screeningResult: { count: vi.fn().mockResolvedValue(0) },
    };

    const svc = new EventsService(
      prisma,
      noticeService,
      meetingProvisioner,
      redisService,
      auditService,
    );

    await expect(
      svc.create(
        { title: "Online Workshop", type: "ONLINE", isOnline: true },
        "admin-1",
      ),
    ).rejects.toThrow("Zoom API 503");
    expect(meetingProvisioner.provisionMeeting).toHaveBeenCalledTimes(3);

    await expect(svc.publish("evt-1", "admin-1")).rejects.toThrow(
      "Audit failed",
    );

    auditService.logAction.mockResolvedValue({ id: "ok" });
    await expect(svc.publish("evt-1", "admin-1")).rejects.toThrow(
      "Notice DB offline",
    );
    expect(noticeService.createForPublishedEvent).toHaveBeenCalledTimes(3);
  });

  it("3. ReportsCsvService & ReviewPackService await AuditService and reject when audit fails", async () => {
    const auditService: any = {
      logAction: vi
        .fn()
        .mockRejectedValue(new InternalServerErrorException("Audit down")),
    };
    const csvSvc = new ReportsCsvService(auditService);
    const dataSvc = new ReportsDataService({
      profile: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      activitySubmission: {
        count: vi.fn().mockResolvedValue(0),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      pointLedger: { groupBy: vi.fn().mockResolvedValue([]) },
      geoUnit: { findMany: vi.fn().mockResolvedValue([]) },
      callLog: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);
    const reportData = await dataSvc.getReportData("MONTHLY", "2026-11");

    await expect(
      csvSvc.generateCsv(reportData, { id: "admin-1", roles: ["admin"] }),
    ).rejects.toThrow("Audit down");

    const prisma: any = {
      reviewPack: {
        create: vi.fn().mockResolvedValue({ id: "pack-1" }),
      },
      pointLedger: { groupBy: vi.fn().mockResolvedValue([]) },
      profile: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const packSvc = new ReviewPackService(
      prisma,
      {
        getPeriodicKeys: vi.fn().mockReturnValue({ termesterKey: "2026-T3" }),
        getTermesterLabelBn: vi.fn().mockReturnValue("২০২৬ টি-৩"),
      } as any,
      {
        getReportData: vi.fn().mockResolvedValue(reportData),
      } as any,
      {
        generateReviewPackPdf: vi.fn().mockResolvedValue(Buffer.from("pdf")),
      } as any,
      auditService,
    );
    await expect(packSvc.generateReviewPack("2026-T3")).rejects.toThrow(
      "Audit down",
    );
  });

  it("4. PaymentService.processRefund & CertificateService.issueCertificatesForOnlineAttendees fail closed on audit DB failure", async () => {
    const audit: any = {
      logAction: vi
        .fn()
        .mockRejectedValue(new InternalServerErrorException("Audit fail")),
    };
    const prisma: any = {
      paymentTransaction: {
        findFirst: vi.fn().mockResolvedValue({
          id: "tx-row-1",
          transactionId: "ASF-PAY-1",
          status: PaymentStatus.PAID,
          amount: 100,
          gateway: PaymentGateway.SSLCOMMERZ,
          submissionId: "sub-1",
          profile: { mobile: "+8801700000001" },
          gatewayMeta: {},
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      checkIn: { findMany: vi.fn().mockResolvedValue([]) },
      eventInvitation: { findMany: vi.fn().mockResolvedValue([]) },
      event: {
        findUnique: vi.fn().mockResolvedValue({
          id: "evt-1",
          title: "Online",
          state: "COMPLETED",
        }),
      },
      attendance: {
        findMany: vi.fn().mockResolvedValue([
          {
            profileId: "prof-1",
            status: "PRESENT",
            profile: { id: "prof-1", name: "Test" },
          },
        ]),
      },
      formSubmission: {
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockResolvedValue({}),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        count: vi.fn().mockResolvedValue(0),
      },
      certificateTemplate: {
        findFirst: vi.fn().mockResolvedValue({
          id: "tpl-1",
          wording: "Cert {{event_title}}",
          signatoryName: "Chair",
          signatoryTitle: "Title",
        }),
        create: vi.fn().mockResolvedValue({ id: "tpl-1" }),
      },
    };
    const paySvc = new PaymentService(
      prisma,
      { send: vi.fn().mockResolvedValue({}) } as any,
      audit,
    );
    await expect(
      paySvc.processRefund("ASF-PAY-1", { reason: "Refund" }, "admin-1"),
    ).rejects.toThrow("Audit fail");

    const certSvc = new CertificateService(
      prisma,
      { generateCertificatePdf: vi.fn() } as any,
      undefined,
      audit,
    );
    await expect(
      certSvc.issueCertificatesForOnlineAttendees("evt-1", "admin-1"),
    ).rejects.toThrow("Audit fail");
  });

  it("5. OtpService retries & spools durable JSONL on otpAuditLog failure, and rejects when SMS dispatch fails", async () => {
    const prisma: any = {
      profile: {
        findUnique: vi.fn().mockResolvedValue({
          id: "p1",
          mobile: "+8801712345678",
          status: "ACTIVE",
          is_verified_imam: true,
          portal_enabled: true,
        }),
      },
      oTP: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: "otp-1" }),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      otpAuditLog: {
        create: vi.fn().mockRejectedValue(new Error("OTP Audit DB down")),
      },
    };
    const notificationSvc: any = {
      sendSmsBulk: vi.fn().mockRejectedValue(new Error("SMS Gateway 502")),
    };
    const redis = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue("OK"),
      incr: vi.fn().mockResolvedValue(1),
      del: vi.fn().mockResolvedValue(1),
    } as any;

    const svc = new OtpService(prisma, {} as any, redis, notificationSvc);

    await expect(
      svc.sendOtp("+8801712345678", "127.0.0.1", "AUTH", "ua"),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(notificationSvc.sendSmsBulk).toHaveBeenCalledTimes(2);

    const { resolveLogFallbackDir } = await import("../utils/retry.util");
    const logFile = path.join(
      resolveLogFallbackDir(),
      "otp-audit-fallback.jsonl",
    );
    const sizeBefore = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;
    await expect(
      svc.auditLog("+8801712345678", "OTP_SENT", "127.0.0.1"),
    ).rejects.toThrow(InternalServerErrorException);
    expect(prisma.otpAuditLog.create).toHaveBeenCalledTimes(3);
    expect(fs.statSync(logFile).size).toBeGreaterThan(sizeBefore);
  });

  it("6. NotificationService fails closed on opt-out lookup DB outage & queue enqueue failure", async () => {
    const prisma: any = {
      profile: {
        findUnique: vi.fn().mockRejectedValue(new Error("Profile DB error")),
      },
      notificationLog: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "n1" }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const queue: any = {
      add: vi.fn().mockRejectedValue(new Error("Redis down")),
    };
    const templateSvc: any = {
      getTemplate: vi.fn().mockResolvedValue({ body: "Hi" }),
      resolveVariables: vi.fn().mockReturnValue("Hi"),
    };

    const svc = new NotificationService(queue, prisma, templateSvc);

    await expect(
      svc.send(
        { to: "+8801712345678", templateId: "T1", variables: {} },
        { channel: NotificationChannel.SMS, priority: "normal" },
      ),
    ).rejects.toThrow("Profile DB error");
    expect(prisma.profile.findUnique).toHaveBeenCalledTimes(3);

    await expect(
      svc.send(
        {
          to: "+8801712345678",
          templateId: "T1",
          variables: {},
        },
        {
          channel: NotificationChannel.SMS,
          priority: "emergency",
          idempotencyKey: "k-fail-1",
        },
      ),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(queue.add).toHaveBeenCalledTimes(3);
    expect(prisma.notificationLog.updateMany).toHaveBeenCalledWith({
      where: { idempotencyKey: "k-fail-1" },
      data: { status: "FAILED" },
    });
  });

  it("7. ActivitySubmissionService & MagicLinkService fail loudly on points award or red_flag update DB errors", async () => {
    const actPrisma: any = {
      profile: {
        findUnique: vi.fn().mockResolvedValue({ id: "p1", name: "Imam" }),
        update: vi.fn().mockRejectedValue(new Error("Profile write failed")),
      },
      activityTypeConfig: {
        findUnique: vi.fn().mockResolvedValue({
          code: "KHUTBA",
          name: "Khutba",
          nameBn: "খুতবা",
          points: 5,
          active: true,
        }),
      },
      activitySubmission: {
        create: vi
          .fn()
          .mockResolvedValue({ id: "sub-1", createdAt: new Date() }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ id: "sub-1" }),
      },
      submissionPhoto: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: "sp-1" }),
      },
      $transaction: vi.fn(async (cb: any) => cb(actPrisma)),
    };
    const pointsSvc: any = {
      awardPoints: vi.fn().mockRejectedValue(new Error("Points Ledger lock")),
    };
    const imgSvc: any = {
      validateImage: vi.fn().mockResolvedValue({
        isValid: true,
        format: "jpeg",
        width: 100,
        height: 100,
      }),
      sanitizeImage: vi
        .fn()
        .mockResolvedValue(Buffer.from("/9j/4AAQ", "base64")),
      computePerceptualHash: vi.fn().mockResolvedValue("0000"),
      checkDuplicateHash: vi.fn().mockResolvedValue(false),
    };
    const actSvc = new ActivitySubmissionService(
      actPrisma,
      imgSvc,
      pointsSvc,
      {
        inspectMagicLink: vi
          .fn()
          .mockResolvedValue({ valid: true, profileId: "p1", metadata: {} }),
      } as any,
      { logAction: vi.fn().mockResolvedValue({}) } as any,
      undefined,
      undefined,
      {
        putObject: vi.fn().mockResolvedValue({ url: "/uploads/p.jpg" }),
      } as any,
    );

    await expect(
      actSvc.submitViaMagicLink({
        token: "tok-1",
        activityCode: "KHUTBA",
        photos: [{ data: "data:image/jpeg;base64,/9j/4AAQ" }],
      } as any),
    ).rejects.toThrow("Points Ledger lock");
    expect(pointsSvc.awardPoints).toHaveBeenCalledTimes(3);

    pointsSvc.awardPoints.mockResolvedValue({ points: 5 });
    await expect(
      actSvc.submitViaMagicLink({
        token: "tok-2",
        activityCode: "KHUTBA",
        photos: [{ data: "data:image/jpeg;base64,/9j/4AAQ" }],
      } as any),
    ).rejects.toThrow("Profile write failed");
    expect(actPrisma.profile.update).toHaveBeenCalledTimes(3);

    const mlPrisma: any = {
      magicLink: {
        findUnique: vi.fn().mockResolvedValue({
          id: "ml-1",
          tokenHash: "h",
          used: false,
          isSingleUse: false,
          expiresAt: new Date(Date.now() + 60000),
          profileId: "p1",
          purpose: "ACTION",
          scope: "REPORT_UPLOAD",
          metadata: {},
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      profile: {
        update: vi.fn().mockRejectedValue(new Error("ML Profile write failed")),
      },
    };
    const mlSvc = new MagicLinkService(
      mlPrisma,
      {} as any,
      {} as any,
      new RedisServiceStub() as any,
    );
    await expect(
      mlSvc.consumeMagicLink({
        token: "a".repeat(32),
        expectedScope: "REPORT_UPLOAD",
      } as any),
    ).rejects.toThrow("ML Profile write failed");
    expect(mlPrisma.profile.update).toHaveBeenCalledTimes(3);
  });

  it("8. OnlineSessionService, EncryptionService, ResourceService, AutomationService & TraineeService fail closed instead of swallowing errors", async () => {
    const enc = new EncryptionService();
    const cipher = enc.encrypt("JBSWY3DPEHPK3PXP");
    const tampered = `${cipher.slice(0, -2)}00`;
    expect(() => enc.decrypt(tampered)).toThrow(/Decryption failed/);

    const sessionSvc = new OnlineSessionService(
      {
        classSession: {
          findUnique: vi.fn().mockResolvedValue({
            id: "s1",
            title: "Session",
            startTime: new Date(),
            meetingUrl: "https://zoom.us/j/123",
            audienceFilter: {},
          }),
        },
        profile: {
          findMany: vi
            .fn()
            .mockResolvedValue([{ id: "p1", mobile: "+8801700000001" }]),
        },
      } as any,
      {
        buildWhereClause: vi.fn().mockReturnValue({}),
      } as any,
      {
        createMagicLink: vi.fn().mockRejectedValue(new Error("Link DB err")),
      } as any,
      { send: vi.fn() } as any,
    );
    await expect(sessionSvc.dispatchSessionLinks("s1")).rejects.toThrow(
      ServiceUnavailableException,
    );

    const autoPrisma: any = {
      setting: {
        findUnique: vi.fn().mockRejectedValue(new Error("Settings DB down")),
      },
    };
    const autoSvc = new AutomationService(
      autoPrisma,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { add: vi.fn() } as any,
    );
    const ks = await autoSvc.getKillSwitchStatus();
    expect(ks.active).toBe(true);
    expect(ks.reason).toContain("FAIL-SAFE");

    const resPrisma: any = {
      resource: {
        findUnique: vi.fn().mockResolvedValue({
          id: "res-1",
          title: "PDF",
          topic: "T",
          isPublished: true,
          fileUrl: "/uploads/test.pdf",
          audienceCriteria: {},
        }),
      },
      notificationLog: {
        create: vi.fn().mockRejectedValue(new Error("NotifLog DB failure")),
      },
    };
    const resSvc = new ResourceService(
      resPrisma,
      {
        generateSignedUrl: vi
          .fn()
          .mockReturnValue({ signedUrl: "https://sig" }),
      } as any,
      {
        findTargetProfiles: vi
          .fn()
          .mockResolvedValue([{ id: "p1", mobile: "+8801700000001" }]),
      } as any,
      {} as any,
      {} as any,
      undefined,
      undefined,
    );
    await expect(resSvc.notifyAudience("res-1")).rejects.toThrow(
      "NotifLog DB failure",
    );

    const trPrisma: any = {
      profile: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: "p1", metadata: {}, points: 0 }),
        update: vi.fn().mockResolvedValue({}),
      },
      activitySubmission: {
        create: vi.fn().mockRejectedValue(new Error("Activity sync DB down")),
      },
    };
    const trSvc = new TraineeService(trPrisma);
    await expect(
      trSvc.submitFieldWork("p1", {
        month: "2026-11",
        masjid: "Baitul Mukarram",
        activityType: "খুতবা",
        attendeesCount: 100,
        activityDetails: "Khutba delivered",
      }),
    ).rejects.toThrow("Activity sync DB down");
    expect(trPrisma.activitySubmission.create).toHaveBeenCalledTimes(3);
  });

  it("9. StarRatingService, RetentionService & CheckInService fail closed on DB/downstream outage", async () => {
    const ratingPrisma: any = {
      ratingBandingConfig: {
        findFirst: vi.fn().mockRejectedValue(new Error("Banding DB down")),
      },
    };
    const ratingSvc = new StarRatingService(ratingPrisma, {} as any);
    await expect(ratingSvc.getBandingRules()).rejects.toThrow(
      "Banding DB down",
    );
    expect(ratingPrisma.ratingBandingConfig.findFirst).toHaveBeenCalledTimes(3);

    const retentionPrisma: any = {
      retentionSetting: {
        findFirst: vi.fn().mockRejectedValue(new Error("Retention DB down")),
      },
    };
    const retentionSvc = new RetentionService(retentionPrisma, {} as any);
    await expect(retentionSvc.getSetting()).rejects.toThrow(
      "Retention DB down",
    );
    expect(retentionPrisma.retentionSetting.findFirst).toHaveBeenCalledTimes(3);

    const checkInPrisma: any = {
      checkIn: { count: vi.fn().mockResolvedValue(2) },
      event: { update: vi.fn().mockResolvedValue({ id: "evt-1" }) },
    };
    const certSvc: any = {
      bulkIssueEventCertificates: vi
        .fn()
        .mockRejectedValue(new Error("Cert engine down")),
    };
    const checkInSvc = new CheckInService(checkInPrisma, certSvc, undefined);
    await expect(checkInSvc.completeEvent("evt-1")).rejects.toThrow(
      "Cert engine down",
    );
    expect(certSvc.bulkIssueEventCertificates).toHaveBeenCalledTimes(2);
  });
});

class RedisServiceStub {
  async get() {
    return null;
  }
  async set() {
    return "OK";
  }
  async incr() {
    return 1;
  }
  async del() {
    return 1;
  }
}
