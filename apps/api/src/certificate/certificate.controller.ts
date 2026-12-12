// Module: Certificate Controller
// Purpose: REST API endpoints for certificate templates, bulk issuance, re-issue, revocation, PDF streaming, and public verification
// Key Features: Public QR verification endpoint, streamable binary PDF downloads, admin management actions

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  Res,
  Header,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Request, Response } from "express";
import { Throttle } from "@nestjs/throttler";
import * as jwt from "jsonwebtoken";
import { CertificateService } from "./certificate.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { DeviceSessionService } from "../trainee/device-session.service";
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  BulkIssueDto,
  ReissueCertificateDto,
  RevokeCertificateDto,
} from "./certificate.dto";

@Controller("certificates")
export class CertificateController {
  constructor(
    private readonly certificateService: CertificateService,
    @Optional()
    private readonly deviceSessionService?: DeviceSessionService,
  ) {}

  // ==========================================
  // Public Verification & PDF Download
  // ==========================================

  /**
   * Helper extracting trainee session token from headers, Bearer or cookies
   */
  private extractTraineeToken(req: any): string | null {
    const xToken = req.headers?.["x-trainee-session-token"];
    if (typeof xToken === "string" && xToken.trim()) {
      return xToken.trim();
    }
    const authHeader = req.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const tok = authHeader.substring(7).trim();
      // Only treat as trainee token if not a 3-part JWT
      if (tok && tok.split(".").length !== 3) {
        return tok;
      }
    }
    if (req.cookies && req.cookies["trainee_session"]) {
      return req.cookies["trainee_session"];
    }
    if (req.headers?.cookie) {
      const match = req.headers.cookie.match(
        /(?:^|;\s*)trainee_session=([^;]+)/,
      );
      if (match) {
        return decodeURIComponent(match[1]);
      }
    }
    return null;
  }

  /**
   * Helper extracting admin token from cookies or authorization header
   */
  private extractAdminToken(req: any): string | null {
    if (req.cookies && req.cookies["admin_token"]) {
      return req.cookies["admin_token"];
    }
    if (req.headers?.cookie) {
      const match = req.headers.cookie.match(/(?:^|;\s*)admin_token=([^;]+)/);
      if (match) {
        return decodeURIComponent(match[1]);
      }
    }
    const authHeader = req.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const tok = authHeader.substring(7).trim();
      if (tok && tok.split(".").length === 3) {
        return tok;
      }
    }
    return null;
  }

  /**
   * Checks whether the request carries any credential at all
   */
  private hasAnyCredential(req: any, token?: string): boolean {
    if (token && typeof token === "string" && token.trim().length > 0) {
      return true;
    }
    if (this.extractTraineeToken(req)) {
      return true;
    }
    if (this.extractAdminToken(req)) {
      return true;
    }
    return false;
  }

  /**
   * Enforces SEC-002: PDF downloads require either the owning trainee's session,
   * a short-lived signed token, or admin credentials. Prevents anonymous enumeration.
   */
  private async authorizePdfDownload(
    cert: any,
    req: any,
    token?: string,
  ): Promise<void> {
    // 1. Validate signed download token if provided
    if (token) {
      const isValid = this.certificateService.verifyDownloadToken(
        cert.id,
        cert.certificateNumber,
        token,
      );
      if (isValid) {
        return; // Valid cryptographic signed token
      }
      throw new ForbiddenException("অবৈধ বা মেয়াদোত্তীর্ণ ডাউনলোড টোকেন");
    }

    // 2. Validate Trainee Session
    const traineeToken = this.extractTraineeToken(req);
    if (traineeToken && this.deviceSessionService) {
      const session =
        await this.deviceSessionService.findValidSession(traineeToken);
      if (session) {
        if (session.profileId === cert.profileId) {
          return; // Authorized owning trainee
        }
        // Wrong owner gets 403 Forbidden
        throw new ForbiddenException(
          "অন্য প্রশিক্ষণার্থীর সনদপত্র ডাউনলোড করার অনুমতি নেই",
        );
      }
      throw new UnauthorizedException("প্রশিক্ষণার্থী সেশন অবৈধ বা মেয়াদোত্তীর্ণ");
    }

    // 3. Validate Admin Session
    const adminToken = this.extractAdminToken(req);
    if (adminToken) {
      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new UnauthorizedException("Server JWT configuration missing");
      }
      try {
        const payload = jwt.verify(adminToken, secret) as any;
        if (payload && payload.role !== "trainee") {
          return; // Authorized admin
        }
      } catch {}
      throw new UnauthorizedException("অবৈধ অ্যাডমিন প্রমাণীকরণ");
    }

    // 4. Anonymous without credentials gets 401 Unauthorized
    throw new UnauthorizedException(
      "সনদপত্র ডাউনলোড করতে লগইন বা ভেরিফাইড টোকেন আবশ্যক",
    );
  }

  /**
   * Public verification page API - minimal data returned (SEC-002)
   */
  @Public()
  @Get("verify/:number")
  @UseGuards(RateLimitGuard)
  @Throttle({
    default: { limit: 30, ttl: 60000 },
    ip: { limit: 30, ttl: 60000 },
  })
  async verifyCertificate(@Param("number") certificateNumber: string) {
    return this.certificateService.verifyCertificate(certificateNumber);
  }

  /**
   * Stream or download PDF by certificate ID (SEC-002: Throttled & Authorized)
   */
  @Public()
  @Get(":id/pdf")
  @UseGuards(RateLimitGuard)
  @Throttle({
    default: { limit: 15, ttl: 60000 },
    ip: { limit: 15, ttl: 60000 },
  })
  @Header("Content-Type", "application/pdf")
  async downloadPdfById(
    @Param("id") id: string,
    @Query("token") token: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // If no credentials provided, fail fast to prevent anonymous enumeration
    if (!this.hasAnyCredential(req, token)) {
      throw new UnauthorizedException(
        "সনদপত্র ডাউনলোড করতে লগইন বা ভেরিফাইড টোকেন আবশ্যক",
      );
    }

    const cert = await this.certificateService.getCertificateByIdOrNumber(id);
    if (!cert) {
      throw new NotFoundException("সনদপত্রটি খুঁজে পাওয়া যায়নি");
    }

    await this.authorizePdfDownload(cert, req, token);

    const { buffer, filename, presignedUrl } =
      await this.certificateService.getCertificatePdf(cert.id);
    if (presignedUrl) {
      res.redirect(302, presignedUrl);
      return;
    }
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Content-Length", buffer.length.toString());
    res.send(buffer);
  }

  /**
   * Stream or download PDF by certificate number (SEC-002: Throttled & Authorized)
   */
  @Public()
  @Get("number/:number/pdf")
  @UseGuards(RateLimitGuard)
  @Throttle({
    default: { limit: 15, ttl: 60000 },
    ip: { limit: 15, ttl: 60000 },
  })
  @Header("Content-Type", "application/pdf")
  async downloadPdfByNumber(
    @Param("number") certificateNumber: string,
    @Query("token") token: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // If no credentials provided, fail fast to prevent anonymous enumeration
    if (!this.hasAnyCredential(req, token)) {
      throw new UnauthorizedException(
        "সনদপত্র ডাউনলোড করতে লগইন বা ভেরিফাইড টোকেন আবশ্যক",
      );
    }

    const cert =
      await this.certificateService.getCertificateByIdOrNumber(
        certificateNumber,
      );
    if (!cert) {
      throw new NotFoundException("সনদপত্রটি খুঁজে পাওয়া যায়নি");
    }

    await this.authorizePdfDownload(cert, req, token);

    const { buffer, filename, presignedUrl } =
      await this.certificateService.getCertificatePdf(cert.id);
    if (presignedUrl) {
      res.redirect(302, presignedUrl);
      return;
    }
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Content-Length", buffer.length.toString());
    res.send(buffer);
  }

  // ==========================================
  // Template Management (Admin)
  // ==========================================

  @Get("templates")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async getTemplates() {
    return this.certificateService.getTemplates();
  }

  @Post("templates")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async createTemplate(@Body() dto: CreateTemplateDto) {
    return this.certificateService.createTemplate(dto);
  }

  @Get("templates/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async getTemplateById(@Param("id") id: string) {
    return this.certificateService.getTemplateById(id);
  }

  @Patch("templates/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async updateTemplate(
    @Param("id") id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.certificateService.updateTemplate(id, dto);
  }

  @Delete("templates/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async deleteTemplate(@Param("id") id: string) {
    return this.certificateService.deleteTemplate(id);
  }

  // ==========================================
  // Certificate Management (Admin)
  // ==========================================

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async listCertificates(
    @Query("eventId") eventId?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
  ) {
    return this.certificateService.listCertificates({
      eventId,
      status,
      search,
    });
  }

  @Get(":eventId/eligibility/:profileId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "check-in-volunteer")
  async checkEligibility(
    @Param("eventId") eventId: string,
    @Param("profileId") profileId: string,
  ) {
    return this.certificateService.checkEligibility(profileId, eventId);
  }

  @Post("bulk-issue")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async bulkIssueCertificates(@Body() dto: BulkIssueDto) {
    return this.certificateService.bulkIssueEventCertificates(
      dto.eventId,
      dto.templateId,
      dto.grade,
    );
  }

  @Post(":id/reissue")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async reissueCertificate(
    @Param("id") id: string,
    @Body() dto: ReissueCertificateDto,
  ) {
    return this.certificateService.reissueCertificate(id, dto);
  }

  @Post(":id/revoke")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async revokeCertificate(
    @Param("id") id: string,
    @Body() dto: RevokeCertificateDto,
  ) {
    return this.certificateService.revokeCertificate(id, dto.reason);
  }
}
