// Module: Activity Submission Controller
// Purpose: REST endpoints for Magic Link activity uploads, trainee portal submissions, and admin review triage
// Key Features: Zero-friction token submissions, RBAC guards for admin review, OpenAPI documented

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { TraineeAuthGuard } from "../trainee/trainee-auth.guard";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { CaptchaGuard } from "../common/captcha/captcha.guard";
import { Throttle } from "@nestjs/throttler";
import { ActivitySubmissionService } from "./activity-submission.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import {
  SubmitActivityDto,
  SubmitViaMagicLinkDto,
  SubmissionQueryDto,
  ReviewSubmissionDto,
} from "./dto/activity-submission.dto";
import {
  CancelSubmissionDto,
  BulkActionDto,
  RandomSampleDto,
} from "./dto/moderation.dto";

@Controller()
export class ActivitySubmissionController {
  constructor(
    private readonly submissionService: ActivitySubmissionService,
    private readonly magicLinkService: MagicLinkService,
  ) {}

  // ==========================================
  // 1. PUBLIC / MAGIC LINK SUBMISSION ROUTES
  // ==========================================

  /**
   * Inspect Magic Link token and resolve pre-selected activity
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @Throttle({ ip: { limit: 15, ttl: 60000 } })
  @Get("api/activities/magic-inspect/:token")
  async inspectMagicLinkToken(@Param("token") token: string) {
    if (!token) {
      throw new BadRequestException("Token is required");
    }
    const inspection = await this.magicLinkService.inspectMagicLink(token);
    return {
      valid: inspection.valid,
      status: inspection.status,
      profileId: inspection.profileId,
      metadata: inspection.metadata || {},
    };
  }

  /**
   * Zero-friction submission endpoint via Magic Link token
   */
  @Public()
  @UseGuards(RateLimitGuard, CaptchaGuard)
  @Throttle({ ip: { limit: 10, ttl: 60000 } })
  @Post("api/activities/magic-submit")
  async submitViaMagicLink(@Body() dto: SubmitViaMagicLinkDto) {
    if (!dto.token) {
      throw new BadRequestException("Magic Link token is required");
    }
    if (!dto.photos || dto.photos.length === 0) {
      throw new BadRequestException("At least one photo evidence is required");
    }
    return this.submissionService.submitViaMagicLink(dto);
  }

  // ==========================================
  // 2. TRAINEE AUTHENTICATED PORTAL ROUTE
  // ==========================================

  /**
   * Submit activity evidence through the logged-in Trainee Portal
   */
  @Post(["activities/portal-submit", "api/activities/portal-submit"])
  @UseGuards(TraineeAuthGuard)
  async submitViaPortal(@Body() dto: SubmitActivityDto, @Request() req: any) {
    const profileId = req.user?.profileId || req.user?.id || req.user?.userId;
    if (!profileId) {
      throw new BadRequestException(
        "User profile could not be identified from session",
      );
    }
    return this.submissionService.submitViaPortal(profileId, dto);
  }

  // ==========================================
  // 3. ADMIN REVIEW & AUDIT ROUTES
  // ==========================================

  /**
   * Admin list of submissions with filters (status, isSuspicious, month, pagination)
   */
  @Get("admin/activities/submissions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "editor")
  async listSubmissions(@Query() query: SubmissionQueryDto) {
    return this.submissionService.listSubmissions(query);
  }

  /**
   * Admin approves or rejects flagged / review-pending submissions
   */
  @Post("admin/activities/submissions/:id/review")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async reviewSubmission(
    @Param("id") id: string,
    @Body() dto: ReviewSubmissionDto,
    @Request() req: any,
  ) {
    const adminId =
      req.user?.userId || req.user?.id || req.user?.email || "admin";
    return this.submissionService.reviewSubmission(id, adminId, dto);
  }

  /**
   * Admin cancels any irrelevant/invalid submission with a reason, reversing points automatically
   */
  @Post("admin/activities/submissions/:id/cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async cancelSubmission(
    @Param("id") id: string,
    @Body() dto: CancelSubmissionDto,
    @Request() req: any,
  ) {
    const adminId =
      req.user?.userId || req.user?.id || req.user?.email || "admin";
    return this.submissionService.cancelSubmission(id, adminId, dto);
  }

  /**
   * Admin priority queue for submissions marked NEEDS_REVIEW or suspicious
   */
  @Get("admin/activities/submissions/needs-review")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "editor")
  async getNeedsReviewQueue(@Query() query: SubmissionQueryDto) {
    return this.submissionService.getNeedsReviewQueue(query);
  }

  /**
   * Bulk actions (Bulk Approve or Bulk Cancel)
   */
  @Post("admin/activities/submissions/bulk-action")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async bulkAction(@Body() dto: BulkActionDto, @Request() req: any) {
    const adminId =
      req.user?.userId || req.user?.id || req.user?.email || "admin";
    return this.submissionService.bulkAction(adminId, dto);
  }

  /**
   * Generate cryptographically random sample of approved submissions for phone call-back verification
   */
  @Post("admin/activities/submissions/random-sample")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "editor")
  async generateRandomSample(
    @Body() dto: RandomSampleDto,
    @Request() req: any,
  ) {
    const adminId =
      req.user?.userId || req.user?.id || req.user?.email || "admin";
    return this.submissionService.generateRandomSample(adminId, dto);
  }
}
