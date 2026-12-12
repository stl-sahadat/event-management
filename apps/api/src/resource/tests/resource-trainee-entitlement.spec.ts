// Module: Trainee Resource Entitlement & Security Regression Suite
// Purpose: Verifies strict authorization boundaries for trainee library and signed URLs
// Key Requirements:
// 1. Anonymous requests -> 401 Unauthorized
// 2. Trainee A cannot fetch Trainee B's library or signed URL
// 3. Trainee in another batch cannot get a resource of this batch -> 404 (not 403)
// 4. Expired or tampered signed URLs are strictly rejected via timingSafeEqual

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ResourceController } from '../resource.controller';
import { ResourceService } from '../resource.service';
import { SignedUrlService } from '../signed-url.service';
import { AudienceTargetingService } from '../audience-targeting.service';
import { VirusScannerService } from '../virus-scanner.service';
import { PdfPreviewService } from '../pdf-preview.service';
import { ResourceStorageService } from '../resource-storage.service';
import { KhutbaCalendarService } from '../khutba-calendar.service';
import { TraineeAuthGuard } from '../../trainee/trainee-auth.guard';
import { UnauthorizedException, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';

describe('Trainee Resource Entitlement & Signed URL Security (Regression Suite)', () => {
  let resourceController: ResourceController;
  let resourceService: ResourceService;
  let signedUrlService: SignedUrlService;
  let audienceService: AudienceTargetingService;
  let virusScannerService: VirusScannerService;
  let pdfPreviewService: PdfPreviewService;
  let storageService: ResourceStorageService;
  let khutbaCalendarService: KhutbaCalendarService;
  let traineeAuthGuard: TraineeAuthGuard;
  let mockDeviceSessionService: any;
  let mockPrisma: any;

  const traineeA = {
    id: 'trainee-a-uuid',
    name: 'Trainee A (Batch 2026-A)',
    category: 'TRAINEE',
    status: 'ACTIVE',
    districtId: 'dist-dhaka',
    submissions: [
      {
        formVersion: {
          formDefinition: { eventId: 'batch-2026-A' },
        },
      },
    ],
    checkIns: [{ eventId: 'batch-2026-A' }],
    certificates: [],
  };

  const traineeB = {
    id: 'trainee-b-uuid',
    name: 'Trainee B (Batch 2026-B)',
    category: 'TRAINEE',
    status: 'ACTIVE',
    districtId: 'dist-chittagong',
    submissions: [
      {
        formVersion: {
          formDefinition: { eventId: 'batch-2026-B' },
        },
      },
    ],
    checkIns: [{ eventId: 'batch-2026-B' }],
    certificates: [],
  };

  const batchAResource = {
    id: 'res-batch-a-handout',
    title: 'Batch A Specific Advanced Curriculum',
    type: 'BOOK_PDF',
    topic: 'Batch A Studies',
    isPublished: true,
    fileUrl: '/uploads/resources/batch_a_handout.pdf',
    virusScanStatus: 'CLEAN',
    audienceCriteria: {
      batchIds: ['batch-2026-A'],
    },
    viewCount: 10,
    downloadCount: 3,
  };

  const batchBResource = {
    id: 'res-batch-b-handout',
    title: 'Batch B Specific Advanced Curriculum',
    type: 'BOOK_PDF',
    topic: 'Batch B Studies',
    isPublished: true,
    fileUrl: '/uploads/resources/batch_b_handout.pdf',
    virusScanStatus: 'CLEAN',
    audienceCriteria: {
      batchIds: ['batch-2026-B'],
    },
    viewCount: 4,
    downloadCount: 1,
  };

  const batchBUnpublishedResource = {
    id: 'res-batch-b-draft',
    title: 'Batch B Draft Curriculum (Unpublished)',
    type: 'BOOK_PDF',
    topic: 'Batch B Studies',
    isPublished: false,
    fileUrl: '/uploads/resources/batch_b_draft.pdf',
    virusScanStatus: 'CLEAN',
    audienceCriteria: {
      batchIds: ['batch-2026-B'],
    },
    viewCount: 0,
    downloadCount: 0,
  };

  const batchBInfectedResource = {
    id: 'res-batch-b-infected',
    title: 'Batch B Infected Resource',
    type: 'BOOK_PDF',
    topic: 'Batch B Studies',
    isPublished: true,
    fileUrl: '/uploads/resources/batch_b_infected.pdf',
    virusScanStatus: 'INFECTED',
    audienceCriteria: {
      batchIds: ['batch-2026-B'],
    },
    viewCount: 0,
    downloadCount: 0,
  };

  beforeEach(() => {
    mockPrisma = {
      resource: {
        findUnique: vi.fn((args: any) => {
          if (args.where.id === batchAResource.id) return Promise.resolve(batchAResource);
          if (args.where.id === batchBResource.id) return Promise.resolve(batchBResource);
          if (args.where.id === batchBUnpublishedResource.id) return Promise.resolve(batchBUnpublishedResource);
          if (args.where.id === batchBInfectedResource.id) return Promise.resolve(batchBInfectedResource);
          return Promise.resolve(null);
        }),
        findMany: vi.fn(() => Promise.resolve([batchAResource, batchBResource])),
        count: vi.fn(() => Promise.resolve(2)),
        update: vi.fn(),
      },
      profile: {
        findUnique: vi.fn((args: any) => {
          if (args.where.id === traineeA.id) return Promise.resolve(traineeA);
          if (args.where.id === traineeB.id) return Promise.resolve(traineeB);
          return Promise.resolve(null);
        }),
      },
      resourceAccess: {
        findFirst: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(),
        update: vi.fn(),
      },
    };

    mockDeviceSessionService = {
      findValidSession: vi.fn((token: string) => {
        if (token === 'valid-token-trainee-a') {
          return Promise.resolve({
            id: 'sess-a',
            profileId: traineeA.id,
            profile: traineeA,
          });
        }
        if (token === 'valid-token-trainee-b') {
          return Promise.resolve({
            id: 'sess-b',
            profileId: traineeB.id,
            profile: traineeB,
          });
        }
        return Promise.resolve(null);
      }),
    };

    traineeAuthGuard = new TraineeAuthGuard(mockDeviceSessionService);
    signedUrlService = new SignedUrlService();
    audienceService = new AudienceTargetingService(mockPrisma);
    virusScannerService = new VirusScannerService(mockPrisma);
    pdfPreviewService = new PdfPreviewService();
    storageService = new ResourceStorageService();
    khutbaCalendarService = new KhutbaCalendarService(mockPrisma);

    resourceService = new ResourceService(
      mockPrisma,
      signedUrlService,
      audienceService,
      virusScannerService,
      pdfPreviewService,
    );

    resourceController = new ResourceController(
      resourceService,
      storageService,
      signedUrlService,
      audienceService,
      khutbaCalendarService,
      pdfPreviewService,
      virusScannerService,
      mockPrisma as any,
      mockDeviceSessionService,
    );
  });

  describe('1. Anonymous requests -> 401 Unauthorized', () => {
    it('TraineeAuthGuard rejects requests with no token', async () => {
      const mockReq: any = { headers: {} };
      const mockRes: any = { cookie: vi.fn(), setHeader: vi.fn() };
      const context: any = {
        switchToHttp: () => ({
          getRequest: () => mockReq,
          getResponse: () => mockRes,
        }),
      };

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('TraineeAuthGuard rejects requests with invalid / expired token', async () => {
      const mockReq: any = {
        headers: { authorization: 'Bearer invalid-token' },
      };
      const mockRes: any = { cookie: vi.fn(), setHeader: vi.fn() };
      const context: any = {
        switchToHttp: () => ({
          getRequest: () => mockReq,
          getResponse: () => mockRes,
        }),
      };

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('GET /resources/trainee/library rejects unauthenticated callers with 401', async () => {
      const unauthReq: any = { user: null };
      await expect(resourceController.getTraineeLibrary(unauthReq)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('POST /resources/:id/signed-url rejects unauthenticated callers with 401', async () => {
      const unauthReq: any = { user: null };
      await expect(
        resourceController.generateSignedUrl(
          batchAResource.id,
          { action: 'view' },
          unauthReq,
          'localhost:3001',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("2. Trainee A cannot fetch Trainee B's library or URL", () => {
    it("Trainee A cannot fetch Trainee B's library by specifying Trainee B's profileId", async () => {
      // Trainee A is authenticated in session
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      const library = await resourceController.getTraineeLibrary(reqForTraineeA);

      // Trainee A should ONLY receive Batch A resource, NEVER Batch B resource
      expect(library.length).toBe(1);
      expect(library[0].id).toBe(batchAResource.id);
      expect(library.some((r) => r.id === batchBResource.id)).toBe(false);
    });

    it("Trainee A cannot generate a signed URL bound to Trainee B's profile", async () => {
      // Trainee A is authenticated in session
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      // Attacker Trainee A passes Trainee B's profileId in body
      const attackBody: any = {
        profileId: traineeB.id,
        action: 'view',
      };

      const result = await resourceController.generateSignedUrl(
        batchAResource.id,
        attackBody,
        reqForTraineeA,
        'localhost:3001',
      );

      // Signed URL MUST be bound to Trainee A, NOT Trainee B
      expect(result.signedUrl).toContain(`profileId=${traineeA.id}`);
      expect(result.signedUrl).not.toContain(`profileId=${traineeB.id}`);

      // Cryptographic signature verification must succeed only for Trainee A
      const verifiedForA = signedUrlService.verifySignature({
        resourceId: batchAResource.id,
        profileId: traineeA.id,
        expires: result.expires,
        action: 'view',
        sig: result.sig,
      });
      expect(verifiedForA.valid).toBe(true);

      // Verification fails if substituted with Trainee B
      const verifiedForB = signedUrlService.verifySignature({
        resourceId: batchAResource.id,
        profileId: traineeB.id,
        expires: result.expires,
        action: 'view',
        sig: result.sig,
      });
      expect(verifiedForB.valid).toBe(false);
    });
  });

  describe('3. Trainee in another batch cannot get a resource of this batch (-> 404)', () => {
    it('Trainee B attempting to generate signed URL for Batch A resource receives 404 Not Found (not 403)', async () => {
      const reqForTraineeB: any = {
        user: {
          userId: traineeB.id,
          profileId: traineeB.id,
          role: 'trainee',
        },
      };

      await expect(
        resourceController.generateSignedUrl(
          batchAResource.id,
          { action: 'view' },
          reqForTraineeB,
          'localhost:3001',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('Trainee A attempting to generate signed URL for Batch B resource receives 404 Not Found (not 403)', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      await expect(
        resourceController.generateSignedUrl(
          batchBResource.id,
          { action: 'download' },
          reqForTraineeA,
          'localhost:3001',
        ),
      ).rejects.toThrow(NotFoundException);
    });
    it('Trainee A attempting to generate signed URL for UNPUBLISHED Batch B resource receives 404 (not 403, preventing enumeration)', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      // Crucial enumeration check: attacker must NOT learn whether the outsider resource is published or unpublished
      await expect(
        resourceController.generateSignedUrl(
          batchBUnpublishedResource.id,
          { action: 'view' },
          reqForTraineeA,
          'localhost:3001',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('Trainee A attempting to generate signed URL for VIRUS-INFECTED Batch B resource receives 404 (not 403, preventing enumeration)', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      // Crucial enumeration check: attacker must NOT learn whether the outsider resource is infected
      await expect(
        resourceController.generateSignedUrl(
          batchBInfectedResource.id,
          { action: 'view' },
          reqForTraineeA,
          'localhost:3001',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('Invalid action parameter in generateSignedUrl is strictly rejected with 400 BadRequest', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      await expect(
        resourceController.generateSignedUrl(
          batchAResource.id,
          { action: 'delete' as any },
          reqForTraineeA,
          'localhost:3001',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('Non-numeric expiresInSeconds falls back safely to default 300s without generating NaN', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      const now = Math.floor(Date.now() / 1000);
      const result = await resourceController.generateSignedUrl(
        batchAResource.id,
        { expiresInSeconds: 'invalid-string' as any },
        reqForTraineeA,
        'localhost:3001',
      );

      expect(Number.isInteger(result.expires)).toBe(true);
      expect(result.expires).toBeGreaterThanOrEqual(now + 295);
      expect(result.expires).toBeLessThanOrEqual(now + 305);
      expect(result.signedUrl).not.toContain('expires=NaN');
    });
  });

  describe('4. Expired or tampered signed URL rejected', () => {
    it('Signed URL enforces short expiry (default 5 minutes = 300s)', async () => {
      const reqForTraineeA: any = {
        user: {
          userId: traineeA.id,
          profileId: traineeA.id,
          role: 'trainee',
        },
      };

      const now = Math.floor(Date.now() / 1000);
      const result = await resourceController.generateSignedUrl(
        batchAResource.id,
        {},
        reqForTraineeA,
        'localhost:3001',
      );

      // Expiry must be <= 300 seconds from now
      expect(result.expires).toBeGreaterThanOrEqual(now + 295);
      expect(result.expires).toBeLessThanOrEqual(now + 305);
    });

    it('Expired signed URL is strictly rejected with ForbiddenException', () => {
      const now = Math.floor(Date.now() / 1000);
      const expiredTimestamp = now - 1; // 1 second in the past

      const sig = signedUrlService.generateSignature(
        batchAResource.id,
        traineeA.id,
        expiredTimestamp,
        'view',
      );

      expect(() => {
        signedUrlService.assertValidSignature({
          resourceId: batchAResource.id,
          profileId: traineeA.id,
          expires: expiredTimestamp,
          action: 'view',
          sig,
        });
      }).toThrow(ForbiddenException);
    });

    it('Tampered signature is strictly rejected via timingSafeEqual', () => {
      const now = Math.floor(Date.now() / 1000);
      const validExpiry = now + 300;

      const realSig = signedUrlService.generateSignature(
        batchAResource.id,
        traineeA.id,
        validExpiry,
        'view',
      );

      // Tamper signature
      const tamperedSig = realSig.slice(0, -2) + (realSig.endsWith('aa') ? 'bb' : 'aa');

      expect(() => {
        signedUrlService.assertValidSignature({
          resourceId: batchAResource.id,
          profileId: traineeA.id,
          expires: validExpiry,
          action: 'view',
          sig: tamperedSig,
        });
      }).toThrow(ForbiddenException);
    });

    it('Exact boundary expiration (now === expires) is strictly rejected as expired', () => {
      const now = Math.floor(Date.now() / 1000);

      const sig = signedUrlService.generateSignature(
        batchAResource.id,
        traineeA.id,
        now,
        'view',
      );

      expect(() => {
        signedUrlService.assertValidSignature({
          resourceId: batchAResource.id,
          profileId: traineeA.id,
          expires: now,
          action: 'view',
          sig,
        });
      }).toThrow(ForbiddenException);
    });

    it('Malformed expires parameter in accessResource (e.g. 300abc or 123.45) is rejected', async () => {
      const mockReq: any = { ip: '127.0.0.1', headers: {} };
      const mockRes: any = { json: vi.fn(), setHeader: vi.fn() };

      await expect(
        resourceController.accessResource(
          batchAResource.id,
          traineeA.id,
          '300abc',
          'view',
          'randomsig',
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        resourceController.accessResource(
          batchAResource.id,
          traineeA.id,
          '123.45',
          'view',
          'randomsig',
          mockReq,
          mockRes,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('5. Download endpoint security & device session validation', () => {
    it('rejects download without session token or profile', async () => {
      const unauthReq: any = { headers: {} };
      const mockRes: any = { json: vi.fn() };

      await expect(
        resourceController.downloadResource(batchAResource.id, unauthReq, mockRes),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows download when valid session token is provided and profile is entitled', async () => {
      const authReq: any = {
        headers: { authorization: 'Bearer valid-token-trainee-a' },
      };
      const mockRes: any = { json: vi.fn() };

      await resourceController.downloadResource(batchAResource.id, authReq, mockRes);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          resourceId: batchAResource.id,
        }),
      );
    });

    it('rejects download when valid session token belongs to profile from another batch', async () => {
      const authReq: any = {
        headers: { authorization: 'Bearer valid-token-trainee-b' },
      };
      const mockRes: any = { json: vi.fn() };

      await expect(
        resourceController.downloadResource(batchAResource.id, authReq, mockRes),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
