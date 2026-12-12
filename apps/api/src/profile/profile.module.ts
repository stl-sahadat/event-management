// Module: Profile Module
// Purpose: Feature module for profile registry, admin operations, and identity workflows
// Key Features: Integration with OtpModule and AuditModule, exportable ProfileService

import { Module } from "@nestjs/common";
import { ProfileController } from "./profile.controller";
import { ProfileService } from "./profile.service";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { OtpModule } from "../otp/otp.module";

@Module({
  imports: [PrismaModule, AuditModule, OtpModule],
  controllers: [ProfileController],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
