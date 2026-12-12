// Module: Root Application Module
// Purpose: Root module configuring all application features and global guards
// Key Features: Centralized dependency injection, Pino logging, RBAC authorization guard, TraineeModule

import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { BullModule } from "@nestjs/bullmq";
import { LoggerModule } from "nestjs-pino";
import { AuthModule } from "./auth/auth.module";
import { RolesGuard } from "./auth/roles.guard";
import { CsrfGuard } from "./auth/csrf.guard";
import { AuditModule } from "./audit/audit.module";
import { SettingsModule } from "./settings/settings.module";
import { NotificationModule } from "./notification/notification.module";
import { ProfileModule } from "./profile/profile.module";
import { TraineeModule } from "./trainee/trainee.module";
import { NewsletterModule } from "./newsletter/newsletter.module";
import { EventsModule } from "./events/events.module";
import { FormsModule } from "./forms/forms.module";
import { OtpModule } from "./otp/otp.module";
import { ScreeningModule } from "./screening/screening.module";
import { CheckInModule } from "./check-in/check-in.module";
import { PrismaModule } from "./prisma/prisma.module";
import { MagicLinkModule } from "./magic-link/magic-link.module";
import { ResourceModule } from "./resource/resource.module";
import { CertificateModule } from "./certificate/certificate.module";
import { NoticeModule } from "./notice/notice.module";
import { ArticleModule } from "./article/article.module";
import { TrainerModule } from "./trainer/trainer.module";
import { GalleryModule } from "./gallery/gallery.module";
import { ContactModule } from "./contact/contact.module";
import { TraineeSanitizerInterceptor } from "./common/interceptors/trainee-sanitizer.interceptor";
import { SecurityModule } from "./common/security.module";
import { DomainEventsModule } from "./common/events/domain-events.module";
import { StorageModule } from "./common/storage/storage.module";
import { RedisModule } from "./common/redis/redis.module";
import { VerifiedImamsModule } from "./admin/imams/verified-imams.module";
import { GeoModule } from "./geo/geo.module";
import { AutomationModule } from "./automation/automation.module";
import { PrayerTimesModule } from "./common/prayer-times/prayer-times.module";
import { PointsModule } from "./points/points.module";
import { ActivityModule } from "./activity/activity.module";
import { RatingsModule } from "./ratings/ratings.module";
import { RetentionModule } from "./retention/retention.module";
import { Layer3Module } from "./layer3/layer3.module";
import { ReportsModule } from "./reports/reports.module";
import { BroadcastModule } from "./broadcast/broadcast.module";
import { EmergencyModule } from "./emergency/emergency.module";
import { RecognitionModule } from "./recognition/recognition.module";
import { ProductionDataModule } from "./admin/production-data/production-data.module";
import { PaymentModule } from "./payment/payment.module";
import { HealthModule } from "./health/health.module";
import { CircularModule } from "./circular/circular.module";

import { stdSerializers } from "pino-http";

export function sanitizeUrl(url: any): string {
  if (typeof url !== "string") return url;
  return url
    .replace(/(\/l\/)[^/?#\s]+/g, "$1[REDACTED]")
    .replace(/(\/magic\/)[^/?#\s]+/g, "$1[REDACTED]")
    .replace(/(\/magic-link\/inspect\/)[^/?#\s]+/g, "$1[REDACTED]")
    .replace(
      /([?&](?:token|tokenHash|sessionToken|code|codeHash|otp|rawOtp|debugCode|stepUpToken)=)[^&#\s]+/gi,
      "$1[REDACTED]",
    );
}

export function isPaymentsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.ENABLE_PAYMENTS === "true";
}

export const CORE_APP_IMPORTS = [
  LoggerModule.forRoot({
    pinoHttp: {
      level: "info",
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        'req.headers["cookie"]',
        'req.headers["set-cookie"]',
        'req.headers["x-trainee-session-token"]',
        'req.headers["x-step-up-token"]',
        'res.headers["set-cookie"]',
        'res.headers["x-trainee-session-token"]',
        'res.headers["x-step-up-token"]',
        "res.headers.set-cookie",
        "res.headers.cookie",
        "req.body.token",
        "req.body.tokenHash",
        "req.body.sessionToken",
        "req.body.code",
        "req.body.codeHash",
        "req.body.otp",
        "req.body.rawOtp",
        "req.body.stepUpToken",
        "req.body.password",
        "req.query.token",
        "req.query.tokenHash",
        "req.query.sessionToken",
        "req.query.code",
        "req.query.codeHash",
        "req.query.otp",
        "req.query.rawOtp",
        "req.query.debugCode",
        "req.params.token",
        "req.params.code",
        "req.body.stars",
        "req.body.rating",
        "req.body.redFlag",
        "req.body.red_flag",
        "req.body.internalNotes",
        "req.body.callLog",
        "req.query.stars",
        "req.query.rating",
        "req.query.redFlag",
        "req.query.red_flag",
        "*.stars",
        "*.rating",
        "*.redFlag",
        "*.red_flag",
        "*.internalNotes",
        "*.callLog",
        "*.token",
        "*.tokenHash",
        "*.sessionToken",
        "*.code",
        "*.codeHash",
        "*.otp",
        "*.rawOtp",
        "*.stepUpToken",
        "*.debugCode",
      ],
      serializers: {
        req(req: any) {
          const serialized = stdSerializers.req(req);
          if (serialized && typeof serialized.url === "string") {
            serialized.url = sanitizeUrl(serialized.url);
          }
          return serialized;
        },
      },
    },
  }),
  BullModule.forRoot({
    connection: {
      host: process.env.REDIS_HOST || "127.0.0.1",
      port: Number(process.env.REDIS_PORT) || 6379,
      ...(process.env.REDIS_PASSWORD
        ? { password: process.env.REDIS_PASSWORD }
        : {}),
    },
  }),
  AuthModule,
  AuditModule,
  SettingsModule,
  NotificationModule,
  ProfileModule,
  TraineeModule,
  NewsletterModule,
  EventsModule,
  FormsModule,
  OtpModule,
  ScreeningModule,
  CheckInModule,
  PrismaModule,
  MagicLinkModule,
  ResourceModule,
  CertificateModule,
  NoticeModule,
  ArticleModule,
  TrainerModule,
  GalleryModule,
  ContactModule,
  SecurityModule,
  DomainEventsModule,
  StorageModule,
  RedisModule,
  GeoModule,
  AutomationModule,
  VerifiedImamsModule,
  PrayerTimesModule,
  PointsModule,
  ActivityModule,
  RatingsModule,
  RetentionModule,
  Layer3Module,
  ReportsModule,
  BroadcastModule,
  EmergencyModule,
  RecognitionModule,
  ProductionDataModule,
  HealthModule,
  CircularModule,
];

@Module({
  imports: [
    ...CORE_APP_IMPORTS,
    ...(isPaymentsEnabled() ? [PaymentModule] : []),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TraineeSanitizerInterceptor,
    },
  ],
})
export class AppModule {}
