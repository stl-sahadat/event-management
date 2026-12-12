// Module: Trainee Controller
// Purpose: Trainee portal endpoints for profile, device sessions, verified mobile change, and personal export
// Key Features: TraineeAuthGuard isolation, 30-day sliding sessions, step-up verification for sensitive actions

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  Res,
  Query,
  Headers,
  UseInterceptors,
  NotFoundException,
  Optional,
  BadRequestException,
} from "@nestjs/common";
import { Response } from "express";
import { TraineeAuthGuard } from "./trainee-auth.guard";
import { clearTraineeSessionCookies } from "../auth/csrf-cookie.util";
import { DeviceSessionService } from "./device-session.service";
import { ProfileService } from "../profile/profile.service";
import { OtpService } from "../otp/otp.service";
import { PrismaService } from "../prisma/prisma.service";
import { TraineeService } from "./trainee.service";
import { TRAINEE_PROFILE_SELECT, TRAINEE_EXPORT_SELECT } from "./trainee.dto";
import { TraineeSanitizerInterceptor } from "../common/interceptors/trainee-sanitizer.interceptor";
import { WebPushService } from "../notification/web-push.service";

@Controller("trainee")
@UseGuards(TraineeAuthGuard)
@UseInterceptors(TraineeSanitizerInterceptor)
export class TraineeController {
  private traineeServiceInstance: TraineeService;

  constructor(
    private deviceSessionService: DeviceSessionService,
    private profileService: ProfileService,
    private otpService: OtpService,
    private prisma: PrismaService,
    traineeService?: TraineeService,
    @Optional() private webPushService?: WebPushService,
  ) {
    this.traineeServiceInstance =
      traineeService || new TraineeService(this.prisma);
  }

  @Get("dashboard")
  async getDashboard(@Req() req: any) {
    return this.traineeServiceInstance.getDashboard(req.user.userId);
  }

  @Get("trainings")
  async getTrainings(@Req() req: any) {
    return this.traineeServiceInstance.getTrainings(req.user.userId);
  }

  @Get("classes")
  async getClasses(@Req() req: any) {
    return this.traineeServiceInstance.getClasses(req.user.userId);
  }

  @Get("field-work")
  async getFieldWork(@Req() req: any) {
    return this.traineeServiceInstance.getFieldWork(req.user.userId);
  }

  @Post("field-work")
  async submitFieldWork(@Req() req: any, @Body() body: any) {
    return this.traineeServiceInstance.submitFieldWork(req.user.userId, body);
  }

  @Delete("field-work/:id")
  async withdrawFieldWork(@Req() req: any, @Param("id") id: string) {
    return this.traineeServiceInstance.withdrawFieldWork(req.user.userId, id);
  }

  @Get("notifications")
  async getNotifications(@Req() req: any) {
    return this.traineeServiceInstance.getNotifications(req.user.userId);
  }

  @Patch("notifications/:id/read")
  async markNotificationRead(@Req() req: any, @Param("id") id: string) {
    return this.traineeServiceInstance.markNotificationRead(
      req.user.userId,
      id,
    );
  }

  @Post("notifications/read-all")
  async markAllNotificationsRead(@Req() req: any) {
    return this.traineeServiceInstance.markAllNotificationsRead(
      req.user.userId,
    );
  }

  @Get("certificates")
  async getCertificates(@Req() req: any) {
    return this.traineeServiceInstance.getCertificates(req.user.userId);
  }

  @Get("resources")
  async getResources(
    @Req() req: any,
    @Query("q") q?: string,
    @Query("type") type?: string,
  ) {
    return this.traineeServiceInstance.getResources(q, type, req.user?.userId);
  }

  @Get("profile")
  async getProfile(@Req() req: any) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: req.user.userId },
      select: TRAINEE_PROFILE_SELECT,
    });
    if (!profile) {
      throw new NotFoundException("Trainee profile not found");
    }
    const trainingsData = await this.traineeServiceInstance.getTrainings(
      req.user.userId,
    );
    return { profile, trainings: trainingsData.trainings };
  }

  @Get("devices")
  async listDevices(@Req() req: any) {
    const devices = await this.deviceSessionService.listSessions(
      req.user.userId,
      req.user.sessionToken,
    );
    return { devices };
  }

  @Delete("devices/:id")
  async revokeDevice(@Param("id") id: string, @Req() req: any) {
    const success = await this.deviceSessionService.revokeSession(
      id,
      req.user.userId,
    );
    return {
      success,
      message: success ? "Device signed out" : "Session not found",
    };
  }

  @Post("devices/revoke-all")
  async revokeAllOtherDevices(@Req() req: any) {
    const count = await this.deviceSessionService.revokeAllOtherSessions(
      req.user.userId,
      req.user.sessionToken,
    );
    return { success: true, count, message: "All other devices signed out" };
  }

  @Post("logout")
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    await this.deviceSessionService.revokeCurrentSession(req.user.sessionToken);
    clearTraineeSessionCookies(res);
    return { success: true, message: "Signed out successfully" };
  }

  @Post("change-mobile/request")
  async requestChangeMobile(
    @Body("newMobile") newMobile: string,
    @Req() req: any,
    @Headers("x-step-up-token") headerToken?: string,
    @Body("stepUpToken") bodyToken?: string,
  ) {
    const stepUpToken = headerToken || bodyToken || "";
    this.deviceSessionService.verifyStepUpToken(stepUpToken, req.user.userId);

    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.profileService.requestMobileChange(
      req.user.userId,
      newMobile,
      ip,
      userAgent,
      stepUpToken,
    );
  }

  @Post("change-mobile/verify-old")
  async verifyOldMobile(
    @Body("requestId") requestId: string,
    @Body("code") code: string,
    @Req() req: any,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.profileService.verifyOldMobileChange(
      requestId,
      code,
      ip,
      userAgent,
      req.user.userId,
    );
  }

  @Post("change-mobile/verify-new")
  async verifyNewMobile(
    @Body("requestId") requestId: string,
    @Body("code") code: string,
    @Req() req: any,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.profileService.verifyNewMobileChange(
      requestId,
      code,
      ip,
      userAgent,
      req.user.userId,
    );
  }

  @Post("change-mobile/verify")
  async verifyAndCompleteMobileChange(
    @Body("requestId") requestId: string,
    @Body("oldCode") oldCode: string,
    @Body("newCode") newCode: string,
    @Req() req: any,
  ) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.profileService.verifyAndFinalizeMobileChange(
      requestId,
      oldCode,
      newCode,
      ip,
      userAgent,
      req.user.userId,
    );
  }

  @Post("step-up/send")
  async sendStepUpOtp(@Req() req: any) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.otpService.sendOtp(
      req.trainee.mobile,
      ip,
      "STEP_UP",
      userAgent,
    );
  }

  @Post("step-up/verify")
  async verifyStepUpOtp(@Body("code") code: string, @Req() req: any) {
    const ip = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
    const userAgent = req.headers["user-agent"];
    return this.otpService.verifyOtp(
      req.trainee.mobile,
      code,
      ip,
      userAgent,
      "STEP_UP",
    );
  }

  @Get("export-data")
  async exportPersonalData(
    @Req() req: any,
    @Headers("x-step-up-token") headerToken?: string,
    @Query("stepUpToken") queryToken?: string,
  ) {
    const token = headerToken || queryToken || "";
    // Step-up verification strictly required for personal data export
    this.deviceSessionService.verifyStepUpToken(token, req.user.userId);

    const profileData = await this.prisma.profile.findUnique({
      where: { id: req.user.userId },
      select: TRAINEE_EXPORT_SELECT,
    });
    if (!profileData) {
      throw new NotFoundException("Trainee profile not found");
    }

    return {
      exportedAt: new Date().toISOString(),
      profile: profileData,
    };
  }

  @Get("push/vapid-public-key")
  getPushVapidPublicKey() {
    if (!this.webPushService) {
      return { publicKey: null, enabled: false };
    }
    return this.webPushService.getPublicKey();
  }

  @Post("push/subscribe")
  async subscribeWebPush(
    @Body() body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } },
    @Req() req: any,
  ) {
    if (!body?.endpoint || !body?.keys?.p256dh || !body?.keys?.auth) {
      throw new BadRequestException("Invalid Web Push subscription payload");
    }
    if (!this.webPushService) {
      return { success: false, enabled: false };
    }
    const profileId = req.trainee?.id || req.user?.userId;
    await this.webPushService.subscribe(
      profileId,
      {
        endpoint: body.endpoint,
        keys: { p256dh: body.keys.p256dh, auth: body.keys.auth },
      },
      req.headers["user-agent"],
    );
    return { success: true };
  }

  @Post("push/unsubscribe")
  async unsubscribeWebPush(@Body("endpoint") endpoint: string, @Req() req: any) {
    if (!endpoint) {
      throw new BadRequestException("endpoint is required");
    }
    if (!this.webPushService) {
      return { success: true };
    }
    const profileId = req.trainee?.id || req.user?.userId;
    return this.webPushService.unsubscribe(profileId, endpoint);
  }
}
