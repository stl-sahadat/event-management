// Module: Automation Engine DTOs
// Purpose: Data transfer objects and validation schemas for automation jobs, runs, audience, and previews
// Key Features: Strong typing, Asia/Dhaka cron support, Hijri rules, permissioned star band

import { ProfileCategory, ProfileStatus } from "@prisma/client";

export type AutomationScheduleType =
  "CRON" | "HIJRI" | "MANUAL" | "EVENT_DRIVEN";

export interface StarBandFilter {
  min?: number;
  max?: number;
}

export interface AudienceCriteriaDto {
  /** If true, targets all profiles (subject to status filter) */
  all?: boolean;
  /** Filter by profile category (USER, PARTNER, STAFF) */
  category?: ProfileCategory[];
  /** Filter by event participation or application */
  eventId?: string;
  /** Filter by training batch or class session */
  batchId?: string;
  /** Geo division ID */
  divisionId?: string;
  /** Geo district ID */
  districtId?: string;
  /** Multiple geo district IDs */
  districtIds?: string[];
  /** Filter by verified imam flag */
  isVerifiedImam?: boolean;
  /** Geo upazila ID */
  upazilaId?: string;
  /** Geo union ID */
  unionId?: string;
  /** Filter by tags in Profile.metadata.tags */
  tags?: string[];
  /** Permissioned internal star rating band (1-5). Admin-only; never exposed to trainees */
  starBand?: StarBandFilter;
  /** Filter by activity status (ACTIVE, INACTIVE, SUSPENDED) */
  activityStatus?: ProfileStatus[];
  /** Filter by red_flag status */
  redFlag?: boolean;
  /** Filter trainees inactive for at least N days */
  inactiveDays?: number;
  /** Explicit uploaded list of mobile numbers (E.164: +8801XXXXXXXXX) or profile UUIDs */
  uploadedList?: string[];
}

export interface HijriRuleDto {
  type: "MONTHLY_DAY" | "SPECIFIC_DATE" | "PREDEFINED";
  /** Day of the lunar month (1-30) */
  day?: number;
  /** Month of the lunar year (1-12) */
  month?: number;
  /** Time of day in HH:mm (Asia/Dhaka) */
  time?: string;
  /** If true, triggers at sunset / Maghrib transition of the eve */
  afterMaghrib?: boolean;
  /** Predefined Islamic milestone (e.g. ASHURA, ARAFAH, EID_UL_ADHA, RAMADAN_START, AYYAM_AL_BEED_REMINDER, RAMADAN_PREPARATION) */
  event?:
    | "ASHURA"
    | "ARAFAH"
    | "EID_UL_ADHA"
    | "RAMADAN_START"
    | "FIRST_10_DHUL_HIJJAH"
    | "AYYAM_AL_BEED_REMINDER"
    | "RAMADAN_PREPARATION";
}

export interface TemplateDto {
  subject?: string;
  body: string;
  variables?: string[];
}

export interface CreateAutomationJobDto {
  name: string;
  description?: string;
  scheduleType: AutomationScheduleType;
  /** Cron expression in Asia/Dhaka time (e.g., "0 9 * * 5" for Friday 9:00 AM) */
  cronExpression?: string;
  /** Hijri rule definition (e.g., day 12 of every lunar month or 9th Dhul-Hijjah) */
  hijriRule?: HijriRuleDto;
  /** Dynamic audience builder configuration */
  audienceConfig: AudienceCriteriaDto;
  /** Message template with placeholders (e.g., {name}, {district}) */
  template: TemplateDto;
  /** Delivery channels: SMS, EMAIL */
  channels: string[];
  /** Enabled status (default: true) */
  enabled?: boolean;
}

export interface UpdateAutomationJobDto {
  name?: string;
  description?: string;
  scheduleType?: AutomationScheduleType;
  cronExpression?: string;
  hijriRule?: HijriRuleDto;
  audienceConfig?: AudienceCriteriaDto;
  template?: TemplateDto;
  channels?: string[];
  enabled?: boolean;
}

export interface TriggerRunDto {
  period?: string;
  force?: boolean;
  runType?: "MANUAL" | "SCHEDULED";
}

export interface DryRunPreviewDto {
  jobId?: string;
  audienceConfig?: AudienceCriteriaDto;
  template?: TemplateDto;
  channels?: string[];
}

export interface CalendarOffsetDto {
  hijriYear: number;
  hijriMonth: number;
  offsetDays: number; // -1, 0, or 1
  reason?: string;
}

export interface MoonSightingAdjustmentDto {
  offsetDays: number; // -1, 0, or 1
  reason?: string;
  hijriYear?: number;
  hijriMonth?: number;
}

export interface KillSwitchToggleDto {
  active: boolean;
  reason?: string;
}

export interface QuietHoursConfigDto {
  enabled: boolean;
  start?: string; // "HH:mm" e.g. "22:00"
  end?: string; // "HH:mm" e.g. "06:00"
}

export interface ProfilePreferencesDto {
  sms?: boolean;
  email?: boolean;
  push?: boolean;
  optedOut?: boolean;
}

export interface RunDrilldownQueryDto {
  status?: string;
  search?: string;
  clickedOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface ExecutionLogDrilldownItem {
  id: string;
  profileId: string;
  recipient: string;
  profileName?: string;
  mobile?: string;
  category?: string;
  district?: string;
  messageContent?: string | null;
  channel: string;
  status: string;
  error?: string | null;
  cost: number;
  sentAt?: Date | null;
  clickedAt?: Date | null;
  createdAt: Date;
}

export interface AutomationJobDashboardItem {
  id: string;
  name: string;
  description?: string | null;
  scheduleType: string;
  cronExpression?: string | null;
  hijriRule?: any;
  enabled: boolean;
  nextRunAt?: Date | null;
  lastRunAt?: Date | null;
  lastRunResult?: string;
  audienceSize: number;
  deliveryRate: number;
  clickRate: number;
  totalCost: number;
  lastRun?: {
    id: string;
    period: string;
    status: string;
    startedAt?: Date | null;
    completedAt?: Date | null;
    audienceSize: number;
    sentCount: number;
    failedCount: number;
    clickedCount: number;
    estimatedCost: number;
  } | null;
}

export interface AutomationDashboardDto {
  kpis: {
    totalActiveJobs: number;
    totalRunsToday: number;
    sentToday: number;
    failedToday: number;
    averageClickRate: number;
    totalCostToday: number;
    killSwitchActive: boolean;
    quietHoursActive: boolean;
  };
  jobs: AutomationJobDashboardItem[];
}
