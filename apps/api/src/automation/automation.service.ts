// Module: Automation Core Engine Service
// Purpose: Orchestrate automation job lifecycle, dynamic audience execution, dry-run previews, and resilient BullMQ dispatch
// Key Features: Idempotency per (job, profile, period), pause/resume, failure alerts, and worker crash recovery

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { retryAsync } from "../common/utils/retry.util";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";
import { AudienceBuilderService } from "./audience-builder.service";
import { AutomationTemplateService } from "./automation-template.service";
import { AutomationSchedulerService } from "./automation-scheduler.service";
import { AutomationHijriService } from "./automation-hijri.service";
import {
  AutomationDashboardDto,
  AutomationJobDashboardItem,
  CreateAutomationJobDto,
  DryRunPreviewDto,
  ExecutionLogDrilldownItem,
  ProfilePreferencesDto,
  QuietHoursConfigDto,
  RunDrilldownQueryDto,
  TriggerRunDto,
  UpdateAutomationJobDto,
} from "./dto/automation.dto";
import {
  AutomationExecutionLog,
  AutomationJob,
  AutomationJobRun,
  AutomationRunStatus,
  ExecutionLogStatus,
  Prisma,
  Profile,
} from "@prisma/client";
import { NotificationChannel } from "@as-sunnah/shared";

export class WorkerInterruptedException extends Error {
  readonly isInterrupted = true;
  constructor(message: string) {
    super(message);
    this.name = "WorkerInterruptedException";
  }
}

export interface DryRunResult {
  audienceSize: number;
  sampleRecipients: Array<{
    id: string;
    name: string | null;
    mobile: string;
    districtId: string | null;
  }>;
  sampleMessage: string;
  sampleSubject?: string;
  characterCount: number;
  segmentsPerMessage: number;
  isUnicode: boolean;
  costPerSegment: number;
  estimatedCost: number;
  currency: "BDT";
  channels: string[];
}

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notificationService: NotificationService,
    private readonly audienceBuilder: AudienceBuilderService,
    private readonly templateService: AutomationTemplateService,
    private readonly schedulerService: AutomationSchedulerService,
    private readonly hijriService: AutomationHijriService,
    @InjectQueue("automation-engine") private readonly automationQueue: Queue,
  ) {}

  /**
   * Creates a new automation job and calculates its initial nextRunAt timestamp.
   */
  async createJob(
    dto: CreateAutomationJobDto,
    adminId?: string,
  ): Promise<AutomationJob> {
    if (!dto.name?.trim()) {
      throw new BadRequestException("Job name is required");
    }
    if (!dto.channels || dto.channels.length === 0) {
      throw new BadRequestException(
        "At least one delivery channel (SMS or EMAIL) is required",
      );
    }

    const validChannels = ["SMS", "EMAIL"];
    const invalidChannel = dto.channels.find((c) => !validChannels.includes(c));
    if (invalidChannel) {
      throw new BadRequestException(
        `Invalid channel "${invalidChannel}". Allowed channels are: ${validChannels.join(", ")}`,
      );
    }

    const existing = await this.prisma.automationJob.findUnique({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new BadRequestException(
        `An automation job named "${dto.name.trim()}" already exists`,
      );
    }

    // Calculate initial nextRunAt
    const nextRunAt =
      dto.enabled !== false
        ? await this.schedulerService.computeNextRun({
            scheduleType: dto.scheduleType as any,
            cronExpression: dto.cronExpression || null,
            hijriRule: (dto.hijriRule as any) || null,
          })
        : null;

    const job = await this.prisma.automationJob.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        scheduleType: dto.scheduleType as any,
        cronExpression: dto.cronExpression || null,
        hijriRule: dto.hijriRule
          ? (dto.hijriRule as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        audienceConfig:
          (dto.audienceConfig as unknown as Prisma.InputJsonValue) || {},
        template: dto.template as unknown as Prisma.InputJsonValue,
        channels: dto.channels,
        enabled: dto.enabled !== false,
        nextRunAt,
        createdBy: adminId || null,
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "CREATE_AUTOMATION_JOB", {
        jobId: job.id,
        name: job.name,
        scheduleType: job.scheduleType,
      });
    }

    return job;
  }

  /**
   * Updates an existing automation job and recalculates nextRunAt.
   */
  async updateJob(
    id: string,
    dto: UpdateAutomationJobDto,
    adminId?: string,
  ): Promise<AutomationJob> {
    const job = await this.prisma.automationJob.findUnique({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Automation job with ID ${id} not found`);
    }

    if (dto.channels !== undefined) {
      if (!Array.isArray(dto.channels) || dto.channels.length === 0) {
        throw new BadRequestException(
          "At least one delivery channel (SMS or EMAIL) is required",
        );
      }
      const validChannels = ["SMS", "EMAIL"];
      const invalidChannel = dto.channels.find(
        (c) => !validChannels.includes(c),
      );
      if (invalidChannel) {
        throw new BadRequestException(
          `Invalid channel "${invalidChannel}". Allowed channels are: ${validChannels.join(", ")}`,
        );
      }
    }

    const updatedScheduleType = dto.scheduleType || job.scheduleType;
    const updatedCron =
      dto.cronExpression !== undefined
        ? dto.cronExpression
        : job.cronExpression;
    const updatedHijri =
      dto.hijriRule !== undefined ? dto.hijriRule : job.hijriRule;
    const updatedEnabled =
      dto.enabled !== undefined ? dto.enabled : job.enabled;

    let nextRunAt = job.nextRunAt;
    if (updatedEnabled) {
      nextRunAt = await this.schedulerService.computeNextRun({
        scheduleType: updatedScheduleType as any,
        cronExpression: updatedCron,
        hijriRule: updatedHijri as any,
      });
    } else {
      nextRunAt = null;
    }

    const updated = await this.prisma.automationJob.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.scheduleType ? { scheduleType: dto.scheduleType as any } : {}),
        ...(dto.cronExpression !== undefined
          ? { cronExpression: dto.cronExpression }
          : {}),
        ...(dto.hijriRule !== undefined
          ? { hijriRule: dto.hijriRule as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.audienceConfig
          ? {
              audienceConfig:
                dto.audienceConfig as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(dto.template
          ? { template: dto.template as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.channels ? { channels: dto.channels } : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        nextRunAt,
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "UPDATE_AUTOMATION_JOB", {
        jobId: id,
        changes: dto,
      });
    }

    return updated;
  }

  /**
   * Retrieves an automation job by ID with its latest runs.
   */
  async getJob(id: string) {
    const job = await this.prisma.automationJob.findUnique({
      where: { id },
      include: {
        runs: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
      },
    });
    if (!job) {
      throw new NotFoundException(`Automation job with ID ${id} not found`);
    }
    return job;
  }

  /**
   * Lists all automation jobs with pagination and status filters.
   */
  async listJobs(query: {
    enabled?: boolean;
    scheduleType?: string;
    search?: string;
  }) {
    const where: Prisma.AutomationJobWhereInput = {};
    if (typeof query.enabled === "boolean") {
      where.enabled = query.enabled;
    }
    if (query.scheduleType) {
      where.scheduleType = query.scheduleType as any;
    }
    if (query.search?.trim()) {
      where.OR = [
        { name: { contains: query.search.trim(), mode: "insensitive" } },
        { description: { contains: query.search.trim(), mode: "insensitive" } },
      ];
    }

    return this.prisma.automationJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { runs: true },
        },
      },
    });
  }

  /**
   * Deletes an automation job.
   */
  async deleteJob(id: string, adminId?: string) {
    const job = await this.prisma.automationJob.findUnique({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Automation job with ID ${id} not found`);
    }

    const activeRun = await this.prisma.automationJobRun.findFirst({
      where: {
        jobId: id,
        status: {
          in: [
            AutomationRunStatus.QUEUED,
            AutomationRunStatus.RUNNING,
            AutomationRunStatus.PAUSED,
          ],
        },
      },
    });
    if (activeRun) {
      throw new BadRequestException(
        `Cannot delete job "${job.name}" because a run is currently in progress or paused (Status: ${activeRun.status}). Cancel the run first.`,
      );
    }

    await this.prisma.automationJob.delete({ where: { id } });

    if (adminId) {
      await this.audit.logAction(adminId, "DELETE_AUTOMATION_JOB", {
        jobId: id,
        name: job.name,
      });
    }

    return { success: true, message: `Job ${job.name} deleted` };
  }

  /**
   * Pipeline Stage 2: Dry-Run Preview
   * Computes audience size, generates sample messages with resolved variables, and estimates monetary cost.
   * Does NOT queue or send any messages.
   */
  async dryRunPreview(dto: DryRunPreviewDto): Promise<DryRunResult> {
    let audienceConfig = dto.audienceConfig;
    let template = dto.template;
    let channels = dto.channels || ["SMS"];

    if (dto.jobId) {
      const job = await this.prisma.automationJob.findUnique({
        where: { id: dto.jobId },
      });
      if (!job) {
        throw new NotFoundException(
          `Automation job with ID ${dto.jobId} not found`,
        );
      }
      audienceConfig = audienceConfig || (job.audienceConfig as any);
      template = template || (job.template as any);
      channels = channels.length > 0 ? channels : job.channels;
    }

    if (!template || !template.body) {
      throw new BadRequestException(
        "Template body is required for dry-run preview",
      );
    }

    const config = audienceConfig || { all: true };
    const sampleAudience = await this.audienceBuilder.resolveAudience(
      config,
      5,
    );
    const estimatedCount =
      await this.audienceBuilder.estimateAudienceSize(config);
    const audienceSize =
      typeof estimatedCount === "number"
        ? estimatedCount
        : sampleAudience.length;

    // First sample recipient for preview
    const sampleProfile = sampleAudience[0] || null;
    const rendered = this.templateService.renderPreview(
      template.body,
      sampleProfile,
      template.subject,
    );

    const costEstimate = this.templateService.estimateTotalCampaignCost(
      template.body,
      audienceSize,
    );

    // Sanitize sample recipients (first 5)
    const sampleRecipients = sampleAudience.map((p) => ({
      id: p.id,
      name: p.name,
      mobile: p.mobile,
      districtId: p.districtId,
    }));

    return {
      audienceSize,
      sampleRecipients,
      sampleMessage: rendered.body,
      sampleSubject: rendered.subject,
      characterCount: rendered.characterCount,
      segmentsPerMessage: rendered.segments,
      isUnicode: rendered.isUnicode,
      costPerSegment: costEstimate.costPerSegment,
      estimatedCost: costEstimate.totalEstimatedCost,
      currency: "BDT",
      channels,
    };
  }

  /**
   * Pipeline Stage 3: Send (Trigger Run)
   * Creates an AutomationJobRun record with status QUEUED and dispatches to BullMQ queue.
   */
  async triggerRun(
    jobId: string,
    dto: TriggerRunDto = {},
    adminId?: string,
  ): Promise<AutomationJobRun> {
    if (await this.isKillSwitchActive()) {
      throw new BadRequestException(
        "অটোমেশন ইঞ্জিন স্থগিত: গ্লোবাল কিল সুইচ সক্রিয় রয়েছে (Automation engine halted: global kill switch is active)",
      );
    }

    const job = await this.prisma.automationJob.findUnique({
      where: { id: jobId },
    });
    if (!job) {
      throw new NotFoundException(`Automation job with ID ${jobId} not found`);
    }

    // Determine period key (Asia/Dhaka ISO date YYYY-MM-DD or custom, including hour for sub-daily cron)
    const period =
      dto.period?.trim() ||
      this.schedulerService.getDhakaPeriodKey(
        new Date(),
        job.scheduleType,
        job.cronExpression,
      );

    // Guard: Prevent duplicate running jobs for same (job, period) unless force is true
    if (!dto.force) {
      const activeRun = await this.prisma.automationJobRun.findFirst({
        where: {
          jobId,
          period,
          status: {
            in: [AutomationRunStatus.QUEUED, AutomationRunStatus.RUNNING],
          },
        },
      });
      if (activeRun) {
        throw new BadRequestException(
          `A run for job "${job.name}" in period "${period}" is already in progress (Status: ${activeRun.status})`,
        );
      }
    }

    // Evaluate audience preview for run metadata
    const preview = await this.dryRunPreview({ jobId });

    // Threshold Alert: Detect unusual audience spikes (> 5,000 recipients)
    if (preview.audienceSize > 5000) {
      this.logger.warn(
        `Unusual audience spike detected for job "${job.name}": ${preview.audienceSize} recipients`,
      );
      await this.prisma.automationAlert.create({
        data: {
          jobId: job.id,
          severity: "WARNING",
          message: `অস্বাভাবিক শ্রোতাদল স্পাইক সনাক্ত হয়েছে: "${job.name}" জবে ${preview.audienceSize} জন প্রাপক পাওয়া গেছে (Unusual audience spike: ${preview.audienceSize} recipients)`,
          details: {
            jobId: job.id,
            jobName: job.name,
            audienceSize: preview.audienceSize,
            estimatedCost: preview.estimatedCost,
          },
        },
      });
    }

    const run = await this.prisma.automationJobRun.create({
      data: {
        jobId,
        runType: dto.runType || "MANUAL",
        status: AutomationRunStatus.QUEUED,
        period,
        audienceSize: preview.audienceSize,
        queuedCount: preview.audienceSize,
        sentCount: 0,
        failedCount: 0,
        clickedCount: 0,
        estimatedCost: preview.estimatedCost,
        sampleMessage: preview.sampleMessage,
        sampleRecipients:
          preview.sampleRecipients as unknown as Prisma.InputJsonValue,
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "TRIGGER_AUTOMATION_RUN", {
        jobId,
        runId: run.id,
        period,
        audienceSize: preview.audienceSize,
      });
    }

    // Enqueue to BullMQ worker queue
    try {
      await this.automationQueue.add(
        "process-run",
        {
          runId: run.id,
          jobId: job.id,
          period,
        },
        {
          jobId: `run-${run.id}`,
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: true,
        },
      );
    } catch (queueErr) {
      this.logger.warn(
        `Failed to add automation run to queue (running offline/testing): ${queueErr}`,
      );
    }

    return run;
  }

  /**
   * Pipeline Stage 4: Execution & Collect Results
   * Executed by the BullMQ worker processor.
   * Ensures STRICT IDEMPOTENCY per (job, profile, period).
   * Mid-run kill and restart safely resumes without duplicate or dropped messages.
   */
  async executeRun(
    runId: string,
    abortSignal?: AbortSignal,
  ): Promise<AutomationJobRun> {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
      include: { job: true },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }

    // Check if run was paused, cancelled, completed, or already running
    if (
      run.status === AutomationRunStatus.PAUSED ||
      run.status === AutomationRunStatus.CANCELLED ||
      run.status === AutomationRunStatus.COMPLETED
    ) {
      this.logger.log(`Run ${runId} is ${run.status}, skipping execution.`);
      return run;
    }

    if (run.status === AutomationRunStatus.RUNNING) {
      this.logger.warn(
        `Run ${runId} is already RUNNING, skipping duplicate worker execution.`,
      );
      return run;
    }

    // Check if global kill switch is active
    if (await this.isKillSwitchActive()) {
      this.logger.warn(
        `Run ${runId} execution halted: global kill switch is active.`,
      );
      await this.prisma.automationJobRun.update({
        where: { id: runId },
        data: { status: AutomationRunStatus.PAUSED },
      });
      return (await this.prisma.automationJobRun.findUnique({
        where: { id: runId },
      }))!;
    }

    const job = run.job;

    // Check if quiet hours are active in Asia/Dhaka
    const isQuiet = await this.isQuietHoursActive();
    const isEmergency =
      job.name.toLowerCase().includes("emergency") ||
      job.name.toLowerCase().includes("জরুরি") ||
      Boolean((job as any)?.options?.isEmergency) ||
      Boolean((job.audienceConfig as any)?.isEmergency);

    if (isQuiet && !isEmergency) {
      this.logger.warn(
        `Run ${runId} deferred: Quiet hours active (22:00-06:00 Asia/Dhaka) for non-emergency job "${job.name}".`,
      );
      await this.prisma.automationJobRun.update({
        where: { id: runId },
        data: { status: AutomationRunStatus.PAUSED },
      });
      return (await this.prisma.automationJobRun.findUnique({
        where: { id: runId },
      }))!;
    }

    try {
      // Mark as RUNNING
      await this.prisma.automationJobRun.update({
        where: { id: runId },
        data: {
          status: AutomationRunStatus.RUNNING,
          startedAt: run.startedAt || new Date(),
        },
      });
      const template = job.template as any;
      const templateBody = template?.body || "";
      const channels = job.channels || ["SMS"];

      // Compute runtime audience
      const audienceConfig = (job.audienceConfig as any) || { all: true };
      const audience =
        await this.audienceBuilder.resolveAudience(audienceConfig);

      this.logger.log(
        `Starting execution of run ${runId} (Job: ${job.name}, Period: ${run.period}, Audience: ${audience.length})`,
      );

      let processedInThisBatch = 0;

      for (const profile of audience) {
        // 0. Check abortSignal for worker shutdown (e.g. SIGTERM/SIGINT)
        if (abortSignal?.aborted) {
          this.logger.warn(
            `Run ${runId} interrupted by worker shutdown signal.`,
          );
          const currentCounts = await this.countExecutionStatuses(runId);
          await this.prisma.automationJobRun.update({
            where: { id: runId },
            data: {
              status: AutomationRunStatus.QUEUED,
              sentCount: currentCounts.sentCount,
              failedCount: currentCounts.failedCount,
            },
          });
          throw new WorkerInterruptedException(
            `Run ${runId} interrupted by worker shutdown signal`,
          );
        }

        // 1. Check if run was paused or cancelled mid-loop by an admin
        const currentRunState = await this.prisma.automationJobRun.findUnique({
          where: { id: runId },
          select: { status: true },
        });
        if (
          currentRunState?.status === AutomationRunStatus.PAUSED ||
          currentRunState?.status === AutomationRunStatus.CANCELLED
        ) {
          this.logger.warn(
            `Run ${runId} was ${currentRunState.status} mid-execution. Stopping loop.`,
          );
          const currentCounts = await this.countExecutionStatuses(runId);
          await this.prisma.automationJobRun.update({
            where: { id: runId },
            data: {
              sentCount: currentCounts.sentCount,
              failedCount: currentCounts.failedCount,
            },
          });
          return (await this.prisma.automationJobRun.findUnique({
            where: { id: runId },
          }))!;
        }

        // 2. Idempotency Check: (jobId, profileId, period)
        const existingLog = await this.prisma.automationExecutionLog.findUnique(
          {
            where: {
              jobId_profileId_period: {
                jobId: job.id,
                profileId: profile.id,
                period: run.period,
              },
            },
          },
        );

        if (
          existingLog &&
          (existingLog.status === ExecutionLogStatus.SENT ||
            existingLog.status === ExecutionLogStatus.SKIPPED)
        ) {
          // Already sent or skipped! Skip to guarantee zero message duplication
          continue;
        }

        // 2.5 Check recipient opt-out and channel preferences
        const userPrefs = (profile.metadata as any)?.notificationPreferences;
        if (userPrefs?.optedOut === true) {
          await this.prisma.automationExecutionLog.upsert({
            where: {
              jobId_profileId_period: {
                jobId: job.id,
                profileId: profile.id,
                period: run.period,
              },
            },
            create: {
              jobId: job.id,
              runId: run.id,
              profileId: profile.id,
              period: run.period,
              channel: channels[0] || "SMS",
              status: ExecutionLogStatus.SKIPPED,
              recipient: profile.mobile || profile.email || "UNKNOWN",
              error: "Profile opted out of notifications",
            },
            update: {
              runId: run.id,
              status: ExecutionLogStatus.SKIPPED,
              error: "Profile opted out of notifications",
            },
          });
          continue;
        }

        const allowsSms = userPrefs?.sms !== false;
        const allowsEmail = userPrefs?.email !== false;

        // 3. Verify destination address for configured channels
        const hasSms =
          channels.includes("SMS") && Boolean(profile.mobile) && allowsSms;
        const hasEmail =
          channels.includes("EMAIL") && Boolean(profile.email) && allowsEmail;

        if (!hasSms && !hasEmail) {
          const reason =
            userPrefs && (!allowsSms || !allowsEmail)
              ? "Notification channel disabled by recipient preferences"
              : "No matching destination mobile or email for configured channel(s)";

          // No deliverable address for configured channels -> mark SKIPPED
          await this.prisma.automationExecutionLog.upsert({
            where: {
              jobId_profileId_period: {
                jobId: job.id,
                profileId: profile.id,
                period: run.period,
              },
            },
            create: {
              jobId: job.id,
              runId: run.id,
              profileId: profile.id,
              period: run.period,
              channel: channels[0] || "SMS",
              status: ExecutionLogStatus.SKIPPED,
              recipient: profile.mobile || profile.email || "UNKNOWN",
              error: reason,
            },
            update: {
              runId: run.id,
              status: ExecutionLogStatus.SKIPPED,
              error: reason,
            },
          });
          continue;
        }

        // 4. Prepare personalized message (with strict privacy redaction)
        const messageContent = this.templateService.resolveTemplate(
          templateBody,
          profile,
        );

        // Record execution log in QUEUED state
        const targetRecipient = hasSms ? profile.mobile! : profile.email!;
        const targetChannel = hasSms ? "SMS" : "EMAIL";

        const log = await this.prisma.automationExecutionLog.upsert({
          where: {
            jobId_profileId_period: {
              jobId: job.id,
              profileId: profile.id,
              period: run.period,
            },
          },
          create: {
            jobId: job.id,
            runId: run.id,
            profileId: profile.id,
            period: run.period,
            channel: targetChannel,
            status: ExecutionLogStatus.QUEUED,
            recipient: targetRecipient,
            messageContent,
          },
          update: {
            runId: run.id,
            status: ExecutionLogStatus.QUEUED,
            recipient: targetRecipient,
            messageContent,
          },
        });

        // 5. Send message with strict idempotency key
        try {
          const idempotencyKey = `auto:${job.id}:${profile.id}:${run.period}`;

          if (hasSms) {
            const sendResult = await this.notificationService.send(
              {
                to: profile.mobile!,
                templateId: job.id,
                content: messageContent,
                variables: {},
              },
              {
                channel: NotificationChannel.SMS,
                idempotencyKey,
              },
            );

            await this.prisma.automationExecutionLog.update({
              where: { id: log.id },
              data: {
                status: ExecutionLogStatus.SENT,
                sentAt: new Date(),
                externalId: (sendResult as any)?.idempotencyKey || null,
              },
            });
          } else if (hasEmail) {
            await this.notificationService.send(
              {
                to: profile.email!,
                templateId: job.id,
                content: messageContent,
                variables: {},
              },
              {
                channel: NotificationChannel.EMAIL,
                idempotencyKey,
              },
            );

            await this.prisma.automationExecutionLog.update({
              where: { id: log.id },
              data: {
                status: ExecutionLogStatus.SENT,
                sentAt: new Date(),
              },
            });
          }
        } catch (sendErr: any) {
          if (sendErr?.isFatal) {
            throw sendErr;
          }
          this.logger.error(
            `Failed to dispatch to profile ${profile.id} (${targetRecipient}): ${sendErr.message}`,
          );
          await this.prisma.automationExecutionLog.update({
            where: { id: log.id },
            data: {
              status: ExecutionLogStatus.FAILED,
              error: sendErr.message || "Dispatch failed",
            },
          });
        }

        processedInThisBatch++;
        // Periodically update intermediate progress (every 25 items) to minimize DB write locks
        if (processedInThisBatch % 25 === 0) {
          const counts = await this.countExecutionStatuses(runId);
          await this.prisma.automationJobRun.update({
            where: { id: runId },
            data: {
              sentCount: counts.sentCount,
              failedCount: counts.failedCount,
            },
          });
        }
      }

      // 6. Recount final statuses accurately from persistent execution logs
      const finalCounts = await this.countExecutionStatuses(runId);

      const finalRun = await this.prisma.automationJobRun.findUnique({
        where: { id: runId },
      });
      if (
        finalRun?.status === AutomationRunStatus.PAUSED ||
        finalRun?.status === AutomationRunStatus.CANCELLED
      ) {
        return finalRun;
      }

      const finalStatus =
        finalCounts.failedCount > 0 &&
        finalCounts.sentCount === 0 &&
        audience.length > 0
          ? AutomationRunStatus.FAILED
          : AutomationRunStatus.COMPLETED;

      const completed = await this.prisma.automationJobRun.update({
        where: { id: runId },
        data: {
          status: finalStatus,
          sentCount: finalCounts.sentCount,
          failedCount: finalCounts.failedCount,
          completedAt: new Date(),
        },
      });

      // Update job next/last run timestamps
      const nextRunAt = await this.schedulerService.computeNextRun(job);
      await this.prisma.automationJob.update({
        where: { id: job.id },
        data: {
          lastRunAt: new Date(),
          nextRunAt,
        },
      });

      // 7. Alert admins on failure if failure threshold is met (> 10% failure or total failure)
      if (finalCounts.failedCount > 0) {
        const totalAttempted = finalCounts.sentCount + finalCounts.failedCount;
        const failureRate =
          totalAttempted > 0 ? finalCounts.failedCount / totalAttempted : 1;
        const severity =
          finalCounts.sentCount === 0 || failureRate > 0.5
            ? "CRITICAL"
            : failureRate > 0.1
              ? "HIGH"
              : "WARNING";

        await this.prisma.automationAlert.create({
          data: {
            jobId: job.id,
            runId: run.id,
            severity,
            message: `অটোমেশন জব "${job.name}" এর প্রেরণে ${finalCounts.failedCount} টি ব্যর্থতা ঘটেছে (ব্যর্থতার হার ${(failureRate * 100).toFixed(1)}%).`,
            details: {
              runId: run.id,
              jobName: job.name,
              totalAudience: audience.length,
              sentCount: finalCounts.sentCount,
              failedCount: finalCounts.failedCount,
              failureRate,
            },
          },
        });
      }

      this.logger.log(
        `Completed run ${runId} (Status: ${finalStatus}, Sent: ${finalCounts.sentCount}, Failed: ${finalCounts.failedCount})`,
      );

      return completed;
    } catch (fatalErr: any) {
      if (fatalErr?.isInterrupted) {
        this.logger.warn(
          `Run ${runId} execution interrupted gracefully. Preserving state for resumption.`,
        );
        throw fatalErr;
      }
      this.logger.error(
        `Fatal failure during automation run ${runId}: ${fatalErr.message}`,
        fatalErr.stack,
      );
      try {
        await this.prisma.automationJobRun.update({
          where: { id: runId },
          data: {
            status: AutomationRunStatus.FAILED,
            errorMessage: fatalErr.message || "Fatal execution failure",
            completedAt: new Date(),
          },
        });
        await this.prisma.automationAlert.create({
          data: {
            jobId: run.jobId,
            runId: run.id,
            severity: "CRITICAL",
            message: `Automation run "${run.id}" terminated fatally: ${fatalErr.message}`,
            details: { runId: run.id, error: fatalErr.message },
          },
        });
      } catch (cleanupErr) {
        this.logger.error(`Failed to record run failure status: ${cleanupErr}`);
      }
      throw fatalErr;
    }
  }

  /**
   * Helper: Counts execution statuses for a run directly from persistent logs.
   */
  private async countExecutionStatuses(
    runId: string,
  ): Promise<{ sentCount: number; failedCount: number; skippedCount: number }> {
    const [sentCount, failedCount, skippedCount] = await Promise.all([
      this.prisma.automationExecutionLog.count({
        where: { runId, status: ExecutionLogStatus.SENT },
      }),
      this.prisma.automationExecutionLog.count({
        where: { runId, status: ExecutionLogStatus.FAILED },
      }),
      this.prisma.automationExecutionLog.count({
        where: { runId, status: ExecutionLogStatus.SKIPPED },
      }),
    ]);
    return { sentCount, failedCount, skippedCount };
  }

  /**
   * Pauses an active automation run. Worker pauses processing at next iteration.
   */
  async pauseRun(runId: string, adminId?: string): Promise<AutomationJobRun> {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }
    if (
      run.status === AutomationRunStatus.COMPLETED ||
      run.status === AutomationRunStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot pause a run with status ${run.status}`,
      );
    }

    const updated = await this.prisma.automationJobRun.update({
      where: { id: runId },
      data: { status: AutomationRunStatus.PAUSED },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "PAUSE_AUTOMATION_RUN", { runId });
    }

    return updated;
  }

  /**
   * Resumes a paused or previously failed automation run.
   */
  async resumeRun(runId: string, adminId?: string): Promise<AutomationJobRun> {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }
    if (
      run.status !== AutomationRunStatus.PAUSED &&
      run.status !== AutomationRunStatus.FAILED
    ) {
      throw new BadRequestException(
        `Only paused or failed runs can be resumed (current status: ${run.status})`,
      );
    }

    const updated = await this.prisma.automationJobRun.update({
      where: { id: runId },
      data: { status: AutomationRunStatus.QUEUED },
    });

    // Re-enqueue to BullMQ
    try {
      await this.automationQueue.add(
        "process-run",
        {
          runId: run.id,
          jobId: run.jobId,
          period: run.period,
        },
        {
          jobId: `run-${run.id}-${Date.now()}`,
          removeOnComplete: true,
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
        },
      );
    } catch (err) {
      this.logger.warn(`Failed to re-enqueue run ${runId} to queue: ${err}`);
    }

    if (adminId) {
      await this.audit.logAction(adminId, "RESUME_AUTOMATION_RUN", { runId });
    }

    return updated;
  }

  /**
   * Cancels an active or queued automation run.
   */
  async cancelRun(runId: string, adminId?: string): Promise<AutomationJobRun> {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }
    if (run.status === AutomationRunStatus.COMPLETED) {
      throw new BadRequestException("Cannot cancel an already completed run");
    }

    const updated = await this.prisma.automationJobRun.update({
      where: { id: runId },
      data: {
        status: AutomationRunStatus.CANCELLED,
        completedAt: new Date(),
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "CANCEL_AUTOMATION_RUN", { runId });
    }

    return updated;
  }

  /**
   * Tracks a message link click atomically, updating execution log and incrementing run clickedCount.
   */
  async recordClick(executionLogId: string): Promise<AutomationExecutionLog> {
    const log = await this.prisma.automationExecutionLog.findUnique({
      where: { id: executionLogId },
    });
    if (!log) {
      throw new NotFoundException(`Execution log ${executionLogId} not found`);
    }

    if (!log.clickedAt) {
      if (typeof this.prisma.automationExecutionLog.updateMany === "function") {
        const updateResult =
          await this.prisma.automationExecutionLog.updateMany({
            where: { id: executionLogId, clickedAt: null },
            data: { clickedAt: new Date() },
          });

        if (updateResult.count > 0) {
          await this.prisma.automationJobRun.update({
            where: { id: log.runId },
            data: { clickedCount: { increment: 1 } },
          });
        }
      } else {
        await this.prisma.automationExecutionLog.update({
          where: { id: executionLogId },
          data: { clickedAt: new Date() },
        });
        await this.prisma.automationJobRun.update({
          where: { id: log.runId },
          data: { clickedCount: { increment: 1 } },
        });
      }
    }

    return (await this.prisma.automationExecutionLog.findUnique({
      where: { id: executionLogId },
    }))!;
  }

  /**
   * Recovers any runs left in QUEUED or RUNNING state after worker crash/restart.
   */
  async recoverOrphanedRuns(): Promise<number> {
    const orphanedRuns = await this.prisma.automationJobRun.findMany({
      where: {
        status: {
          in: [AutomationRunStatus.QUEUED, AutomationRunStatus.RUNNING],
        },
      },
    });

    let recovered = 0;
    for (const run of orphanedRuns) {
      try {
        await this.automationQueue.add(
          "process-run",
          {
            runId: run.id,
            jobId: run.jobId,
            period: run.period,
          },
          {
            jobId: `run-${run.id}`,
            attempts: 3,
            backoff: { type: "exponential", delay: 2000 },
            removeOnComplete: true,
          },
        );
        recovered++;
      } catch (err: any) {
        this.logger.warn(
          `Could not re-enqueue orphaned run ${run.id}: ${err.message}`,
        );
      }
    }

    if (recovered > 0) {
      this.logger.log(
        `Recovered ${recovered} orphaned/interrupted automation runs on worker startup`,
      );
    }

    return recovered;
  }

  /**
   * Evaluates all due automation jobs (nextRunAt <= now) and triggers them on schedule.
   */
  async triggerDueJobs(adminId?: string): Promise<AutomationJobRun[]> {
    const dueJobs = await this.schedulerService.getDueJobs();
    const triggeredRuns: AutomationJobRun[] = [];

    for (const job of dueJobs) {
      try {
        const run = await this.triggerRun(
          job.id,
          { runType: "SCHEDULED" },
          adminId || "system-scheduler",
        );
        triggeredRuns.push(run);

        // Advance job nextRunAt
        const nextRunAt = await this.schedulerService.computeNextRun(
          job,
          new Date(),
        );
        await this.prisma.automationJob.update({
          where: { id: job.id },
          data: { nextRunAt },
        });
      } catch (err: any) {
        this.logger.error(
          `Failed to trigger due job "${job.name}": ${err.message}`,
          err.stack,
        );
      }
    }

    this.logger.log(
      `Triggered ${triggeredRuns.length} due automation jobs on schedule`,
    );
    return triggeredRuns;
  }

  /**
   * Retrieves run details and execution progress.
   */
  async getRun(runId: string) {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
      include: {
        job: true,
        _count: {
          select: { executionLogs: true },
        },
      },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }
    return run;
  }

  /**
   * Lists historical runs.
   */
  async listRuns(jobId?: string, status?: string) {
    const where: Prisma.AutomationJobRunWhereInput = {};
    if (jobId) where.jobId = jobId;
    if (status) where.status = status as any;

    return this.prisma.automationJobRun.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        job: { select: { id: true, name: true, channels: true } },
      },
      take: 50,
    });
  }

  /**
   * Lists granular per-recipient execution logs for a run.
   */
  async getExecutionLogs(
    runId: string,
    query: { status?: string; search?: string },
  ) {
    const where: Prisma.AutomationExecutionLogWhereInput = { runId };
    if (query.status) {
      where.status = query.status as any;
    }
    if (query.search?.trim()) {
      where.OR = [
        { recipient: { contains: query.search.trim() } },
        {
          messageContent: {
            contains: query.search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    return this.prisma.automationExecutionLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  /**
   * Lists automation failure alerts.
   */
  async listAlerts(resolved?: boolean) {
    const where: Prisma.AutomationAlertWhereInput = {};
    if (typeof resolved === "boolean") {
      where.resolved = resolved;
    }

    return this.prisma.automationAlert.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        job: { select: { id: true, name: true } },
      },
      take: 50,
    });
  }

  /**
   * Resolves an alert.
   */
  async resolveAlert(id: string, adminId?: string) {
    const alert = await this.prisma.automationAlert.update({
      where: { id },
      data: { resolved: true },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "RESOLVE_AUTOMATION_ALERT", {
        alertId: id,
      });
    }

    return alert;
  }

  /**
   * Retrieves recent Moon Sighting adjustments and related audit logs.
   */
  async getMoonSightingHistory() {
    const [settings, auditLogs] = await Promise.all([
      this.prisma.islamicCalendarSetting.findMany({
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      this.prisma.auditLog.findMany({
        where: {
          action: {
            in: ["MOON_SIGHTING_ADJUSTMENT", "SET_MOON_SIGHTING_OFFSET"],
          },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          admin: {
            select: { id: true, email: true },
          },
        },
      }),
    ]);
    return { settings, auditLogs };
  }

  // ==========================================
  // Operational Controls (Kill Switch, Quiet Hours, Opt-outs)
  // ==========================================

  /**
   * Retrieves the global automation kill switch status.
   */
  async getKillSwitchStatus(): Promise<{
    active: boolean;
    reason?: string;
    updatedAt?: Date;
    updatedBy?: string;
  }> {
    if (typeof this.prisma?.setting?.findUnique !== "function") {
      return { active: false };
    }

    try {
      const setting = await retryAsync(
        () =>
          this.prisma.setting.findUnique({
            where: { key: "automation_kill_switch" },
          }),
        {
          retries: 3,
          logger: this.logger,
          context: "AutomationService.getKillSwitchStatus",
        },
      );
      if (!setting || !setting.value) {
        return { active: false };
      }
      const parsed = JSON.parse(setting.value);
      return {
        active: Boolean(parsed.active),
        reason: parsed.reason,
        updatedAt: parsed.updatedAt ? new Date(parsed.updatedAt) : undefined,
        updatedBy: parsed.updatedBy,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `ALERT: Kill-switch verification failed (${msg}); failing safe with active=true`,
      );
      return {
        active: true,
        reason: `FAIL-SAFE: unable to verify global kill switch status (${msg})`,
      };
    }
  }

  /**
   * Helper to check if kill switch is active.
   */
  async isKillSwitchActive(): Promise<boolean> {
    const status = await this.getKillSwitchStatus();
    return status.active;
  }

  /**
   * Sets the global automation kill switch status.
   */
  async setKillSwitchStatus(
    active: boolean,
    reason?: string,
    adminId?: string,
  ) {
    const payload = {
      active,
      reason:
        reason?.trim() ||
        (active
          ? "Emergency stop triggered by administrator"
          : "Resumed by administrator"),
      updatedBy: adminId || "system",
      updatedAt: new Date().toISOString(),
    };

    await this.prisma.setting.upsert({
      where: { key: "automation_kill_switch" },
      create: { key: "automation_kill_switch", value: JSON.stringify(payload) },
      update: { value: JSON.stringify(payload) },
    });

    if (adminId) {
      await this.audit.logAction(
        adminId,
        "SET_AUTOMATION_KILL_SWITCH",
        payload,
      );
    }

    if (active) {
      this.logger.warn(
        `GLOBAL AUTOMATION KILL SWITCH ACTIVATED by ${adminId}: ${payload.reason}`,
      );
      await this.prisma.automationAlert.create({
        data: {
          severity: "CRITICAL",
          message: `জরুরি কিল সুইচ সক্রিয় করা হয়েছে: ${payload.reason} (Global Kill Switch Activated)`,
          details: payload,
        },
      });
    } else {
      this.logger.log(
        `Global automation kill switch deactivated by ${adminId}`,
      );
    }

    return payload;
  }

  /**
   * Retrieves Asia/Dhaka Quiet Hours configuration.
   */
  async getQuietHoursConfig(): Promise<{
    enabled: boolean;
    start: string;
    end: string;
  }> {
    try {
      const setting = await this.prisma.setting.findUnique({
        where: { key: "automation_quiet_hours" },
      });
      if (!setting || !setting.value) {
        return { enabled: true, start: "22:00", end: "06:00" };
      }
      const parsed = JSON.parse(setting.value);
      return {
        enabled: parsed.enabled ?? true,
        start: parsed.start || "22:00",
        end: parsed.end || "06:00",
      };
    } catch {
      return { enabled: true, start: "22:00", end: "06:00" };
    }
  }

  /**
   * Sets Asia/Dhaka Quiet Hours configuration.
   */
  async setQuietHoursConfig(config: QuietHoursConfigDto, adminId?: string) {
    const payload = {
      enabled: config.enabled ?? true,
      start: config.start || "22:00",
      end: config.end || "06:00",
    };

    await this.prisma.setting.upsert({
      where: { key: "automation_quiet_hours" },
      create: { key: "automation_quiet_hours", value: JSON.stringify(payload) },
      update: { value: JSON.stringify(payload) },
    });

    if (adminId) {
      await this.audit.logAction(
        adminId,
        "SET_AUTOMATION_QUIET_HOURS",
        payload,
      );
    }

    return payload;
  }

  /**
   * Evaluates if quiet hours are currently active in Asia/Dhaka (UTC+6).
   */
  async isQuietHoursActive(refTime: Date = new Date()): Promise<boolean> {
    const config = await this.getQuietHoursConfig();
    if (!config.enabled) {
      return false;
    }

    // Convert to Asia/Dhaka local time (UTC+6)
    const dhakaTime = new Date(refTime.getTime() + 6 * 3600 * 1000);
    const hour = dhakaTime.getUTCHours();
    const min = dhakaTime.getUTCMinutes();
    const currentMinutes = hour * 60 + min;

    const [startH, startM] = (config.start || "22:00").split(":").map(Number);
    const [endH, endM] = (config.end || "06:00").split(":").map(Number);

    const startMinutes = (startH ?? 22) * 60 + (startM ?? 0);
    const endMinutes = (endH ?? 6) * 60 + (endM ?? 0);

    if (startMinutes > endMinutes) {
      // Crosses midnight: e.g., 22:00 (1320) to 06:00 (360)
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    } else {
      // Same day interval
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    }
  }

  /**
   * Retrieves profile notification preferences and opt-out state.
   */
  async getProfilePreferences(
    profileId: string,
  ): Promise<ProfilePreferencesDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      select: { metadata: true },
    });
    if (!profile) {
      throw new NotFoundException(`Profile ${profileId} not found`);
    }

    const meta = (profile.metadata as any) || {};
    const prefs = meta.notificationPreferences || {};
    return {
      sms: prefs.sms ?? true,
      email: prefs.email ?? true,
      push: prefs.push ?? true,
      optedOut: prefs.optedOut ?? false,
    };
  }

  /**
   * Updates profile notification preferences and opt-out state.
   */
  async setProfilePreferences(
    profileId: string,
    prefs: ProfilePreferencesDto,
    adminId?: string,
  ): Promise<ProfilePreferencesDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) {
      throw new NotFoundException(`Profile ${profileId} not found`);
    }

    const existingMeta = (profile.metadata as any) || {};
    const existingPrefs = existingMeta.notificationPreferences || {
      sms: true,
      email: true,
      push: true,
      optedOut: false,
    };

    const updatedPrefs = {
      ...existingPrefs,
      ...prefs,
    };

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: {
          ...existingMeta,
          notificationPreferences: updatedPrefs,
        },
      },
    });

    if (adminId) {
      await this.audit.logAction(
        adminId,
        "UPDATE_PROFILE_NOTIFICATION_PREFERENCES",
        {
          profileId,
          prefs: updatedPrefs,
        },
      );
    }

    return updatedPrefs;
  }

  /**
   * Granular run drill-down with recipient details, clickedAt timestamps, and pagination.
   * Enables operator to answer "did Tuesday khutba go out and who opened it?" in under 30 seconds.
   */
  async getRunDrilldown(runId: string, query: RunDrilldownQueryDto = {}) {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
      include: {
        job: { select: { id: true, name: true, channels: true } },
      },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

    const where: Prisma.AutomationExecutionLogWhereInput = { runId };

    if (query.status) {
      where.status = query.status as any;
    }

    if (query.clickedOnly) {
      where.clickedAt = { not: null };
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { recipient: { contains: s, mode: "insensitive" } },
        { messageContent: { contains: s, mode: "insensitive" } },
        { profile: { name: { contains: s, mode: "insensitive" } } },
        { profile: { mobile: { contains: s } } },
      ];
    }

    const [total, logs] = await Promise.all([
      this.prisma.automationExecutionLog.count({ where }),
      this.prisma.automationExecutionLog.findMany({
        where,
        include: {
          profile: {
            select: {
              id: true,
              name: true,
              mobile: true,
              category: true,
              district: { select: { id: true, name: true, nameBn: true } },
            },
          },
        },
        orderBy: query.clickedOnly
          ? { clickedAt: "desc" }
          : { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const summaryCounts = await this.countExecutionStatuses(runId);
    const totalAudience =
      run.audienceSize || summaryCounts.sentCount + summaryCounts.failedCount;
    const deliveryRate =
      totalAudience > 0 ? (summaryCounts.sentCount / totalAudience) * 100 : 0;
    const clickRate =
      summaryCounts.sentCount > 0
        ? (run.clickedCount / summaryCounts.sentCount) * 100
        : 0;

    const items: ExecutionLogDrilldownItem[] = logs.map((log) => ({
      id: log.id,
      profileId: log.profileId,
      recipient: log.recipient,
      profileName: log.profile?.name || undefined,
      mobile: log.profile?.mobile || log.recipient,
      category: log.profile?.category || undefined,
      district:
        (log.profile?.district as any)?.nameBn ||
        (log.profile?.district as any)?.name ||
        undefined,
      channel: log.channel,
      status: log.status,
      error: log.error,
      cost: log.cost,
      sentAt: log.sentAt,
      clickedAt: log.clickedAt,
      createdAt: log.createdAt,
    }));

    return {
      run: {
        id: run.id,
        jobId: run.jobId,
        jobName: run.job.name,
        period: run.period,
        status: run.status,
        audienceSize: run.audienceSize,
        sentCount: run.sentCount,
        failedCount: run.failedCount,
        clickedCount: run.clickedCount,
        estimatedCost: run.estimatedCost,
        startedAt: run.startedAt,
        completedAt: run.completedAt,
        deliveryRate: Number(deliveryRate.toFixed(1)),
        clickRate: Number(clickRate.toFixed(1)),
      },
      summary: {
        totalLogs: summaryCounts.sentCount + summaryCounts.failedCount,
        sentCount: summaryCounts.sentCount,
        failedCount: summaryCounts.failedCount,
        clickedCount: run.clickedCount,
        deliveryRate: Number(deliveryRate.toFixed(1)),
        clickRate: Number(clickRate.toFixed(1)),
      },
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Safely retries only FAILED delivery logs for a given run with strict idempotency.
   */
  async retryFailedRunDeliveries(runId: string, adminId?: string) {
    const run = await this.prisma.automationJobRun.findUnique({
      where: { id: runId },
      include: { job: true },
    });
    if (!run) {
      throw new NotFoundException(`Run ${runId} not found`);
    }

    const failedLogs = await this.prisma.automationExecutionLog.findMany({
      where: {
        runId,
        status: ExecutionLogStatus.FAILED,
      },
      include: {
        profile: true,
      },
    });

    if (failedLogs.length === 0) {
      return {
        retriedCount: 0,
        succeededCount: 0,
        failedCount: 0,
        message: "No failed deliveries found to retry",
      };
    }

    let succeededCount = 0;
    let stillFailedCount = 0;

    for (const log of failedLogs) {
      try {
        // Atomic claim: Transition status from FAILED to QUEUED to prevent concurrent double-send
        if (
          typeof this.prisma.automationExecutionLog.updateMany === "function"
        ) {
          const claim = await this.prisma.automationExecutionLog.updateMany({
            where: { id: log.id, status: ExecutionLogStatus.FAILED },
            data: { status: ExecutionLogStatus.QUEUED, error: null },
          });
          if (claim && typeof claim.count === "number" && claim.count === 0) {
            // Already claimed or processed by another concurrent retry request
            continue;
          }
        }

        const isSms = log.channel === "SMS";
        const idempotencyKey = `retry:${run.jobId}:${log.profileId}:${run.period}`;

        if (isSms) {
          await this.notificationService.send(
            {
              to: log.recipient,
              templateId: run.jobId,
              content: log.messageContent || "",
              variables: {},
            },
            {
              channel: NotificationChannel.SMS,
              idempotencyKey,
            },
          );
        } else {
          await this.notificationService.send(
            {
              to: log.recipient,
              templateId: run.jobId,
              content: log.messageContent || "",
              variables: {},
            },
            {
              channel: NotificationChannel.EMAIL,
              idempotencyKey,
            },
          );
        }

        await this.prisma.automationExecutionLog.update({
          where: { id: log.id },
          data: {
            status: ExecutionLogStatus.SENT,
            sentAt: new Date(),
            error: null,
          },
        });
        succeededCount++;
      } catch (err: any) {
        this.logger.error(
          `Retry delivery failed for log ${log.id}: ${err.message}`,
        );
        await this.prisma.automationExecutionLog.update({
          where: { id: log.id },
          data: {
            error: `Retry failed: ${err.message}`,
          },
        });
        stillFailedCount++;
      }
    }

    // Update run counts and status
    const finalCounts = await this.countExecutionStatuses(runId);
    const newStatus =
      finalCounts.failedCount === 0
        ? AutomationRunStatus.COMPLETED
        : run.status;
    await this.prisma.automationJobRun.update({
      where: { id: runId },
      data: {
        sentCount: finalCounts.sentCount,
        failedCount: finalCounts.failedCount,
        status: newStatus,
      },
    });

    if (adminId) {
      await this.audit.logAction(
        adminId,
        "RETRY_AUTOMATION_FAILED_DELIVERIES",
        {
          runId,
          retriedCount: failedLogs.length,
          succeededCount,
          stillFailedCount,
        },
      );
    }

    return {
      retriedCount: failedLogs.length,
      succeededCount,
      failedCount: stillFailedCount,
    };
  }

  /**
   * Aggregates automation dashboard metrics, operational statuses, and job cards.
   */
  async getAutomationDashboard(): Promise<AutomationDashboardDto> {
    const [activeJobsCount, killSwitchActive, quietHoursActive] =
      await Promise.all([
        this.prisma.automationJob.count({ where: { enabled: true } }),
        this.isKillSwitchActive(),
        this.isQuietHoursActive(),
      ]);

    // Asia/Dhaka today start (UTC+6)
    const now = new Date();
    const dhakaNow = new Date(now.getTime() + 6 * 3600 * 1000);
    const dhakaMidnight = new Date(
      Date.UTC(
        dhakaNow.getUTCFullYear(),
        dhakaNow.getUTCMonth(),
        dhakaNow.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
    const utcTodayStart = new Date(dhakaMidnight.getTime() - 6 * 3600 * 1000);

    const [todayRuns, jobs] = await Promise.all([
      this.prisma.automationJobRun.findMany({
        where: {
          createdAt: { gte: utcTodayStart },
        },
        select: {
          id: true,
          sentCount: true,
          failedCount: true,
          clickedCount: true,
          estimatedCost: true,
        },
      }),
      this.prisma.automationJob.findMany({
        orderBy: { name: "asc" },
        include: {
          runs: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      }),
    ]);

    let sentToday = 0;
    let failedToday = 0;
    let clickedToday = 0;
    let totalCostToday = 0;

    for (const r of todayRuns) {
      sentToday += r.sentCount;
      failedToday += r.failedCount;
      clickedToday += r.clickedCount;
      totalCostToday += r.estimatedCost;
    }

    const averageClickRate =
      sentToday > 0 ? (clickedToday / sentToday) * 100 : 0;

    const jobItems: AutomationJobDashboardItem[] = jobs.map((job) => {
      const lastRun = job.runs[0] || null;
      const audienceSize = lastRun?.audienceSize || 0;
      const deliveryRate =
        audienceSize > 0 ? (lastRun!.sentCount / audienceSize) * 100 : 0;
      const clickRate =
        lastRun && lastRun.sentCount > 0
          ? (lastRun.clickedCount / lastRun.sentCount) * 100
          : 0;
      const totalCost = lastRun?.estimatedCost || 0;
      const lastRunResult = lastRun ? lastRun.status : "NEVER_RUN";

      return {
        id: job.id,
        name: job.name,
        description: job.description,
        scheduleType: job.scheduleType,
        cronExpression: job.cronExpression,
        hijriRule: job.hijriRule,
        enabled: job.enabled,
        nextRunAt: job.nextRunAt,
        lastRunAt: job.lastRunAt,
        lastRunResult,
        audienceSize,
        deliveryRate: Number(deliveryRate.toFixed(1)),
        clickRate: Number(clickRate.toFixed(1)),
        totalCost: Number(totalCost.toFixed(2)),
        lastRun: lastRun
          ? {
              id: lastRun.id,
              period: lastRun.period,
              status: lastRun.status,
              startedAt: lastRun.startedAt,
              completedAt: lastRun.completedAt,
              audienceSize: lastRun.audienceSize,
              sentCount: lastRun.sentCount,
              failedCount: lastRun.failedCount,
              clickedCount: lastRun.clickedCount,
              estimatedCost: lastRun.estimatedCost,
            }
          : null,
      };
    });

    return {
      kpis: {
        totalActiveJobs: activeJobsCount,
        totalRunsToday: todayRuns.length,
        sentToday,
        failedToday,
        averageClickRate: Number(averageClickRate.toFixed(1)),
        totalCostToday: Number(totalCostToday.toFixed(2)),
        killSwitchActive,
        quietHoursActive,
      },
      jobs: jobItems,
    };
  }
}
