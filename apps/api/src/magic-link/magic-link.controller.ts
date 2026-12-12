// Module: Magic Link Controller
// Purpose: Public and authenticated endpoints for smart magic links, short URL redirection, and token consumption
// Key Features: Short link resolution, click tracking, device session cookie setting, friendly redirection, scope enforcement

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  HttpException,
} from "@nestjs/common";
import { Response } from "express";
import { MagicLinkService } from "./magic-link.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { setTraineeSessionCookies } from "../auth/csrf-cookie.util";
import {
  CreateMagicLinkDto,
  ConsumeMagicLinkDto,
  VerifyRecoveryOtpDto,
} from "./magic-link.types";

function extractClientIp(req: any): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (forwarded) {
    const raw =
      typeof forwarded === "string" ? forwarded.split(",")[0] : forwarded[0];
    if (raw && typeof raw === "string") {
      return raw.trim();
    }
  }
  return req.ip || req.connection?.remoteAddress || "127.0.0.1";
}

@Controller()
export class MagicLinkController {
  constructor(private readonly magicLinkService: MagicLinkService) {}

  /**
   * Short URL redirect endpoint for clean link dispatch (/l/:code)
   */
  @Public()
  @Get("l/:code")
  async handleShortUrl(
    @Param("code") code: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    return this.resolveLinkAndRedirect(code, req, res);
  }

  /**
   * Alias redirect endpoint (/magic/:code)
   */
  @Public()
  @Get("magic/:code")
  async handleMagicAlias(
    @Param("code") code: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    return this.resolveLinkAndRedirect(code, req, res);
  }

  /**
   * Inspect link status without consuming single-use flag
   */
  @Public()
  @Get("magic-link/inspect/:token")
  async inspectLink(@Param("token") token: string, @Req() req: any) {
    const ip = extractClientIp(req);
    const userAgent = req.headers["user-agent"];
    return this.magicLinkService.inspectMagicLink(token, ip, userAgent);
  }

  /**
   * Consumes an action link or exchanges a session link
   */
  @Public()
  @Post([
    "magic-link/consume",
    "magic-link/exchange",
    "api/magic-link/exchange",
  ])
  @HttpCode(HttpStatus.OK)
  async consumeLink(
    @Body() dto: ConsumeMagicLinkDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = extractClientIp(req);
    const userAgent = req.headers["user-agent"];
    const result = await this.magicLinkService.consumeMagicLink(
      dto,
      ip,
      userAgent,
    );

    // If a session token was generated, set HttpOnly sliding cookie (never return token in JSON body)
    if (result.sessionToken && res) {
      setTraineeSessionCookies(res, result.sessionToken);
    }

    const { sessionToken: _omitSessionToken, ...safeResult } = result;
    return safeResult;
  }

  /**
   * Generates a new contextual magic link (Admin only)
   */
  @Post("magic-link/generate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.CREATED)
  async generateLink(@Body() dto: CreateMagicLinkDto) {
    return this.magicLinkService.createMagicLink(dto);
  }

  /**
   * Revokes all active links for a given profile (Admin only)
   */
  @Post("magic-link/revoke-all")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.OK)
  async revokeAll(@Body() body: { profileId: string }) {
    return this.magicLinkService.revokeAllForProfile(body.profileId);
  }

  /**
   * Dispatches recovery OTP for expired or consumed links
   */
  @Public()
  @Post("magic-link/request-otp")
  @HttpCode(HttpStatus.OK)
  async requestOtp(@Body() body: { mobile: string }, @Req() req: any) {
    const ip = extractClientIp(req);
    const userAgent = req.headers["user-agent"];
    return this.magicLinkService.requestOtpForRecovery(
      body.mobile,
      ip,
      userAgent,
    );
  }

  /**
   * Verifies recovery OTP and issues a fresh Smart Magic Link
   */
  @Public()
  @Post("magic-link/verify-otp")
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body() dto: VerifyRecoveryOtpDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = extractClientIp(req);
    const userAgent = req.headers["user-agent"];
    const result = await this.magicLinkService.verifyOtpForRecovery(
      dto.mobile,
      dto.code,
      ip,
      userAgent,
      dto.scope,
      dto.purpose,
    );

    // If a session token was issued, set HttpOnly sliding cookie (never return token in JSON body)
    if (result.sessionToken && res) {
      setTraineeSessionCookies(res, result.sessionToken);
    }

    const { sessionToken: _omitSessionToken, ...safeResult } = result;
    return safeResult;
  }

  /**
   * Shared helper for resolving links and redirecting to the web application
   */
  private async resolveLinkAndRedirect(code: string, req: any, res: Response) {
    const ip = extractClientIp(req);
    const userAgent = req.headers["user-agent"];
    const acceptHeader = req.headers["accept"] || "";
    const webUrl = (process.env.WEB_URL || "http://localhost:3000").replace(
      /\/$/,
      "",
    );

    if (typeof (res as any)?.setHeader === "function") {
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Cache-Control", "no-store");
    }
    const encodedToken = encodeURIComponent(code);

    let result;
    try {
      result = await this.magicLinkService.inspectMagicLink(
        code,
        ip,
        userAgent,
      );
    } catch (err: any) {
      if (
        err instanceof HttpException &&
        err.getStatus() === HttpStatus.TOO_MANY_REQUESTS
      ) {
        if (acceptHeader.includes("application/json")) {
          throw err;
        }
        return res.redirect(
          `${webUrl}/bn/magic/status?status=rate_limited#token=${encodedToken}`,
        );
      }
      throw err;
    }

    // If client requested JSON response, return JSON
    if (acceptHeader.includes("application/json")) {
      return res.json(result);
    }

    // If invalid / expired / used / revoked, redirect to friendly Bangla status page
    if (!result.valid) {
      const mobileParam = result.mobile
        ? `&mobile=${encodeURIComponent(result.mobile)}`
        : "";
      const scopeParam = result.scope
        ? `&scope=${encodeURIComponent(result.scope)}`
        : "";
      return res.redirect(
        `${webUrl}/bn/magic/status?status=${result.status}${mobileParam}${scopeParam}#token=${encodedToken}`,
      );
    }

    // Redirect to contextual action page using URL fragment (#token=)
    if (result.purpose === "SESSION" || result.scope === "PORTAL_LOGIN") {
      return res.redirect(`${webUrl}/bn/magic/session#token=${encodedToken}`);
    }

    switch (result.scope) {
      case "REPORT_UPLOAD":
        return res.redirect(
          `${webUrl}/bn/magic/report-upload#token=${encodedToken}`,
        );
      case "KHUTBA_CONFIRMATION":
        return res.redirect(
          `${webUrl}/bn/magic/khutba-confirmation#token=${encodedToken}`,
        );
      case "POLL_RESPONSE":
        return res.redirect(`${webUrl}/bn/magic/poll#token=${encodedToken}`);
      case "CLASS_JOIN":
        return res.redirect(
          `${webUrl}/bn/magic/class-join#token=${encodedToken}`,
        );
      default:
        return res.redirect(`${webUrl}/bn/magic/session#token=${encodedToken}`);
    }
  }
}
