-- Migration: Hash OTP codes and Device Session tokens
-- Target: OTP, DeviceSession
-- Reversible: Yes (see rollback.sql)
-- Data impact: Invalidates 1 OTP row and 192 DeviceSession rows (plaintext cannot be backfilled securely)

-- Invalidate legacy plaintext records
DELETE FROM "OTP";
DELETE FROM "DeviceSession";

-- Alter OTP table: drop plaintext code, add HMAC-SHA256 codeHash
ALTER TABLE "OTP" DROP COLUMN IF EXISTS "code";
ALTER TABLE "OTP" ADD COLUMN IF NOT EXISTS "codeHash" TEXT NOT NULL;

-- Alter DeviceSession table: drop plaintext token, add SHA-256 tokenHash with unique index
ALTER TABLE "DeviceSession" DROP COLUMN IF EXISTS "token";
ALTER TABLE "DeviceSession" ADD COLUMN IF NOT EXISTS "tokenHash" TEXT NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "DeviceSession_tokenHash_key" ON "DeviceSession"("tokenHash");
