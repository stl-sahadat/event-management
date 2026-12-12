// Module: Forms Controller
// Purpose: REST endpoints for form builder definitions and public application submissions
// Key Features: Admin form versioning, public application intake with validation

import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { FormsService } from "./forms.service";
import {
  CreateFormDto,
  CreateFormVersionDto,
  DuplicateFormDto,
} from "./dto/forms.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { CaptchaGuard } from "../common/captcha/captcha.guard";

@Controller("forms")
export class FormsController {
  constructor(private readonly formsService: FormsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async createForm(@Body() data: CreateFormDto) {
    return this.formsService.createFormDefinition(data);
  }

  @Post(":formDefinitionId/versions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async createVersion(
    @Param("formDefinitionId") formDefinitionId: string,
    @Body() body: CreateFormVersionDto,
  ) {
    return this.formsService.createFormVersion(formDefinitionId, body.schema);
  }

  @Post("duplicate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async duplicateForm(@Body() body: DuplicateFormDto) {
    return this.formsService.duplicateForm(
      body.sourceEventId,
      body.targetEventId,
    );
  }

  @Get("event/:eventId/versions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async getFormVersions(@Param("eventId") eventId: string) {
    return this.formsService.getFormVersionsByEvent(eventId);
  }

  @Get("event/:eventId/submissions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  async getSubmissions(@Param("eventId") eventId: string) {
    return this.formsService.getSubmissionsByEvent(eventId);
  }

  // Public endpoint for submitting event applications
  @Public()
  @Post("submit")
  @UseGuards(RateLimitGuard, CaptchaGuard)
  async submitApplication(@Body() body: any) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "ফর্ম ডেটা অবৈধ (অবজেক্ট হওয়া আবশ্যক)",
        errors: { _payload: "ফর্ম ডেটা একটি অবজেক্ট হতে হবে" },
      });
    }
    const mobile =
      body.mobile !== undefined && body.mobile !== null
        ? String(body.mobile).trim()
        : "";
    const eventId =
      body.eventId !== undefined && body.eventId !== null
        ? String(body.eventId).trim()
        : "";
    return this.formsService.submitApplication(mobile, eventId, body.data);
  }

  @Public()
  @Post("status")
  @UseGuards(RateLimitGuard)
  async checkStatus(@Body() body: { trackingNumber?: string; mobile?: string }) {
    return this.formsService.checkApplicationStatus(
      body?.trackingNumber || "",
      body?.mobile || "",
    );
  }

  @Public()
  @Get("event/:eventId")
  async getFormByEvent(@Param("eventId") eventId: string) {
    return this.formsService.getFormByEvent(eventId);
  }
}
