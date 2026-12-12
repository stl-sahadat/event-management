// Module: Auth Controller
// Purpose: Administrative authentication endpoints: login, logout, TOTP 2FA, session check and admin user listing
// Key Features: Argon2id verification, TOTP setup/verify, httpOnly cookies, CSRF protection, and audit logging

import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  Ip,
  Query,
} from "@nestjs/common";
import { Response, Request } from "express";
import { AuthService, AdminLoginDto } from "./auth.service";
import { ChangeOwnPasswordDto } from "./dto/admin-users.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";
import { Roles } from "./roles.decorator";
import { Public } from "./public.decorator";
import { RateLimitGuard } from "../common/throttler/rate-limit.guard";
import { Throttle } from "@nestjs/throttler";
import { PrismaService } from "../prisma/prisma.service";

@Controller()
export class AuthController {
  constructor(
    private authService: AuthService,
    private prisma: PrismaService,
  ) {}

  private setAdminCookies(
    res: Response,
    result: { success?: boolean; accessToken?: string; csrfToken?: string },
  ) {
    if (result.success && result.accessToken) {
      const isProd = process.env.NODE_ENV === "production";

      res.cookie("admin_token", result.accessToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 24 * 60 * 60 * 1000,
      });

      if (result.csrfToken) {
        res.cookie("admin_csrf_token", result.csrfToken, {
          httpOnly: false,
          secure: isProd,
          sameSite: "lax",
          path: "/",
          maxAge: 24 * 60 * 60 * 1000,
        });
      }
    }
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @Throttle({ ip: { limit: 10, ttl: 60000 } })
  @Post("auth/admin/login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: AdminLoginDto,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginAdmin(dto, ip);
    this.setAdminCookies(res, result);
    return result;
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @Throttle({ ip: { limit: 10, ttl: 60000 } })
  @Post("auth/admin/demo-login")
  @HttpCode(HttpStatus.OK)
  async demoLogin(@Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.demoLoginAdmin(ip);
    this.setAdminCookies(res, result);
    return result;
  }

  @Public()
  @Post("auth/admin/logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    res.clearCookie("admin_token", { path: "/" });
    res.clearCookie("admin_csrf_token", { path: "/" });

    const adminId = req.user?.userId || req.user?.id || "anonymous";
    const email = req.user?.email;

    return this.authService.logout(adminId, email);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    "super_admin",
    "admin",
    "staff",
    "editor",
    "event_manager",
    "reviewer",
    "check-in-volunteer",
  )
  @Get("auth/admin/me")
  async me(@Req() req: any) {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: req.user.userId || req.user.id },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });

    if (!admin) {
      return {
        user: {
          ...req.user,
          totpEnabled:
            req.user.totpEnabled !== undefined ? req.user.totpEnabled : true,
        },
      };
    }

    return {
      user: {
        id: admin.id,
        email: admin.email,
        role: admin.role?.name || req.user.role,
        permissions:
          admin.role?.permissions?.map((p) => p.name) ||
          req.user.permissions ||
          [],
        totpEnabled: admin.totpEnabled,
        mustChangePassword: admin.mustChangePassword,
        isActive: admin.isActive,
        lastLoginAt: admin.lastLoginAt,
      },
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    "super_admin",
    "admin",
    "staff",
    "editor",
    "event_manager",
    "reviewer",
    "check-in-volunteer",
  )
  @Get("auth/admin/totp/setup")
  async getTotpSetup(@Req() req: any) {
    const adminId = req.user.userId || req.user.id;
    return this.authService.setupTotp(adminId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    "super_admin",
    "admin",
    "staff",
    "editor",
    "event_manager",
    "reviewer",
    "check-in-volunteer",
  )
  @Post("auth/admin/totp/setup")
  async postTotpSetup(@Req() req: any) {
    const adminId = req.user.userId || req.user.id;
    return this.authService.setupTotp(adminId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    "super_admin",
    "admin",
    "staff",
    "editor",
    "event_manager",
    "reviewer",
    "check-in-volunteer",
  )
  @Post("auth/admin/totp/verify")
  async verifyTotp(@Req() req: any, @Body() body: { code: string }) {
    const adminId = req.user.userId || req.user.id;
    return this.authService.verifyTotpSetup(adminId, body.code);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    "super_admin",
    "admin",
    "staff",
    "editor",
    "event_manager",
    "reviewer",
    "check-in-volunteer",
  )
  @Post("auth/admin/change-password")
  async changePassword(@Req() req: any, @Body() dto: ChangeOwnPasswordDto) {
    const adminId = req.user.userId || req.user.id;
    return this.authService.changeOwnPassword(
      adminId,
      dto.currentPassword,
      dto.newPassword,
    );
  }
}
