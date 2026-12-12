// Module: Magic Link Shared Interface
// Purpose: Type definitions, enums, and request/response contracts for Smart Magic Links
// Key Features: Action/Session purposes, contextual scopes, inspection and consumption contracts

export type MagicLinkPurpose = 'ACTION' | 'SESSION';

export type MagicLinkScope =
  | 'REPORT_UPLOAD'
  | 'KHUTBA_CONFIRMATION'
  | 'CLASS_JOIN'
  | 'POLL_RESPONSE'
  | 'PORTAL_LOGIN';

export interface CreateMagicLinkDto {
  profileId?: string;
  mobile?: string;
  purpose: MagicLinkPurpose;
  scope: MagicLinkScope;
  expiresInDays?: number;
  expiresAt?: Date | string;
  isSingleUse?: boolean;
  channel?: 'SMS' | 'EMAIL' | 'WHATSAPP';
  campaign?: string;
  metadata?: Record<string, any>;
}

export interface MagicLinkInspectionResult {
  valid: boolean;
  status: 'valid' | 'expired' | 'used' | 'revoked' | 'not_found' | 'rate_limited';
  purpose?: MagicLinkPurpose;
  scope?: MagicLinkScope;
  profileId?: string;
  mobile?: string;
  expiresAt?: Date | string;
  isSingleUse?: boolean;
  clickCount?: number;
  campaign?: string;
  metadata?: Record<string, any>;
  errorMessage?: string;
}

export interface ConsumeMagicLinkDto {
  token: string;
  expectedScope?: MagicLinkScope;
  actionData?: Record<string, any>;
  deviceId?: string;
  deviceName?: string;
}

export interface ConsumeMagicLinkResult {
  success: boolean;
  purpose: MagicLinkPurpose;
  scope: MagicLinkScope;
  profileId?: string;
  sessionToken?: string;
  data?: Record<string, any>;
  message?: string;
}

export interface VerifyRecoveryOtpDto {
  mobile: string;
  code: string;
  purpose?: MagicLinkPurpose;
  scope?: MagicLinkScope;
}

export interface VerifyRecoveryOtpResult {
  success: boolean;
  message: string;
  freshLink?: string;
  rawToken?: string;
  scope?: MagicLinkScope;
  purpose?: MagicLinkPurpose;
  sessionToken?: string;
}

