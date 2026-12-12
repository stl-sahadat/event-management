import { Allow, IsOptional } from "class-validator";
export type CallResultCode =
  | "reached-will resume"
  | "wrong number"
  | "relocated"
  | "unwell"
  | "not interested"
  | "escalate";

export type ResponseCriteria =
  "LINK_CLICK" | "PORTAL_VISIT" | "SUBMISSION" | "ANY";

export class CreateCallLogDto {
  @Allow()
  resultCode!: CallResultCode | string;
  @IsOptional()
  @Allow()
  outcome?: string;
  @Allow()
  notes!: string;
  @IsOptional()
  @Allow()
  nextAction?: string;
  @IsOptional()
  @Allow()
  callbackDate?: string; // ISO 8601 date string
  @IsOptional()
  @Allow()
  clearedRedFlag?: boolean = false;
}

export class UpdateRetentionSettingsDto {
  @IsOptional()
  @Allow()
  inactivityDays?: number = 60;
  @IsOptional()
  @Allow()
  responseCriteria?: ResponseCriteria = "ANY";
}

export class RedFlagFilterDto {
  @IsOptional()
  @Allow()
  district?: string;
  @IsOptional()
  @Allow()
  search?: string;
  @IsOptional()
  @Allow()
  minDaysInactive?: number;
  @IsOptional()
  @Allow()
  page?: number = 1;
  @IsOptional()
  @Allow()
  limit?: number = 50;
}

export class InactivitySweepDto {
  @IsOptional()
  @Allow()
  referenceDate?: string; // Optional reference date for time-travel
  @IsOptional()
  @Allow()
  dryRun?: boolean = false;
}

export interface RedFlaggedImamItem {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  category: string;
  status: string;
  districtId: string | null;
  districtName: string | null;
  red_flag: boolean;
  total_points: number;
  last_activity_at: Date;
  daysInactive: number;
  lastCallDate: Date | null;
  lastCallOutcome: string | null;
  lastCallNotes: string | null;
}
