import { Injectable, Logger } from "@nestjs/common";
import { CronExpressionParser } from "cron-parser";
import {
  AutomationHijriService,
  HijriDateInfo,
} from "./automation-hijri.service";
import { AutomationJob, AutomationRunStatus } from "@prisma/client";
import { HijriRuleDto } from "./dto/automation.dto";
import { PrismaService } from "../prisma/prisma.service";

export interface HijriJobShiftPreview {
  id: string;
  name: string;
  description: string | null;
  ruleType: string;
  ruleSummary: string;
  currentNextRunAt: Date | null;
  projectedNextRunAt: Date | null;
  shiftDeltaHours: number;
  willShift: boolean;
}

export interface MoonSightingShiftPreviewResponse {
  currentOffset: number;
  candidateOffset: number;
  todayCurrent: HijriDateInfo;
  todayProjected: HijriDateInfo;
  totalHijriJobs: number;
  shiftingJobsCount: number;
  jobs: HijriJobShiftPreview[];
}

@Injectable()
export class AutomationSchedulerService {
  private readonly logger = new Logger(AutomationSchedulerService.name);

  constructor(
    private readonly hijriService: AutomationHijriService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Calculates the next execution timestamp for an automation job based on its schedule type.
   */
  async computeNextRun(
    job: Pick<AutomationJob, "scheduleType" | "cronExpression" | "hijriRule">,
    fromDate: Date = new Date(),
    overrideOffset?: number,
  ): Promise<Date | null> {
    if (job.scheduleType === "CRON") {
      if (!job.cronExpression) return null;
      try {
        const interval = CronExpressionParser.parse(job.cronExpression, {
          currentDate: fromDate,
          tz: "Asia/Dhaka",
        });
        return interval.next().toDate();
      } catch (err: any) {
        this.logger.error(
          `Invalid cron expression "${job.cronExpression}": ${err.message}`,
        );
        return null;
      }
    }

    if (job.scheduleType === "HIJRI") {
      if (!job.hijriRule) return null;
      try {
        const rule = job.hijriRule as unknown as HijriRuleDto;
        return await this.hijriService.calculateNextHijriRun(
          rule,
          fromDate,
          overrideOffset,
        );
      } catch (err: any) {
        this.logger.error(`Error calculating next Hijri run: ${err.message}`);
        return null;
      }
    }

    // MANUAL or EVENT_DRIVEN schedules have no deterministic next run
    return null;
  }

  /**
   * Generates a human-readable summary of a Hijri rule.
   */
  getHijriRuleSummary(rule?: HijriRuleDto | null): string {
    if (!rule) return "নিয়মিত হিজরি শিডিউল";
    if (rule.type === "PREDEFINED") {
      switch (rule.event) {
        case "ASHURA":
          return "পবিত্র আশুরা (১০ই মুহররম ও ৯ই তাসুআ)";
        case "ARAFAH":
          return "পবিত্র আরাফার দিন (৯ই জিলহজ)";
        case "EID_UL_ADHA":
          return "ঈদুল আজহা (১০ই জিলহজ)";
        case "FIRST_10_DHUL_HIJJAH":
          return "জিলহজের প্রথম ১০ দিন";
        case "RAMADAN_START":
          return "পবিত্র রমজান শুরু (১লা রমজান)";
        case "AYYAM_AL_BEED_REMINDER":
          return "প্রতি চান্দ্রমাসের ১২ তারিখ মাগরিবের পর (আইয়ামে বীজের রোজার প্রস্তুতি)";
        case "RAMADAN_PREPARATION":
          return "রমজান প্রস্তুতি উইন্ডো (১৫ই শাবান থেকে)";
        default:
          return `ইসলামিক মাইলফলক: ${rule.event}`;
      }
    }
    if (rule.type === "MONTHLY_DAY") {
      if (rule.day === 12 && rule.afterMaghrib) {
        return "প্রতি চান্দ্রমাসের ১২ তারিখ মাগরিবের পর (আইয়ামে বীজের রোজার প্রস্তুতি)";
      }
      return `প্রতি চান্দ্রমাসের ${rule.day} তারিখ${rule.afterMaghrib ? " (মাগরিবের পর)" : ""}`;
    }
    if (rule.type === "SPECIFIC_DATE") {
      return `নির্দিষ্ট হিজরি তারিখ: ${rule.day}/${rule.month}`;
    }
    return "হিজরি শিডিউল";
  }

  /**
   * Previews how a proposed candidate moon sighting offset will affect pending/active Hijri jobs.
   */
  async previewHijriJobShifts(
    candidateOffset: number,
    fromDate: Date = new Date(),
  ): Promise<MoonSightingShiftPreviewResponse> {
    const currentOffset = await this.hijriService.getActiveOffset();

    const [todayCurrent, todayProjected, jobs] = await Promise.all([
      this.hijriService.getHijriDate(fromDate, currentOffset),
      this.hijriService.getHijriDate(fromDate, candidateOffset),
      this.prisma.automationJob.findMany({
        where: {
          scheduleType: "HIJRI",
          enabled: true,
        },
        orderBy: { nextRunAt: "asc" },
      }),
    ]);

    const previews: HijriJobShiftPreview[] = [];
    let shiftingCount = 0;

    for (const job of jobs) {
      const currentNextRun =
        job.nextRunAt && job.nextRunAt.getTime() > fromDate.getTime()
          ? job.nextRunAt
          : await this.computeNextRun(job, fromDate, currentOffset);
      const projectedNextRun = await this.computeNextRun(
        job,
        fromDate,
        candidateOffset,
      );

      let deltaHours = 0;
      let willShift = false;

      if (currentNextRun && projectedNextRun) {
        deltaHours = Math.round(
          (projectedNextRun.getTime() - currentNextRun.getTime()) /
            (1000 * 3600),
        );
        willShift = Math.abs(deltaHours) >= 1;
      } else if (currentNextRun !== projectedNextRun) {
        willShift = true;
      }

      if (willShift) shiftingCount++;

      const rule = job.hijriRule as unknown as HijriRuleDto;

      previews.push({
        id: job.id,
        name: job.name,
        description: job.description,
        ruleType: rule?.type || "HIJRI",
        ruleSummary: this.getHijriRuleSummary(rule),
        currentNextRunAt: currentNextRun,
        projectedNextRunAt: projectedNextRun,
        shiftDeltaHours: deltaHours,
        willShift,
      });
    }

    return {
      currentOffset,
      candidateOffset,
      todayCurrent,
      todayProjected,
      totalHijriJobs: jobs.length,
      shiftingJobsCount: shiftingCount,
      jobs: previews,
    };
  }

  /**
   * Recalculates and updates nextRunAt for all active Hijri jobs upon moon-sighting adjustment.
   * Also re-plans any PENDING or PLANNING job runs.
   */
  async rescheduleAllHijriJobs(): Promise<number> {
    const jobs = await this.prisma.automationJob.findMany({
      where: {
        scheduleType: "HIJRI",
        enabled: true,
      },
    });

    let updatedCount = 0;
    for (const job of jobs) {
      const nextRunAt = await this.computeNextRun(job);
      await this.prisma.automationJob.update({
        where: { id: job.id },
        data: { nextRunAt },
      });
      updatedCount++;
    }

    // Also re-plan any pending job runs
    try {
      const pendingRuns = await this.prisma.automationJobRun.findMany({
        where: {
          status: {
            in: [AutomationRunStatus.PENDING, AutomationRunStatus.PLANNING],
          },
          job: { scheduleType: "HIJRI" },
        },
        include: { job: true },
      });

      for (const run of pendingRuns) {
        // Update period key to reflect the newly re-planned execution period
        const targetDate = run.job?.nextRunAt || new Date();
        const updatedPeriod = this.getDhakaPeriodKey(targetDate, "HIJRI");
        await this.prisma.automationJobRun.update({
          where: { id: run.id },
          data: { period: updatedPeriod },
        });
      }
    } catch (err: any) {
      this.logger.warn(`Failed to re-plan pending runs: ${err.message}`);
    }

    this.logger.log(
      `Rescheduled ${updatedCount} active Hijri jobs following moon sighting adjustment`,
    );
    return updatedCount;
  }

  /**
   * Finds all enabled jobs whose nextRunAt timestamp is due (less than or equal to current time).
   */
  async getDueJobs(): Promise<AutomationJob[]> {
    return this.prisma.automationJob.findMany({
      where: {
        enabled: true,
        scheduleType: { in: ["CRON", "HIJRI"] },
        nextRunAt: { lte: new Date() },
      },
      orderBy: { nextRunAt: "asc" },
    });
  }

  /**
   * Formats the current date or period key in Asia/Dhaka time.
   * E.g. "2026-11-22" for daily, or "2026-11-22_14" for intra-day hourly schedules.
   */
  getDhakaPeriodKey(
    date: Date = new Date(),
    scheduleType?: string,
    cronExpression?: string | null,
  ): string {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    // Returns YYYY-MM-DD
    const isoDate = formatter.format(date);

    // If cron is sub-daily (multiple runs per day), include Dhaka hour to avoid duplicate collision
    if (scheduleType === "CRON" && cronExpression) {
      const parts = cronExpression.trim().split(/\s+/);
      const hourPart = parts[1];
      const isSubDaily =
        hourPart === "*" || hourPart?.includes("/") || hourPart?.includes(",");
      if (isSubDaily) {
        const timeParts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          hour12: false,
        }).format(date);
        return `${isoDate}_H${timeParts}`;
      }
    }

    return isoDate;
  }
}
