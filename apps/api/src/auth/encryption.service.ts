// Module: Encryption Service
// Purpose: Symmetric AES-256-GCM encryption/decryption for sensitive credentials at rest (e.g. TOTP secrets)
// Key Features: Key derivation with SHA-256, randomized IV, authenticated tag validation

import { Injectable } from "@nestjs/common";
import * as crypto from "crypto";

@Injectable()
export class EncryptionService {
  private key: Buffer;

  constructor() {
    const secret =
      process.env.TOTP_ENCRYPTION_KEY ||
      process.env.ENCRYPTION_KEY ||
      process.env.JWT_SECRET;
    if (!secret) {
      throw new Error(
        "TOTP_ENCRYPTION_KEY, ENCRYPTION_KEY, or JWT_SECRET environment variable is required",
      );
    }
    this.key = crypto.createHash("sha256").update(secret).digest();
  }

  encrypt(plainText: string): string {
    if (!plainText) return "";
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plainText, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
  }

  decrypt(cipherText: string): string {
    if (!cipherText) return "";
    const parts = cipherText.split(":");
    if (parts.length !== 3) {
      // Legacy or unencrypted plain text fallback
      return cipherText;
    }
    const [ivHex, authTagHex, encryptedHex] = parts;
    try {
      const iv = Buffer.from(ivHex, "hex");
      const authTag = Buffer.from(authTagHex, "hex");
      const encrypted = Buffer.from(encryptedHex, "hex");
      const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]);
      return decrypted.toString("utf8");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Decryption failed cleanly (fail-closed): ${msg}`);
    }
  }
}
