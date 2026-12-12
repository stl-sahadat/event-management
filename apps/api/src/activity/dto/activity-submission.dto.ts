import { Allow, IsOptional } from "class-validator";
// Module: Activity Submission DTOs
// Purpose: Data transfer structures for photo uploads, magic link submissions, quality verification, and reviews
// Key Features: Strongly typed, base64 / binary upload support, GPS location, monthly summary reports

export interface UploadPhotoItem {
  data: string; // Base64 encoded image string or raw data URL
  mimeType?: string; // e.g. "image/jpeg", "image/png"
  filename?: string;
  url?: string; // External or persistent storage URL
}

export class SubmitActivityDto {
  @Allow()
  activityCode!: string; // References ActivityTypeConfig.code (e.g. "CLEANUP_CAMPAIGN", "KHUTBA")
  @IsOptional()
  @Allow()
  title?: string;
  @IsOptional()
  @Allow()
  description?: string;
  @Allow()
  photos!: UploadPhotoItem[]; // 1 or more photos
  @IsOptional()
  @Allow()
  capturedAt?: string | Date;
  @IsOptional()
  @Allow()
  latitude?: number;
  @IsOptional()
  @Allow()
  longitude?: number;
  @IsOptional()
  @Allow()
  accuracy?: number;
  @IsOptional()
  @Allow()
  isMonthlyReport?: boolean;
  @IsOptional()
  @Allow()
  reportMonth?: string; // e.g. "2026-10"
}

export class SubmitViaMagicLinkDto {
  @Allow()
  token!: string; // 256-bit URL-safe Magic Link raw token
  @IsOptional()
  @Allow()
  activityCode?: string; // Optional if pre-selected in link metadata
  @IsOptional()
  @Allow()
  title?: string;
  @IsOptional()
  @Allow()
  description?: string;
  @Allow()
  photos!: UploadPhotoItem[];
  @IsOptional()
  @Allow()
  capturedAt?: string | Date;
  @IsOptional()
  @Allow()
  latitude?: number;
  @IsOptional()
  @Allow()
  longitude?: number;
  @IsOptional()
  @Allow()
  accuracy?: number;
  @IsOptional()
  @Allow()
  isMonthlyReport?: boolean;
  @IsOptional()
  @Allow()
  reportMonth?: string;
}

export class ReviewSubmissionDto {
  @Allow()
  approved!: boolean;
  @IsOptional()
  @Allow()
  reason?: string;
}

export class SubmissionQueryDto {
  @IsOptional()
  @Allow()
  profileId?: string;
  @IsOptional()
  @Allow()
  activityCode?: string;
  @IsOptional()
  @Allow()
  status?: "PENDING" | "APPROVED" | "REJECTED" | "NEEDS_REVIEW";
  @IsOptional()
  @Allow()
  isSuspicious?: boolean;
  @IsOptional()
  @Allow()
  month?: string;
  @IsOptional()
  @Allow()
  page?: number;
  @IsOptional()
  @Allow()
  limit?: number;
}

export interface ActivitySubmissionResult {
  success: boolean;
  submissionId: string;
  status: "APPROVED" | "NEEDS_REVIEW" | "PENDING" | "REJECTED";
  pointsAwarded: number;
  isSuspicious: boolean;
  suspiciousReasons: string[];
  messageBn: string;
}
