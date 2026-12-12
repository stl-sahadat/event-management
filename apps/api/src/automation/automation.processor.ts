import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from "@nestjs/common";
import { AutomationService } from "./automation.service";

@Injectable()
@Processor("automation-engine")
export class AutomationProcessor
  extends WorkerHost
  implements BeforeApplicationShutdown, OnApplicationBootstrap
{
  private readonly logger = new Logger(AutomationProcessor.name);
  private abortController = new AbortController();

  constructor(private readonly automationService: AutomationService) {
    super();
  }

  async onApplicationBootstrap() {
    this.logger.log(
      "AutomationProcessor initialized. Recovering any orphaned or interrupted runs...",
    );
    try {
      await this.automationService.recoverOrphanedRuns();
    } catch (err: any) {
      this.logger.warn(
        `Failed to recover orphaned runs on startup: ${err.message}`,
      );
    }
  }

  beforeApplicationShutdown(signal?: string) {
    this.logger.warn(
      `Worker application shutting down (${signal || "SIGTERM"}). Aborting active automation loops gracefully...`,
    );
    this.abortController.abort();
  }

  async process(
    job: Job<{ runId?: string; jobId?: string; period?: string }>,
  ): Promise<any> {
    if (job.name === "check-due-jobs") {
      const runs =
        await this.automationService.triggerDueJobs("system-scheduler");
      return { triggeredCount: runs.length };
    }

    const { runId, jobId, period } = job.data;
    if (!runId) {
      this.logger.warn(`Automation job ${job.id} has no runId, skipping`);
      return { skipped: true };
    }

    this.logger.log(
      `Worker processing automation run: runId=${runId}, jobId=${jobId}, period=${period}`,
    );

    try {
      const result = await this.automationService.executeRun(
        runId,
        this.abortController.signal,
      );
      this.logger.log(
        `Successfully finished automation run ${runId} (status: ${result.status}, sent: ${result.sentCount})`,
      );
      return {
        runId,
        status: result.status,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
      };
    } catch (err: any) {
      this.logger.error(
        `Execution halted for automation run ${runId}: ${err.message}`,
        err.stack,
      );
      throw err;
    }
  }
}
