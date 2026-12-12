// Script: Migrate Local Storage Files to S3-Compatible Object Storage
// Purpose: Idempotently migrates existing files from local STORAGE_DIR to configured S3/MinIO/R2 bucket.
// Usage:
//   npx ts-node scripts/migrate-local-to-s3.ts [--dry-run] [--overwrite] [--dir=./uploads] [--prefix=]

import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { StorageService } from "../apps/api/src/common/storage/storage.service";
import { StorageProvider } from "../apps/api/src/common/storage/storage.types";

export interface MigrationOptions {
  localDir: string;
  dryRun?: boolean;
  overwrite?: boolean;
  prefix?: string;
  targetProvider?: StorageProvider | StorageService;
  logger?: (msg: string) => void;
}

export interface MigrationSummary {
  scanned: number;
  uploaded: number;
  skipped: number;
  failed: number;
  keys: string[];
  errors: Array<{ key: string; error: string }>;
}

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json",
};

export function inferMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || "application/octet-stream";
}

function walkFiles(baseDir: string, currentDir = baseDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const rel = path.relative(baseDir, fullPath).replace(/\\/g, "/");

    // Skip transient upload scratch folders or dotfiles
    if (
      rel === "temp" ||
      rel.startsWith("temp/") ||
      entry.name.startsWith(".")
    ) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...walkFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Migrates all files from a local uploads folder to an S3-compatible provider.
 */
export async function migrateLocalToS3(
  options: MigrationOptions,
): Promise<MigrationSummary> {
  const log = options.logger ?? ((msg: string) => console.log(msg));
  const localDir = path.resolve(options.localDir);
  const dryRun = Boolean(options.dryRun);
  const overwrite = Boolean(options.overwrite);
  const prefix = (options.prefix || "").replace(/^\/+/, "").replace(/\/+$/, "");

  const summary: MigrationSummary = {
    scanned: 0,
    uploaded: 0,
    skipped: 0,
    failed: 0,
    keys: [],
    errors: [],
  };

  if (!fs.existsSync(localDir)) {
    log(`Local storage directory not found: ${localDir}`);
    return summary;
  }

  const provider =
    options.targetProvider ?? new StorageService({ driver: "s3" });
  const files = walkFiles(localDir);
  summary.scanned = files.length;

  for (const fullPath of files) {
    const relKey = path.relative(localDir, fullPath).replace(/\\/g, "/");
    const objectKey = prefix ? `${prefix}/${relKey}` : relKey;

    try {
      const alreadyExists = await provider.exists(objectKey);
      if (alreadyExists && !overwrite) {
        summary.skipped++;
        log(`[SKIP] ${objectKey} (already exists)`);
        continue;
      }

      if (dryRun) {
        summary.uploaded++;
        summary.keys.push(objectKey);
        log(`[DRY-RUN] Would upload ${relKey} -> ${objectKey}`);
        continue;
      }

      const body = fs.readFileSync(fullPath);
      const sha256 = crypto.createHash("sha256").update(body).digest("hex");
      const contentType = inferMimeType(fullPath);

      await provider.putObject(objectKey, body, contentType, {
        "migrated-from": "local-disk",
        sha256,
      });

      summary.uploaded++;
      summary.keys.push(objectKey);
      log(`[OK] ${objectKey} (${body.length} bytes, ${contentType})`);
    } catch (err: any) {
      summary.failed++;
      const message = err?.message || String(err);
      summary.errors.push({ key: objectKey, error: message });
      log(`[ERR] ${objectKey}: ${message}`);
    }
  }

  return summary;
}

function parseCliArgs(argv: string[]): {
  localDir: string;
  dryRun: boolean;
  overwrite: boolean;
  prefix: string;
} {
  let localDir = process.env.STORAGE_DIR || "uploads";
  let dryRun = false;
  let overwrite = false;
  let prefix = "";

  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--overwrite") overwrite = true;
    else if (arg.startsWith("--dir=")) localDir = arg.slice("--dir=".length);
    else if (arg.startsWith("--prefix="))
      prefix = arg.slice("--prefix=".length);
  }

  return { localDir, dryRun, overwrite, prefix };
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  migrateLocalToS3(args)
    .then((summary) => {
      console.log(
        `\nMigration summary: scanned=${summary.scanned}, uploaded=${summary.uploaded}, skipped=${summary.skipped}, failed=${summary.failed}`,
      );
      if (summary.failed > 0) {
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error("Fatal storage migration error:", err);
      process.exit(1);
    });
}
