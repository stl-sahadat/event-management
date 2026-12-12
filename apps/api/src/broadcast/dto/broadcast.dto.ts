import { Allow, IsOptional } from "class-validator";
// Module: Broadcast DTOs
// Purpose: Type definitions and validation contracts for regional broadcasts and RSVPs
// Key Features: Geo hierarchy targeting, Halaqa & Sheikh Visit formatting, dry-run simulation

import { BroadcastType, BroadcastStatus } from "@prisma/client";

export class QueryAudienceDto {
  @IsOptional()
  @Allow()
  divisionId?: string;
  @IsOptional()
  @Allow()
  districtId?: string;
  @IsOptional()
  @Allow()
  upazilaId?: string;
  @IsOptional()
  @Allow()
  unionId?: string;
  @IsOptional()
  @Allow()
  category?: string;
}

export class PreviewBroadcastDto {
  @IsOptional()
  @Allow()
  title?: string;
  @Allow()
  type!: BroadcastType;
  @IsOptional()
  @Allow()
  message?: string;
  @IsOptional()
  @Allow()
  locationName?: string;
  @IsOptional()
  @Allow()
  eventTime?: string;
  @IsOptional()
  @Allow()
  startDate?: string;
  @IsOptional()
  @Allow()
  endDate?: string;
  @IsOptional()
  @Allow()
  includeRsvp?: boolean;
}

export class CreateBroadcastDto {
  @Allow()
  title!: string;
  @Allow()
  type!: BroadcastType;
  @IsOptional()
  @Allow()
  message?: string;
  @IsOptional()
  @Allow()
  channel?: string = "SMS";
  @IsOptional()
  @Allow()
  divisionId?: string;
  @IsOptional()
  @Allow()
  districtId?: string;
  @IsOptional()
  @Allow()
  upazilaId?: string;
  @IsOptional()
  @Allow()
  unionId?: string;
  @IsOptional()
  @Allow()
  locationName?: string;
  @IsOptional()
  @Allow()
  eventTime?: string;
  @IsOptional()
  @Allow()
  startDate?: string;
  @IsOptional()
  @Allow()
  endDate?: string;
  @IsOptional()
  @Allow()
  includeRsvp?: boolean = false;
  @IsOptional()
  @Allow()
  dryRun?: boolean = false;
  @IsOptional()
  @Allow()
  emergencyOverride?: boolean = false;
}

export class RsvpResponseDto {
  @Allow()
  response!: "ACCEPTED" | "DECLINED";
  @IsOptional()
  @Allow()
  notes?: string;
}

export class BroadcastFilterDto {
  @IsOptional()
  @Allow()
  page?: number = 1;
  @IsOptional()
  @Allow()
  limit?: number = 20;
  @IsOptional()
  @Allow()
  type?: BroadcastType;
  @IsOptional()
  @Allow()
  status?: BroadcastStatus;
  @IsOptional()
  @Allow()
  search?: string;
}
