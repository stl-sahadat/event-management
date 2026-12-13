// Module: OTP Controller
// Purpose: Public auth endpoints for OTP dispatch, verification, and Magic Links
// Key Features: 30-day sliding cookie attachment, multi-purpose OTP, throttling response headers

import { Controller, Post, Body, Req, Res, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Response } from "express";
import { OtpService } from "./otp.service";
import {
  SendMagicLinkDto,
  SendOtpDto,
  VerifyMagicLinkDto,
  VerifyOtpDto,
} from "./dto/otp.dto";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { CaptchaGuard } from "../common/captcha/captcha.guard";
import { setTraineeSessionCookies } from "../auth/csrf-cookie.util";
import { Public } from "../auth/public.decorator";

@Public()
@Controller()
export class OtpController {
  constructor(private otpService: OtpService) {}

  @Post([
    "auth/otp/send",
    "auth/otp/request",
    "otp/send",
    "otp/request",
    "api/otp/request",
  ])
  @UseGuards(RateLimitGuard, CaptchaGuard)
  async sendOtp(@Body() body: SendOtpDto, @Req() req: any) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.otpService.sendOtp(
      body.mobile,
      ip,
      body.purpose || "AUTH",
      userAgent,
    );
  }

  @Post(["auth/otp/verify", "otp/verify", "api/otp/verify"])
  @UseGuards(RateLimitGuard)
  async verifyOtp(
    @Body() body: VerifyOtpDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    const result = await this.otpService.verifyOtp(
      body.mobile,
      body.code,
      ip,
      userAgent,
      body.purpose || "AUTH",
      { deviceId: body.deviceId, deviceName: body.deviceName },
    );

    if (result.sessionToken && res) {
      setTraineeSessionCookies(res, result.sessionToken);
      res.setHeader("x-trainee-session-token", result.sessionToken);
    }

    const { sessionToken: _omitSessionToken, ...safeResult } = result;
    return safeResult;
  }

  @Post("auth/trainee/demo-login")
  async demoTraineeLogin(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    const result = await this.otpService.demoLoginTrainee(ip, userAgent);
    if (result.sessionToken && res) {
      setTraineeSessionCookies(res, result.sessionToken);
      res.setHeader("x-trainee-session-token", result.sessionToken);
    }
    const { sessionToken: _omitSessionToken, ...safeResult } = result;
    return safeResult;
  }

  @Post([
    "magic-link/send",
    "auth/magic-link/send",
    "api/magic-link/send",
    "api/auth/magic-link/send",
  ])
  @UseGuards(RateLimitGuard, CaptchaGuard)
  @Throttle({
    ip: { limit: 10, ttl: 60000 },
    mobile: { limit: 5, ttl: 60000 },
  })
  async sendMagicLink(@Body() body: SendMagicLinkDto, @Req() req: any) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.otpService.sendMagicLink(body.mobile, ip, userAgent);
  }

  @Post([
    "magic-link/verify",
    "auth/magic-link/verify",
    "api/magic-link/verify",
    "api/auth/magic-link/verify",
  ])
  @UseGuards(RateLimitGuard)
  @Throttle({
    ip: { limit: 10, ttl: 60000 },
    mobile: { limit: 5, ttl: 60000 },
  })
  async verifyMagicLink(
    @Body() body: VerifyMagicLinkDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    const result = await this.otpService.verifyMagicLink(
      body.token,
      ip,
      userAgent,
      { deviceId: body.deviceId, deviceName: body.deviceName },
    );

    if (result.sessionToken && res) {
      setTraineeSessionCookies(res, result.sessionToken);
      res.setHeader("x-trainee-session-token", result.sessionToken);
    }

    const { sessionToken: _omitSessionToken, ...safeResult } = result;
    return safeResult;
  }
}
