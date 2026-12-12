// Module: Contact Controller
// Purpose: REST controller handling public contact message submissions and administrative inbox management
// Key Features: Rate limiting, CAPTCHA verification guard, ContactMessage persistence, admin triage

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from "@nestjs/common";
import { ContactService } from "./contact.service";
import { CreateContactDto } from "./contact.dto";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { CaptchaGuard } from "../common/captcha/captcha.guard";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";

@Controller()
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  // --- Public Submission Endpoint ---

  @Public()
  @Post("contact")
  @UseGuards(RateLimitGuard, CaptchaGuard)
  submitContact(@Body() body: CreateContactDto, @Req() req: any) {
    const rawIp =
      req.headers?.["cf-connecting-ip"] ||
      req.headers?.["x-forwarded-for"] ||
      req.ip ||
      req.socket?.remoteAddress ||
      "127.0.0.1";
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === "string"
        ? rawIp.split(",")[0].trim()
        : "127.0.0.1";
    const userAgent = req.headers?.["user-agent"] || null;

    return this.contactService.submitMessage(body, { ipAddress, userAgent });
  }

  // --- Admin Inbox Endpoints ---

  @Get(["admin/contact-messages", "admin/contact"])
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  getInbox(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
  ) {
    return this.contactService.getInbox({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      status,
      search,
    });
  }

  @Get("admin/contact-messages/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  getMessage(@Param("id") id: string) {
    return this.contactService.getMessage(id);
  }

  @Patch("admin/contact-messages/:id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  updateStatus(@Param("id") id: string, @Body("status") status: string) {
    return this.contactService.updateStatus(id, status);
  }

  @Delete("admin/contact-messages/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  deleteMessage(@Param("id") id: string) {
    return this.contactService.deleteMessage(id);
  }
}
