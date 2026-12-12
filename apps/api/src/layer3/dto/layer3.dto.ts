import { Allow, IsOptional } from "class-validator";
// DTOs for Layer 3 Foundation Dashboard, Live Feed SSE, Leaderboards and Widgets

export enum LeaderboardHorizon {
  MONTH = "month",
  FOUR_MONTHS = "4_months",
  YEAR = "year",
}

export class LeaderboardQueryDto {
  @IsOptional()
  @Allow()
  horizon?: LeaderboardHorizon = LeaderboardHorizon.MONTH;
  @IsOptional()
  @Allow()
  division?: string;
  @IsOptional()
  @Allow()
  district?: string;
  @IsOptional()
  @Allow()
  category?: string;
  @IsOptional()
  @Allow()
  minStars?: number;
  @IsOptional()
  @Allow()
  limit?: number = 50;
  @IsOptional()
  @Allow()
  offset?: number = 0;
}

export interface LeaderboardItemDto {
  rank: number;
  profileId: string;
  fullName: string;
  district: string;
  division: string;
  category: string;
  photoUrl?: string | null;
  periodPoints: number;
  submissionCount: number;
  stars?: number; // STRICTLY excluded if viewer lacks rating.view permission
}

export interface LeaderboardResponseDto {
  horizon: LeaderboardHorizon;
  totalCount: number;
  items: LeaderboardItemDto[];
}

export class FeedHistoryQueryDto {
  @IsOptional()
  @Allow()
  limit?: number = 30;
  @IsOptional()
  @Allow()
  offset?: number = 0;
}

export class CancelFeedItemDto {
  @Allow()
  reason!: string;
}

export class HideFeedItemDto {
  @Allow()
  hidden!: boolean;
}

export interface FeedItemEvent {
  id: string;
  profileId: string;
  traineeName: string;
  photoUrl: string | null;
  district: string;
  division: string;
  category: string;
  activityCode: string;
  activityNameBn: string;
  activityNameEn: string;
  pointsAwarded: number;
  currentPoints: number;
  headlineBn: string;
  createdAt: string;
  status: string;
  feedHidden: boolean;
}

export interface Layer3KpiMetric {
  current: number | null;
  hasData: boolean;
  kpi: number;
  status: "ABOVE" | "BELOW" | "ON_TRACK" | "NO_DATA";
  descriptionBn: string;
}

export interface UpcomingJobDto {
  jobCode: string;
  nameBn: string;
  nextRun: string;
  targetCohort: string;
  status: "SCHEDULED" | "RUNNING" | "COMPLETED";
}

export interface Layer3WidgetsDto {
  activePercentage: Layer3KpiMetric;
  khutbaDelivery: Layer3KpiMetric;
  khutbaReadRate: {
    delivered: number;
    read: number;
    rate: number | null;
    hasData: boolean;
  };
  classAttendance: {
    totalSessions: number;
    averageAttendanceRate: number | null;
    hasData: boolean;
  };
  redFlagCount: number;
  upcomingJobs: UpcomingJobDto[];
  messageDeliveryHealth: {
    totalSent: number;
    delivered: number;
    deliveryRate: number | null;
    failed: number;
    retryQueueDepth: number;
    hasData: boolean;
  };
}

export interface DistrictActivityDto {
  district: string;
  division: string;
  totalSubmissions: number;
  totalPoints: number;
  activeImams: number;
  intensity: "LOW" | "MEDIUM" | "HIGH";
}
