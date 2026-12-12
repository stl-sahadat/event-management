// Module: OTP Module
// Purpose: Feature module for OTP dispatch, verification, throttling, and Magic Links
// Key Features: Integration with DeviceSessionService and Prisma, exportable OtpService

import { Module, forwardRef } from "@nestjs/common";
import { OtpService } from "./otp.service";
import { OtpController } from "./otp.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { NotificationModule } from "../notification/notification.module";

@Module({
  imports: [
    PrismaModule,
    DeviceSessionModule,
    forwardRef(() => NotificationModule),
  ],
  controllers: [OtpController],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
