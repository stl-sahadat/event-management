import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from "class-validator";
import { EventState } from "@prisma/client";

export class EventVideoLinkDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  title?: string;
}

export class CreateEventDto {
  @IsString()
  title!: string;

  @IsString()
  type!: string;

  @IsString()
  objective!: string;

  @IsDateString()
  scheduleStart!: string;

  @IsDateString()
  scheduleEnd!: string;

  @IsString()
  venue!: string;

  @IsString()
  duration!: string;

  @IsString()
  eligibility!: string;

  @IsString()
  content!: string;

  @IsInt()
  @Min(1)
  seats!: number;

  @IsDateString()
  applicationWindowStart!: string;

  @IsDateString()
  applicationWindowEnd!: string;

  @IsString()
  instructions!: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string | null;

  @IsOptional()
  @IsEnum(EventState)
  state?: EventState;

  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fee?: number;

  @IsOptional()
  @IsBoolean()
  isOnline?: boolean;

  @IsOptional()
  @IsString()
  meetingPlatform?: string | null;

  @IsOptional()
  @IsString()
  meetingUrl?: string | null;

  @IsOptional()
  @IsString()
  meetingPassword?: string | null;

  @IsOptional()
  @IsBoolean()
  autoCreateMeeting?: boolean;

  @IsOptional()
  @IsString()
  recordingUrl?: string | null;

  @IsOptional()
  @IsString()
  recordingNotes?: string | null;

  @IsOptional()
  @IsString()
  reportText?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  trainerIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  albumIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EventVideoLinkDto)
  videoUrls?: EventVideoLinkDto[];
}

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  objective?: string;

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
  duration?: string;

  @IsOptional()
  @IsString()
  eligibility?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  seats?: number;

  @IsOptional()
  @IsDateString()
  applicationWindowStart?: string;

  @IsOptional()
  @IsDateString()
  applicationWindowEnd?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fee?: number;

  @IsOptional()
  @IsBoolean()
  isOnline?: boolean;

  @IsOptional()
  @IsString()
  meetingPlatform?: string | null;

  @IsOptional()
  @IsString()
  meetingUrl?: string | null;

  @IsOptional()
  @IsString()
  meetingPassword?: string | null;

  @IsOptional()
  @IsBoolean()
  autoCreateMeeting?: boolean;

  @IsOptional()
  @IsString()
  recordingUrl?: string | null;

  @IsOptional()
  @IsString()
  recordingNotes?: string | null;

  @IsOptional()
  @IsString()
  reportText?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  trainerIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  albumIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EventVideoLinkDto)
  videoUrls?: EventVideoLinkDto[];
}

export class UploadBannerDto {
  @IsString()
  data!: string;
}
