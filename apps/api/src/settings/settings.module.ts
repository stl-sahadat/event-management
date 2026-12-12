import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { AutomationModule } from "../automation/automation.module";
import { PrayerTimesModule } from "../common/prayer-times/prayer-times.module";
import { AuthModule } from "../auth/auth.module";
import { SettingsController } from "./settings.controller";
import { SettingsService } from "./settings.service";

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    AutomationModule,
    PrayerTimesModule,
    AuthModule,
  ],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
