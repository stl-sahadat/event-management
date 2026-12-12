// Module: Storage Types & Key Normalization
// Purpose: Shared storage abstraction types and path-traversal-safe key helpers for Local and S3-compatible providers

import { BadRequestException } from "@nestjs/common";

export type StorageDriver = "local" | "s3";

export interface StoredObjectResult {
  key: string;
  driver: StorageDriver;
  size: number;
  contentType: string;
  etag?: string;
}

export interface PresignedUrlOptions {
  expiresInSeconds?: number;
  filename?: string;
  disposition?: "inline" | "attachment";
  contentType?: string;
}

export interface StorageHealthResult {
  healthy: boolean;
  driver: StorageDriver;
  detail: string;
}

export interface StorageProvider {
  readonly driver: StorageDriver;
  putObject(
    key: string,
    body: Buffer,
    contentType: string,
    metadata?: Record<string, string>,
  ): Promise<StoredObjectResult>;
  getObject(key: string): Promise<Buffer>;
  getObjectStream(key: string): Promise<NodeJS.ReadableStream>;
  exists(key: string): Promise<boolean>;
  deleteObject(key: string): Promise<void>;
  listKeys(prefix?: string): Promise<string[]>;
  getPresignedDownloadUrl(
    key: string,
    options?: PresignedUrlOptions,
  ): Promise<string | null>;
  healthCheck(): Promise<StorageHealthResult>;
}

/**
 * Normalizes a `/uploads/...` URL or raw storage key into a safe canonical key
 * while blocking directory traversal (`..`) and null bytes.
 */
export function normalizeStorageKey(fileUrlOrKey: string): string {
  if (!fileUrlOrKey || typeof fileUrlOrKey !== "string") {
    throw new BadRequestException("Storage key must be a non-empty string");
  }
  if (fileUrlOrKey.includes("\0")) {
    throw new BadRequestException("Invalid storage key: null byte detected");
  }

  let cleaned = fileUrlOrKey.trim().replace(/\\/g, "/");
  cleaned = cleaned.replace(/^\/+uploads\/?/i, "");
  cleaned = cleaned.replace(/^\/+/, "");

  const segments = cleaned.split("/").filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === ".." || s === ".")) {
    throw new BadRequestException(
      "Invalid storage key: path traversal sequences are forbidden",
    );
  }

  return segments.join("/");
}

/**
 * Converts a canonical storage key (e.g. `resources/abc.pdf`) to the canonical
 * application `fileUrl` stored in the database (`/uploads/resources/abc.pdf`).
 */
export function toPublicStoragePath(key: string): string {
  const normalized = normalizeStorageKey(key);
  return `/uploads/${normalized}`;
}
