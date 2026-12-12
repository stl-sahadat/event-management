// Module: Signed URL Service
// Purpose: Cryptographically generates and validates HMAC-SHA256 signed expiring URLs for resource access
// Key Features: Timing-safe signature verification, expiration enforcement, action scoping (view vs download)

import { Injectable, ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';
import { ISignedUrlParams } from '../../../../packages/shared/src';

export interface GenerateSignedUrlOptions {
  resourceId: string;
  profileId: string;
  action: 'view' | 'download';
  expiresInSeconds?: number;
  baseUrl?: string;
}

export interface VerifySignedUrlResult {
  valid: boolean;
  error?: string;
}

@Injectable()
export class SignedUrlService {
  private readonly secret: string;

  constructor() {
    const secret = process.env.RESOURCE_SIGNING_SECRET || process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('RESOURCE_SIGNING_SECRET or JWT_SECRET environment variable is required');
    }
    this.secret = secret;
  }

  /**
   * Generates a raw HMAC-SHA256 signature for resource parameters
   */
  generateSignature(
    resourceId: string,
    profileId: string,
    expires: number,
    action: 'view' | 'download',
  ): string {
    const payload = `${resourceId}:${profileId}:${expires}:${action}`;
    return crypto.createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  /**
   * Generates a complete signed expiring URL
   */
  generateSignedUrl(options: GenerateSignedUrlOptions): {
    signedUrl: string;
    expires: number;
    sig: string;
  } {
    const expiresInSeconds = options.expiresInSeconds ?? 300; // 5 minutes default
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = this.generateSignature(
      options.resourceId,
      options.profileId,
      expires,
      options.action,
    );

    const basePath = `/api/resources/${options.resourceId}/access`;
    const query = new URLSearchParams({
      profileId: options.profileId,
      expires: expires.toString(),
      action: options.action,
      sig,
    }).toString();

    const baseUrl = options.baseUrl ? options.baseUrl.replace(/\/$/, '') : '';
    const signedUrl = `${baseUrl}${basePath}?${query}`;

    return {
      signedUrl,
      expires,
      sig,
    };
  }

  /**
   * Verifies the cryptographic validity and expiration of a signed URL
   */
  verifySignature(params: ISignedUrlParams): VerifySignedUrlResult {
    if (!params.resourceId || !params.profileId || !params.expires || !params.sig) {
      return { valid: false, error: 'Missing required signed URL parameters' };
    }

    if (!Number.isInteger(params.expires) || params.expires <= 0) {
      return { valid: false, error: 'Invalid expires timestamp parameter' };
    }

    if (params.action !== 'view' && params.action !== 'download') {
      return { valid: false, error: 'Invalid access action parameter' };
    }

    const now = Math.floor(Date.now() / 1000);
    if (now >= params.expires) {
      return { valid: false, error: 'Signed URL has expired' };
    }

    const expectedSig = this.generateSignature(
      params.resourceId,
      params.profileId,
      params.expires,
      params.action,
    );

    try {
      const sigBuffer = Buffer.from(params.sig, 'hex');
      const expectedBuffer = Buffer.from(expectedSig, 'hex');

      if (sigBuffer.length !== expectedBuffer.length) {
        return { valid: false, error: 'Invalid signature length or format' };
      }

      const match = crypto.timingSafeEqual(sigBuffer, expectedBuffer);
      if (!match) {
        return { valid: false, error: 'Invalid signature: URL has been tampered with' };
      }

      return { valid: true };
    } catch {
      return { valid: false, error: 'Signature verification failure' };
    }
  }

  /**
   * Enforces validity, throwing ForbiddenException on any failure
   */
  assertValidSignature(params: ISignedUrlParams): void {
    const result = this.verifySignature(params);
    if (!result.valid) {
      throw new ForbiddenException(result.error || 'Access denied');
    }
  }
}
