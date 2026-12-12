// Module: S3-Compatible Storage Provider
// Purpose: Stores and serves objects via AWS S3, MinIO, or Cloudflare R2 using pre-signed download URLs

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NotFoundException } from "@nestjs/common";
import {
  PresignedUrlOptions,
  StorageHealthResult,
  StorageProvider,
  StoredObjectResult,
  normalizeStorageKey,
} from "./storage.types";

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  publicEndpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export class S3StorageProvider implements StorageProvider {
  readonly driver = "s3" as const;
  private readonly client: S3Client;
  private readonly presignClient: S3Client;
  private readonly bucket: string;

  constructor(
    config: S3StorageConfig,
    clients?: { client?: S3Client; presignClient?: S3Client },
  ) {
    this.bucket = config.bucket;
    const baseOpts = {
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: config.forcePathStyle,
    };

    this.client =
      clients?.client ||
      new S3Client({
        ...baseOpts,
        ...(config.endpoint ? { endpoint: config.endpoint } : {}),
      });

    const publicEp = config.publicEndpoint || config.endpoint;
    this.presignClient =
      clients?.presignClient ||
      (publicEp && publicEp !== config.endpoint
        ? new S3Client({
            ...baseOpts,
            endpoint: publicEp,
          })
        : this.client);
  }

  async putObject(
    key: string,
    body: Buffer,
    contentType: string,
    metadata?: Record<string, string>,
  ): Promise<StoredObjectResult> {
    const cleanKey = normalizeStorageKey(key);
    const out = await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: cleanKey,
        Body: body,
        ContentType: contentType,
        ...(metadata ? { Metadata: metadata } : {}),
      }),
    );

    return {
      key: cleanKey,
      driver: "s3",
      size: body.length,
      contentType,
      etag: out.ETag,
    };
  }

  async getObject(key: string): Promise<Buffer> {
    const cleanKey = normalizeStorageKey(key);
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      if (!res.Body) {
        throw new NotFoundException(`Empty object body for key: ${cleanKey}`);
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err: any) {
      if (err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException(`Object not found in S3: ${cleanKey}`);
      }
      throw err;
    }
  }

  async getObjectStream(key: string): Promise<NodeJS.ReadableStream> {
    const cleanKey = normalizeStorageKey(key);
    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      if (!res.Body) {
        throw new NotFoundException(`Object body missing for key: ${cleanKey}`);
      }
      return res.Body as unknown as NodeJS.ReadableStream;
    } catch (err: any) {
      if (err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException(`Object not found in S3: ${cleanKey}`);
      }
      throw err;
    }
  }

  async exists(key: string): Promise<boolean> {
    const cleanKey = normalizeStorageKey(key);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const cleanKey = normalizeStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: cleanKey,
      }),
    );
  }

  async listKeys(prefix = ""): Promise<string[]> {
    const cleanPrefix = prefix ? normalizeStorageKey(prefix) : undefined;
    const keys: string[] = [];
    let continuationToken: string | undefined;

    do {
      const res = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: cleanPrefix,
          ContinuationToken: continuationToken,
        }),
      );
      for (const item of res.Contents || []) {
        if (item.Key) keys.push(item.Key);
      }
      continuationToken = res.IsTruncated
        ? res.NextContinuationToken
        : undefined;
    } while (continuationToken);

    return keys.sort();
  }

  async getPresignedDownloadUrl(
    key: string,
    options?: PresignedUrlOptions,
  ): Promise<string> {
    const cleanKey = normalizeStorageKey(key);
    const ttl = Math.min(Math.max(options?.expiresInSeconds ?? 120, 30), 900);
    const disposition = options?.disposition || "inline";
    const safeFilename = options?.filename
      ? options.filename.replace(/["\r\n]/g, "")
      : undefined;
    const responseContentDisposition =
      disposition === "attachment" && safeFilename
        ? `attachment; filename="${safeFilename}"`
        : disposition === "attachment"
          ? "attachment"
          : safeFilename
            ? `inline; filename="${safeFilename}"`
            : "inline";

    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
      ResponseContentDisposition: responseContentDisposition,
      ...(options?.contentType
        ? { ResponseContentType: options.contentType }
        : {}),
    });

    return getSignedUrl(this.presignClient, cmd, { expiresIn: ttl });
  }

  async healthCheck(): Promise<StorageHealthResult> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return {
        healthy: true,
        driver: "s3",
        detail: `S3-compatible bucket '${this.bucket}' reachable`,
      };
    } catch (err: any) {
      return {
        healthy: false,
        driver: "s3",
        detail: err?.message || `S3 bucket '${this.bucket}' unreachable`,
      };
    }
  }
}
