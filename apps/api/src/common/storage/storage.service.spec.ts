// Test: StorageService, LocalStorageProvider, S3StorageProvider, Health Probe & Migration Tests
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { StorageService } from "./storage.service";
import { LocalStorageProvider } from "./local-storage.provider";
import { S3StorageProvider } from "./s3-storage.provider";
import { normalizeStorageKey, toPublicStoragePath } from "./storage.types";
import { HealthController } from "../../health/health.controller";
import { ResourceController } from "../../resource/resource.controller";
import { ResourceService } from "../../resource/resource.service";
import { SignedUrlService } from "../../resource/signed-url.service";
import { migrateLocalToS3 } from "../../../../../scripts/migrate-local-to-s3";

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi
    .fn()
    .mockImplementation(async (client: any, cmd: any, opts: any) => {
      const host = client?.__endpoint || "https://s3.internal.test";
      const key = cmd?.input?.Key || "";
      const disp = encodeURIComponent(
        cmd?.input?.ResponseContentDisposition || "",
      );
      return `${host}/test-bucket/${key}?X-Amz-Expires=${opts?.expiresIn}&disposition=${disp}&X-Amz-Signature=sig`;
    }),
}));

describe("Storage Abstraction, S3 Pre-Signed URLs, Health Check & Migration", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "asf-storage-test-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    delete process.env.STORAGE_DRIVER;
    delete process.env.STORAGE_DIR;
    vi.clearAllMocks();
  });

  describe("Key normalization & LocalStorageProvider", () => {
    it("should normalize legacy /uploads/... URLs and block traversal/null bytes", () => {
      expect(normalizeStorageKey("/uploads/resources/abc.pdf")).toBe(
        "resources/abc.pdf",
      );
      expect(normalizeStorageKey("certificates/cert_1_v1.pdf")).toBe(
        "certificates/cert_1_v1.pdf",
      );
      expect(toPublicStoragePath("resources/abc.pdf")).toBe(
        "/uploads/resources/abc.pdf",
      );

      expect(() => normalizeStorageKey("../../etc/passwd")).toThrow(
        BadRequestException,
      );
      expect(() => normalizeStorageKey("/uploads/../secret.txt")).toThrow(
        BadRequestException,
      );
      expect(() => normalizeStorageKey("bad\0key.pdf")).toThrow(
        BadRequestException,
      );
    });

    it("should perform full CRUD lifecycle locally and return null for presigned URLs", async () => {
      const local = new LocalStorageProvider(tempDir);
      const buf = Buffer.from("%PDF-1.4 test content");

      const putRes = await local.putObject(
        "resources/khutba.pdf",
        buf,
        "application/pdf",
      );
      expect(putRes.driver).toBe("local");
      expect(putRes.size).toBe(buf.length);
      expect(await local.exists("resources/khutba.pdf")).toBe(true);
      expect(await local.getObject("resources/khutba.pdf")).toEqual(buf);
      expect(await local.listKeys("resources")).toEqual([
        "resources/khutba.pdf",
      ]);
      expect(
        await local.getPresignedDownloadUrl("resources/khutba.pdf"),
      ).toBeNull();

      const health = await local.healthCheck();
      expect(health.healthy).toBe(true);
      expect(health.driver).toBe("local");

      await local.deleteObject("resources/khutba.pdf");
      expect(await local.exists("resources/khutba.pdf")).toBe(false);
    });
  });

  describe("S3StorageProvider", () => {
    it("should use presignClient public endpoint, enforce bounded TTL, and probe HeadBucket", async () => {
      const sentCommands: any[] = [];
      const mockClient: any = {
        __endpoint: "http://minio:9000",
        send: vi.fn().mockImplementation(async (cmd: any) => {
          sentCommands.push(cmd);
          const name = cmd.constructor.name;
          if (name === "PutObjectCommand") return { ETag: '"etag-123"' };
          if (name === "HeadObjectCommand") return { ContentLength: 12 };
          if (name === "ListObjectsV2Command") {
            return {
              Contents: [
                { Key: "resources/a.pdf" },
                { Key: "certificates/c.pdf" },
              ],
              IsTruncated: false,
            };
          }
          if (name === "HeadBucketCommand") return {};
          return {};
        }),
      };
      const mockPresignClient: any = {
        __endpoint: "https://cdn.example.org",
      };

      const s3 = new S3StorageProvider(
        {
          bucket: "test-bucket",
          region: "us-east-1",
          endpoint: "http://minio:9000",
          publicEndpoint: "https://cdn.example.org",
          accessKeyId: "test-key",
          secretAccessKey: "test-secret",
          forcePathStyle: true,
        },
        { client: mockClient, presignClient: mockPresignClient },
      );

      const res = await s3.putObject(
        "resources/a.pdf",
        Buffer.from("hello-s3"),
        "application/pdf",
        { source: "test" },
      );
      expect(res.etag).toBe('"etag-123"');
      expect(await s3.exists("resources/a.pdf")).toBe(true);
      expect(await s3.listKeys()).toEqual([
        "certificates/c.pdf",
        "resources/a.pdf",
      ]);

      const signed = await s3.getPresignedDownloadUrl("resources/a.pdf", {
        expiresInSeconds: 5, // clamped to 30 min
        filename: 'guide "final".pdf',
        disposition: "attachment",
        contentType: "application/pdf",
      });
      expect(signed).toContain(
        "https://cdn.example.org/test-bucket/resources/a.pdf",
      );
      expect(signed).toContain("X-Amz-Expires=30");
      expect(decodeURIComponent(signed)).toContain(
        'attachment; filename="guide final.pdf"',
      );

      const okHealth = await s3.healthCheck();
      expect(okHealth.healthy).toBe(true);
      expect(okHealth.driver).toBe("s3");

      mockClient.send.mockRejectedValueOnce(new Error("Connection refused"));
      const badHealth = await s3.healthCheck();
      expect(badHealth.healthy).toBe(false);
      expect(badHealth.detail).toContain("Connection refused");
    });
  });

  describe("StorageService driver selection & HealthController", () => {
    it("should select driver from env and report unhealthy storage with 503", async () => {
      process.env.STORAGE_DRIVER = "local";
      process.env.STORAGE_DIR = tempDir;
      const localSvc = new StorageService();
      expect(localSvc.getDriver()).toBe("local");
      expect(localSvc.isS3Active()).toBe(false);
      expect(localSvc.getLocalBaseDir()).toBe(path.resolve(tempDir));

      const failingProvider: any = {
        driver: "s3",
        healthCheck: vi.fn().mockResolvedValue({
          healthy: false,
          driver: "s3",
          detail: "MinIO unreachable",
        }),
      };
      const unhealthySvc = new StorageService({ provider: failingProvider });
      const healthCtrl = new HealthController(unhealthySvc);

      const overall = await healthCtrl.check();
      expect(overall.status).toBe("degraded");
      expect(overall.storage.healthy).toBe(false);

      await expect(healthCtrl.checkStorage()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe("ResourceController.accessResource with S3 pre-signed URL & signed-url gate", () => {
    it("should enforce HMAC signature & entitlement first, then redirect to S3 presigned URL", async () => {
      process.env.RESOURCE_SIGNING_SECRET =
        "test-signing-secret-must-be-32-chars-minimum";
      const signedUrlService = new SignedUrlService();
      const s3StubStorage: any = {
        isS3Active: vi.fn().mockReturnValue(true),
        getPresignedDownloadUrl: vi
          .fn()
          .mockResolvedValue(
            "https://s3.example.com/bucket/resources/doc.pdf?X-Amz-Signature=ok",
          ),
        getLocalBaseDir: vi.fn().mockReturnValue(null),
      };

      const mockPrisma: any = {
        resource: {
          findUnique: vi.fn().mockResolvedValue({
            id: "res-1",
            title: "Khutba Guide",
            type: "PDF",
            fileUrl: "/uploads/resources/doc.pdf",
            mimeType: "application/pdf",
            isPublished: true,
            virusScanStatus: "CLEAN",
            audienceCriteria: {},
          }),
          update: vi.fn().mockResolvedValue({ id: "res-1" }),
        },
        resourceAccess: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: "acc-1" }),
          update: vi.fn().mockResolvedValue({ id: "acc-1" }),
        },
      };

      const mockTargeting: any = {
        isProfileAuthorized: vi.fn().mockResolvedValue({ authorized: true }),
        assertProfileAuthorized: vi.fn().mockResolvedValue(undefined),
      };

      const resourceSvc = new ResourceService(
        mockPrisma,
        signedUrlService,
        mockTargeting,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        s3StubStorage,
      );

      const controller = new ResourceController(
        resourceSvc,
        { storeUploadedFile: vi.fn() } as any,
        signedUrlService,
        mockTargeting,
        {} as any,
        { extractPdfMetadata: vi.fn() } as any,
        { scanBuffer: vi.fn() } as any,
        mockPrisma,
        undefined,
        s3StubStorage,
      );

      const signed = signedUrlService.generateSignedUrl({
        resourceId: "res-1",
        profileId: "prof-1",
        action: "download",
        expiresInSeconds: 120,
      });
      const parsed = new URL(signed.signedUrl, "http://localhost");
      const sig = parsed.searchParams.get("sig") || signed.sig;
      const expires =
        parsed.searchParams.get("expires") || String(signed.expires);

      const mockRes: any = {
        redirect: vi.fn(),
        setHeader: vi.fn(),
        sendFile: vi.fn(),
      };

      // Tampered signature MUST fail with 403 before ever reaching S3 presign
      await expect(
        controller.accessResource(
          "res-1",
          "prof-1",
          expires,
          "download",
          "tampered-sig",
          { ip: "127.0.0.1", headers: {} } as any,
          mockRes,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(s3StubStorage.getPresignedDownloadUrl).not.toHaveBeenCalled();

      // Unauthorized trainee entitlement MUST reject with 404 before S3 presign
      mockTargeting.assertProfileAuthorized.mockRejectedValueOnce(
        new NotFoundException("Resource not found"),
      );
      await expect(
        controller.accessResource(
          "res-1",
          "prof-1",
          expires,
          "download",
          sig,
          { ip: "127.0.0.1", headers: {} } as any,
          mockRes,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(s3StubStorage.getPresignedDownloadUrl).not.toHaveBeenCalled();

      // Valid signed request succeeds and redirects 302 to S3 pre-signed URL
      await controller.accessResource(
        "res-1",
        "prof-1",
        expires,
        "download",
        sig,
        { ip: "127.0.0.1", headers: {} } as any,
        mockRes,
      );

      expect(s3StubStorage.getPresignedDownloadUrl).toHaveBeenCalledWith(
        "resources/doc.pdf",
        expect.objectContaining({
          disposition: "attachment",
          contentType: "application/pdf",
        }),
      );
      expect(mockRes.redirect).toHaveBeenCalledWith(
        302,
        "https://s3.example.com/bucket/resources/doc.pdf?X-Amz-Signature=ok",
      );
    });
  });

  describe("migrateLocalToS3 script", () => {
    it("should skip temp files, support dry-run, and upload idempotently without duplicating existing keys", async () => {
      fs.mkdirSync(path.join(tempDir, "resources"), { recursive: true });
      fs.mkdirSync(path.join(tempDir, "certificates"), { recursive: true });
      fs.mkdirSync(path.join(tempDir, "temp"), { recursive: true });

      fs.writeFileSync(
        path.join(tempDir, "resources", "guide.pdf"),
        Buffer.from("guide-bytes"),
      );
      fs.writeFileSync(
        path.join(tempDir, "certificates", "cert_1_v1.pdf"),
        Buffer.from("cert-bytes"),
      );
      fs.writeFileSync(
        path.join(tempDir, "temp", "scratch.tmp"),
        Buffer.from("ignore-me"),
      );

      const store = new Map<string, { body: Buffer; contentType: string }>();
      store.set("certificates/cert_1_v1.pdf", {
        body: Buffer.from("cert-bytes"),
        contentType: "application/pdf",
      });

      const targetProvider: any = {
        driver: "s3",
        exists: vi.fn().mockImplementation(async (k: string) => store.has(k)),
        putObject: vi
          .fn()
          .mockImplementation(
            async (k: string, body: Buffer, contentType: string) => {
              store.set(k, { body, contentType });
              return { key: k, driver: "s3", size: body.length, contentType };
            },
          ),
      };

      const drySummary = await migrateLocalToS3({
        localDir: tempDir,
        dryRun: true,
        targetProvider,
        logger: () => {},
      });
      expect(drySummary.scanned).toBe(2);
      expect(drySummary.skipped).toBe(1);
      expect(drySummary.uploaded).toBe(1);
      expect(targetProvider.putObject).not.toHaveBeenCalled();

      const liveSummary = await migrateLocalToS3({
        localDir: tempDir,
        targetProvider,
        logger: () => {},
      });
      expect(liveSummary.scanned).toBe(2);
      expect(liveSummary.skipped).toBe(1);
      expect(liveSummary.uploaded).toBe(1);
      expect(liveSummary.failed).toBe(0);
      expect(liveSummary.keys).toEqual(["resources/guide.pdf"]);
      expect(store.get("resources/guide.pdf")?.contentType).toBe(
        "application/pdf",
      );

      // Re-running must skip both files cleanly
      const secondRun = await migrateLocalToS3({
        localDir: tempDir,
        targetProvider,
        logger: () => {},
      });
      expect(secondRun.scanned).toBe(2);
      expect(secondRun.skipped).toBe(2);
      expect(secondRun.uploaded).toBe(0);
    });
  });
});
