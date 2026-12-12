import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from "class-validator";

export class QuietHoursDto {
  @IsBoolean()
  enabled!: boolean;

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

export class PointRuleDto {
  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  nameBn?: string;

  @IsInt()
  @Min(0)
  @Max(1000)
  points!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  monthlyCap?: number | null;
}

export class RedFlagConfigDto {
  @IsInt()
  @Min(7)
  @Max(365)
  thresholdDays!: number;

  @IsString()
  @IsIn([
    "ANY_ACTIVITY_OR_CALL",
    "ACTIVITY_SUBMISSION_ONLY",
    "VERIFIED_CALL_OR_ACTIVITY",
  ])
  responseDefinition!: string;
}

export class KpiTargetsDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  monthlyActiveRatePct!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  khutbaSubmissionRatePct!: number;

  @IsInt()
  @Min(0)
  @Max(100000)
  annualTrainingTarget!: number;
}

export class SiteStatsOverridesDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalImams?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(64)
  totalDistricts?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalTrainings?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalCertificates?: number;
}

export class UpdateSettingsDto {
  @IsOptional()
  @IsInt()
  @IsIn([-1, 0, 1], { message: "হিজরি অফসেট অবশ্যই -1, 0 অথবা +1 হতে হবে" })
  hijriOffset?: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  @IsIn(["calculated_bangladesh", "islamic_foundation", "umm_al_qura"])
  prayerTimeSource?: string;

  @IsOptional()
  @IsObject()
  prayerTimeDistrictOverrides?: Record<
    string,
    {
      fajrOffsetMin?: number;
      maghribOffsetMin?: number;
      ishaOffsetMin?: number;
    }
  >;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PointRuleDto)
  pointRules?: PointRuleDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => RedFlagConfigDto)
  redFlag?: RedFlagConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => KpiTargetsDto)
  kpiTargets?: KpiTargetsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SiteStatsOverridesDto)
  siteStatsOverrides?: SiteStatsOverridesDto;
}
