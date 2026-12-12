import { Module } from "@nestjs/common";
import { PrayerTimesService } from "./prayer-times.service";
import { PrayerTimesController } from "./prayer-times.controller";
import { PrismaModule } from "../../prisma/prisma.module";
import { AuditModule } from "../../audit/audit.module";

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [PrayerTimesController],
  providers: [PrayerTimesService],
  exports: [PrayerTimesService],
})
export class PrayerTimesModule {}
