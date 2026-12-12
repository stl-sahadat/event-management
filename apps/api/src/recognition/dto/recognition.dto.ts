import { Allow, IsOptional } from "class-validator";
// Module: Recognition DTOs
// Purpose: Type contracts for social media promotion kits, every-4-months awards, and J-11 annual reunion workflows

export class GenerateSocialCardDto {
  @IsOptional()
  @Allow()
  submissionId?: string;
  @Allow()
  profileId!: string;
  @IsOptional()
  @Allow()
  templateTheme?: string = "EMERALD_GOLD";
  @IsOptional()
  @Allow()
  customHighlight?: string;
}

export class CreateAwardCycleDto {
  @Allow()
  title!: string;
  @Allow()
  year!: number;
  @Allow()
  cycleNumber!: number; // 1 (Jan-Apr), 2 (May-Aug), 3 (Sep-Dec)
  @Allow()
  startDate!: string;
  @Allow()
  endDate!: string;
  @IsOptional()
  @Allow()
  topPerformerCount?: number = 10;
}

export class FinalizeAwardsDto {
  @Allow()
  winnerProfileIds!: string[];
  @IsOptional()
  @Allow()
  sendCongratsMessage?: boolean = true;
  @IsOptional()
  @Allow()
  issueCertificates?: boolean = true;
  @IsOptional()
  @Allow()
  customCongratsText?: string;
}

export class CreateReunionEventDto {
  @Allow()
  title!: string;
  @Allow()
  year!: number;
  @Allow()
  eventDate!: string;
  @Allow()
  venue!: string;
  @IsOptional()
  @Allow()
  totalCapacity?: number = 500;
}

export class DispatchReunionInvitationsDto {
  @IsOptional()
  @Allow()
  includeTopPerformersOnly?: boolean = false;
  @IsOptional()
  @Allow()
  customMessage?: string;
}

export class RespondReunionRsvpDto {
  @Allow()
  response!: "ATTENDING" | "DECLINED";
  @IsOptional()
  @Allow()
  notes?: string;
}
