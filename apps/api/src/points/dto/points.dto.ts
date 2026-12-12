import { Allow, IsOptional } from "class-validator";
// Module: Points Engine DTOs
// Purpose: Request and query structures for the immutable points ledger, awards, reversals, and aggregations
// Key Features: Strongly typed, monthKey / termesterKey / yearKey indexing, compensating reversal support

export class AwardPointsDto {
  @Allow()
  profileId!: string;
  @Allow()
  activityCode!: string; // References ActivityTypeConfig.code
  @IsOptional()
  @Allow()
  points?: number; // If omitted, defaults to ActivityTypeConfig.points
  @Allow()
  reason!: string; // Explainable audit explanation
  @IsOptional()
  @Allow()
  submissionId?: string; // Optional link to ActivitySubmission
  @IsOptional()
  @Allow()
  classSessionId?: string; // Optional link to ClassSession (for online attendance)
  @IsOptional()
  @Allow()
  createdById?: string; // Admin ID or SYSTEM
  @IsOptional()
  @Allow()
  occurredAt?: Date; // Optional transaction date override for backdated awards
}

export class ReversePointsDto {
  @Allow()
  reason!: string; // Mandatory cancellation reason
}

export class PointLedgerQueryDto {
  @IsOptional()
  @Allow()
  profileId?: string;
  @IsOptional()
  @Allow()
  activityCode?: string;
  @IsOptional()
  @Allow()
  monthKey?: string; // e.g. "2026-11"
  @IsOptional()
  @Allow()
  termesterKey?: string; // e.g. "2026-T3"
  @IsOptional()
  @Allow()
  yearKey?: number; // e.g. 2026
  @IsOptional()
  @Allow()
  isReversal?: boolean;
  @IsOptional()
  @Allow()
  page?: number;
  @IsOptional()
  @Allow()
  limit?: number;
}

export class AggregationQueryDto {
  @IsOptional()
  @Allow()
  profileId?: string;
  @Allow()
  type!: "MONTHLY" | "TERMESTER" | "YEARLY";
  @IsOptional()
  @Allow()
  year?: number; // Defaults to current year (e.g. 2026)
}

export interface AggregationResultItem {
  key: string; // e.g. "2026-11", "2026-T3", "2026"
  labelBn: string; // Natural Bangla label, e.g. "নভেম্বর ২০২৬" or "৩য় চতুর্মাস (সেপ্টেম্বর-ডিসেম্বর)"
  totalPoints: number;
  entryCount: number;
  activities: Record<string, number>; // Breakdown by activityCode
}
