// Module: Invisible CAPTCHA Service
// Purpose: Support Cloudflare Turnstile / hCaptcha verification
// Key Features: Gated by ENABLE_CAPTCHA flag, safe bypass in development and tests, resilient remote verification

import { Injectable, Logger, BadRequestException } from '@nestjs/common';

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  async validateToken(token?: string, remoteIp?: string): Promise<boolean> {
    const isCaptchaEnabled = process.env.ENABLE_CAPTCHA === 'true';
    if (!isCaptchaEnabled) {
      return true; // Safely bypass when disabled/unset
    }

    const secretKey = process.env.CAPTCHA_SECRET_KEY;
    if (!secretKey) {
      this.logger.error('ENABLE_CAPTCHA is true but CAPTCHA_SECRET_KEY is not configured');
      throw new BadRequestException('সার্ভারে ক্যাপচা কনফিগারেশনে ত্রুটি রয়েছে (CAPTCHA secret key missing)');
    }

    if (!token || typeof token !== 'string' || token.trim().length === 0) {
      throw new BadRequestException('ক্যাপচা যাচাইকরণ আবশ্যক (CAPTCHA token missing)');
    }

    try {
      const verifyUrl =
        process.env.CAPTCHA_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

      const formData = new URLSearchParams();
      formData.append('secret', secretKey);
      formData.append('response', token);
      if (remoteIp) {
        formData.append('remoteip', remoteIp);
      }

      const response = await fetch(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      });

      const result = (await response.json()) as any;
      if (!result || !result.success) {
        this.logger.warn(`CAPTCHA verification rejected: ${JSON.stringify(result)}`);
        throw new BadRequestException('ক্যাপচা যাচাইকরণ ব্যর্থ হয়েছে (CAPTCHA verification failed)');
      }

      return true;
    } catch (err: any) {
      if (err instanceof BadRequestException) {
        throw err;
      }
      this.logger.error(`Error verifying CAPTCHA token: ${err?.message}`);
      throw new BadRequestException('ক্যাপচা যাচাইকরণ ব্যর্থ হয়েছে (CAPTCHA verification failed)');
    }
  }
}
