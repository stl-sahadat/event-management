import { Allow, IsOptional } from "class-validator";
// Module: Production Data DTOs
// Purpose: Contracts for importing trainee lists, reconciliation reports, past event participation, pilot onboarding, and cutover checklists
// Key Features: Strict mobile validation, Bangladeshi GeoUnit mapping, batch tracking, and atomic rollback signatures

export type TraineeCategoryType =
  "IMAM" | "MADRASA_TEACHER" | "VOLUNTEER" | "PAST_PARTICIPANT";

export class TraineeImportRecord {
  @Allow()
  name!: string;
  @Allow()
  mobile!: string;
  @IsOptional()
  @Allow()
  email?: string;
  @Allow()
  category!: TraineeCategoryType;
  @IsOptional()
  @Allow()
  division?: string;
  @IsOptional()
  @Allow()
  district?: string;
  @IsOptional()
  @Allow()
  upazila?: string;
  @IsOptional()
  @Allow()
  union?: string;
  @IsOptional()
  @Allow()
  institutionName?: string;
  @IsOptional()
  @Allow()
  pastEvents?: string[];
  @IsOptional()
  @Allow()
  notes?: string;
}

export class ImportProductionDataDto {
  @IsOptional()
  @Allow()
  records?: TraineeImportRecord[];
  @IsOptional()
  @Allow()
  dryRun?: boolean = false;
  @IsOptional()
  @Allow()
  batchId?: string;
  @IsOptional()
  @Allow()
  source?: string = "MANUAL_IMPORT";
}

export interface ReconciliationAnomaly {
  rowIndex: number;
  mobile: string;
  name?: string;
  reason: string;
  field: string;
  actionTaken: "SKIPPED" | "WARNING" | "MERGED";
}

export interface ReconciliationReport {
  batchId: string;
  executedAt: string;
  dryRun: boolean;
  totalRecords: number;
  newProfilesCreated: number;
  duplicatesMerged: number;
  skippedInvalid: number;
  categories: Record<TraineeCategoryType | string, number>;
  locationMatch: {
    matchedDivision: number;
    matchedDistrict: number;
    matchedUpazila: number;
    matchedUnion: number;
    unmatchedCount: number;
    matchAccuracyPercentage: number;
  };
  pastEventsLinked: {
    totalCheckIns: number;
    totalCertificatesIssued: number;
    totalFormSubmissions: number;
  };
  anomalies: ReconciliationAnomaly[];
}

export class PilotOnboardingDto {
  @IsOptional()
  @Allow()
  districts?: string[]; // e.g. ['Dhaka', 'Cumilla', 'Kurigram']
  @IsOptional()
  @Allow()
  limitPerDistrict?: number = 30;
  @IsOptional()
  @Allow()
  dryRun?: boolean = false;
  @IsOptional()
  @Allow()
  sendSms?: boolean = true;
}

export interface PilotParticipantInfo {
  profileId: string;
  name: string;
  mobile: string;
  district: string;
  category: string;
  magicLinkUrl: string;
  smsPreview: string;
  status: "QUEUED" | "SENT" | "SIMULATED";
}

export interface PilotWaveResult {
  waveNumber: number;
  districtName: string;
  districtId?: string;
  targetCount: number;
  invitedCount: number;
  participants: PilotParticipantInfo[];
}

export class RollbackBatchDto {
  @Allow()
  batchId!: string;
  @Allow()
  confirm!: boolean;
}

export interface RollbackResult {
  batchId: string;
  success: boolean;
  executedAt: string;
  deletedProfiles: number;
  deletedCertificates: number;
  deletedCheckIns: number;
  deletedFormSubmissions: number;
  deletedMagicLinks: number;
}

export interface CutoverChecklistItem {
  id: string;
  phase: "PRE_CUTOVER" | "CUTOVER_WINDOW" | "POST_CUTOVER";
  titleBn: string;
  titleEn: string;
  status: "READY" | "WARNING" | "PENDING";
  details: string;
}
