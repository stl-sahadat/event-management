import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AutomationHijriService } from "../automation/automation-hijri.service";
import { AutomationSchedulerService } from "../automation/automation-scheduler.service";
import { PrayerTimesService } from "../common/prayer-times/prayer-times.service";
import { UpdateSettingsDto } from "./dto/settings.dto";

const DEFAULT_QUIET_HOURS = {
  enabled: true,
  startTime: "22:00",
  endTime: "06:00",
  timezone: "Asia/Dhaka",
};

const DEFAULT_RED_FLAG = {
  thresholdDays: 60,
  responseDefinition: "ANY_ACTIVITY_OR_CALL",
};

const DEFAULT_KPI_TARGETS = {
  monthlyActiveRatePct: 75,
  khutbaSubmissionRatePct: 60,
  annualTrainingTarget: 1500,
};

const DEFAULT_SITE_STATS = {
  enabled: false,
  totalImams: 0,
  totalDistricts: 64,
  totalTrainings: 0,
  totalCertificates: 0,
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly hijriService?: AutomationHijriService,
    @Optional() private readonly schedulerService?: AutomationSchedulerService,
    @Optional() private readonly prayerTimesService?: PrayerTimesService,
  ) {}

  private parseJsonSetting<T>(raw: string | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  async getHijriPreview(offsetDays?: number) {
    const activeOffset =
      offsetDays !== undefined && [-1, 0, 1].includes(offsetDays)
        ? offsetDays
        : this.hijriService
          ? await this.hijriService.getActiveOffset()
          : 0;

    const previewDate = this.hijriService
      ? this.hijriService.computeTentativeHijriDate(new Date(), {
          offsetDays: activeOffset,
        })
      : {
          year: 1448,
          month: 5,
          day: 27,
          monthNameEn: "Jumada al-Awwal",
          monthNameBn: "জুমাদাল উলা",
          dayOfWeekBn: "শুক্রবার",
          formattedBn: "",
        };

    const hijriJobs = await this.prisma.automationJob.findMany({
      where: { scheduleType: "HIJRI", enabled: true },
      select: {
        id: true,
        name: true,
        hijriRule: true,
        nextRunAt: true,
        enabled: true,
      },
      orderBy: { nextRunAt: "asc" },
    });

    return {
      offsetDays: activeOffset,
      hijriDate: previewDate,
      jobsCount: hijriJobs.length,
      jobs: hijriJobs,
    };
  }

  async getAllSettings() {
    const rows = await this.prisma.setting.findMany();
    const map = new Map<string, string>(rows.map((r) => [r.key, r.value]));

    const hijriOffset = Number(map.get("hijri_offset") ?? "0") || 0;
    const prayerTimeSource =
      map.get("prayer_time_source") || "calculated_bangladesh";
    const prayerTimeDistrictOverrides = this.prayerTimesService
      ? await this.prayerTimesService.getPrayerTimeOverrides()
      : this.parseJsonSetting(map.get("prayer_time_overrides"), {});

    const quietHours = this.parseJsonSetting(
      map.get("quiet_hours"),
      DEFAULT_QUIET_HOURS,
    );
    const redFlag = this.parseJsonSetting(
      map.get("red_flag_config"),
      DEFAULT_RED_FLAG,
    );
    const kpiTargets = this.parseJsonSetting(
      map.get("kpi_targets"),
      DEFAULT_KPI_TARGETS,
    );
    const siteStatsOverrides = this.parseJsonSetting(
      map.get("site_stats_overrides"),
      DEFAULT_SITE_STATS,
    );

    const activityTypes = await this.prisma.activityTypeConfig.findMany({
      orderBy: { code: "asc" },
      select: {
        code: true,
        nameBn: true,
        points: true,
        monthlyCap: true,
      },
    });

    const hijriPreview = await this.getHijriPreview(hijriOffset);

    const isSandboxSms =
      process.env.SSL_WIRELESS_MOCK_MODE === "true" ||
      process.env.NODE_ENV !== "production";

    return {
      hijriOffset,
      hijriPreview,
      prayerTimeSource,
      prayerTimeDistrictOverrides,
      quietHours,
      smsDisplay: {
        mode: isSandboxSms ? "MOCK" : "LIVE",
        senderId: process.env.SSL_WIRELESS_SID || "ASSUNNAH",
        provider: "SSL Wireless",
        readOnlyInProduction: process.env.NODE_ENV === "production",
      },
      pointRules: activityTypes,
      redFlag,
      kpiTargets,
      siteStatsOverrides,
    };
  }

  async updateSettings(dto: UpdateSettingsDto, actorId: string) {
    const previous = await this.getAllSettings();
    const changedKeys: string[] = [];
    let rescheduledHijriJobsCount = 0;

    if (
      dto.hijriOffset !== undefined &&
      dto.hijriOffset !== previous.hijriOffset
    ) {
      changedKeys.push("hijriOffset");
      if (this.hijriService) {
        await this.hijriService.adjustGlobalMoonSighting(
          dto.hijriOffset,
          actorId,
          dto.reason,
        );
      } else {
        await this.prisma.setting.upsert({
          where: { key: "hijri_offset" },
          create: { key: "hijri_offset", value: String(dto.hijriOffset) },
          update: { value: String(dto.hijriOffset) },
        });
      }
      if (this.schedulerService) {
        rescheduledHijriJobsCount =
          await this.schedulerService.rescheduleAllHijriJobs();
      }
    }

    if (dto.prayerTimeSource !== undefined) {
      changedKeys.push("prayerTimeSource");
      await this.prisma.setting.upsert({
        where: { key: "prayer_time_source" },
        create: { key: "prayer_time_source", value: dto.prayerTimeSource },
        update: { value: dto.prayerTimeSource },
      });
    }

    if (dto.prayerTimeDistrictOverrides !== undefined) {
      changedKeys.push("prayerTimeDistrictOverrides");
      if (this.prayerTimesService) {
        await this.prayerTimesService.setPrayerTimeOverrides(
          dto.prayerTimeDistrictOverrides as any,
          actorId,
          dto.reason,
        );
      } else {
        await this.prisma.setting.upsert({
          where: { key: "prayer_time_overrides" },
          create: {
            key: "prayer_time_overrides",
            value: JSON.stringify(dto.prayerTimeDistrictOverrides),
          },
          update: {
            value: JSON.stringify(dto.prayerTimeDistrictOverrides),
          },
        });
      }
    }

    if (dto.quietHours !== undefined) {
      changedKeys.push("quietHours");
      await this.prisma.setting.upsert({
        where: { key: "quiet_hours" },
        create: {
          key: "quiet_hours",
          value: JSON.stringify(dto.quietHours),
        },
        update: {
          value: JSON.stringify(dto.quietHours),
        },
      });
    }

    if (Array.isArray(dto.pointRules) && dto.pointRules.length > 0) {
      changedKeys.push("pointRules");
      for (const rule of dto.pointRules) {
        await this.prisma.activityTypeConfig.updateMany({
          where: { code: rule.code },
          data: {
            points: rule.points,
            monthlyCap: rule.monthlyCap === undefined ? null : rule.monthlyCap,
          },
        });
      }
      await this.prisma.setting.upsert({
        where: { key: "point_rules" },
        create: {
          key: "point_rules",
          value: JSON.stringify(dto.pointRules),
        },
        update: {
          value: JSON.stringify(dto.pointRules),
        },
      });
    }

    if (dto.redFlag !== undefined) {
      changedKeys.push("redFlag");
      await this.prisma.setting.upsert({
        where: { key: "red_flag_config" },
        create: {
          key: "red_flag_config",
          value: JSON.stringify(dto.redFlag),
        },
        update: {
          value: JSON.stringify(dto.redFlag),
        },
      });
    }

    if (dto.kpiTargets !== undefined) {
      changedKeys.push("kpiTargets");
      await this.prisma.setting.upsert({
        where: { key: "kpi_targets" },
        create: {
          key: "kpi_targets",
          value: JSON.stringify(dto.kpiTargets),
        },
        update: {
          value: JSON.stringify(dto.kpiTargets),
        },
      });
    }

    if (dto.siteStatsOverrides !== undefined) {
      changedKeys.push("siteStatsOverrides");
      await this.prisma.setting.upsert({
        where: { key: "site_stats_overrides" },
        create: {
          key: "site_stats_overrides",
          value: JSON.stringify(dto.siteStatsOverrides),
        },
        update: {
          value: JSON.stringify(dto.siteStatsOverrides),
        },
      });
    }

    await this.auditService.logAction(actorId, "SETTINGS_UPDATED", {
      entityType: "SystemSetting",
      entityId: "global",
      changedKeys,
      rescheduledHijriJobsCount,
      reason: dto.reason || null,
      newValues: {
        hijriOffset: dto.hijriOffset,
        prayerTimeSource: dto.prayerTimeSource,
        quietHours: dto.quietHours,
        redFlag: dto.redFlag,
        kpiTargets: dto.kpiTargets,
        siteStatsOverrides: dto.siteStatsOverrides,
      },
    });

    const updated = await this.getAllSettings();
    return {
      ...updated,
      rescheduledHijriJobsCount,
    };
  }

  async getChangeHistory(limit = 30) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: {
          in: ["SETTINGS_UPDATED", "MOON_SIGHTING_ADJUSTMENT"],
        },
      },
      include: {
        admin: {
          select: {
            email: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(100, Math.max(1, limit)),
    });

    return {
      history: logs.map((l) => ({
        id: l.id,
        action: l.action,
        actorEmail: l.admin?.email || l.adminId,
        actorRole: l.admin?.role?.name || "super_admin",
        details: l.details,
        createdAt: l.createdAt,
      })),
    };
  }
}
