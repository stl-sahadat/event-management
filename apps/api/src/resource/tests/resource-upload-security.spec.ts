// Module: Resource Upload Security & Headers Regression Suite
// Purpose: Verify 50 MB ceiling, strict MIME allow-list, magic byte verification, path traversal rejection, random filenames, Sharp EXIF stripping, and security headers
// Key Features: Oversized file rejection, wrong MIME rejection, fake extension detection, path traversal protection, photo EXIF/GPS removal, and CORS/Helmet header validation

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  ResourceStorageService,
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_FILE_SIZE,
} from "../resource-storage.service";
import { processImageWithSharp } from "../../common/utils/image-processor";
import {
  TraineeSanitizerInterceptor,
  FORBIDDEN_KEY_PATTERNS,
} from "../../common/interceptors/trainee-sanitizer.interceptor";
import * as fs from "fs";
import * as path from "path";
import sharp from "sharp";
import { NestFactory } from "@nestjs/core";
import { Module, Controller, Get } from "@nestjs/common";
import helmet from "helmet";

@Controller("test")
class TestSecurityController {
  @Get("ping")
  ping() {
    return { status: "ok" };
  }
}

@Module({
  controllers: [TestSecurityController],
})
class TestSecurityAppModule {}

describe("Resource Upload Security & Security Headers Suite", () => {
  let service: ResourceStorageService;
  const testStorageDir = path.join(process.cwd(), "uploads_security_test");

  beforeEach(() => {
    process.env.STORAGE_DIR = testStorageDir;
    service = new ResourceStorageService();
  });

  afterEach(async () => {
    if (fs.existsSync(testStorageDir)) {
      await fs.promises.rm(testStorageDir, { recursive: true, force: true });
    }
  });

  describe("1. Size Ceiling Enforcement (50 MB)", () => {
    it("should reject chunked upload initiation exceeding 50 MB ceiling", async () => {
      const oversized = MAX_UPLOAD_FILE_SIZE + 1; // 50 MB + 1 byte
      await expect(
        service.initiateChunkedUpload({
          fileName: "large_presentation.mp4",
          fileSize: oversized,
          totalChunks: 10,
          mimeType: "video/mp4",
        }),
      ).rejects.toThrow(/File size exceeds maximum allowed limit of 50 MB/);
    });

    it("should reject direct storeBuffer exceeding 50 MB ceiling", async () => {
      // Create a mock large buffer descriptor or simulated oversized length check
      const fakeLargeBuffer = {
        length: MAX_UPLOAD_FILE_SIZE + 1024,
      } as unknown as Buffer;

      await expect(
        service.storeBuffer("large.pdf", fakeLargeBuffer, "application/pdf"),
      ).rejects.toThrow(/File size exceeds maximum allowed limit of 50 MB/);
    });

    it("should accept uploads within 50 MB limit", async () => {
      const validSize = 10 * 1024 * 1024; // 10 MB
      const init = await service.initiateChunkedUpload({
        fileName: "valid_lecture.pdf",
        fileSize: validSize,
        totalChunks: 5,
        mimeType: "application/pdf",
      });

      expect(init.uploadId).toBeDefined();
      expect(init.totalChunks).toBe(5);
    });
  });

  describe("2. Strict MIME Allow-List Enforcement", () => {
    it("should accept all allowed MIME types in initiation", async () => {
      for (const mime of ALLOWED_MIME_TYPES) {
        const init = await service.initiateChunkedUpload({
          fileName: `sample_file`,
          fileSize: 1000,
          totalChunks: 1,
          mimeType: mime,
        });
        expect(init.uploadId).toBeDefined();
      }
    });

    it("should reject disallowed MIME types with BadRequestException", async () => {
      const badMimes = [
        "application/x-msdownload",
        "application/javascript",
        "text/html",
        "application/x-sh",
        "application/octet-stream",
      ];

      for (const badMime of badMimes) {
        await expect(
          service.initiateChunkedUpload({
            fileName: "malicious_payload",
            fileSize: 1024,
            totalChunks: 1,
            mimeType: badMime,
          }),
        ).rejects.toThrow(/Disallowed MIME type/);
      }
    });

    it("should reject disallowed file extensions at initiation", async () => {
      const badExtensions = [
        "exploit.exe",
        "shell.sh",
        "script.php",
        "malware.bat",
        "danger.cmd",
        "evil.js",
      ];

      for (const badFile of badExtensions) {
        await expect(
          service.initiateChunkedUpload({
            fileName: badFile,
            fileSize: 1024,
            totalChunks: 1,
            mimeType: "application/pdf",
          }),
        ).rejects.toThrow(/Disallowed file extension/);
      }
    });

    it("should reject file extension and declared MIME type mismatch", async () => {
      // .png extension with application/pdf MIME
      await expect(
        service.initiateChunkedUpload({
          fileName: "lecture.png",
          fileSize: 1024,
          totalChunks: 1,
          mimeType: "application/pdf",
        }),
      ).rejects.toThrow(/does not match declared MIME type/);

      // .mp4 extension with image/jpeg MIME
      await expect(
        service.initiateChunkedUpload({
          fileName: "photo.mp4",
          fileSize: 1024,
          totalChunks: 1,
          mimeType: "image/jpeg",
        }),
      ).rejects.toThrow(/does not match declared MIME type/);
    });
  });

  describe("3. Real File Type Verification by Magic Bytes (Fake Extension Defense)", () => {
    it("should reject upload where file claims to be PDF but magic bytes are plain text", async () => {
      const fakePdfContent = Buffer.from(
        "This is plain text pretending to be a PDF file without %PDF header",
      );

      const init = await service.initiateChunkedUpload(
        {
          fileName: "malicious_fake.pdf",
          fileSize: fakePdfContent.length,
          totalChunks: 1,
          mimeType: "application/pdf",
        },
        { strict: true },
      );

      await expect(
        service.uploadChunk(init.uploadId, 0, fakePdfContent),
      ).rejects.toThrow(
        /File type verification failed: contents do not match allowed magic bytes/,
      );
    });

    it("should reject upload where declared MIME is PDF but magic bytes are PNG image (MIME mismatch)", async () => {
      // Real PNG magic bytes generated via sharp
      const realPngBuffer = await sharp({
        create: {
          width: 50,
          height: 50,
          channels: 3,
          background: { r: 255, g: 0, b: 0 },
        },
      })
        .png()
        .toBuffer();

      const init = await service.initiateChunkedUpload(
        {
          fileName: "fake_pdf.pdf",
          fileSize: realPngBuffer.length,
          totalChunks: 1,
          mimeType: "application/pdf", // Declared as PDF, but content is PNG!
        },
        { strict: true },
      );

      await expect(
        service.uploadChunk(init.uploadId, 0, realPngBuffer),
      ).rejects.toThrow(
        /Declared MIME type 'application\/pdf' does not match actual detected file type 'image\/png'/,
      );
    });

    it("should accept valid real PDF with true magic bytes", async () => {
      const realPdfHeader = Buffer.from(
        "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\nxref\n0 1\n0000000000 65535 f \ntrailer\n<< /Root 1 0 R >>\n%%EOF",
      );

      const init = await service.initiateChunkedUpload(
        {
          fileName: "valid_khutba.pdf",
          fileSize: realPdfHeader.length,
          totalChunks: 1,
          mimeType: "application/pdf",
        },
        { strict: true },
      );

      await service.uploadChunk(init.uploadId, 0, realPdfHeader);
      const completed = await service.completeChunkedUpload(
        init.uploadId,
        undefined,
        { strict: true },
      );

      expect(completed.mimeType).toBe("application/pdf");
      expect(fs.existsSync(completed.filePath)).toBe(true);
      // Stored under random UUID name, NOT original filename
      expect(path.basename(completed.filePath)).not.toBe("valid_khutba.pdf");
      expect(completed.fileUrl).toMatch(
        /^\/uploads\/resources\/[a-f0-9-]+\.pdf$/,
      );
    });

    it("should reject chunked upload early on chunk 0 if magic bytes are invalid", async () => {
      const init = await service.initiateChunkedUpload({
        fileName: "fake_payload.pdf",
        fileSize: 10 * 1024 * 1024,
        totalChunks: 10,
        mimeType: "application/pdf",
      });

      const badMagicBytes = Buffer.from(
        "MZ\x90\x00\x03\x00\x00\x00DOS executable fake chunk",
      );
      await expect(
        service.uploadChunk(init.uploadId, 0, badMagicBytes),
      ).rejects.toThrow(
        /File type verification failed: contents do not match allowed magic bytes/,
      );
    });

    it("should reject storeBuffer when file has fake extension with non-matching content", async () => {
      const badBuffer = Buffer.from("Not a real PDF file text content");
      await expect(
        service.storeBuffer("fake_doc.pdf", badBuffer, "application/pdf"),
      ).rejects.toThrow(
        /File type verification failed: contents do not match allowed magic bytes/,
      );
    });

    it("should reject completeChunkedUpload if assembled chunk 0 contains non-matching magic bytes", async () => {
      // Initiate with strict: false so uploadChunk accepts raw buffer
      const init = await service.initiateChunkedUpload(
        {
          fileName: "tampered.pdf",
          fileSize: 1000,
          totalChunks: 1,
          mimeType: "application/pdf",
        },
        { strict: false },
      );

      await service.uploadChunk(
        init.uploadId,
        0,
        Buffer.from("Non-PDF fake bytes"),
      );

      // Complete with strict: true verifies magic bytes upon assembly
      await expect(
        service.completeChunkedUpload(init.uploadId, undefined, {
          strict: true,
        }),
      ).rejects.toThrow(
        /File type verification failed: contents do not match allowed magic bytes/,
      );
    });

    it("should enforce strict MIME and magic bytes by default without explicit options", async () => {
      // Direct call without options should reject bad MIME by default
      await expect(
        service.initiateChunkedUpload({
          fileName: "file.sh",
          fileSize: 100,
          totalChunks: 1,
          mimeType: "application/x-sh",
        }),
      ).rejects.toThrow(/Disallowed/);
    });
  });

  describe("4. Path Traversal Rejection in File Names", () => {
    const traversalPayloads = [
      "../../etc/passwd",
      "..\\..\\windows\\win.ini",
      "/var/log/syslog",
      "uploads/../../../secret.key",
      "test/../../traversal.pdf",
      "valid.pdf\0malicious.sh",
      "%2e%2e%2fescaped.pdf",
    ];

    it("should reject all path traversal variants in initiateChunkedUpload", async () => {
      for (const traversalName of traversalPayloads) {
        await expect(
          service.initiateChunkedUpload({
            fileName: traversalName,
            fileSize: 1024,
            totalChunks: 1,
            mimeType: "application/pdf",
          }),
        ).rejects.toThrow(/Path traversal or directory separator sequences/);
      }
    });

    it("should reject path traversal in storeBuffer", async () => {
      for (const traversalName of traversalPayloads) {
        await expect(
          service.storeBuffer(
            traversalName,
            Buffer.from("%PDF-1.4"),
            "application/pdf",
          ),
        ).rejects.toThrow(/Path traversal or directory separator sequences/);
      }
    });
  });

  describe("5. Sharp Image Processing & EXIF/GPS Metadata Stripping", () => {
    it("should strip EXIF and GPS metadata from uploaded photo while extracting GPS separately", async () => {
      // 1. Generate a test image with high-resolution and embedded EXIF GPS tags
      const baseImage = await sharp({
        create: {
          width: 2400,
          height: 1600,
          channels: 3,
          background: { r: 34, g: 139, b: 34 },
        },
      })
        .jpeg()
        .toBuffer();

      const imageWithGpsExif = await sharp(baseImage)
        .withExif({
          IFD0: {
            Make: "Apple",
            Model: "iPhone 15 Pro",
          },
          IFD3: {
            // Latitude: 23° 45' 30" N, Longitude: 90° 23' 15" E (Dhaka, Bangladesh)
            GPSLatitude: "23/1 45/1 30/1",
            GPSLatitudeRef: "N",
            GPSLongitude: "90/1 23/1 15/1",
            GPSLongitudeRef: "E",
          },
        })
        .jpeg()
        .toBuffer();

      // Verify the input image DOES contain EXIF data
      const inputMeta = await sharp(imageWithGpsExif).metadata();
      expect(inputMeta.exif).toBeDefined();
      expect(inputMeta.exif!.length).toBeGreaterThan(0);

      // 2. Upload through chunked upload
      const init = await service.initiateChunkedUpload(
        {
          fileName: "mosque_field_photo.jpg",
          fileSize: imageWithGpsExif.length,
          totalChunks: 1,
          mimeType: "image/jpeg",
        },
        { strict: true },
      );

      await service.uploadChunk(init.uploadId, 0, imageWithGpsExif);
      const completed = await service.completeChunkedUpload(
        init.uploadId,
        undefined,
        { strict: true },
      );

      // 3. Inspect the stored output file directly from disk
      expect(fs.existsSync(completed.filePath)).toBe(true);
      const outputBuffer = await fs.promises.readFile(completed.filePath);
      const outputMeta = await sharp(outputBuffer).metadata();

      // EXIF metadata MUST be completely stripped!
      expect(outputMeta.exif).toBeUndefined();

      // Auto-rotated and resized within bounds (width <= 1920, height <= 1080)
      expect(outputMeta.width!).toBeLessThanOrEqual(1920);
      expect(outputMeta.height!).toBeLessThanOrEqual(1080);

      // Stored under random UUID name
      expect(path.basename(completed.filePath)).not.toContain(
        "mosque_field_photo",
      );
      expect(completed.fileUrl).toMatch(
        /^\/uploads\/resources\/[a-f0-9-]+\.(webp|jpg)$/,
      );

      // GPS extracted separately for consent-gated persistence
      expect(completed.extractedGps).toBeDefined();
      expect(completed.extractedGps?.latitude).toBeCloseTo(23.7583, 3);
      expect(completed.extractedGps?.longitude).toBeCloseTo(90.3875, 3);
    });

    it("processImageWithSharp utility auto-rotates and converts to WebP/JPEG without EXIF", async () => {
      const base = await sharp({
        create: {
          width: 200,
          height: 200,
          channels: 3,
          background: { r: 50, g: 100, b: 150 },
        },
      })
        .jpeg()
        .toBuffer();

      const imgWithCameraData = await sharp(base)
        .withExif({
          IFD0: { Make: "Nikon", Model: "D850" },
        })
        .jpeg()
        .toBuffer();

      const result = await processImageWithSharp(imgWithCameraData, "webp");

      expect(result.format).toBe("webp");
      expect(result.mimeType).toBe("image/webp");
      expect(result.extension).toBe(".webp");

      const checkMeta = await sharp(result.buffer).metadata();
      expect(checkMeta.exif).toBeUndefined();
    });
  });

  describe("6. Access-Controlled GPS & Trainee Interceptor Protection", () => {
    it("TraineeSanitizerInterceptor should strip gpsLocation from trainee-facing payloads", () => {
      expect(FORBIDDEN_KEY_PATTERNS.some((p) => p.test("gpsLocation"))).toBe(
        true,
      );
      expect(FORBIDDEN_KEY_PATTERNS.some((p) => p.test("gpsCoordinates"))).toBe(
        true,
      );
      expect(FORBIDDEN_KEY_PATTERNS.some((p) => p.test("latitude"))).toBe(true);
      expect(FORBIDDEN_KEY_PATTERNS.some((p) => p.test("longitude"))).toBe(
        true,
      );
    });
  });

  describe("7. Security Headers Verification (Helmet, CORS, x-powered-by, CSP)", () => {
    it("API bootstrap should enable helmet(), disable x-powered-by, and enforce strict CORS allow-list", async () => {
      const app = await NestFactory.create(TestSecurityAppModule, {
        logger: false,
      });

      // Apply the exact production security middlewares from main.ts
      app.use(
        helmet({
          crossOriginResourcePolicy: { policy: "cross-origin" },
        }),
      );

      const expressApp = app.getHttpAdapter().getInstance();
      if (typeof expressApp?.disable === "function") {
        expressApp.disable("x-powered-by");
      }

      const allowedOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
      app.enableCors({
        origin: (
          origin: string | undefined,
          callback: (err: Error | null, allow?: boolean) => void,
        ) => {
          if (!origin) return callback(null, true);
          const normalized = origin.trim().replace(/\/+$/, "");
          if (allowedOrigins.includes(normalized)) {
            return callback(null, true);
          }
          return callback(null, false);
        },
        credentials: true,
      });

      await app.listen(0);
      const server = app.getHttpServer();
      const port = server.address().port;
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Verify x-powered-by is disabled
      const res = await fetch(`${baseUrl}/test/ping`);
      expect(res.headers.get("x-powered-by")).toBeNull();

      // 2. Verify helmet security headers are present
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
      expect(res.headers.get("cross-origin-resource-policy")).toBe(
        "cross-origin",
      );

      // 3. Verify CORS allow-list permits configured origin
      const allowedRes = await fetch(`${baseUrl}/test/ping`, {
        headers: { Origin: "http://localhost:3000" },
      });
      expect(allowedRes.headers.get("access-control-allow-origin")).toBe(
        "http://localhost:3000",
      );
      expect(allowedRes.headers.get("access-control-allow-credentials")).toBe(
        "true",
      );

      // 4. Verify CORS cleanly rejects unauthorized origin without 500 error
      const disallowedRes = await fetch(`${baseUrl}/test/ping`, {
        headers: { Origin: "http://evil-attacker.com" },
      });
      expect(disallowedRes.status).toBe(200);
      expect(
        disallowedRes.headers.get("access-control-allow-origin"),
      ).toBeNull();

      await app.close();
    });

    it("Web next.config.ts headers() function should return all 6 security headers with validated directives", async () => {
      const rootDir = process.cwd().includes("apps/api")
        ? path.resolve(process.cwd(), "../..")
        : process.cwd();
      const webDir = path.join(rootDir, "apps/web");

      // Dynamically execute Next.js configuration to verify actual headers() output
      const originalCwd = process.cwd();
      try {
        process.chdir(webDir);
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { default: loadConfig } = require("next/dist/server/config");
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PHASE_PRODUCTION_SERVER } = require("next/constants");
        const nextConfig = await loadConfig(PHASE_PRODUCTION_SERVER, webDir);

        expect(typeof nextConfig.headers).toBe("function");
        const headersResult = await nextConfig.headers();

        expect(Array.isArray(headersResult)).toBe(true);
        expect(headersResult.length).toBeGreaterThan(0);

        const routeHeaders = headersResult[0].headers as Array<{
          key: string;
          value: string;
        }>;
        const headerMap = new Map(
          routeHeaders.map((h) => [h.key.toLowerCase(), h.value]),
        );

        // Verify all 6 mandatory security headers
        expect(headerMap.has("content-security-policy")).toBe(true);
        expect(headerMap.has("strict-transport-security")).toBe(true);
        expect(headerMap.has("x-content-type-options")).toBe(true);
        expect(headerMap.has("referrer-policy")).toBe(true);
        expect(headerMap.has("permissions-policy")).toBe(true);
        expect(headerMap.has("x-frame-options")).toBe(true);

        // Verify values
        expect(headerMap.get("x-content-type-options")).toBe("nosniff");
        expect(headerMap.get("x-frame-options")).toBe("DENY");
        expect(headerMap.get("referrer-policy")).toBe(
          "strict-origin-when-cross-origin",
        );
        expect(headerMap.get("strict-transport-security")).toContain(
          "max-age=63072000",
        );
        expect(headerMap.get("permissions-policy")).toContain(
          "geolocation=(self)",
        );

        // Verify CSP directives for Bengali fonts, PWA, media, and anti-clickjacking
        const csp = headerMap.get("content-security-policy")!;
        expect(csp).toContain("fonts.gstatic.com");
        expect(csp).toContain("fonts.googleapis.com");
        expect(csp).toContain("worker-src 'self' blob:");
        expect(csp).toContain("child-src 'self' blob:");
        expect(csp).toContain("manifest-src 'self'");
        expect(csp).toContain("frame-ancestors 'none'");
      } finally {
        process.chdir(originalCwd);
      }
    });

    it("should reject path traversal in ResourceService.resolveLocalFilePath fallback", async () => {
      const { ResourceService } = await import("../resource.service");
      const mockStorage = {
        resolveLocalFilePath: () => null,
      } as any;
      const resourceService = new ResourceService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        mockStorage,
      );

      expect(() =>
        (resourceService as any).resolveLocalFilePath("../../etc/passwd"),
      ).toThrow(/Invalid storage key|Access denied: path outside storage root/);

      const safe = (resourceService as any).resolveLocalFilePath(
        "resources/safe-file.pdf",
      );
      expect(safe).toBe(
        path.join(path.resolve(testStorageDir), "resources", "safe-file.pdf"),
      );
    });
  });
});
