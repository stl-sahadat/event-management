// Module: Device Session Module
// Purpose: Leaf module providing DeviceSessionService and TraineeAuthGuard without pulling in TraineeModule's higher-level dependencies
// Key Features: Acyclic session verification and cookie/bearer guard for OTP, MagicLink, Certificate, Resource, and Trainee modules

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { DeviceSessionService } from "./device-session.service";
import { TraineeAuthGuard } from "./trainee-auth.guard";

@Module({
  imports: [PrismaModule],
  providers: [DeviceSessionService, TraineeAuthGuard],
  exports: [DeviceSessionService, TraineeAuthGuard],
})
export class DeviceSessionModule {}
