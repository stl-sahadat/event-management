// Module: Roles Guard
// Purpose: Role-based access control guard for administrative endpoints
// Key Features: Decodes bearer token fallback, enforces allowed roles, rejects trainee roles

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import * as jwt from "jsonwebtoken";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { TraineeAuthGuard } from "../trainee/trainee-auth.guard";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) {
      return true;
    }

    const roles = this.reflector.getAllAndOverride<string[]>("roles", [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && roles.includes("public")) {
      return true;
    }

    const handler = context.getHandler?.();
    const cls = context.getClass?.();
    const handlerGuards =
      handler && (typeof handler === "object" || typeof handler === "function")
        ? Reflect.getMetadata(GUARDS_METADATA, handler) || []
        : [];
    const classGuards =
      cls && (typeof cls === "object" || typeof cls === "function")
        ? Reflect.getMetadata(GUARDS_METADATA, cls) || []
        : [];
    const hasTraineeGuard = [...handlerGuards, ...classGuards].some(
      (g: any) => g === TraineeAuthGuard || g?.name === "TraineeAuthGuard",
    );
    if (
      hasTraineeGuard &&
      (!roles || roles.length === 0 || roles.includes("trainee"))
    ) {
      return true;
    }

    // DENY-by-default: any non-public, non-trainee route without explicit @Roles() is denied
    if (!roles || roles.length === 0) {
      return false;
    }
    const request = context.switchToHttp().getRequest();
    let user = request.user;

    const hasAuthToken = Boolean(
      request.headers?.authorization ||
      request.query?.token ||
      request.cookies?.["admin_token"] ||
      (request.headers?.cookie &&
        /(?:^|;\s*)admin_token=/.test(request.headers.cookie)),
    );

    // If global guard runs before JwtAuthGuard, decode bearer token, query token or cookie
    if (!user && hasAuthToken) {
      let token = "";
      const authHeader = request.headers?.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7);
      } else if (typeof request.query?.token === "string") {
        token = request.query.token;
      } else if (request.cookies?.["admin_token"]) {
        token = request.cookies["admin_token"];
      } else if (request.headers?.cookie) {
        const match = request.headers.cookie.match(
          /(?:^|;\s*)admin_token=([^;]+)/,
        );
        if (match) {
          token = decodeURIComponent(match[1]);
        }
      }

      if (token) {
        try {
          const secret = process.env.JWT_SECRET;
          if (!secret) {
            throw new Error("JWT_SECRET environment variable is required");
          }
          const decoded = jwt.verify(token, secret) as any;
          user = {
            userId: decoded.sub,
            id: decoded.sub,
            email: decoded.email,
            username: decoded.username || decoded.email,
            role: decoded.role,
            permissions: decoded.permissions || [],
          };
          request.user = user;
        } catch {
          // invalid token
        }
      }
    }

    if (!user && !hasAuthToken) {
      throw new UnauthorizedException("Authentication required");
    }

    if (!user || user.role === "trainee") {
      return false;
    }

    if (user.role === "super_admin") {
      return true;
    }

    if (roles.includes(user.role)) {
      return true;
    }

    if (
      Array.isArray(user.permissions) &&
      roles.some((r) => user.permissions.includes(r))
    ) {
      return true;
    }

    return false;
  }
}
