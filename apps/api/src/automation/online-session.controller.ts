// Module: Online Session Controller
// Purpose: REST endpoints for administrative session scheduling, link dispatch, reconciliation, and public friction-free attendee join
// Key Features: RBAC protection for admin endpoints, direct HTTP 302 meeting redirect for join links

import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { Response } from "express";
import { OnlineSessionService } from "./online-session.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { validateMeetingUrl } from "../common/security/meeting-url.util";
import {
  CreateSessionDto,
  UpdateSessionDto,
  DispatchSessionLinksDto,
  ImportZoomAttendanceDto,
} from "./dto/session.dto";

@Controller()
export class OnlineSessionController {
  constructor(private readonly sessionService: OnlineSessionService) {}

  /**
   * 1. Public Trainee Join Endpoint:
   * Trainee clicks their personal link: logs attendance (PRESENT) and immediately redirects to Zoom/Meet meeting URL.
   */
  @Public()
  @Get(["api/sessions/:id/join", "sessions/:id/join"])
  async joinSession(
    @Param("id") id: string,
    @Query("token") token: string,
    @Res() res: Response,
  ) {
    try {
      const result =
        await this.sessionService.recordAttendanceAndGetRedirectUrl(id, token);
      const safeMeetingUrl = validateMeetingUrl(
        result.meetingUrl,
        "OnlineSessionController.joinSession",
      );
      // HTTP 302 direct seamless redirect to real meeting URL (Zoom / Google Meet)
      return res.redirect(safeMeetingUrl);
    } catch (err: unknown) {
      const webUrl = process.env.APP_BASE_URL || "http://localhost:3000";
      const errorMsg =
        err instanceof Error ? err.message : "অনলাইন ক্লাসে যোগদানে সমস্যা হয়েছে";
      return res.redirect(
        `${webUrl}/bn/magic/status?status=invalid&token=${encodeURIComponent(token || "")}&error=${encodeURIComponent(errorMsg)}`,
      );
    }
  }

  /**
   * 2. Admin: Create an online session
   */
  @Post("admin/sessions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async createSession(@Body() dto: CreateSessionDto) {
    return this.sessionService.createSession(dto);
  }

  /**
   * 3. Admin: List all sessions
   */
  @Get("admin/sessions")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async listSessions(
    @Query("status") status?: string,
    @Query("sessionCategory") sessionCategory?: string,
    @Query("eventId") eventId?: string,
  ) {
    return this.sessionService.listSessions({
      status,
      sessionCategory,
      eventId,
    });
  }

  /**
   * 4. Admin: Get session by ID
   */
  @Get("admin/sessions/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async getSession(@Param("id") id: string) {
    return this.sessionService.getSessionById(id);
  }

  /**
   * 5. Admin: Update session
   */
  @Patch("admin/sessions/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async updateSession(@Param("id") id: string, @Body() dto: UpdateSessionDto) {
    return this.sessionService.updateSession(id, dto);
  }

  /**
   * 6. Admin: Dispatch unique join links to targeted audience
   */
  @Post("admin/sessions/:id/dispatch-links")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  @HttpCode(HttpStatus.OK)
  async dispatchLinks(
    @Param("id") id: string,
    @Body() dto: DispatchSessionLinksDto,
  ) {
    return this.sessionService.dispatchSessionLinks(id, dto);
  }

  /**
   * 7. Admin: Post-session attendance reconciliation
   */
  @Post("admin/sessions/:id/reconcile")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  @HttpCode(HttpStatus.OK)
  async reconcileSession(@Param("id") id: string) {
    return this.sessionService.reconcileSession(id);
  }

  /**
   * 8. Admin: Import Zoom attendance export for duration cross-checking
   */
  @Post("admin/sessions/:id/import-zoom")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  @HttpCode(HttpStatus.OK)
  async importZoomAttendance(
    @Param("id") id: string,
    @Body() dto: ImportZoomAttendanceDto,
  ) {
    return this.sessionService.importZoomAttendance(id, dto);
  }

  /**
   * 9. Admin: Get full Present/Absent attendance roster and summary
   */
  @Get("admin/sessions/:id/attendance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  async getAttendanceSummary(@Param("id") id: string) {
    return this.sessionService.getSessionAttendanceSummary(id);
  }

  /**
   * 10. Admin: Trigger upcoming session reminders check (T-1 day / T-1 hour)
   */
  @Post("admin/sessions/process-reminders")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin")
  @HttpCode(HttpStatus.OK)
  async processReminders() {
    return this.sessionService.processUpcomingSessionReminders();
  }
}
