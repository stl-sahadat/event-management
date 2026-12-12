-- Rollback Migration: Hash OTP codes and Device Session tokens
-- Target: OTP, DeviceSession

DROP INDEX IF EXISTS "DeviceSession_tokenHash_key";
ALTER TABLE "DeviceSession" DROP COLUMN IF EXISTS "tokenHash";
ALTER TABLE "DeviceSession" ADD COLUMN IF NOT EXISTS "token" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "DeviceSession_token_key" ON "DeviceSession"("token");

ALTER TABLE "OTP" DROP COLUMN IF EXISTS "codeHash";
ALTER TABLE "OTP" ADD COLUMN IF NOT EXISTS "code" TEXT;
