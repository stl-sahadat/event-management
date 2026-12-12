import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  registerDecorator,
  ValidateNested,
  ValidationOptions,
} from "class-validator";
import { Type } from "class-transformer";

function IsSafePdfUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: "isSafePdfUrl",
      target: object.constructor,
      propertyName,
      options: {
        message: "অবৈধ বা অনিরাপদ PDF URL অনুমোদিত নয়",
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null || value === "")
            return true;
          if (typeof value !== "string" || value.length > 1000) return false;
          const trimmed = value.trim();
          if (trimmed.startsWith("/")) {
            return !trimmed.startsWith("//") && !trimmed.includes("..");
          }
          try {
            const u = new URL(trimmed);
            if (u.protocol !== "https:") return false;
            const host = u.hostname.toLowerCase();
            if (
              host === "localhost" ||
              host === "127.0.0.1" ||
              host === "::1" ||
              host.startsWith("10.") ||
              host.startsWith("192.168.") ||
              host.startsWith("169.254.") ||
              /^172\.(1[6-9]|2\d|3[01])\./.test(host)
            ) {
              return false;
            }
            return true;
          } catch {
            return false;
          }
        },
      },
    });
  };
}

export class CreateCircularDto {
  @IsString()
  @MinLength(2)
  circularNo!: string;

  @IsString()
  @MinLength(2)
  slug!: string;

  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  @MinLength(2)
  summary!: string;

  @IsString()
  @MinLength(2)
  body!: string;

  @IsDateString()
  applicationWindowStart!: string;

  @IsDateString()
  applicationWindowEnd!: string;

  @IsDateString()
  scheduleStart!: string;

  @IsDateString()
  scheduleEnd!: string;

  @IsOptional()
  @IsString()
  venue?: string;

  @IsOptional()
  @IsString()
  @IsSafePdfUrl()
  pdfUrl?: string;

  @IsOptional()
  @IsBoolean()
  showInTicker?: boolean;

  @IsOptional()
  @IsString()
  tickerText?: string;

  @IsOptional()
  @IsInt()
  tickerPriority?: number;

  @IsOptional()
  @IsBoolean()
  allowMultipleSubjects?: boolean;

  @IsOptional()
  @IsBoolean()
  requireProfileDistrictMatch?: boolean;

  @IsOptional()
  @IsBoolean()
  allowCrossDistrictWithReview?: boolean;

  @IsOptional()
  @IsBoolean()
  allowWaitlist?: boolean;

  @IsOptional()
  @IsBoolean()
  showCounts?: boolean;

  @IsOptional()
  @IsObject()
  formSchema?: Record<string, unknown>;
}

export class UpdateCircularDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  summary?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  body?: string;

  @IsOptional()
  @IsDateString()
  applicationWindowStart?: string;

  @IsOptional()
  @IsDateString()
  applicationWindowEnd?: string;

  @IsOptional()
  @IsDateString()
  scheduleStart?: string;

  @IsOptional()
  @IsDateString()
  scheduleEnd?: string;

  @IsOptional()
  @IsString()
  venue?: string;

  @IsOptional()
  @IsString()
  @IsSafePdfUrl()
  pdfUrl?: string;

  @IsOptional()
  @IsBoolean()
  showInTicker?: boolean;

  @IsOptional()
  @IsString()
  tickerText?: string;

  @IsOptional()
  @IsInt()
  tickerPriority?: number;

  @IsOptional()
  @IsBoolean()
  allowMultipleSubjects?: boolean;

  @IsOptional()
  @IsBoolean()
  requireProfileDistrictMatch?: boolean;

  @IsOptional()
  @IsBoolean()
  allowCrossDistrictWithReview?: boolean;

  @IsOptional()
  @IsBoolean()
  allowWaitlist?: boolean;

  @IsOptional()
  @IsBoolean()
  showCounts?: boolean;
}

export class SubjectItemDto {
  @IsString()
  @MinLength(1)
  code!: string;

  @IsString()
  @MinLength(1)
  titleBn!: string;

  @IsOptional()
  @IsString()
  titleEn?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpsertSubjectsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubjectItemDto)
  subjects!: SubjectItemDto[];
}

export class DistrictAllocationItemDto {
  @IsString()
  @MinLength(1)
  districtId!: string;

  @IsInt()
  @Min(1)
  @Max(50000)
  seats!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  waitlistSeats?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxApplicationsCap?: number;

  @IsOptional()
  @IsString()
  venue?: string;

  @IsOptional()
  @IsDateString()
  startAt?: string;

  @IsOptional()
  @IsDateString()
  endAt?: string;

  @IsOptional()
  @IsString()
  coordinatorName?: string;

  @IsOptional()
  @IsString()
  coordinatorMobile?: string;

  @IsOptional()
  @IsDateString()
  deadlineOverride?: string;

  @IsOptional()
  @IsIn(["OPEN", "CLOSED"])
  status?: "OPEN" | "CLOSED";
}

export class UpsertDistrictsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DistrictAllocationItemDto)
  allocations!: DistrictAllocationItemDto[];
}

export class CsvDistrictsDto {
  @IsString()
  @MinLength(3)
  csv!: string;
}

export class ExtendDeadlineDto {
  @IsDateString()
  deadlineOverride!: string;
}

export class ApplyCircularDto {
  @IsString()
  @MinLength(6)
  mobile!: string;

  @IsString()
  @MinLength(1)
  districtId!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subjectIds?: string[];

  @IsOptional()
  @IsString()
  profileDistrictId?: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;

  @IsObject()
  data!: Record<string, unknown>;
}

export class UpdateApplicationStatusDto {
  @IsIn([
    "SUBMITTED",
    "UNDER_REVIEW",
    "NEEDS_CORRECTION",
    "SELECTED",
    "WAITLISTED",
    "NOT_SELECTED",
    "WITHDRAWN",
  ])
  status!:
    | "SUBMITTED"
    | "UNDER_REVIEW"
    | "NEEDS_CORRECTION"
    | "SELECTED"
    | "WAITLISTED"
    | "NOT_SELECTED"
    | "WITHDRAWN";

  @IsString()
  @MinLength(2)
  reason!: string;

  @IsOptional()
  @IsString()
  correctionMessage?: string;
}

export class BulkApplicationActionDto {
  @IsArray()
  @IsString({ each: true })
  applicationIds!: string[];

  @IsIn(["UNDER_REVIEW", "SELECTED", "WAITLISTED", "NOT_SELECTED", "MESSAGE"])
  action!:
    "UNDER_REVIEW" | "SELECTED" | "WAITLISTED" | "NOT_SELECTED" | "MESSAGE";

  @IsString()
  @MinLength(2)
  reason!: string;

  @IsOptional()
  @IsString()
  message?: string;
}

export class AddApplicationNoteDto {
  @IsString()
  @MinLength(1)
  note!: string;
}

export class TrackRequestOtpDto {
  @IsString()
  @MinLength(3)
  applicationNo!: string;

  @IsString()
  @MinLength(6)
  mobile!: string;
}

export class TrackVerifyDto {
  @IsString()
  @MinLength(3)
  applicationNo!: string;

  @IsString()
  @MinLength(6)
  mobile!: string;

  @IsString()
  @MinLength(4)
  otp!: string;
}

export class TrackEditDto extends TrackVerifyDto {
  @IsObject()
  data!: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subjectIds?: string[];
}

export class RunCircularScreeningDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsBoolean()
  preserveOverrides?: boolean;

  @IsOptional()
  @IsBoolean()
  finalize?: boolean;
}

export class OverrideCircularApplicationDto {
  @IsIn(["ELIGIBLE", "NOT_ELIGIBLE", "WAITLIST"])
  outcome!: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST";

  @IsString()
  @MinLength(2)
  reason!: string;
}

export class PromoteWaitlistDto {
  @IsOptional()
  @IsString()
  submissionId?: string;
}

export class SendSelectionMessagesDto {
  @IsOptional()
  @IsIn(["SELECTED", "WAITLISTED", "NOT_SELECTED"])
  status?: "SELECTED" | "WAITLISTED" | "NOT_SELECTED";

  @IsOptional()
  @IsString()
  districtId?: string;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsBoolean()
  respectQuietHours?: boolean;
}

export class AnnounceCircularDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsBoolean()
  confirm?: boolean;

  @IsOptional()
  @IsIn(["SMS", "EMAIL", "BOTH"])
  channel?: "SMS" | "EMAIL" | "BOTH";

  @IsOptional()
  @IsBoolean()
  respectQuietHours?: boolean;

  @IsOptional()
  @IsString()
  templateId?: string;
}

export class CreateCircularRemindersDto {
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  daysBeforeDeadline!: number[];

  @IsOptional()
  @IsArray()
  @IsIn(["SMS", "EMAIL"], { each: true })
  channels?: Array<"SMS" | "EMAIL">;
}

export class ToggleReminderDto {
  @IsBoolean()
  enabled!: boolean;
}
