// Module: Rate Limit Guard
// Purpose: Multi-dimensional rate limiting guard supporting IP and mobile number throttling backed by Redis
// Key Features: Automatic extraction of client IP and body mobile, distinct rate limit budgets, 429 response

import { Injectable, ExecutionContext, Inject } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerGuard,
  ThrottlerRequest,
  ThrottlerStorage,
  ThrottlerModuleOptions,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import { normalizeMobile } from '@as-sunnah/shared';

@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(getStorageToken()) storageService: ThrottlerStorage,
    reflector: Reflector,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const rawIp =
      req.headers?.['cf-connecting-ip'] ||
      req.headers?.['x-forwarded-for'] ||
      req.ip ||
      req.socket?.remoteAddress ||
      req.connection?.remoteAddress ||
      '127.0.0.1';
    const ip = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : '127.0.0.1';
    return ip;
  }

  protected async handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    const { context, throttler, limit, ttl, blockDuration } = requestProps;
    const { req, res } = this.getRequestResponse(context);

    // If throttler is for mobile number
    if (throttler.name === 'mobile') {
      const rawMobile = req.body?.mobile ?? req.query?.mobile;
      if (
        rawMobile === undefined ||
        rawMobile === null ||
        (typeof rawMobile !== 'string' && typeof rawMobile !== 'number')
      ) {
        // Skip mobile throttling if no valid mobile number in request
        return true;
      }

      const mobileStr = String(rawMobile).trim();
      if (mobileStr.length === 0) {
        return true;
      }

      let mobileTracker: string;
      try {
        mobileTracker = `mobile:${normalizeMobile(mobileStr)}`;
      } catch {
        mobileTracker = `mobile:${mobileStr}`;
      }

      const key = this.generateKey(context, mobileTracker, throttler.name);
      const { totalHits, timeToExpire, isBlocked, timeToBlockExpire } =
        await this.storageService.increment(key, ttl, limit, blockDuration, throttler.name);

      if (isBlocked) {
        this.setResponseHeader(res, 'Retry-After', timeToBlockExpire);
        this.setResponseHeader(res, 'Retry-After-Mobile', timeToBlockExpire);
        await this.throwThrottlingException(context, {
          limit,
          ttl,
          key,
          tracker: mobileTracker,
          totalHits,
          timeToExpire,
          isBlocked,
          timeToBlockExpire,
        });
      }

      this.setResponseHeader(res, `${this.headerPrefix}-Limit-Mobile`, limit);
      this.setResponseHeader(res, `${this.headerPrefix}-Remaining-Mobile`, Math.max(0, limit - totalHits));
      this.setResponseHeader(res, `${this.headerPrefix}-Reset-Mobile`, timeToExpire);

      return true;
    }

    // Default IP throttler handling
    return super.handleRequest(requestProps);
  }
}
