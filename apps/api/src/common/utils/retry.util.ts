import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Logger } from "@nestjs/common";

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  logger?: Logger;
  context?: string;
}

/**
 * Retries transient async failures with linear backoff and logs an `ALERT:` before rethrowing.
 */
export async function retryAsync<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 25;
  let lastError: unknown;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await operation();
    } catch (err: unknown) {
      lastError = err;
      if (attempt < retries && baseDelayMs > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, attempt * baseDelayMs),
        );
      }
    }
  }

  const msg =
    lastError instanceof Error ? lastError.message : String(lastError);
  if (options.logger) {
    options.logger.error(
      `ALERT: ${options.context || "Operation"} failed after ${retries} attempts: ${msg}`,
    );
  }
  throw lastError instanceof Error ? lastError : new Error(msg);
}

const SENSITIVE_KEY_RE =
  /^(code|otp|rawOtp|debugCode|token|tokenHash|sessionToken|magicToken|password|totpSecret)$/i;

export function maskMobileNumber(value: string): string {
  const trimmed = value.trim();
  if (/^\+8801\d{9}$/.test(trimmed)) {
    return `${trimmed.slice(0, 5)}*****${trimmed.slice(-3)}`;
  }
  if (/^01\d{9}$/.test(trimmed)) {
    return `${trimmed.slice(0, 3)}*****${trimmed.slice(-3)}`;
  }
  if (trimmed.length >= 6) {
    return `${trimmed.slice(0, 3)}*****${trimmed.slice(-2)}`;
  }
  return "***";
}

export function sanitizeFallbackPayload(value: unknown, key?: string): unknown {
  if (key && SENSITIVE_KEY_RE.test(key)) {
    return "[REDACTED]";
  }
  if (typeof value === "string") {
    if (key && /mobile|phone/i.test(key)) {
      return maskMobileNumber(value);
    }
    if (/^\+?8801\d{9}$/.test(value) || /^01\d{9}$/.test(value)) {
      return maskMobileNumber(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeFallbackPayload(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        continue;
      }
      out[k] = sanitizeFallbackPayload(v, k);
    }
    return out;
  }
  return value;
}

export function resolveLogFallbackDir(): string {
  const configured = process.env.LOG_FALLBACK_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "LOG_FALLBACK_DIR must be explicitly configured in production",
    );
  }
  return path.join(os.tmpdir(), "assunnah-event-logs");
}

/**
 * Appends a structured JSONL durable fallback entry under LOG_FALLBACK_DIR
 * (defaulting to os.tmpdir()/assunnah-event-logs outside production),
 * with mode 0600, size-based rotation, mobile masking, and secret stripping.
 */
export function appendDurableFallbackLog(
  fileName: string,
  payload: Record<string, unknown>,
  logger?: Logger,
): void {
  try {
    const dir = resolveLogFallbackDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const filePath = path.join(dir, fileName);
    const maxBytes =
      Number(process.env.LOG_FALLBACK_MAX_BYTES) || 5 * 1024 * 1024;
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.size >= maxBytes) {
        const rotatedPath = `${filePath}.${Date.now()}.1`;
        fs.renameSync(filePath, rotatedPath);
      }
    }
    const safePayload = sanitizeFallbackPayload(payload) as Record<
      string,
      unknown
    >;
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      ...safePayload,
    });
    fs.appendFileSync(filePath, `${line}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    fs.chmodSync(filePath, 0o600);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (logger) {
      logger.error(
        `CRITICAL: Failed writing durable fallback ${fileName}: ${msg}`,
      );
    }
    throw err;
  }
}

/**
 * Logs an audit action via AuditService if available (with its 3x retry, JSONL spool,
 * and fail-closed exception) or retries direct `prisma.auditLog.create` with ALERT logging.
 */
export async function logAuditOrRetry(options: {
  auditService?: {
    logAction: (id: string, action: string, details?: any) => Promise<any>;
  };
  prisma: any;
  adminId: string;
  action: string;
  details: Record<string, unknown>;
  logger: Logger;
  context: string;
}): Promise<void> {
  const { auditService, prisma, adminId, action, details, logger, context } =
    options;
  if (auditService) {
    await auditService.logAction(adminId, action, details);
    return;
  }
  await retryAsync(
    () =>
      prisma.auditLog.create({
        data: {
          adminId,
          action,
          details,
        },
      }),
    { retries: 3, logger, context },
  );
}
