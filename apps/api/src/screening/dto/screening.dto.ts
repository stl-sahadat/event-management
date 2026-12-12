import {
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
} from "class-validator";

export class SaveCriteriaDto {
  @IsObject()
  rules!: Record<string, any>;
}

export class ReScreenDto {
  @IsOptional()
  @IsBoolean()
  preserveOverrides?: boolean;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

export class PromoteWaitlistDto {
  @IsOptional()
  @IsString()
  submissionId?: string;
}

export class ScreeningOverrideDto {
  @IsIn(["ELIGIBLE", "NOT_ELIGIBLE", "WAITLIST"])
  outcome!: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST";

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  submissionId?: string;

  @IsOptional()
  @IsString()
  eventId?: string;

  @IsOptional()
  @IsString()
  adminId?: string;
}

export class BulkScreeningMessageDto {
  @IsIn(["ELIGIBLE", "NOT_ELIGIBLE", "WAITLIST"])
  outcome!: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST";

  @IsOptional()
  @IsString()
  messageTemplate?: string;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  submissionIds?: string[];
}
