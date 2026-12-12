// Module: Trainee Module
// Purpose: Feature module encapsulating trainee portal identity, sessions, and device guards
// Key Features: DeviceSessionService, TraineeAuthGuard, dedicated trainee API routing

import { Module } from "@nestjs/common";
import { TraineeController } from "./trainee.controller";
import { TraineeService } from "./trainee.service";
import { PrismaModule } from "../prisma/prisma.module";
import { OtpModule } from "../otp/otp.module";
import { ProfileModule } from "../profile/profile.module";
import { AuditModule } from "../audit/audit.module";
import { ResourceModule } from "../resource/resource.module";
import { DeviceSessionModule } from "./device-session.module";
import { TraineeOnboardingModule } from "./trainee-onboarding.module";
import { NotificationModule } from "../notification/notification.module";

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    DeviceSessionModule,
    OtpModule,
    ProfileModule,
    ResourceModule,
    TraineeOnboardingModule,
    NotificationModule,
  ],
  controllers: [TraineeController],
  providers: [TraineeService],
  exports: [DeviceSessionModule, TraineeOnboardingModule, TraineeService],
})
export class TraineeModule {}
