import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  UseGuards,
  Header,
} from "@nestjs/common";
import type { Response } from "express";
import { Throttle } from "@nestjs/throttler";
import { NewsletterService } from "./newsletter.service";
import { Public } from "../auth/public.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { CaptchaGuard } from "../common/captcha/captcha.guard";
import { SubscribeNewsletterDto } from "./dto/newsletter.dto";

@Controller()
export class NewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  @Public()
  @UseGuards(RateLimitGuard, CaptchaGuard)
  @Throttle({ ip: { limit: 10, ttl: 60000 } })
  @Post("newsletter")
  async subscribe(@Body() dto: SubscribeNewsletterDto) {
    return this.newsletterService.subscribe({
      email: dto.email,
      mobile: dto.mobile,
    });
  }

  @Public()
  @Get("newsletter/confirm")
  async confirm(@Query("token") token: string) {
    return this.newsletterService.confirm(token);
  }

  @Public()
  @Get("newsletter/unsubscribe")
  async unsubscribe(@Query("token") token: string) {
    return this.newsletterService.unsubscribe(token);
  }

  @Get("admin/newsletter/subscribers")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async listSubscribers(@Query("status") status?: string) {
    return this.newsletterService.listSubscribers(status);
  }

  @Get("admin/newsletter/subscribers/export")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header(
    "Content-Disposition",
    'attachment; filename="newsletter-subscribers.csv"',
  )
  async exportSubscribers(
    @Query("status") status: string | undefined,
    @Res() res: Response,
  ) {
    const csv = await this.newsletterService.exportSubscribersCsv(status);
    res.send(csv);
  }
}
