import { Allow, IsBoolean, IsOptional, IsString } from "class-validator";
// Module: Profile DTOs
// Purpose: Data transfer objects for profile merge and administration

export class MergeProfilesDto {
  @Allow()
  sourceMobile!: string;
  @Allow()
  targetMobile!: string;
  @IsOptional()
  @Allow()
  dryRun?: boolean;
}

export class SetPortalAccessDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsString()
  reason?: string;
}
