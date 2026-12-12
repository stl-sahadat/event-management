// Test Suite: Automation Admin Console, Monitoring & Operational Controls (Phase 5.5)
// Purpose: Exhaustive testing of Kill Switch, Quiet Hours, Channel Preferences, Drill-down, Retries, Dashboard, and Alerts

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AutomationService } from "../automation.service";
import { AutomationController } from "../automation.controller";
import { AudienceBuilderService } from "../audience-builder.service";
import { AutomationTemplateService } from "../automation-template.service";
import { AutomationSchedulerService } from "../automation-scheduler.service";
import { AutomationHijriService } from "../automation-hijri.service";
import { AutomationSimulationService } from "../automation-simulation.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { NotificationService } from "../../notification/notification.service";
import { Queue } from "bullmq";
import { AutomationRunStatus, ExecutionLogStatus } from "@prisma/client";
import { BadRequestException } from "@nestjs/common";

describe("Automation Admin Console & Controls Suite", () => {
  let service: AutomationService;
  let controller: AutomationController;
  let prisma: PrismaService;
  let audit: AuditService;
  let notificationService: NotificationService;
  let audienceBuilder: AudienceBuilderService;
  let templateService: AutomationTemplateService;
  let schedulerService: AutomationSchedulerService;
  let hijriService: AutomationHijriService;
  let simulationService: AutomationSimulationService;
  let queue: Queue;

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.setSystemTime(new Date("2026-11-23T14:00:00+06:00"));
    prisma = {
      setting: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      automationJob: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      automationJobRun: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      automationExecutionLog: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      automationAlert: {
        create: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
    } as any;

    audit = { logAction: vi.fn() } as any;
    notificationService = { send: vi.fn() } as any;
    queue = { add: vi.fn() } as any;

    audienceBuilder = new AudienceBuilderService(prisma);
    templateService = new AutomationTemplateService();
    hijriService = new AutomationHijriService(prisma, audit);
    schedulerService = new AutomationSchedulerService(hijriService, prisma);
    simulationService = new AutomationSimulationService(hijriService);

    service = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    controller = new AutomationController(
      service,
      hijriService,
      schedulerService,
      simulationService,
    );
  });

  describe("1. Global Kill Switch State & Enforcement", () => {
    it("should return inactive by default when no setting exists", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);
      const status = await service.getKillSwitchStatus();
      expect(status.active).toBe(false);
      expect(await service.isKillSwitchActive()).toBe(false);
    });

    it("should activate kill switch, create setting, audit log, and create critical alert", async () => {
      (prisma.setting.upsert as any).mockResolvedValue({});
      (prisma.automationAlert.create as any).mockResolvedValue({
        id: "alert-1",
      });

      const result = await service.setKillSwitchStatus(
        true,
        "জরুরি রক্ষণাবেক্ষণ",
        "admin-01",
      );
      expect(result.active).toBe(true);
      expect(result.reason).toBe("জরুরি রক্ষণাবেক্ষণ");
      expect(result.updatedBy).toBe("admin-01");

      expect(prisma.setting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: "automation_kill_switch" },
        }),
      );
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-01",
        "SET_AUTOMATION_KILL_SWITCH",
        expect.objectContaining({ active: true }),
      );
      expect(prisma.automationAlert.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            severity: "CRITICAL",
          }),
        }),
      );
    });

    it("should reject triggerRun when kill switch is active", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "automation_kill_switch",
        value: JSON.stringify({ active: true, reason: "Halted" }),
      });

      await expect(service.triggerRun("job-1")).rejects.toThrow(
        BadRequestException,
      );
    });

    it("should pause executeRun when kill switch is active without dispatching", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "automation_kill_switch",
        value: JSON.stringify({ active: true, reason: "Halted" }),
      });

      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-ks-1",
        status: AutomationRunStatus.QUEUED,
        job: {
          id: "job-1",
          name: "J-1 Weekly Khutba",
          channels: ["SMS"],
          audienceConfig: { all: true },
        },
      });
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-ks-1",
        status: AutomationRunStatus.PAUSED,
      });

      const res = await service.executeRun("run-ks-1");
      expect(prisma.automationJobRun.update).toHaveBeenCalledWith({
        where: { id: "run-ks-1" },
        data: { status: AutomationRunStatus.PAUSED },
      });
      expect(notificationService.send).not.toHaveBeenCalled();
    });
  });

  describe("2. Asia/Dhaka Quiet Hours Evaluator", () => {
    it("should return default config (22:00-06:00, enabled: true)", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);
      const config = await service.getQuietHoursConfig();
      expect(config.enabled).toBe(true);
      expect(config.start).toBe("22:00");
      expect(config.end).toBe("06:00");
    });

    it("should accurately determine active quiet hours in Asia/Dhaka (UTC+6)", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "automation_quiet_hours",
        value: JSON.stringify({ enabled: true, start: "22:00", end: "06:00" }),
      });

      // 23:30 Dhaka time = 17:30 UTC
      const nightTime = new Date("2026-11-22T17:30:00.000Z");
      expect(await service.isQuietHoursActive(nightTime)).toBe(true);

      // 03:00 Dhaka time = 21:00 UTC previous day
      const earlyMorningTime = new Date("2026-11-21T21:00:00.000Z");
      expect(await service.isQuietHoursActive(earlyMorningTime)).toBe(true);

      // 14:00 Dhaka time = 08:00 UTC
      const daytime = new Date("2026-11-22T08:00:00.000Z");
      expect(await service.isQuietHoursActive(daytime)).toBe(false);
    });

    it("should defer non-emergency job during quiet hours", async () => {
      // Mock quiet hours active
      (prisma.setting.findUnique as any).mockImplementation(
        ({ where }: any) => {
          if (where.key === "automation_kill_switch")
            return Promise.resolve(null);
          if (where.key === "automation_quiet_hours") {
            return Promise.resolve({
              key: "automation_quiet_hours",
              value: JSON.stringify({
                enabled: true,
                start: "00:00",
                end: "23:59",
              }), // 24h quiet for test
            });
          }
          return Promise.resolve(null);
        },
      );

      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-qh-1",
        status: AutomationRunStatus.QUEUED,
        job: {
          id: "job-1",
          name: "J-1 Weekly Khutba",
          channels: ["SMS"],
          audienceConfig: { all: true },
        },
      });
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-qh-1",
        status: AutomationRunStatus.PAUSED,
      });

      await service.executeRun("run-qh-1");
      expect(prisma.automationJobRun.update).toHaveBeenCalledWith({
        where: { id: "run-qh-1" },
        data: { status: AutomationRunStatus.PAUSED },
      });
      expect(notificationService.send).not.toHaveBeenCalled();
    });

    it("should bypass quiet hours for emergency jobs", async () => {
      // 24h quiet hours
      (prisma.setting.findUnique as any).mockImplementation(
        ({ where }: any) => {
          if (where.key === "automation_kill_switch")
            return Promise.resolve(null);
          if (where.key === "automation_quiet_hours") {
            return Promise.resolve({
              key: "automation_quiet_hours",
              value: JSON.stringify({
                enabled: true,
                start: "00:00",
                end: "23:59",
              }),
            });
          }
          return Promise.resolve(null);
        },
      );

      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-em-1",
        period: "2026-11-22",
        status: AutomationRunStatus.QUEUED,
        job: {
          id: "job-em",
          name: "জরুরি বন্যা সতর্কতা ও ত্রাণ কার্যক্রম (Emergency Relief)",
          channels: ["SMS"],
          template: { body: "জরুরি বার্তা: {name}" },
          audienceConfig: { all: true },
        },
      });
      (prisma.profile.findMany as any).mockResolvedValue([
        {
          id: "p-em-1",
          name: "ইমাম রফিকুল",
          mobile: "+8801700000001",
          metadata: {},
        },
      ]);
      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(null);
      (prisma.automationExecutionLog.upsert as any).mockResolvedValue({
        id: "log-em-1",
      });
      (prisma.automationExecutionLog.update as any).mockResolvedValue({});
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-em-1",
        status: AutomationRunStatus.COMPLETED,
      });
      (prisma.automationJob.update as any).mockResolvedValue({});
      (prisma.automationExecutionLog.count as any).mockImplementation(
        async ({ where }: any) => {
          if (where.status === "SENT") return 1;
          return 0;
        },
      );

      await service.executeRun("run-em-1");
      expect(notificationService.send).toHaveBeenCalledTimes(1);
    });
  });

  describe("3. Profile Notification Preferences & Opt-out", () => {
    it("should retrieve and update profile preferences", async () => {
      (prisma.profile.findUnique as any).mockResolvedValue({
        id: "prof-1",
        metadata: {
          notificationPreferences: {
            sms: true,
            email: false,
            push: true,
            optedOut: false,
          },
        },
      });

      const prefs = await service.getProfilePreferences("prof-1");
      expect(prefs.sms).toBe(true);
      expect(prefs.email).toBe(false);
      expect(prefs.optedOut).toBe(false);

      (prisma.profile.update as any).mockResolvedValue({});
      const updated = await service.setProfilePreferences(
        "prof-1",
        { optedOut: true },
        "admin-user",
      );
      expect(updated.optedOut).toBe(true);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-user",
        "UPDATE_PROFILE_NOTIFICATION_PREFERENCES",
        expect.anything(),
      );
    });

    it("should skip recipients with optedOut: true during run execution", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-opt-1",
        period: "2026-11-22",
        status: AutomationRunStatus.QUEUED,
        job: {
          id: "job-1",
          name: "J-1 Weekly Khutba",
          channels: ["SMS"],
          template: { body: "জুমার খুতবা: {name}" },
          audienceConfig: { all: true },
        },
      });

      (prisma.profile.findMany as any).mockResolvedValue([
        {
          id: "p-optout",
          name: "ইমাম আব্দুল্লাহ",
          mobile: "+8801700000001",
          metadata: { notificationPreferences: { optedOut: true } },
        },
        {
          id: "p-active",
          name: "ইমাম মাহবুব",
          mobile: "+8801700000002",
          metadata: { notificationPreferences: { optedOut: false, sms: true } },
        },
      ]);

      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(null);
      (prisma.automationExecutionLog.upsert as any).mockResolvedValue({
        id: "log-1",
      });
      (prisma.automationExecutionLog.update as any).mockResolvedValue({});
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-opt-1",
        status: AutomationRunStatus.COMPLETED,
      });
      (prisma.automationJob.update as any).mockResolvedValue({});
      (prisma.automationExecutionLog.count as any).mockImplementation(
        async ({ where }: any) => {
          if (where.status === "SENT") return 1;
          return 0;
        },
      );

      await service.executeRun("run-opt-1");

      // Only p-active should receive SMS
      expect(notificationService.send).toHaveBeenCalledTimes(1);
      expect(notificationService.send).toHaveBeenCalledWith(
        expect.objectContaining({ to: "+8801700000002" }),
        expect.anything(),
      );

      // p-optout should be recorded as SKIPPED
      expect(prisma.automationExecutionLog.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.anything(),
          create: expect.objectContaining({
            profileId: "p-optout",
            status: ExecutionLogStatus.SKIPPED,
            error: "Profile opted out of notifications",
          }),
        }),
      );
    });
  });

  describe("4. Run Drill-Down & 30-Second Tuesday Khutba Audit", () => {
    it("should return detailed execution logs with profile details, deliveryRate, and clickRate", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-khutba-1",
        jobId: "job-khutba",
        period: "2026-11-24",
        status: AutomationRunStatus.COMPLETED,
        audienceSize: 100,
        sentCount: 95,
        failedCount: 5,
        clickedCount: 65,
        estimatedCost: 47.5,
        startedAt: new Date("2026-11-24T09:00:00Z"),
        completedAt: new Date("2026-11-24T09:02:00Z"),
        job: { id: "job-khutba", name: "J-1 Weekly Khutba", channels: ["SMS"] },
      });

      const mockLogs = [
        {
          id: "log-1",
          profileId: "prof-1",
          recipient: "+8801700000001",
          channel: "SMS",
          status: ExecutionLogStatus.SENT,
          cost: 0.5,
          sentAt: new Date("2026-11-24T09:00:10Z"),
          clickedAt: new Date("2026-11-24T09:05:30Z"),
          createdAt: new Date("2026-11-24T09:00:05Z"),
          profile: {
            id: "prof-1",
            name: "মাওলানা মাহমুদ",
            mobile: "+8801700000001",
            category: "IMAM",
            district: { name: "Dhaka", nameBn: "ঢাকা" },
          },
        },
      ];

      (prisma.automationExecutionLog.count as any).mockImplementation(
        async ({ where }: any) => {
          if (where.status === "SENT") return 95;
          if (where.status === "FAILED") return 5;
          return 1;
        },
      );
      (prisma.automationExecutionLog.findMany as any).mockResolvedValue(
        mockLogs,
      );

      const drilldown = await service.getRunDrilldown("run-khutba-1", {
        clickedOnly: true,
        page: 1,
        limit: 50,
      });

      expect(drilldown.run.jobName).toBe("J-1 Weekly Khutba");
      expect(drilldown.run.deliveryRate).toBe(95.0);
      expect(drilldown.run.clickRate).toBe(68.4); // 65 / 95 * 100
      expect(drilldown.items.length).toBe(1);
      expect(drilldown.items[0].profileName).toBe("মাওলানা মাহমুদ");
      expect(drilldown.items[0].district).toBe("ঢাকা");
      expect(drilldown.items[0].clickedAt).toBeDefined();
    });

    it("should filter by search query for specific mobile number or name", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-khutba-1",
        jobId: "job-khutba",
        period: "2026-11-24",
        status: AutomationRunStatus.COMPLETED,
        audienceSize: 10,
        sentCount: 10,
        failedCount: 0,
        clickedCount: 5,
        estimatedCost: 5.0,
        job: { id: "job-khutba", name: "J-1 Weekly Khutba", channels: ["SMS"] },
      });

      (prisma.automationExecutionLog.count as any).mockResolvedValue(1);
      (prisma.automationExecutionLog.findMany as any).mockResolvedValue([]);

      await service.getRunDrilldown("run-khutba-1", { search: "01700000001" });

      expect(prisma.automationExecutionLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            runId: "run-khutba-1",
            OR: expect.arrayContaining([
              { recipient: { contains: "01700000001", mode: "insensitive" } },
            ]),
          }),
        }),
      );
    });
  });

  describe("5. Failed Deliveries Retry Engine", () => {
    it("should retry only FAILED execution logs and update run status", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-retry-1",
        jobId: "job-1",
        period: "2026-11-22",
        status: AutomationRunStatus.COMPLETED,
        job: { id: "job-1", name: "Weekly Reminder" },
      });

      const failedLogs = [
        {
          id: "log-failed-1",
          profileId: "prof-fail-1",
          recipient: "+8801700000009",
          channel: "SMS",
          messageContent: "অনুস্মারক বার্তা",
          status: ExecutionLogStatus.FAILED,
          profile: { id: "prof-fail-1", name: "ব্যর্থ প্রাপক" },
        },
      ];

      (prisma.automationExecutionLog.findMany as any).mockResolvedValue(
        failedLogs,
      );
      (prisma.automationExecutionLog.update as any).mockResolvedValue({});
      (prisma.automationJobRun.update as any).mockResolvedValue({});
      (prisma.automationExecutionLog.count as any).mockImplementation(
        async ({ where }: any) => {
          if (where.status === "SENT") return 1;
          if (where.status === "FAILED") return 0;
          return 0;
        },
      );

      const result = await service.retryFailedRunDeliveries(
        "run-retry-1",
        "admin-retry",
      );
      expect(result.retriedCount).toBe(1);
      expect(result.succeededCount).toBe(1);
      expect(result.failedCount).toBe(0);

      expect(notificationService.send).toHaveBeenCalledTimes(1);
      expect(prisma.automationExecutionLog.update).toHaveBeenCalledWith({
        where: { id: "log-failed-1" },
        data: expect.objectContaining({
          status: ExecutionLogStatus.SENT,
          error: null,
        }),
      });
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-retry",
        "RETRY_AUTOMATION_FAILED_DELIVERIES",
        expect.objectContaining({
          runId: "run-retry-1",
          retriedCount: 1,
          succeededCount: 1,
          stillFailedCount: 0,
        }),
      );
    });

    it("should handle scenario where there are no failed deliveries", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-retry-2",
        job: { id: "job-1" },
      });
      (prisma.automationExecutionLog.findMany as any).mockResolvedValue([]);

      const result = await service.retryFailedRunDeliveries("run-retry-2");
      expect(result.retriedCount).toBe(0);
      expect(result.message).toContain("No failed deliveries");
      expect(notificationService.send).not.toHaveBeenCalled();
    });

    it("should atomically claim failed logs and prevent double-send when two retries run concurrently", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-concurrent-retry",
        jobId: "job-1",
        period: "2026-11-22",
        status: AutomationRunStatus.COMPLETED,
        job: { id: "job-1", name: "Weekly Reminder" },
      });

      const failedLog = {
        id: "log-failed-concurrent",
        profileId: "prof-fail-concurrent",
        recipient: "+8801700000099",
        channel: "SMS",
        messageContent: "একবারই যাওয়ার কথা",
        status: ExecutionLogStatus.FAILED,
        profile: { id: "prof-fail-concurrent", name: "কনকারেন্ট প্রাপক" },
      };

      (prisma.automationExecutionLog.findMany as any).mockResolvedValue([
        failedLog,
      ]);

      // Atomic claim via updateMany: first call claims 1 record, second call claims 0 records
      let claimCall = 0;
      (prisma.automationExecutionLog.updateMany as any) = vi
        .fn()
        .mockImplementation(async ({ where }: any) => {
          if (where.status === ExecutionLogStatus.FAILED) {
            claimCall++;
            return { count: claimCall === 1 ? 1 : 0 };
          }
          return { count: 1 };
        });
      (prisma.automationExecutionLog.update as any).mockResolvedValue({});
      (prisma.automationJobRun.update as any).mockResolvedValue({});
      (prisma.automationExecutionLog.count as any).mockResolvedValue(1);

      // Run two retries concurrently
      const [res1, res2] = await Promise.all([
        service.retryFailedRunDeliveries("run-concurrent-retry", "admin-1"),
        service.retryFailedRunDeliveries("run-concurrent-retry", "admin-2"),
      ]);

      // Exactly ONE SMS must be dispatched across both concurrent retry requests!
      expect(notificationService.send).toHaveBeenCalledTimes(1);
      expect(res1.succeededCount + res2.succeededCount).toBe(1);
    });
  });

  describe("6. Automation Dashboard Aggregator", () => {
    it("should calculate aggregate KPIs, job performance cards, and status flags", async () => {
      (prisma.automationJob.count as any).mockResolvedValue(10);
      (prisma.setting.findUnique as any).mockResolvedValue(null); // Kill switch inactive

      (prisma.automationJobRun.findMany as any).mockResolvedValue([
        {
          id: "run-today-1",
          sentCount: 50,
          failedCount: 2,
          clickedCount: 25,
          estimatedCost: 26.0,
        },
        {
          id: "run-today-2",
          sentCount: 30,
          failedCount: 0,
          clickedCount: 15,
          estimatedCost: 15.0,
        },
      ]);

      (prisma.automationJob.findMany as any).mockResolvedValue([
        {
          id: "job-1",
          name: "J-1 Weekly Khutba",
          description: "মঙ্গলবার জুমার খুতবা",
          scheduleType: "CRON",
          cronExpression: "0 9 * * 2",
          enabled: true,
          nextRunAt: new Date("2026-11-24T03:00:00Z"),
          lastRunAt: new Date("2026-11-17T03:00:00Z"),
          runs: [
            {
              id: "run-j1-last",
              period: "2026-11-17",
              status: AutomationRunStatus.COMPLETED,
              audienceSize: 50,
              sentCount: 50,
              failedCount: 0,
              clickedCount: 40,
              estimatedCost: 25.0,
            },
          ],
        },
      ]);

      const dashboard = await service.getAutomationDashboard();
      expect(dashboard.kpis.totalActiveJobs).toBe(10);
      expect(dashboard.kpis.totalRunsToday).toBe(2);
      expect(dashboard.kpis.sentToday).toBe(80);
      expect(dashboard.kpis.failedToday).toBe(2);
      expect(dashboard.kpis.averageClickRate).toBe(50.0); // 40 / 80 * 100
      expect(dashboard.kpis.totalCostToday).toBe(41.0);
      expect(dashboard.kpis.killSwitchActive).toBe(false);

      expect(dashboard.jobs.length).toBe(1);
      expect(dashboard.jobs[0].name).toBe("J-1 Weekly Khutba");
      expect(dashboard.jobs[0].deliveryRate).toBe(100.0);
      expect(dashboard.jobs[0].clickRate).toBe(80.0);
    });
  });

  describe("7. Incident Alert Engine & Thresholds", () => {
    it("should trigger alert on audience spike > 5,000 in triggerRun", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);
      (prisma.automationJob.findUnique as any).mockResolvedValue({
        id: "job-huge",
        name: "Mass Announcement",
        scheduleType: "CRON",
        channels: ["SMS"],
        template: { body: "Message" },
        audienceConfig: { all: true },
      });
      (prisma.automationJobRun.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findMany as any).mockResolvedValue(
        Array.from({ length: 5001 }, (_, i) => ({
          id: `p-${i}`,
          mobile: "+8801700000000",
        })),
      );
      (prisma.automationJobRun.create as any).mockResolvedValue({
        id: "run-spike",
      });
      (prisma.automationAlert.create as any).mockResolvedValue({
        id: "alert-spike",
      });

      await service.triggerRun("job-huge");
      expect(prisma.automationAlert.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            severity: "WARNING",
            message: expect.stringContaining("অস্বাভাবিক শ্রোতাদল স্পাইক"),
          }),
        }),
      );
    });

    it("should list alerts and resolve alert with audit logging", async () => {
      (prisma.automationAlert.findMany as any).mockResolvedValue([
        { id: "alt-1", message: "Delivery failed", resolved: false },
      ]);
      (prisma.automationAlert.update as any).mockResolvedValue({
        id: "alt-1",
        resolved: true,
      });

      const alerts = await service.listAlerts(false);
      expect(alerts.length).toBe(1);

      const resolved = await service.resolveAlert("alt-1", "admin-resolver");
      expect(resolved.resolved).toBe(true);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-resolver",
        "RESOLVE_AUTOMATION_ALERT",
        { alertId: "alt-1" },
      );
    });
  });

  describe("8. REST Controller API Contract Verification", () => {
    it("should call getAutomationDashboard via controller GET /dashboard", async () => {
      const spy = vi
        .spyOn(service, "getAutomationDashboard")
        .mockResolvedValue({
          kpis: {
            totalActiveJobs: 5,
            totalRunsToday: 1,
            sentToday: 10,
            failedToday: 0,
            averageClickRate: 100,
            totalCostToday: 5,
            killSwitchActive: false,
            quietHoursActive: false,
          },
          jobs: [],
        });

      const res = await controller.getDashboard();
      expect(spy).toHaveBeenCalled();
      expect(res.kpis.totalActiveJobs).toBe(5);
    });

    it("should toggle kill switch via controller POST /kill-switch", async () => {
      const spy = vi.spyOn(service, "setKillSwitchStatus").mockResolvedValue({
        active: true,
        reason: "Test",
        updatedBy: "admin-1",
        updatedAt: new Date().toISOString(),
      });

      const res = await controller.toggleKillSwitch(
        { active: true, reason: "Test" },
        { user: { userId: "admin-1" } },
      );
      expect(spy).toHaveBeenCalledWith(true, "Test", "admin-1");
      expect(res.active).toBe(true);
    });

    it("should drill down run via controller GET /runs/:id/drilldown", async () => {
      const spy = vi.spyOn(service, "getRunDrilldown").mockResolvedValue({
        run: {} as any,
        summary: {} as any,
        items: [],
        pagination: { total: 0, page: 1, limit: 50, totalPages: 0 },
      });

      await controller.getRunDrilldown(
        "run-123",
        "SENT",
        "017",
        "true",
        "1",
        "20",
      );
      expect(spy).toHaveBeenCalledWith("run-123", {
        status: "SENT",
        search: "017",
        clickedOnly: true,
        page: 1,
        limit: 20,
      });
    });

    it("should retry failed deliveries via controller POST /runs/:id/retry", async () => {
      const spy = vi
        .spyOn(service, "retryFailedRunDeliveries")
        .mockResolvedValue({
          retriedCount: 2,
          succeededCount: 2,
          failedCount: 0,
        });

      const res = await controller.retryRunFailed("run-123", {
        user: { userId: "admin-1" },
      });
      expect(spy).toHaveBeenCalledWith("run-123", "admin-1");
      expect(res.succeededCount).toBe(2);
    });
  });
});
