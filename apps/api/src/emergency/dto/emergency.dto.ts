import { Allow, IsOptional } from "class-validator";
// Module: Emergency DTOs
// Purpose: Type definitions and validation contracts for emergency campaigns, one-tap poll responses, reminders, and team follow-ups

import { EmergencyStatus, EmergencyResponseStatus } from "@prisma/client";

export class CreateEmergencyCampaignDto {
  @Allow()
  title!: string;
  @IsOptional()
  @Allow()
  disasterType?: string; // FLOOD, CYCLONE, FIRE, EARTHQUAKE, OTHER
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
  affectedAreaName?: string;
  @IsOptional()
  @Allow()
  customMessage?: string;
  @IsOptional()
  @Allow()
  priorityLane?: boolean = true;
}

export class RespondEmergencyDto {
  @Allow()
  response!: EmergencyResponseStatus; // YES_READY | NO_UNABLE
  @IsOptional()
  @Allow()
  mosqueName?: string;
  @IsOptional()
  @Allow()
  mosqueAddress?: string;
  @IsOptional()
  @Allow()
  latitude?: number;
  @IsOptional()
  @Allow()
  longitude?: number;
}

export class SendReminderDto {
  @IsOptional()
  @Allow()
  customReminderMessage?: string;
}

export class FollowUpBroadcastDto {
  @Allow()
  message!: string;
}
