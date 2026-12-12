import { Allow, IsOptional } from "class-validator";
// DTOs for Reports & Analytics Engine (PDF, CSV, J-10 Review Packs)

export type ReportType = "MONTHLY" | "ANNUAL";

export class ReportQueryDto {
  @IsOptional()
  @Allow()
  type?: ReportType = "MONTHLY";
  @Allow()
  period!: string; // "YYYY-MM" (e.g. "2026-11") or "YYYY" (e.g. "2026")
}

export interface ReportKpiSummary {
  activePercentage: number;
  activeProfiles: number;
  totalProfiles: number;
  khutbaDeliveryRate: number;
  khutbaSubmissions: number;
  onlineClassAttendanceRate: number;
  messageDeliveryRate: number;
}

export interface ActivityCountItem {
  activityCode: string;
  titleBn: string;
  titleEn: string;
  submissionCount: number;
  totalPointsAwarded: number;
}

export interface TopPerformerItem {
  rank: number;
  profileId: string;
  name: string;
  district: string;
  division: string;
  category: string;
  points: number;
  submissionCount: number;
}

export interface DistrictReportItem {
  district: string;
  division: string;
  submissionCount: number;
  totalPoints: number;
  activeImams: number;
}

export interface RedFlagOutcomeSummary {
  totalFlagged: number;
  outcomes: Record<string, number>;
  totalCallsLogged: number;
}

export interface ClassAttendanceReportSummary {
  totalSessions: number;
  averageAttendanceRate: number;
  totalPointsAwarded: number;
}

export interface EventsReportSummary {
  totalEvents: number;
  totalAttendees: number;
}

export interface ReportDataDto {
  metadata: {
    type: ReportType;
    period: string;
    periodLabelBn: string;
    generatedAt: string;
    organizationName: string;
  };
  kpiSummary: ReportKpiSummary;
  activityCounts: ActivityCountItem[];
  topPerformers: TopPerformerItem[];
  districtBreakdown: DistrictReportItem[];
  redFlagOutcomes: RedFlagOutcomeSummary;
  classAttendanceSummary: ClassAttendanceReportSummary;
  eventsSummary: EventsReportSummary;
}

export class EmailDispatchDto {
  @IsOptional()
  @Allow()
  type?: ReportType = "MONTHLY";
  @Allow()
  period!: string;
  @IsOptional()
  @Allow()
  recipients?: string[];
}

export class UpdateReportSettingsDto {
  @Allow()
  recipients!: string[];
  @IsOptional()
  @Allow()
  monthlyAutoSend?: boolean = true;
}

export class TriggerJ10Dto {
  @IsOptional()
  @Allow()
  termesterKey?: string; // e.g. "2026-T1"
}
