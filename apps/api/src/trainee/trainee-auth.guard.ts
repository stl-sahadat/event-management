// Module: Trainee Auth Guard
// Purpose: Dedicated authentication guard for trainee-facing endpoints
// Key Features: 30-day sliding cookie extraction, bearer token support, session validation, isolation from admin guards

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";
import { DeviceSessionService } from "./device-session.service";
import { setTraineeSessionCookies } from "../auth/csrf-cookie.util";

@Injectable()
export class TraineeAuthGuard implements CanActivate {
  constructor(private deviceSessionService: DeviceSessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException("Trainee authentication required");
    }

    const session = await this.deviceSessionService.findValidSession(token);
    if (!session) {
      throw new UnauthorizedException("Trainee session expired or invalid");
    }

    // Slide session cookie on response
    setTraineeSessionCookies(
      response,
      token,
      request.cookies?.trainee_csrf_token,
    );

    // Attach trainee user object to request
    request.user = {
      userId: session.profileId,
      profileId: session.profileId,
      role: "trainee",
      profile: session.profile,
      sessionToken: token,
      sessionId: session.id,
    };
    request.trainee = session.profile;
    request.deviceSession = session;

    return true;
  }

  private extractToken(request: any): string | null {
    // 0. Check x-trainee-session-token header
    const xToken = request.headers?.["x-trainee-session-token"];
    if (typeof xToken === "string" && xToken) {
      return xToken.trim();
    }

    // 1. Check Authorization header: Bearer <token> (Explicit client header takes priority over ambient cookies)
    const authHeader = request.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return authHeader.substring(7).trim();
    }

    // 2. Check parsed cookies
    if (request.cookies?.trainee_session) {
      return request.cookies.trainee_session;
    }

    // 3. Check raw Cookie header
    if (request.headers?.cookie) {
      const cookies = request.headers.cookie.split(";");
      for (const cookie of cookies) {
        const [name, val] = cookie.trim().split("=");
        if (name === "trainee_session" && val) {
          return decodeURIComponent(val);
        }
      }
    }

    return null;
  }
}
