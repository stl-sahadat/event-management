// Test Suite: Automation Run Pipeline (Plan -> Preview -> Send -> Collect)
// Purpose: Full pipeline test covering job CRUD, dry-run simulation, execution, pause/resume, and failure alerting

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AutomationService } from "../automation.service";
import { AudienceBuilderService } from "../audience-builder.service";
import { AutomationTemplateService } from "../automation-template.service";
import { AutomationSchedulerService } from "../automation-scheduler.service";
import { AutomationHijriService } from "../automation-hijri.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { NotificationService } from "../../notification/notification.service";
import { Queue } from "bullmq";
import { AutomationRunStatus, ExecutionLogStatus } from "@prisma/client";

describe("AutomationService Pipeline Suite", () => {
  let service: AutomationService;
  let prisma: PrismaService;
  let audit: AuditService;
  let notificationService: NotificationService;
  let audienceBuilder: AudienceBuilderService;
  let templateService: AutomationTemplateService;
  let schedulerService: AutomationSchedulerService;
  let hijriService: AutomationHijriService;
  let queue: Queue;

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.setSystemTime(new Date("2026-11-23T14:00:00+06:00"));
    prisma = {
      automationJob: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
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
        upsert: vi.fn(),
        update: vi.fn(),
        count: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where.status === "SENT") return 1;
          if (where.status === "FAILED") return 0;
          return 0;
        }),
      },
      automationAlert: {
        create: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      profile: {
        findMany: vi.fn(),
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
  });

  describe("1. Job CRUD Lifecycle", () => {
    it("should create an automation job with Asia/Dhaka cron and calculate initial nextRunAt", async () => {
      const mockCreated = {
        id: "job-1",
        name: "শুক্রবার জুমার প্রস্তুতি অনুস্মারক",
        scheduleType: "CRON",
        cronExpression: "0 9 * * 5",
        enabled: true,
        nextRunAt: new Date("2026-11-27T03:00:00Z"),
      };
      (prisma.automationJob.findUnique as any).mockResolvedValue(null);
      (prisma.automationJob.create as any).mockResolvedValue(mockCreated);

      const job = await service.createJob(
        {
          name: "শুক্রবার জুমার প্রস্তুতি অনুস্মারক",
          scheduleType: "CRON",
          cronExpression: "0 9 * * 5",
          audienceConfig: { all: true },
          template: { body: "জুমার নামাজের প্রস্তুতি নিন।" },
          channels: ["SMS"],
        },
        "admin-1",
      );

      expect(prisma.automationJob.create).toHaveBeenCalled();
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-1",
        "CREATE_AUTOMATION_JOB",
        expect.anything(),
      );
      expect(job.id).toBe("job-1");
    });

    it("should update an existing job and recalculate nextRunAt", async () => {
      const existingJob = {
        id: "job-1",
        name: "Job 1",
        scheduleType: "CRON",
        cronExpression: "0 9 * * 5",
        enabled: true,
      };
      (prisma.automationJob.findUnique as any).mockResolvedValue(existingJob);
      (prisma.automationJob.update as any).mockResolvedValue({
        ...existingJob,
        name: "Updated Job 1",
      });

      const updated = await service.updateJob(
        "job-1",
        { name: "Updated Job 1" },
        "admin-1",
      );
      expect(prisma.automationJob.update).toHaveBeenCalled();
      expect(updated.name).toBe("Updated Job 1");
    });
  });

  describe("2. Pipeline Stage: Dry-Run Preview", () => {
    it("should compute preview metrics without persisting runs or dispatching messages", async () => {
      const mockAudience = [
        {
          id: "p1",
          name: "মুহাম্মদ",
          mobile: "+8801700000001",
          districtId: "ঢাকা",
          stars: 4,
          red_flag: false,
        },
        {
          id: "p2",
          name: "আহমদ",
          mobile: "+8801700000002",
          districtId: "চট্টগ্রাম",
          stars: 5,
          red_flag: false,
        },
      ];
      (prisma.profile.findMany as any).mockResolvedValue(mockAudience);

      const preview = await service.dryRunPreview({
        audienceConfig: { all: true },
        template: {
          body: "আসসালামু আলাইকুম {name}, আস-সুন্নাহ ফাউন্ডেশনের বিজ্ঞপ্তি।",
        },
        channels: ["SMS"],
      });

      expect(preview.audienceSize).toBe(2);
      expect(preview.sampleMessage).toContain("মুহাম্মদ");
      expect(preview.sampleRecipients).toHaveLength(2);
      expect(preview.sampleRecipients[0].mobile).toBe("+8801700000001");
      // Verify cost estimation
      expect(preview.costPerSegment).toBe(0.35);
      expect(preview.estimatedCost).toBeGreaterThan(0);
      expect(preview.currency).toBe("BDT");

      // Verify zero dispatch or queue calls
      expect(queue.add).not.toHaveBeenCalled();
      expect(notificationService.send).not.toHaveBeenCalled();
    });
  });

  describe("3. Pipeline Stage: Send & Collect Results", () => {
    it("should trigger a run, create AutomationJobRun in QUEUED state, and enqueue to BullMQ", async () => {
      const job = {
        id: "job-10",
        name: "মাসিক ফলো-আপ",
        scheduleType: "CRON",
        channels: ["SMS"],
        template: { body: "মাসিক ফলো-আপ বার্তা" },
        audienceConfig: { all: true },
      };
      (prisma.automationJob.findUnique as any).mockResolvedValue(job);
      (prisma.automationJobRun.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findMany as any).mockResolvedValue([
        { id: "p1", name: "মুহাম্মদ", mobile: "+8801700000001" },
      ]);

      const mockRun = {
        id: "run-100",
        jobId: "job-10",
        status: AutomationRunStatus.QUEUED,
        period: "2026-11-22",
        audienceSize: 1,
      };
      (prisma.automationJobRun.create as any).mockResolvedValue(mockRun);

      const run = await service.triggerRun("job-10", {}, "admin-1");

      expect(prisma.automationJobRun.create).toHaveBeenCalled();
      expect(queue.add).toHaveBeenCalledWith(
        "process-run",
        expect.objectContaining({ runId: "run-100", jobId: "job-10" }),
        expect.anything(),
      );
      expect(run.status).toBe(AutomationRunStatus.QUEUED);
    });

    it("should execute run, send messages, record logs, and finalize status with counts", async () => {
      const job = {
        id: "job-10",
        name: "মাসিক ফলো-আপ",
        scheduleType: "CRON",
        channels: ["SMS"],
        template: { body: "বিজ্ঞপ্তি {name}" },
        audienceConfig: { all: true },
      };
      const run = {
        id: "run-100",
        jobId: "job-10",
        status: AutomationRunStatus.QUEUED,
        period: "2026-11-22",
        sentCount: 0,
        failedCount: 0,
        job,
      };

      (prisma.automationJobRun.findUnique as any)
        .mockResolvedValueOnce(run) // initial check
        .mockResolvedValueOnce({ status: AutomationRunStatus.RUNNING }) // mid-loop status check
        .mockResolvedValueOnce({ status: AutomationRunStatus.RUNNING }); // final check

      (prisma.profile.findMany as any).mockResolvedValue([
        { id: "p1", name: "মুহাম্মদ", mobile: "+8801700000001" },
      ]);
      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(null); // not sent yet
      (prisma.automationExecutionLog.upsert as any).mockResolvedValue({
        id: "log-1",
      });
      (prisma.automationExecutionLog.update as any).mockResolvedValue({
        id: "log-1",
      });
      (prisma.automationJobRun.update as any).mockImplementation(
        ({ data }: any) => ({
          ...run,
          ...data,
        }),
      );
      (prisma.automationJob.update as any).mockResolvedValue(job);

      (notificationService.send as any).mockResolvedValue({
        status: "SENT",
        idempotencyKey: "auto:job-10:p1:2026-11-22",
      });

      const completed = await service.executeRun("run-100");

      expect(notificationService.send).toHaveBeenCalledTimes(1);
      expect(prisma.automationExecutionLog.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: ExecutionLogStatus.SENT }),
        }),
      );
      expect(completed.status).toBe(AutomationRunStatus.COMPLETED);
      expect(completed.sentCount).toBe(1);
      expect(completed.failedCount).toBe(0);
    });
  });

  describe("4. Controls & Failure Alerts", () => {
    it("should pause an active run and halt processing", async () => {
      (prisma.automationJobRun.findUnique as any).mockResolvedValue({
        id: "run-1",
        status: AutomationRunStatus.RUNNING,
      });
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-1",
        status: AutomationRunStatus.PAUSED,
      });

      const paused = await service.pauseRun("run-1", "admin-1");
      expect(paused.status).toBe(AutomationRunStatus.PAUSED);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-1",
        "PAUSE_AUTOMATION_RUN",
        expect.anything(),
      );
    });

    it("should create an AutomationAlert when delivery failures occur", async () => {
      const job = {
        id: "job-10",
        name: "Alert Job",
        channels: ["SMS"],
        template: { body: "Text" },
        audienceConfig: { all: true },
      };
      const run = {
        id: "run-200",
        jobId: "job-10",
        status: AutomationRunStatus.QUEUED,
        period: "2026-11-22",
        sentCount: 0,
        failedCount: 0,
        job,
      };

      (prisma.automationJobRun.findUnique as any)
        .mockResolvedValueOnce(run)
        .mockResolvedValueOnce({ status: AutomationRunStatus.RUNNING })
        .mockResolvedValueOnce({ status: AutomationRunStatus.RUNNING });

      (prisma.profile.findMany as any).mockResolvedValue([
        { id: "p1", name: "User 1", mobile: "+8801700000001" },
      ]);
      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(null);
      (prisma.automationExecutionLog.upsert as any).mockResolvedValue({
        id: "log-1",
      });
      (prisma.automationExecutionLog.update as any).mockResolvedValue({
        id: "log-1",
      });
      (prisma.automationJobRun.update as any).mockImplementation(
        ({ data }: any) => ({
          ...run,
          ...data,
        }),
      );
      (prisma.automationJob.update as any).mockResolvedValue(job);

      (prisma.automationExecutionLog.count as any).mockImplementation(
        async ({ where }: any) => {
          if (where.status === "FAILED") return 1;
          return 0;
        },
      );

      // Simulate gateway failure
      (notificationService.send as any).mockRejectedValue(
        new Error("SMS Gateway Unreachable"),
      );

      await service.executeRun("run-200");

      // Verify alert was created
      expect(prisma.automationAlert.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jobId: "job-10",
            runId: "run-200",
            severity: "CRITICAL",
          }),
        }),
      );
    });

    it("should cancel an active run and reject cancelling a completed run", async () => {
      (prisma.automationJobRun.findUnique as any)
        .mockResolvedValueOnce({
          id: "run-1",
          status: AutomationRunStatus.RUNNING,
        })
        .mockResolvedValueOnce({
          id: "run-2",
          status: AutomationRunStatus.COMPLETED,
        });

      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-1",
        status: AutomationRunStatus.CANCELLED,
      });

      const cancelled = await service.cancelRun("run-1", "admin-1");
      expect(cancelled.status).toBe(AutomationRunStatus.CANCELLED);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-1",
        "CANCEL_AUTOMATION_RUN",
        expect.anything(),
      );

      await expect(service.cancelRun("run-2", "admin-1")).rejects.toThrow(
        "Cannot cancel an already completed run",
      );
    });

    it("should track clicks, setting clickedAt and incrementing clickedCount", async () => {
      const mockLog = { id: "log-10", runId: "run-10", clickedAt: null };
      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(
        mockLog,
      );
      (prisma.automationExecutionLog.update as any).mockResolvedValue({
        ...mockLog,
        clickedAt: new Date(),
      });
      (prisma.automationJobRun.update as any).mockResolvedValue({});

      const clicked = await service.recordClick("log-10");
      expect(prisma.automationExecutionLog.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "log-10" } }),
      );
      expect(prisma.automationJobRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "run-10" },
          data: { clickedCount: { increment: 1 } },
        }),
      );
      expect(clicked.clickedAt).toBeDefined();
    });

    it("should trigger due jobs on schedule and advance nextRunAt", async () => {
      const dueJob = {
        id: "job-due-1",
        name: "Scheduled Friday Job",
        scheduleType: "CRON",
        cronExpression: "0 9 * * 5",
        channels: ["SMS"],
        template: { body: "Text" },
        audienceConfig: { all: true },
        enabled: true,
      };

      (prisma.automationJob.findMany as any).mockResolvedValue([dueJob]);
      (prisma.automationJob.findUnique as any).mockResolvedValue(dueJob);
      (prisma.automationJobRun.findFirst as any).mockResolvedValue(null);
      (prisma.profile.findMany as any).mockResolvedValue([
        { id: "p1", mobile: "+8801700000001" },
      ]);
      (prisma.automationJobRun.create as any).mockResolvedValue({
        id: "run-scheduled-1",
        jobId: "job-due-1",
        runType: "SCHEDULED",
        status: AutomationRunStatus.QUEUED,
        period: "2026-11-27",
        audienceSize: 1,
      });
      (prisma.automationJob.update as any).mockResolvedValue(dueJob);

      const triggered = await service.triggerDueJobs("admin-scheduler");
      expect(triggered).toHaveLength(1);
      expect(triggered[0].id).toBe("run-scheduled-1");
      expect(prisma.automationJob.update).toHaveBeenCalled();
    });

    it("should allow resuming a FAILED run", async () => {
      const failedRun = {
        id: "run-failed-1",
        jobId: "job-1",
        status: AutomationRunStatus.FAILED,
        period: "2026-11-22",
      };
      (prisma.automationJobRun.findUnique as any).mockResolvedValue(failedRun);
      (prisma.automationJobRun.update as any).mockResolvedValue({
        ...failedRun,
        status: AutomationRunStatus.QUEUED,
      });

      const resumed = await service.resumeRun("run-failed-1", "admin-1");
      expect(resumed.status).toBe(AutomationRunStatus.QUEUED);
      expect(queue.add).toHaveBeenCalled();
    });

    it("should reject deleting job when an active or paused run exists", async () => {
      (prisma.automationJob.findUnique as any).mockResolvedValue({
        id: "job-paused",
        name: "Paused Job",
      });
      (prisma.automationJobRun.findFirst as any).mockResolvedValue({
        id: "run-p",
        status: AutomationRunStatus.PAUSED,
      });

      await expect(service.deleteJob("job-paused", "admin-1")).rejects.toThrow(
        "Cannot delete job",
      );
    });

    it("should reject creating or updating a job with invalid channels", async () => {
      await expect(
        service.createJob({
          name: "Invalid Channel Job",
          scheduleType: "CRON",
          audienceConfig: { all: true },
          template: { body: "Test" },
          channels: ["POSTAL_MAIL"],
        }),
      ).rejects.toThrow("Invalid channel");
    });

    it("should not increment clickedCount if record is already clicked", async () => {
      const alreadyClickedLog = {
        id: "log-already",
        runId: "run-10",
        clickedAt: new Date(),
      };
      (prisma.automationExecutionLog.findUnique as any).mockResolvedValue(
        alreadyClickedLog,
      );

      const result = await service.recordClick("log-already");
      expect(prisma.automationJobRun.update).not.toHaveBeenCalled();
      expect(result.id).toBe("log-already");
    });
  });
});
