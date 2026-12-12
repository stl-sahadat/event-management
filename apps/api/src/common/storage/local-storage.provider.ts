// Module: Local Filesystem Storage Provider
// Purpose: Stores and serves uploaded objects from a local directory or mounted volume with strict path containment

import * as fs from "fs";
import * as path from "path";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  PresignedUrlOptions,
  StorageHealthResult,
  StorageProvider,
  StoredObjectResult,
  normalizeStorageKey,
} from "./storage.types";

export class LocalStorageProvider implements StorageProvider {
  readonly driver = "local" as const;
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(
      baseDir || process.env.STORAGE_DIR || path.join(process.cwd(), "uploads"),
    );
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  resolveSafePath(key: string): string {
    const cleanKey = normalizeStorageKey(key);
    const resolved = path.resolve(this.baseDir, cleanKey);
    if (
      resolved !== this.baseDir &&
      !resolved.startsWith(this.baseDir + path.sep)
    ) {
      throw new ForbiddenException("Access denied: path outside storage root");
    }
    return resolved;
  }

  async putObject(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredObjectResult> {
    const cleanKey = normalizeStorageKey(key);
    const destPath = this.resolveSafePath(cleanKey);
    const dir = path.dirname(destPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    await fs.promises.writeFile(destPath, body);
    return {
      key: cleanKey,
      driver: "local",
      size: body.length,
      contentType,
    };
  }

  async getObject(key: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(key);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException(`Object not found in storage: ${key}`);
    }
    return fs.promises.readFile(filePath);
  }

  async getObjectStream(key: string): Promise<NodeJS.ReadableStream> {
    const filePath = this.resolveSafePath(key);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException(`Object not found in storage: ${key}`);
    }
    return fs.createReadStream(filePath);
  }

  async exists(key: string): Promise<boolean> {
    try {
      const filePath = this.resolveSafePath(key);
      return fs.existsSync(filePath);
    } catch {
      return false;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }

  async listKeys(prefix = ""): Promise<string[]> {
    const cleanPrefix = prefix ? normalizeStorageKey(prefix) : "";
    const startDir = cleanPrefix
      ? this.resolveSafePath(cleanPrefix)
      : this.baseDir;
    if (!fs.existsSync(startDir)) return [];

    const results: string[] = [];
    const walk = async (dir: string) => {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(this.baseDir, full).replace(/\\/g, "/");
          results.push(rel);
        }
      }
    };
    await walk(startDir);
    return results.sort();
  }

  async getPresignedDownloadUrl(
    _key: string,
    _options?: PresignedUrlOptions,
  ): Promise<string | null> {
    return null;
  }

  async healthCheck(): Promise<StorageHealthResult> {
    try {
      if (!fs.existsSync(this.baseDir)) {
        fs.mkdirSync(this.baseDir, { recursive: true });
      }
      await fs.promises.access(
        this.baseDir,
        fs.constants.R_OK | fs.constants.W_OK,
      );
      return {
        healthy: true,
        driver: "local",
        detail: `Local storage writable at ${this.baseDir}`,
      };
    } catch (err: any) {
      return {
        healthy: false,
        driver: "local",
        detail: err?.message || "Local storage directory is not writable",
      };
    }
  }
}
