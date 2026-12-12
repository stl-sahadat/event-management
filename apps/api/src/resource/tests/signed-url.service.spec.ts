// Module: Signed URL Service Unit Tests
// Purpose: Test cryptographic signature generation, expiry enforcement, and tampering protection
// Key Features: HMAC-SHA256 validation, timing-safe equality tests, expiry checks, action scoping

import { describe, it, expect, beforeEach } from 'vitest';
import { SignedUrlService } from '../signed-url.service';
import { ForbiddenException } from '@nestjs/common';

describe('SignedUrlService', () => {
  let service: SignedUrlService;

  beforeEach(() => {
    service = new SignedUrlService();
  });

  it('should generate a valid signed expiring URL with expected query parameters', () => {
    const resourceId = 'res-101';
    const profileId = 'prof-202';
    const result = service.generateSignedUrl({
      resourceId,
      profileId,
      action: 'view',
      expiresInSeconds: 3600,
      baseUrl: 'https://foundation.example.org',
    });

    expect(result.signedUrl).toContain('https://foundation.example.org/api/resources/res-101/access');
    expect(result.signedUrl).toContain(`profileId=${profileId}`);
    expect(result.signedUrl).toContain(`action=view`);
    expect(result.signedUrl).toContain(`sig=${result.sig}`);
    expect(result.expires).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it('should verify a valid unexpired signed URL successfully', () => {
    const resourceId = 'res-101';
    const profileId = 'prof-202';
    const expires = Math.floor(Date.now() / 1000) + 1800;
    const sig = service.generateSignature(resourceId, profileId, expires, 'download');

    const verification = service.verifySignature({
      resourceId,
      profileId,
      expires,
      action: 'download',
      sig,
    });

    expect(verification.valid).toBe(true);
    expect(verification.error).toBeUndefined();
  });

  it('should reject an expired signed URL', () => {
    const resourceId = 'res-101';
    const profileId = 'prof-202';
    // Expired 10 seconds ago
    const expires = Math.floor(Date.now() / 1000) - 10;
    const sig = service.generateSignature(resourceId, profileId, expires, 'view');

    const verification = service.verifySignature({
      resourceId,
      profileId,
      expires,
      action: 'view',
      sig,
    });

    expect(verification.valid).toBe(false);
    expect(verification.error).toContain('expired');
  });

  it('should reject a tampered signature string', () => {
    const resourceId = 'res-101';
    const profileId = 'prof-202';
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const sig = service.generateSignature(resourceId, profileId, expires, 'view');

    // Tamper with last 2 chars
    const tamperedSig = sig.substring(0, sig.length - 2) + (sig.endsWith('00') ? '11' : '00');

    const verification = service.verifySignature({
      resourceId,
      profileId,
      expires,
      action: 'view',
      sig: tamperedSig,
    });

    expect(verification.valid).toBe(false);
    expect(verification.error).toContain('Invalid signature');
  });

  it('should reject when profileId is swapped (tampered token context)', () => {
    const resourceId = 'res-101';
    const legitimateProfileId = 'prof-legit';
    const attackerProfileId = 'prof-attacker';
    const expires = Math.floor(Date.now() / 1000) + 3600;

    const sig = service.generateSignature(resourceId, legitimateProfileId, expires, 'view');

    const verification = service.verifySignature({
      resourceId,
      profileId: attackerProfileId,
      expires,
      action: 'view',
      sig,
    });

    expect(verification.valid).toBe(false);
  });

  it('should reject when action is altered from view to download', () => {
    const resourceId = 'res-101';
    const profileId = 'prof-202';
    const expires = Math.floor(Date.now() / 1000) + 3600;

    const sig = service.generateSignature(resourceId, profileId, expires, 'view');

    const verification = service.verifySignature({
      resourceId,
      profileId,
      expires,
      action: 'download',
      sig,
    });

    expect(verification.valid).toBe(false);
  });

  it('assertValidSignature throws ForbiddenException on invalid token', () => {
    expect(() => {
      service.assertValidSignature({
        resourceId: 'res-1',
        profileId: 'prof-1',
        expires: 1000,
        action: 'view',
        sig: 'bad-sig',
      });
    }).toThrow(ForbiddenException);
  });
});
