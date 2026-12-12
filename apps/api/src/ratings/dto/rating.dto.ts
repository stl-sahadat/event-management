import { Allow, IsOptional } from "class-validator";
import { ProfileCategory, ProfileStatus } from "@prisma/client";

export class RecomputeRatingsDto {
  @IsOptional()
  @Allow()
  profileIds?: string[];
  @IsOptional()
  @Allow()
  period?: string; // e.g. "2026-11"
  @IsOptional()
  @Allow()
  force?: boolean;
}

export class ShortlistFilterDto {
  @IsOptional()
  @Allow()
  district?: string; // district name or ID
  @IsOptional()
  @Allow()
  minStars?: number; // 1 to 5
  @IsOptional()
  @Allow()
  maxStars?: number; // 1 to 5
  @IsOptional()
  @Allow()
  category?: ProfileCategory;
  @IsOptional()
  @Allow()
  status?: ProfileStatus;
  @IsOptional()
  @Allow()
  search?: string;
  @IsOptional()
  @Allow()
  page?: number = 1;
  @IsOptional()
  @Allow()
  limit?: number = 50;
}

export interface StarThresholdCriteria {
  minPercentile?: number;
  minBreadth?: number;
  minMonths?: number;
  minPoints?: number;
}

export interface StarRatingBandingRules {
  weights: {
    pointsPercentile: number;
    activityBreadth: number;
    monthlyConsistency: number;
  };
  starThresholds: {
    star5: StarThresholdCriteria;
    star4: StarThresholdCriteria;
    star3: StarThresholdCriteria;
    star2: StarThresholdCriteria;
    star1: StarThresholdCriteria;
  };
}

export class UpdateBandingRulesDto {
  @Allow()
  rules!: StarRatingBandingRules;
}

export interface ShortlistCandidate {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  category: ProfileCategory;
  status: ProfileStatus;
  districtId: string | null;
  districtName: string | null;
  stars: number;
  total_points: number;
  rolling12MPoints: number;
  activityBreadth: number;
  monthlyConsistency: number;
  percentile: number;
  lastCalculatedAt: Date | null;
}
