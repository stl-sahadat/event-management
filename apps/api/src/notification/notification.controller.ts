// Module: Notification Controller
// Purpose: Administrative notification endpoints, campaign cost estimation, SMS balance,
//          and verified delivery-report webhook callbacks from SMS gateways.
// Key Features: Admin role protection on dispatch/cost endpoints, shared-secret DLR webhook verification.

import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Headers,
  UseGuards,
  UnauthorizedException,
} from "@nestjs/common";
import {
  NotificationService,
  EstimateCampaignDto,
  DeliveryReportPayload,
} from "./notification.service";
import { NotificationChannel } from "@as-sunnah/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("notification")
@Roles("admin")
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Post("test")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async sendTest(
    @Body()
    body: {
      to: string;
      channel: NotificationChannel;
      templateId: string;
    },
  ) {
    return this.notificationService.send(
      { to: body.to, templateId: body.templateId, variables: { name: "Test" } },
      { channel: body.channel },
    );
  }

  @Post("estimate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async estimateCampaign(@Body() body: EstimateCampaignDto) {
    return this.notificationService.estimateCampaignCost(body);
  }

  @Get("balance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async getBalance() {
    return this.notificationService.getSmsBalance();
  }

  @Post("sms/bulk")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin")
  async sendBulk(@Body() body: { recipients: string[]; text: string }) {
    return this.notificationService.sendSmsBulk(body.recipients, body.text);
  }

  @Post("campaign/enqueue-bulk")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async enqueueBulkCampaign(
    @Body()
    body: {
      items: Array<{
        to: string;
        content: string;
        channel?: NotificationChannel;
      }>;
      batchSize?: number;
    },
  ) {
    return this.notificationService.enqueueBulkCampaign(
      body.items || [],
      body.batchSize || 1000,
    );
  }

  /**
   * Delivery report webhook callback endpoint from SSL Wireless.
   * Authenticated via shared secret rather than admin JWT so external telco gateway can push status updates.
   */
  async handleDeliveryReport(
    body: DeliveryReportPayload[],
    querySecret?: string,
    queryToken?: string,
    headerSecret?: string,
    sslSecret?: string,
    authHeader?: string,
  ): Promise<{
    count: number;
    results: Array<{
      success: boolean;
      message: string;
      status: string;
      logId?: string;
    }>;
  }>;
  async handleDeliveryReport(
    body: DeliveryReportPayload,
    querySecret?: string,
    queryToken?: string,
    headerSecret?: string,
    sslSecret?: string,
    authHeader?: string,
  ): Promise<{
    success: boolean;
    message: string;
    status: string;
    logId?: string;
  }>;
  @Post(["sms/delivery-report", "sms/callback"])
  @Roles("public")
  async handleDeliveryReport(
    @Body() body: DeliveryReportPayload | DeliveryReportPayload[],
    @Query("secret") querySecret?: string,
    @Query("token") queryToken?: string,
    @Headers("x-callback-secret") headerSecret?: string,
    @Headers("x-ssl-secret") sslSecret?: string,
    @Headers("authorization") authHeader?: string,
  ): Promise<any> {
    let incomingSecret =
      headerSecret ||
      sslSecret ||
      querySecret ||
      queryToken ||
      (body as any)?.secret ||
      (body as any)?.token;

    if (!incomingSecret && authHeader && authHeader.startsWith("Bearer ")) {
      incomingSecret = authHeader.substring(7).trim();
    }

    if (!incomingSecret) {
      throw new UnauthorizedException("Callback shared secret required");
    }

    return this.notificationService.handleDeliveryReport(body, incomingSecret);
  }
}
