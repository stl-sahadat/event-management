// Test: Certificate Security & PDF Authorization Test (SEC-002)
// Purpose: Verify unguessable certificate numbers, strict authorization for PDF downloads,
//          storage caching keyed by ID + version, and throttler rate limiting.

import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import * as jwt from "jsonwebtoken";
import { CertificateController } from "../certificate.controller";
import { CertificateService } from "../certificate.service";
import { PdfGeneratorService, Semaphore } from "../pdf-generator.service";
import { DeviceSessionService } from "../../trainee/device-session.service";
import { ThrottlerStorageRedisService } from "../../common/throttler/throttler-storage-redis.service";
import { RateLimitGuard } from "../../common/throttler/rate-limit.guard";

describe("SEC-002: Certificate PDF Endpoint Security & Throttling", () => {
  let controller: CertificateController;
  let service: CertificateService;
  let pdfGenerator: PdfGeneratorService;
  let mockPrisma: any;
  let mockDeviceSessionService: any;
  const JWT_SECRET = "super-secure-test-jwt-secret-key-32-chars-long!";

  const mockCert = {
    id: "cert-uuid-12345",
    certificateNumber: "ASF-CERT-2026-A1B2C3D4E5F6",
    eventId: "evt-test-101",
    profileId: "profile-trainee-owner",
    templateId: "tmpl-default",
    traineeName: "মাওলানা মাহমুদ হাসান",
    eventTitle: "উচ্চতর দাওয়াহ ও নেতৃত্ব প্রশিক্ষণ",
    issueDate: new Date("2026-11-20"),
    grade: "উত্তীর্ণ (A+)",
    status: "VALID",
    version: 1,
    qrToken: "ASF-CERT-2026-A1B2C3D4E5F6",
    pdfPath: "/uploads/certificates/cert-uuid-12345_v1.pdf",
    template: {
      signatoryName: "মাওলানা আহমাদুল্লাহ",
      signatoryTitle: "চেয়ারম্যান",
      wording: "সনদপত্র: {{trainee_name}} {{event_title}} {{grade}}",
      signatureUrl: null,
      logoUrl: null,
    },
  };

  beforeEach(() => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.RESOURCE_SIGNING_SECRET = JWT_SECRET;

    mockPrisma = {
      certificate: {
        findFirst: vi.fn().mockImplementation(({ where }: any) => {
          const conditions = Array.isArray(where?.OR) ? where.OR : [where];
          for (const c of conditions) {
            if (!c) continue;
            if (c.id === mockCert.id) return Promise.resolve(mockCert);
            const numVal =
              typeof c.certificateNumber === "string"
                ? c.certificateNumber
                : c.certificateNumber?.equals;
            if (
              numVal &&
              numVal.toLowerCase() === mockCert.certificateNumber.toLowerCase()
            ) {
              return Promise.resolve(mockCert);
            }
          }
          return Promise.resolve(null);
        }),
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(5),
      },
      certificateTemplate: {
        findFirst: vi.fn().mockResolvedValue(mockCert.template),
      },
    };

    mockDeviceSessionService = {
      findValidSession: vi.fn().mockImplementation((token: string) => {
        if (token === "valid-owner-session") {
          return Promise.resolve({
            id: "sess-1",
            profileId: "profile-trainee-owner",
            profile: {
              id: "profile-trainee-owner",
              name: "মাওলানা মাহমুদ হাসান",
            },
          });
        }
        if (token === "valid-other-session") {
          return Promise.resolve({
            id: "sess-2",
            profileId: "profile-trainee-attacker",
            profile: { id: "profile-trainee-attacker", name: "অন্য শিক্ষার্থী" },
          });
        }
        return Promise.resolve(null);
      }),
    };

    pdfGenerator = new PdfGeneratorService();
    service = new CertificateService(mockPrisma, pdfGenerator);
    controller = new CertificateController(service, mockDeviceSessionService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Unguessable Certificate Numbers", () => {
    it("should generate numbers with at least 10 unguessable random characters in the suffix", async () => {
      const num = await service.generateCertificateNumber(2026);
      expect(num).toMatch(/^ASF-CERT-2026-[A-F0-9]{10,}$/);
      const parts = num.split("-");
      const suffix = parts[parts.length - 1];
      expect(suffix.length).toBeGreaterThanOrEqual(10);
    });

    it("should produce high-entropy non-sequential numbers with 0 collisions in 50 iterations", async () => {
      const generated = new Set<string>();
      for (let i = 0; i < 50; i++) {
        const num = await service.generateCertificateNumber(2026);
        expect(generated.has(num)).toBe(false);
        generated.add(num);
      }
      expect(generated.size).toBe(50);
    });
  });

  describe("2. Minimal Data on Public Verification", () => {
    it("should return masked trainee name and a signed downloadToken", async () => {
      const verifyRes = await controller.verifyCertificate(
        mockCert.certificateNumber,
      );
      expect(verifyRes.found).toBe(true);
      expect(verifyRes.certificateNumber).toBe(mockCert.certificateNumber);
      // Trainee name must be masked
      expect(verifyRes.traineeName).toBe("মাওলানা ম*** হ***");
      expect(verifyRes.downloadToken).toBeDefined();
      expect(verifyRes.downloadUrl).toContain(
        `?token=${verifyRes.downloadToken}`,
      );
      // Internal private fields must be omitted
      expect((verifyRes as any).mobile).toBeUndefined();
      expect((verifyRes as any).profileId).toBeUndefined();
    });
  });

  describe("3. PDF Endpoint Authorization (Anonymous Rejection & Owner Checking)", () => {
    it("should reject anonymous download requests with 401 Unauthorized", async () => {
      const mockReq: any = { headers: {}, cookies: {} };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };

      await expect(
        controller.downloadPdfById(mockCert.id, undefined, mockReq, mockRes),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        controller.downloadPdfByNumber(
          mockCert.certificateNumber,
          undefined,
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should reject requests with invalid or tampered download token with 403 Forbidden", async () => {
      const mockReq: any = { headers: {}, cookies: {} };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };
      const tamperedToken = "9999999999.deadbeefdeadbeef";

      await expect(
        controller.downloadPdfById(
          mockCert.id,
          tamperedToken,
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        controller.downloadPdfByNumber(
          mockCert.certificateNumber,
          tamperedToken,
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("should allow download with a valid signed token from verify/portal", async () => {
      const validToken = service.generateDownloadToken(
        mockCert.id,
        mockCert.certificateNumber,
      );
      const mockReq: any = { headers: {}, cookies: {} };
      let sentBuffer: any = null;
      const mockRes: any = {
        setHeader: vi.fn(),
        send: vi.fn((buf) => {
          sentBuffer = buf;
        }),
      };

      // Mock pdfGenerator to return dummy buffer
      vi.spyOn(pdfGenerator, "getStoredPdfBufferByKey").mockReturnValue(
        Buffer.from("PDF_CONTENT"),
      );

      await controller.downloadPdfById(
        mockCert.id,
        validToken,
        mockReq,
        mockRes,
      );
      expect(mockRes.send).toHaveBeenCalled();
      expect(sentBuffer.toString()).toBe("PDF_CONTENT");
    });

    it("should reject request from a trainee who is not the owner with 403 Forbidden", async () => {
      // Attacker is logged in as 'valid-other-session' (profile-trainee-attacker)
      const mockReq: any = {
        headers: { "x-trainee-session-token": "valid-other-session" },
        cookies: {},
      };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };

      await expect(
        controller.downloadPdfById(mockCert.id, undefined, mockReq, mockRes),
      ).rejects.toThrow(ForbiddenException);
    });

    it("should allow download when requested by the owning trainee session", async () => {
      // Owner is logged in as 'valid-owner-session' (profile-trainee-owner)
      const mockReq: any = {
        headers: { "x-trainee-session-token": "valid-owner-session" },
        cookies: {},
      };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };
      vi.spyOn(pdfGenerator, "getStoredPdfBufferByKey").mockReturnValue(
        Buffer.from("OWNER_PDF"),
      );

      await controller.downloadPdfById(
        mockCert.id,
        undefined,
        mockReq,
        mockRes,
      );
      expect(mockRes.send).toHaveBeenCalled();
    });

    it("should allow download when requested by an authorized admin user", async () => {
      const adminToken = jwt.sign(
        { sub: "admin-1", role: "super_admin" },
        JWT_SECRET,
      );
      const mockReq: any = {
        headers: { authorization: `Bearer ${adminToken}` },
        cookies: {},
      };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };
      vi.spyOn(pdfGenerator, "getStoredPdfBufferByKey").mockReturnValue(
        Buffer.from("ADMIN_PDF"),
      );

      await controller.downloadPdfByNumber(
        mockCert.certificateNumber,
        undefined,
        mockReq,
        mockRes,
      );
      expect(mockRes.send).toHaveBeenCalled();
    });

    it("should throw 404 NotFound if certificate does not exist for an authenticated user", async () => {
      const adminToken = jwt.sign(
        { sub: "admin-1", role: "super_admin" },
        JWT_SECRET,
      );
      const mockReq: any = {
        headers: { authorization: `Bearer ${adminToken}` },
        cookies: {},
      };
      const mockRes: any = { setHeader: vi.fn(), send: vi.fn() };

      await expect(
        controller.downloadPdfById(
          "non-existent-id",
          undefined,
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("4. Storage Caching Keyed by Certificate ID and Version", () => {
    it("should check cache first and avoid regenerating if cached PDF exists", async () => {
      const dummyBuffer = Buffer.from("CACHED_VERSION_1_PDF");
      const getStoredSpy = vi
        .spyOn(pdfGenerator, "getStoredPdfBufferByKey")
        .mockReturnValue(dummyBuffer);
      const generateSpy = vi.spyOn(pdfGenerator, "generateCertificatePdf");

      const result = await service.getCertificatePdf(mockCert.id);

      expect(result.fromCache).toBe(true);
      expect(result.buffer).toBe(dummyBuffer);
      expect(getStoredSpy).toHaveBeenCalledWith(
        `cert_${mockCert.id}_v${mockCert.version}`,
      );
      expect(generateSpy).not.toHaveBeenCalled();
    });

    it("should generate under semaphore and persist with id and version key when cache misses", async () => {
      vi.spyOn(pdfGenerator, "getStoredPdfBufferByKey").mockReturnValue(null);
      const generatedBuffer = Buffer.from("NEWLY_RENDERED_PDF");
      const generateSpy = vi
        .spyOn(pdfGenerator, "generateCertificatePdf")
        .mockResolvedValue({
          pdfPath: `/uploads/certificates/cert_${mockCert.id}_v1.pdf`,
          pdfBuffer: generatedBuffer,
        });
      const saveSpy = vi
        .spyOn(pdfGenerator, "savePdfBufferByKey")
        .mockReturnValue("");

      const result = await service.getCertificatePdf(mockCert.id);

      expect(result.fromCache).toBe(false);
      expect(result.buffer).toBe(generatedBuffer);
      expect(generateSpy).toHaveBeenCalled();
      expect(saveSpy).toHaveBeenCalledWith(
        `cert_${mockCert.id}_v${mockCert.version}`,
        generatedBuffer,
      );
    });
  });

  describe("5. Concurrency Limiter (Semaphore)", () => {
    it("should limit concurrent execution to the configured max limit", async () => {
      const semaphore = new Semaphore(2);
      let concurrentActive = 0;
      let maxSeen = 0;

      const task = async () => {
        return semaphore.runExclusive(async () => {
          concurrentActive++;
          if (concurrentActive > maxSeen) {
            maxSeen = concurrentActive;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
          concurrentActive--;
        });
      };

      await Promise.all([task(), task(), task(), task(), task()]);
      expect(maxSeen).toBeLessThanOrEqual(2);
    });
  });

  describe("6. Throttler Rate Limiting (Burst of 30 requests)", () => {
    it("should reject requests exceeding the throttler limit with 429 Too Many Requests", async () => {
      // In-memory Redis mockup storage simulating ThrottlerStorage
      const storage = new ThrottlerStorageRedisService();
      const mockReflector: any = {
        getAllAndOverride: vi.fn((key: string) => {
          if (key === "THROTTLER:THROTTLE") {
            return {
              ip: { limit: 15, ttl: 60000 },
              default: { limit: 15, ttl: 60000 },
            };
          }
          return undefined;
        }),
      };

      const guard = new RateLimitGuard(
        {
          throttlers: [{ name: "ip", ttl: 60000, limit: 15 }],
        } as any,
        storage,
        mockReflector,
      );

      const clientIp = "198.51.100.42";
      let rejected429Count = 0;
      let acceptedCount = 0;

      // Burst of 30 requests from the same IP
      for (let i = 0; i < 30; i++) {
        const mockContext: any = {
          switchToHttp: () => ({
            getRequest: () => ({
              headers: { "x-forwarded-for": clientIp },
              ip: clientIp,
              body: {},
              query: {},
            }),
            getResponse: () => ({
              setHeader: vi.fn(),
              header: vi.fn(),
            }),
          }),
          getHandler: () => controller.downloadPdfById,
          getClass: () => CertificateController,
        };

        try {
          const allowed = await guard.canActivate(mockContext);
          if (allowed) acceptedCount++;
        } catch (err: any) {
          if (err?.status === 429 || err?.name === "ThrottlerException") {
            rejected429Count++;
          }
        }
      }

      // First 15 should pass, remaining 15 in burst of 30 must get 429
      expect(acceptedCount).toBe(15);
      expect(rejected429Count).toBe(15);
    });
  });

  describe("7. S3 Pre-Signed Certificate PDF Download Redirect", () => {
    it("should redirect authorized download to S3 pre-signed URL when StorageService has s3 active", async () => {
      const mockStorage: any = {
        isS3Active: vi.fn().mockReturnValue(true),
        exists: vi.fn().mockResolvedValue(true),
        getPresignedDownloadUrl: vi
          .fn()
          .mockResolvedValue(
            "https://s3.example.com/assunnah-uploads/certificates/cert_cert-uuid-12345_v1.pdf?X-Amz-Signature=abc",
          ),
        putObject: vi.fn(),
        getLocalBaseDir: vi.fn().mockReturnValue("/tmp/test-cert-uploads"),
      };

      const s3Service = new CertificateService(
        mockPrisma,
        pdfGenerator,
        mockStorage,
      );
      const s3Controller = new CertificateController(
        s3Service,
        mockDeviceSessionService,
      );

      const adminToken = jwt.sign(
        { sub: "admin-1", role: "super_admin" },
        JWT_SECRET,
      );
      const mockReq: any = {
        headers: { authorization: `Bearer ${adminToken}` },
        cookies: {},
      };
      const mockRes: any = {
        setHeader: vi.fn(),
        send: vi.fn(),
        redirect: vi.fn(),
      };

      await s3Controller.downloadPdfById(
        mockCert.id,
        undefined,
        mockReq,
        mockRes,
      );

      expect(mockStorage.exists).toHaveBeenCalledWith(
        `certificates/cert_${mockCert.id}_v${mockCert.version}.pdf`,
      );
      expect(mockStorage.getPresignedDownloadUrl).toHaveBeenCalledWith(
        `certificates/cert_${mockCert.id}_v${mockCert.version}.pdf`,
        expect.objectContaining({
          filename: `${mockCert.certificateNumber}.pdf`,
          disposition: "inline",
        }),
      );
      expect(mockRes.redirect).toHaveBeenCalledWith(
        302,
        expect.stringContaining("X-Amz-Signature=abc"),
      );
      expect(mockRes.send).not.toHaveBeenCalled();
    });
  });
});
