// Module: Trainee Onboarding Module
// Purpose: Isolates post-completion onboarding orchestration (Certificate + MagicLink + Notification) from TraineeModule portal routes

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { CertificateModule } from "../certificate/certificate.module";
import { MagicLinkModule } from "../magic-link/magic-link.module";
import { NotificationModule } from "../notification/notification.module";
import { TraineeOnboardingService } from "./trainee-onboarding.service";

@Module({
  imports: [
    PrismaModule,
    CertificateModule,
    MagicLinkModule,
    NotificationModule,
  ],
  providers: [TraineeOnboardingService],
  exports: [TraineeOnboardingService],
})
export class TraineeOnboardingModule {}
