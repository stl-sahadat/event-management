// Module: Magic Link Module
// Purpose: Feature module encapsulating Smart Magic Links generation, tracking, and consumption
// Key Features: Integration with Prisma, DeviceSessionService, and OtpService, public routing

import { Module } from "@nestjs/common";
import { MagicLinkService } from "./magic-link.service";
import { MagicLinkController } from "./magic-link.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { OtpModule } from "../otp/otp.module";

@Module({
  imports: [PrismaModule, DeviceSessionModule, OtpModule],
  controllers: [MagicLinkController],
  providers: [MagicLinkService],
  exports: [MagicLinkService],
})
export class MagicLinkModule {}
