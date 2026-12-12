// Module: Storage Service
// Purpose: Environment-selected facade delegating file operations to LocalStorageProvider or S3StorageProvider
// Key Features: Transparent local/S3 switching, pre-signed S3 downloads, path containment safety, health probes

import { Injectable, Optional } from "@nestjs/common";
import { LocalStorageProvider } from "./local-storage.provider";
import { S3StorageConfig, S3StorageProvider } from "./s3-storage.provider";
import {
  PresignedUrlOptions,
  StorageDriver,
  StorageHealthResult,
  StorageProvider,
  StoredObjectResult,
  normalizeStorageKey,
} from "./storage.types";

export interface StorageServiceOptions {
  driver?: StorageDriver;
  localBaseDir?: string;
  s3Config?: S3StorageConfig;
  provider?: StorageProvider;
}

@Injectable()
export class StorageService {
  private readonly provider: StorageProvider;

  constructor(@Optional() options?: StorageServiceOptions) {
    if (options?.provider) {
      this.provider = options.provider;
      return;
    }

    const driver = (
      options?.driver || (process.env.STORAGE_DRIVER === "s3" ? "s3" : "local")
    ).toLowerCase() as StorageDriver;

    if (driver === "s3") {
      const endpoint = process.env.S3_ENDPOINT || undefined;
      const cfg: S3StorageConfig = options?.s3Config || {
        bucket: process.env.S3_BUCKET || "assunnah-uploads",
        region: process.env.S3_REGION || "us-east-1",
        endpoint,
        publicEndpoint: process.env.S3_PUBLIC_ENDPOINT || endpoint,
        accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
        forcePathStyle:
          process.env.S3_FORCE_PATH_STYLE === "true" ||
          (process.env.S3_FORCE_PATH_STYLE !== "false" && Boolean(endpoint)),
      };
      this.provider = new S3StorageProvider(cfg);
    } else {
      this.provider = new LocalStorageProvider(options?.localBaseDir);
    }
  }

  getDriver(): StorageDriver {
    return this.provider.driver;
  }

  isS3Active(): boolean {
    return this.provider.driver === "s3";
  }

  getLocalBaseDir(): string | null {
    return this.provider instanceof LocalStorageProvider
      ? this.provider.getBaseDir()
      : null;
  }

  resolveLocalFilePath(fileUrlOrKey: string): string | null {
    if (!(this.provider instanceof LocalStorageProvider)) {
      return null;
    }
    return this.provider.resolveSafePath(fileUrlOrKey);
  }

  normalizeKey(fileUrlOrKey: string): string {
    return normalizeStorageKey(fileUrlOrKey);
  }

  putObject(
    key: string,
    body: Buffer,
    contentType: string,
    metadata?: Record<string, string>,
  ): Promise<StoredObjectResult> {
    return this.provider.putObject(key, body, contentType, metadata);
  }

  getObject(key: string): Promise<Buffer> {
    return this.provider.getObject(key);
  }

  getObjectStream(key: string): Promise<NodeJS.ReadableStream> {
    return this.provider.getObjectStream(key);
  }

  exists(key: string): Promise<boolean> {
    return this.provider.exists(key);
  }

  deleteObject(key: string): Promise<void> {
    return this.provider.deleteObject(key);
  }

  listKeys(prefix?: string): Promise<string[]> {
    return this.provider.listKeys(prefix);
  }

  getPresignedDownloadUrl(
    key: string,
    options?: PresignedUrlOptions,
  ): Promise<string | null> {
    return this.provider.getPresignedDownloadUrl(key, options);
  }

  healthCheck(): Promise<StorageHealthResult> {
    return this.provider.healthCheck();
  }
}
