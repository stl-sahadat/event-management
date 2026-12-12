import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { EventsModule } from "../events/events.module";
import { FormsModule } from "../forms/forms.module";
import { NoticeModule } from "../notice/notice.module";
import { AuditModule } from "../audit/audit.module";
import { OtpModule } from "../otp/otp.module";
import { ScreeningModule } from "../screening/screening.module";
import { NotificationModule } from "../notification/notification.module";
import { AutomationModule } from "../automation/automation.module";
import { HtmlSanitizerService } from "../common/html-sanitizer.service";
import { CaptchaService } from "../common/captcha/captcha.service";
import {
  AdminCircularController,
  CircularController,
} from "./circular.controller";
import { CircularService } from "./circular.service";
import { CircularFeatureGuard } from "./circular-feature.guard";

@Module({
  imports: [
    PrismaModule,
    EventsModule,
    FormsModule,
    NoticeModule,
    AuditModule,
    OtpModule,
    ScreeningModule,
    NotificationModule,
    AutomationModule,
  ],
  controllers: [CircularController, AdminCircularController],
  providers: [
    CircularService,
    CircularFeatureGuard,
    HtmlSanitizerService,
    CaptchaService,
  ],
  exports: [CircularService, CircularFeatureGuard],
})
export class CircularModule {}
