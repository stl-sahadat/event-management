import { Module } from "@nestjs/common";
import { CheckInService } from "./check-in.service";
import { CheckInController } from "./check-in.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { SyncService } from "./sync.service";

import { CertificateModule } from "../certificate/certificate.module";
import { TraineeOnboardingModule } from "../trainee/trainee-onboarding.module";

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    CertificateModule,
    TraineeOnboardingModule,
  ],
  controllers: [CheckInController],
  providers: [CheckInService, SyncService],
  exports: [CheckInService],
})
export class CheckInModule {}
