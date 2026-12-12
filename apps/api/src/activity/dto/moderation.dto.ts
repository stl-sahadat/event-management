import { Allow, IsOptional } from "class-validator";
// Module: Moderation DTOs
// Purpose: Request and response structures for activity submission moderation, cancellations, bulk actions, and phone call-back sampling
// Key Features: Mandatory audit cancellation reasons, bulk processing, cryptographic random sampling

export class CancelSubmissionDto {
  @Allow()
  reason!: string; // Mandatory reason for cancellation (e.g. "ছবিটি অন্য ইন্টারনেট সাইট থেকে ডাউনলোড করা")
  @IsOptional()
  @Allow()
  notifyTrainee?: boolean = true; // Whether to send polite Bengali SMS/WhatsApp notification
}

export class BulkActionDto {
  @Allow()
  action!: "APPROVE" | "CANCEL";
  @Allow()
  submissionIds!: string[];
  @IsOptional()
  @Allow()
  reason?: string;
  @IsOptional()
  @Allow()
  notifyTrainee?: boolean = true;
}

export class RandomSampleDto {
  @IsOptional()
  @Allow()
  sampleSize?: number; // Exact number of random submissions to select (e.g. 10)
  @IsOptional()
  @Allow()
  percentage?: number; // Percentage of approved pool to sample (e.g. 5 for 5%)
  @IsOptional()
  @Allow()
  activityCode?: string; // Filter by activity type
  @IsOptional()
  @Allow()
  districtId?: string; // Filter by district
  @IsOptional()
  @Allow()
  status?: string = "APPROVED"; // Default to approved submissions
}

export interface RandomSampleItem {
  submissionId: string;
  profileId: string;
  traineeName: string;
  mobile: string;
  district?: string;
  activityCode: string;
  title: string;
  photoUrl?: string;
  pointsAwarded: number;
  submittedAt: Date;
}
