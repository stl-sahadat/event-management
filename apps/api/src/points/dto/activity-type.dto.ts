import { Allow, IsOptional } from "class-validator";
// Module: Activity Type DTOs
// Purpose: Request and response structures for admin-managed community activity definitions
// Key Features: Bilingual naming (Bangla/English), point thresholds, monthly caps, evidence requirements

export class CreateActivityTypeDto {
  @Allow()
  code!: string; // e.g. "KHUTBA", "CLEANUP_CAMPAIGN", "TREE_PLANTING", "ONLINE_CLASS", "HALAQA", "CUSTOM_EVENT"
  @Allow()
  name!: string; // English name
  @Allow()
  nameBn!: string; // Bangla name (e.g. "খুতবা প্রদান")
  @Allow()
  points!: number; // Default points awarded
  @IsOptional()
  @Allow()
  monthlyCap?: number; // Maximum allowed points per month (null or undefined = uncapped)
  @IsOptional()
  @Allow()
  evidenceType?: string; // "PHOTO" | "GPS_PHOTO" | "DOCUMENT" | "ATTENDANCE" | "NONE"
  @IsOptional()
  @Allow()
  active?: boolean; // Default true
  @IsOptional()
  @Allow()
  description?: string;
}

export class UpdateActivityTypeDto {
  @IsOptional()
  @Allow()
  name?: string;
  @IsOptional()
  @Allow()
  nameBn?: string;
  @IsOptional()
  @Allow()
  points?: number;
  @IsOptional()
  @Allow()
  monthlyCap?: number;
  @IsOptional()
  @Allow()
  evidenceType?: string;
  @IsOptional()
  @Allow()
  active?: boolean;
  @IsOptional()
  @Allow()
  description?: string;
}
