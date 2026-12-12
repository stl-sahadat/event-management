// Module: Invisible CAPTCHA Guard
// Purpose: Route guard extracting and validating CAPTCHA tokens
// Key Features: Support Turnstile and hCaptcha payloads, dev bypass

import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { CaptchaService } from './captcha.service';

@Injectable()
export class CaptchaGuard implements CanActivate {
  constructor(private readonly captchaService: CaptchaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const token =
      req.body?.captchaToken ||
      req.body?.['cf-turnstile-response'] ||
      req.body?.['h-captcha-response'] ||
      req.headers?.['x-captcha-token'];

    const rawIp = req.ip || req.headers?.['x-forwarded-for'] || req.connection?.remoteAddress || '127.0.0.1';
    const remoteIp = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : '127.0.0.1';

    return this.captchaService.validateToken(token, remoteIp);
  }
}
