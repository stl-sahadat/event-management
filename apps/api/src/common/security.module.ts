// Module: Common Security Module
// Purpose: Centralized security module providing Redis throttler and invisible CAPTCHA services
// Key Features: Distributed rate limiting with @nestjs/throttler, Redis storage, Cloudflare Turnstile / hCaptcha hook

import { Global, Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { ThrottlerStorageRedisService } from "./throttler/throttler-storage-redis.service";
import { RateLimitGuard } from "./throttler/rate-limit.guard";
import { CaptchaService } from "./captcha/captcha.service";
import { CaptchaGuard } from "./captcha/captcha.guard";
import { HtmlSanitizerService } from "./html-sanitizer.service";

@Global()
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: () => ({
        throttlers: [
          {
            name: "ip",
            ttl: 60000,
            limit: 50,
          },
          {
            name: "mobile",
            ttl: 60000,
            limit: 10,
          },
        ],
        storage: new ThrottlerStorageRedisService(),
        errorMessage: "অনুরোধের সীমা অতিক্রম করেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
      }),
    }),
  ],
  providers: [
    ThrottlerStorageRedisService,
    RateLimitGuard,
    CaptchaService,
    CaptchaGuard,
    HtmlSanitizerService,
  ],
  exports: [
    ThrottlerModule,
    ThrottlerStorageRedisService,
    RateLimitGuard,
    CaptchaService,
    CaptchaGuard,
    HtmlSanitizerService,
  ],
})
export class SecurityModule {}
