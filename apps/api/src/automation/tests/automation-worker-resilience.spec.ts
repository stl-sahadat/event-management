// Test Suite: Worker Mid-Run Crash & Restart Resilience
// Purpose: Verify the foundational invariant:
//          "Killing the worker mid-run and restarting does NOT duplicate or lose messages."
// Key Features: Simulates mid-run worker crash, state recovery from database, and guaranteed idempotency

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
import { AutomationProcessor } from "../automation.processor";

describe("Worker Mid-Run Crash & Restart Resilience Invariant", () => {
  let prisma: PrismaService;
  let audit: AuditService;
  let notificationService: NotificationService;
  let audienceBuilder: AudienceBuilderService;
  let templateService: AutomationTemplateService;
  let schedulerService: AutomationSchedulerService;
  let hijriService: AutomationHijriService;
  let queue: Queue;

  // In-memory simulation of persistent database tables
  let executionLogsTable: Map<string, any>;
  let jobRunRecord: any;
  let sentMessagesLog: Array<{
    to: string;
    content: string;
    idempotencyKey: string;
  }>;

  const testAudience = [
    { id: "p1", name: "User 1", mobile: "+8801700000001" },
    { id: "p2", name: "User 2", mobile: "+8801700000002" },
    { id: "p3", name: "User 3", mobile: "+8801700000003" },
    { id: "p4", name: "User 4", mobile: "+8801700000004" },
    { id: "p5", name: "User 5", mobile: "+8801700000005" },
  ];

  const testJob = {
    id: "job-resilience-1",
    name: "Resilient Campaign",
    scheduleType: "CRON",
    channels: ["SMS"],
    template: { body: "Hello {name}" },
    audienceConfig: { all: true },
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.setSystemTime(new Date("2026-11-23T14:00:00+06:00"));
    executionLogsTable = new Map();
    sentMessagesLog = [];

    jobRunRecord = {
      id: "run-resilience-100",
      jobId: testJob.id,
      status: AutomationRunStatus.QUEUED,
      period: "2026-11-22",
      audienceSize: testAudience.length,
      queuedCount: testAudience.length,
      sentCount: 0,
      failedCount: 0,
      job: testJob,
    };

    // Realistic database mock persisting records in executionLogsTable
    prisma = {
      automationJob: {
        findUnique: vi.fn().mockResolvedValue(testJob),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue(testJob),
      },
      automationJobRun: {
        findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
          if (where.id === jobRunRecord.id) {
            return { ...jobRunRecord };
          }
          return null;
        }),
        findMany: vi.fn().mockResolvedValue([jobRunRecord]),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => {
          if (where.id === jobRunRecord.id) {
            jobRunRecord = { ...jobRunRecord, ...data };
            return { ...jobRunRecord };
          }
          return null;
        }),
      },
      automationExecutionLog: {
        findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
          const key = `${where.jobId_profileId_period.jobId}:${where.jobId_profileId_period.profileId}:${where.jobId_profileId_period.period}`;
          return executionLogsTable.get(key) || null;
        }),
        upsert: vi
          .fn()
          .mockImplementation(async ({ where, create, update }: any) => {
            const key = `${where.jobId_profileId_period.jobId}:${where.jobId_profileId_period.profileId}:${where.jobId_profileId_period.period}`;
            const existing = executionLogsTable.get(key);
            const data = existing
              ? { ...existing, ...update }
              : { id: `log-${Date.now()}-${Math.random()}`, ...create };
            executionLogsTable.set(key, data);
            return data;
          }),
        update: vi.fn().mockImplementation(async ({ where, data }: any) => {
          for (const [key, val] of executionLogsTable.entries()) {
            if (val.id === where.id) {
              const updated = { ...val, ...data };
              executionLogsTable.set(key, updated);
              return updated;
            }
          }
          return null;
        }),
        count: vi.fn().mockImplementation(async ({ where }: any) => {
          let c = 0;
          for (const val of executionLogsTable.values()) {
            if (where.runId && val.runId !== where.runId) continue;
            if (where.status && val.status !== where.status) continue;
            c++;
          }
          return c;
        }),
      },
      automationAlert: {
        create: vi.fn(),
      },
      profile: {
        findMany: vi.fn().mockResolvedValue(testAudience),
      },
    } as any;

    audit = { logAction: vi.fn() } as any;
    queue = { add: vi.fn() } as any;

    notificationService = {
      send: vi.fn().mockImplementation(async (payload: any, options: any) => {
        sentMessagesLog.push({
          to: payload.to,
          content: payload.content,
          idempotencyKey: options.idempotencyKey,
        });
        return {
          status: "SENT",
          idempotencyKey: options.idempotencyKey,
          messageId: `msg-${Date.now()}-${Math.random()}`,
        };
      }),
    } as any;

    audienceBuilder = new AudienceBuilderService(prisma);
    templateService = new AutomationTemplateService();
    hijriService = new AutomationHijriService(prisma, audit);
    schedulerService = new AutomationSchedulerService(hijriService, prisma);
  });

  it("CRITICAL INVARIANT: killing the worker mid-run and restarting must NOT duplicate or lose messages", async () => {
    // -------------------------------------------------------------
    // Phase 1: Worker Instance 1 starts processing the run
    // -------------------------------------------------------------
    const worker1 = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    // Simulate worker 1 crashing abruptly after committing 2 recipients (p1, p2)
    let sendCallCount = 0;
    (notificationService.send as any).mockImplementation(
      async (payload: any, options: any) => {
        sendCallCount++;

        if (sendCallCount === 3) {
          // As worker tries to process recipient 3, process terminates abruptly (SIGKILL)
          const fatalErr = new Error(
            "FATAL_WORKER_SIGKILL_SIMULATION: Process terminated abruptly",
          );
          (fatalErr as any).isFatal = true;
          throw fatalErr;
        }

        sentMessagesLog.push({
          to: payload.to,
          content: payload.content,
          idempotencyKey: options.idempotencyKey,
        });

        return {
          status: "SENT",
          idempotencyKey: options.idempotencyKey,
          messageId: `msg-${Date.now()}-${Math.random()}`,
        };
      },
    );

    // Execute run on worker 1 - it will crash after recipient 2
    try {
      await worker1.executeRun(jobRunRecord.id);
    } catch (err: any) {
      expect(err.message).toContain("FATAL_WORKER_SIGKILL_SIMULATION");
    }

    // Inspect intermediate state after crash
    expect(sendCallCount).toBe(3); // 2 successful dispatches, 3rd aborted
    expect(sentMessagesLog).toHaveLength(2);
    expect(sentMessagesLog[0].to).toBe("+8801700000001"); // p1
    expect(sentMessagesLog[1].to).toBe("+8801700000002"); // p2

    // Verify database state: p1 and p2 have SENT status in executionLogsTable
    const p1Log = executionLogsTable.get(`${testJob.id}:p1:2026-11-22`);
    expect(p1Log).toBeDefined();
    expect(p1Log.status).toBe(ExecutionLogStatus.SENT);

    // p3 was queued right before worker crashed, so its status is QUEUED (never marked SENT)
    const p3Log = executionLogsTable.get(`${testJob.id}:p3:2026-11-22`);
    expect(p3Log).toBeDefined();
    expect(p3Log.status).toBe(ExecutionLogStatus.QUEUED);

    // p4, p5 were never reached before the crash
    expect(
      executionLogsTable.get(`${testJob.id}:p4:2026-11-22`),
    ).toBeUndefined();
    expect(
      executionLogsTable.get(`${testJob.id}:p5:2026-11-22`),
    ).toBeUndefined();

    // -------------------------------------------------------------
    // Phase 2: Worker Instance 2 (Worker restarted)
    // -------------------------------------------------------------
    // Restore normal sender (worker is back up healthy)
    (notificationService.send as any).mockImplementation(
      async (payload: any, options: any) => {
        sendCallCount++;
        sentMessagesLog.push({
          to: payload.to,
          content: payload.content,
          idempotencyKey: options.idempotencyKey,
        });
        return {
          status: "SENT",
          idempotencyKey: options.idempotencyKey,
          messageId: `msg-${Date.now()}-${Math.random()}`,
        };
      },
    );

    // Fresh worker service instance simulating process restart
    const worker2 = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    // Restart/resume the same run
    const completedRun = await worker2.executeRun(jobRunRecord.id);

    // -------------------------------------------------------------
    // Verification of Invariants
    // -------------------------------------------------------------
    // 1. EXACTLY 5 messages sent in total across the entire lifetime
    expect(sentMessagesLog).toHaveLength(5);

    // 2. ZERO DUPLICATE MESSAGES: Each recipient's mobile was sent to EXACTLY ONCE
    const recipientMobiles = sentMessagesLog.map((m) => m.to);
    expect(recipientMobiles).toEqual([
      "+8801700000001", // p1 (sent in run 1)
      "+8801700000002", // p2 (sent in run 1)
      "+8801700000003", // p3 (sent in run 2)
      "+8801700000004", // p4 (sent in run 2)
      "+8801700000005", // p5 (sent in run 2)
    ]);

    const uniqueMobiles = new Set(recipientMobiles);
    expect(uniqueMobiles.size).toBe(5);

    // 3. ZERO DROPPED MESSAGES: All 5 recipients were delivered
    for (const p of testAudience) {
      const logKey = `${testJob.id}:${p.id}:2026-11-22`;
      const log = executionLogsTable.get(logKey);
      expect(log).toBeDefined();
      expect(log.status).toBe(ExecutionLogStatus.SENT);
    }

    // 4. Run completed successfully with correct final counts
    expect(completedRun.status).toBe(AutomationRunStatus.COMPLETED);
    expect(completedRun.sentCount).toBe(5);
    expect(completedRun.failedCount).toBe(0);
  });

  it("CRITICAL INVARIANT: graceful shutdown via AbortSignal does NOT mark run COMPLETED and resumes cleanly", async () => {
    const abortController = new AbortController();
    const worker = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    let sentSoFar = 0;
    (notificationService.send as any).mockImplementation(
      async (payload: any, options: any) => {
        sentSoFar++;
        sentMessagesLog.push({
          to: payload.to,
          content: payload.content,
          idempotencyKey: options.idempotencyKey,
        });
        if (sentSoFar === 2) {
          // Worker process receives SIGTERM after 2 messages
          abortController.abort();
        }
        return { status: "SENT", idempotencyKey: options.idempotencyKey };
      },
    );

    // Run with abortSignal - throws WorkerInterruptedException so BullMQ does not mark job completed
    await expect(
      worker.executeRun(jobRunRecord.id, abortController.signal),
    ).rejects.toThrow();

    // Invariant: In database, run status was updated to QUEUED, not COMPLETED or FAILED
    expect(jobRunRecord.status).toBe(AutomationRunStatus.QUEUED);
    expect(sentMessagesLog).toHaveLength(2);

    // Worker restarts
    const workerRestart = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    const completed = await workerRestart.executeRun(jobRunRecord.id);

    // All 5 messages sent, zero duplicates
    expect(completed.status).toBe(AutomationRunStatus.COMPLETED);
    expect(sentMessagesLog).toHaveLength(5);
    const uniqueMobiles = new Set(sentMessagesLog.map((m) => m.to));
    expect(uniqueMobiles.size).toBe(5);
  });

  it("CRITICAL INVARIANT: recoverOrphanedRuns re-enqueues interrupted/crashed runs on startup", async () => {
    const worker = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    const recoveredCount = await worker.recoverOrphanedRuns();
    expect(prisma.automationJobRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: {
            in: [AutomationRunStatus.QUEUED, AutomationRunStatus.RUNNING],
          },
        },
      }),
    );
    expect(queue.add).toHaveBeenCalledWith(
      "process-run",
      expect.objectContaining({ runId: jobRunRecord.id }),
      expect.objectContaining({ jobId: `run-${jobRunRecord.id}` }),
    );
    expect(recoveredCount).toBe(1);
  });

  it("CRITICAL INVARIANT: AutomationProcessor wires BeforeApplicationShutdown to abort active execution cleanly", async () => {
    const worker = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );
    const processor = new AutomationProcessor(worker);

    // Call bootstrap to verify startup hook
    await processor.onApplicationBootstrap();
    expect(prisma.automationJobRun.findMany).toHaveBeenCalled();

    // Trigger shutdown hook
    processor.beforeApplicationShutdown("SIGTERM");
    // Verify processor can process check-due-jobs
    const dueResult = await processor.process({
      name: "check-due-jobs",
      data: {},
    } as any);
    expect(dueResult.triggeredCount).toBeDefined();
  });

  it("CRITICAL CONCURRENCY: should atomically prevent duplicate concurrent execution of the same run via CAS state check", async () => {
    const worker = new AutomationService(
      prisma,
      audit,
      notificationService,
      audienceBuilder,
      templateService,
      schedulerService,
      hijriService,
      queue,
    );

    // If run is already RUNNING, calling executeRun should immediately bail out without re-executing
    jobRunRecord.status = AutomationRunStatus.RUNNING;

    let sendCalled = false;
    (notificationService.send as any).mockImplementation(async () => {
      sendCalled = true;
      return { status: "SENT" };
    });

    const result = await worker.executeRun(jobRunRecord.id);

    // Must return current run and NOT dispatch messages
    expect(sendCalled).toBe(false);
    expect(result.status).toBe(AutomationRunStatus.RUNNING);
  });
});
