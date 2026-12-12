import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Query,
  Res,
  Req,
  UseGuards,
  Header,
  Optional,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { Response, Request } from "express";
import * as jwt from "jsonwebtoken";
import { EventsService } from "./events.service";
import { EventState } from "./events.constants";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { DeviceSessionService } from "../trainee/device-session.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import { validateMeetingUrl } from "../common/security/meeting-url.util";
import {
  CreateEventDto,
  UpdateEventDto,
  UploadBannerDto,
} from "./dto/event.dto";

@Controller("events")
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    @Optional() private readonly deviceSessionService?: DeviceSessionService,
    @Optional() private readonly magicLinkService?: MagicLinkService,
  ) {}

  private extractTraineeToken(req: any): string | null {
    const xToken = req.headers?.["x-trainee-session-token"];
    if (typeof xToken === "string" && xToken.trim()) {
      return xToken.trim();
    }
    const authHeader = req.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const tok = authHeader.substring(7).trim();
      if (tok && tok.split(".").length !== 3) {
        return tok;
      }
    }
    if (req.cookies?.["trainee_session"]) {
      return req.cookies["trainee_session"];
    }
    if (typeof req.headers?.cookie === "string") {
      const match = req.headers.cookie.match(
        /(?:^|;\s*)trainee_session=([^;]+)/,
      );
      if (match) return decodeURIComponent(match[1]);
    }
    return null;
  }

  private getActorId(req: any): string {
    return req?.user?.userId || req?.user?.id || "system";
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  create(@Body() createEventDto: CreateEventDto, @Req() req: any) {
    return this.eventsService.create(
      createEventDto as any,
      this.getActorId(req),
    );
  }

  @Post("banner-upload")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  uploadBanner(@Body() dto: UploadBannerDto) {
    return this.eventsService.uploadBanner(dto.data);
  }

  @Public()
  @Get("banner/:filename")
  async getBanner(@Param("filename") filename: string, @Res() res: Response) {
    const { buffer, mimeType } =
      await this.eventsService.getBannerFile(filename);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(buffer);
  }

  private isAdminCaller(req: any): boolean {
    let adminJwt: string | null = req?.cookies?.admin_token || null;
    if (!adminJwt && typeof req?.headers?.cookie === "string") {
      const m = req.headers.cookie.match(/(?:^|;\s*)admin_token=([^;]+)/);
      if (m) adminJwt = decodeURIComponent(m[1]);
    }
    const authHeader = req?.headers?.authorization;
    if (
      !adminJwt &&
      typeof authHeader === "string" &&
      authHeader.startsWith("Bearer ")
    ) {
      const tok = authHeader.substring(7).trim();
      if (tok.split(".").length === 3) {
        adminJwt = tok;
      }
    }
    if (adminJwt && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(adminJwt, process.env.JWT_SECRET) as any;
        return Boolean(decoded && decoded.role !== "trainee");
      } catch {
        return false;
      }
    }
    return false;
  }

  @Public()
  @Get()
  @Header(
    "Cache-Control",
    "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
  )
  @Header("Vary", "Cookie, Authorization")
  findAll(@Req() req: Request) {
    return this.eventsService.findAll(this.isAdminCaller(req));
  }

  @Public()
  @Get(":id")
  @Header(
    "Cache-Control",
    "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
  )
  @Header("Vary", "Cookie, Authorization")
  findOne(@Param("id") id: string, @Req() req: Request) {
    return this.eventsService.findOne(id, this.isAdminCaller(req));
  }

  /**
   * Online Event Participant Join & Attendance Recording
   * Requires authenticated trainee session or valid scoped Magic Link token.
   * Never accepts profileId from query or body.
   */
  @Public()
  @Get(":id/join")
  async joinOnlineEvent(
    @Param("id") id: string,
    @Query("token") magicToken: string | undefined,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    let authenticatedProfileId: string | null = null;

    const sessionToken = this.extractTraineeToken(req);
    if (sessionToken && this.deviceSessionService) {
      const session =
        await this.deviceSessionService.findValidSession(sessionToken);
      if (session?.profileId) {
        authenticatedProfileId = session.profileId;
      }
    }

    if (!authenticatedProfileId && magicToken && this.magicLinkService) {
      const inspection =
        await this.magicLinkService.inspectMagicLink(magicToken);
      if (
        inspection?.valid &&
        inspection.profileId &&
        (inspection.scope === "CLASS_JOIN" ||
          inspection.scope === "PORTAL_LOGIN")
      ) {
        const scopedEventId = inspection.metadata?.eventId;
        if (scopedEventId && scopedEventId !== id) {
          throw new ForbiddenException(
            "ম্যাজিক লিংকটি এই ইভেন্টের জন্য প্রযোজ্য নয়",
          );
        }
        authenticatedProfileId = inspection.profileId;
      }
    }

    if (!authenticatedProfileId) {
      throw new UnauthorizedException(
        "অনলাইন ইভেন্টে যোগ দিতে প্রশিক্ষণার্থী সেশন বা বৈধ ম্যাজিক লিংক আবশ্যক",
      );
    }

    const result = await this.eventsService.recordOnlineAttendanceAndJoin(
      id,
      authenticatedProfileId,
    );

    const safeMeetingUrl = validateMeetingUrl(
      result.meetingUrl,
      "EventsController.joinOnlineEvent",
    );

    if (req.headers.accept?.includes("text/html")) {
      return res.redirect(safeMeetingUrl);
    }

    return res.json({
      success: true,
      ...result,
      meetingUrl: safeMeetingUrl,
    });
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  update(
    @Param("id") id: string,
    @Body() dto: UpdateEventDto,
    @Req() req: any,
  ) {
    return this.eventsService.update(id, dto, this.getActorId(req));
  }

  @Post(":id/publish")
  @Patch(":id/publish")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  publish(@Param("id") id: string, @Req() req: any) {
    return this.eventsService.publish(id, this.getActorId(req));
  }

  @Post(":id/unpublish")
  @Patch(":id/unpublish")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  unpublish(@Param("id") id: string, @Req() req: any) {
    return this.eventsService.unpublish(id, this.getActorId(req));
  }

  @Post(":id/cancel")
  @Patch(":id/cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  cancel(@Param("id") id: string, @Req() req: any) {
    return this.eventsService.cancel(id, this.getActorId(req));
  }

  @Patch(":id/state")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin", "event_manager")
  transitionState(@Param("id") id: string, @Body("state") state: EventState) {
    return this.eventsService.transitionState(id, state);
  }
}
