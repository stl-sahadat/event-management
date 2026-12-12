// Module: JWT Strategy
// Purpose: Passport JWT validation strategy protecting administrative endpoints
// Key Features: Bearer token & query extraction, non-admin and trainee token rejection, active & tokenVersion check

import { ExtractJwt, Strategy } from "passport-jwt";
import { PassportStrategy } from "@nestjs/passport";
import { Injectable, Optional, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(@Optional() private readonly prisma?: PrismaService) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET environment variable is required");
    }
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        ExtractJwt.fromUrlQueryParameter("token"),
        (req: any) => {
          if (!req) return null;
          if (req.cookies && req.cookies["admin_token"]) {
            return req.cookies["admin_token"];
          }
          if (req.headers && req.headers.cookie) {
            const match = req.headers.cookie.match(
              /(?:^|;\s*)admin_token=([^;]+)/,
            );
            if (match) {
              return decodeURIComponent(match[1]);
            }
          }
          return null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: any) {
    if (!payload || payload.type === "STEP_UP" || payload.role === "trainee") {
      throw new UnauthorizedException(
        "Trainee credentials cannot access admin resources",
      );
    }

    let resolvedRole = payload.role;
    if (this.prisma && payload.sub) {
      const admin = await this.prisma.adminUser.findUnique({
        where: { id: payload.sub },
        select: {
          isActive: true,
          tokenVersion: true,
          role: { select: { name: true } },
        },
      });
      if (admin) {
        if (admin.isActive === false) {
          throw new UnauthorizedException("Account is deactivated");
        }
        if (
          payload.tokenVersion !== undefined &&
          admin.tokenVersion !== payload.tokenVersion
        ) {
          throw new UnauthorizedException("Session has been revoked");
        }
        if (admin.role?.name) {
          resolvedRole = admin.role.name;
        }
      }
    }

    return {
      userId: payload.sub,
      id: payload.sub,
      email: payload.email,
      username: payload.username || payload.email,
      role: resolvedRole,
      permissions: payload.permissions || [],
    };
  }
}
