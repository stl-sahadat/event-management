// Module: Resource Security Integration Tests
// Purpose: Proves strict audience boundary enforcement via HMAC-SHA256 signed expiring URLs
// Key Features: Acceptance gates verification, tamper resistance, expiry tests, audience targeting rejection, read/download tracking

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ResourceService } from '../resource.service';
import { SignedUrlService } from '../signed-url.service';
import { AudienceTargetingService } from '../audience-targeting.service';
import { VirusScannerService } from '../virus-scanner.service';
import { PdfPreviewService } from '../pdf-preview.service';
import { ResourceController } from '../resource.controller';
import { ResourceStorageService } from '../resource-storage.service';
import { KhutbaCalendarService } from '../khutba-calendar.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('Resource Security & Audience Boundary (Acceptance Gates)', () => {
  let resourceService: ResourceService;
  let signedUrlService: SignedUrlService;
  let audienceService: AudienceTargetingService;
  let virusScannerService: VirusScannerService;
  let pdfPreviewService: PdfPreviewService;
  let storageService: ResourceStorageService;
  let khutbaCalendarService: KhutbaCalendarService;
  let resourceController: ResourceController;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      resource: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
        findMany: vi.fn(),
      },
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      resourceAccess: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      notificationLog: {
        create: vi.fn(),
      },
      khutbaSchedule: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
    };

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
    );
  });

  const legitimateProfile = {
    id: 'prof-imam-10',
    category: 'STAFF',
    status: 'ACTIVE',
    districtId: 'dist-dhaka',
    district: { id: 'dist-dhaka', name: 'Dhaka' },
    submissions: [
      {
        formVersion: {
          formDefinition: { eventId: 'event-annual-khutba-2026' },
        },
      },
    ],
    checkIns: [],
  };

  const outsiderProfile = {
    id: 'prof-outsider-99',
    category: 'USER', // Outsider is USER, but resource requires STAFF
    status: 'ACTIVE',
    districtId: 'dist-khulna', // Different district
    submissions: [],
    checkIns: [],
  };

  const staffTargetedResource = {
    id: 'res-secret-khutba-55',
    title: 'Advanced Imam Guidelines & Friday Khutba Script',
    type: 'KHUTBA_PDF',
    topic: 'Fiqh of Jummah',
    isPublished: true,
    fileUrl: '/uploads/resources/khutba_advanced.pdf',
    virusScanStatus: 'CLEAN',
    audienceCriteria: {
      categories: ['STAFF'],
      districtIds: ['dist-dhaka'],
      eventIds: ['event-annual-khutba-2026'],
    },
    analytics: { views: 5, downloads: 2 },
    viewCount: 5,
    downloadCount: 2,
  };

  it('Gate 1: Intended audience profile with valid signed URL opens resource successfully (view action logs openedAt)', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);
    mockPrisma.resourceAccess.create.mockResolvedValue({ id: 'acc-1' });
    mockPrisma.resource.update.mockResolvedValue({
      ...staffTargetedResource,
      viewCount: 6,
    });

    // 1. Generate legitimate signed expiring URL
    const { sig, expires } = signedUrlService.generateSignedUrl({
      resourceId: staffTargetedResource.id,
      profileId: legitimateProfile.id,
      action: 'view',
      expiresInSeconds: 3600,
    });

    // 2. Verify signature passes
    signedUrlService.assertValidSignature({
      resourceId: staffTargetedResource.id,
      profileId: legitimateProfile.id,
      expires,
      action: 'view',
      sig,
    });

    // 3. Access resource
    const accessResult = await resourceService.accessResource(
      staffTargetedResource.id,
      legitimateProfile.id,
      'view',
      { ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' },
    );

    expect(accessResult.resource.id).toBe(staffTargetedResource.id);
    expect(mockPrisma.resourceAccess.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          profileId: legitimateProfile.id,
          resourceId: staffTargetedResource.id,
          openedAt: expect.any(Date),
        }),
      }),
    );
    expect(mockPrisma.resource.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: staffTargetedResource.id },
        data: expect.objectContaining({
          viewCount: { increment: 1 },
        }),
      }),
    );
  });

  it('Gate 2: Intended audience profile with download action logs downloadedAt and increments downloadCount', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);
    mockPrisma.resourceAccess.create.mockResolvedValue({ id: 'acc-2' });
    mockPrisma.resource.update.mockResolvedValue({
      ...staffTargetedResource,
      downloadCount: 3,
    });

    const accessResult = await resourceService.accessResource(
      staffTargetedResource.id,
      legitimateProfile.id,
      'download',
      { ipAddress: '192.168.1.1' },
    );

    expect(accessResult.resource.id).toBe(staffTargetedResource.id);
    expect(mockPrisma.resourceAccess.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          profileId: legitimateProfile.id,
          downloadedAt: expect.any(Date),
        }),
      }),
    );
    expect(mockPrisma.resource.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: staffTargetedResource.id },
        data: expect.objectContaining({
          downloadCount: { increment: 1 },
        }),
      }),
    );
  });

  it('Gate 3: Expired signature is strictly rejected with 403 Forbidden', () => {
    const expiredTime = Math.floor(Date.now() / 1000) - 30; // 30 seconds ago
    const sig = signedUrlService.generateSignature(
      staffTargetedResource.id,
      legitimateProfile.id,
      expiredTime,
      'view',
    );

    expect(() => {
      signedUrlService.assertValidSignature({
        resourceId: staffTargetedResource.id,
        profileId: legitimateProfile.id,
        expires: expiredTime,
        action: 'view',
        sig,
      });
    }).toThrow(ForbiddenException);
  });

  it('Gate 4: Tampered signature string is strictly rejected with 403 Forbidden', () => {
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const realSig = signedUrlService.generateSignature(
      staffTargetedResource.id,
      legitimateProfile.id,
      expires,
      'view',
    );
    const tamperedSig = realSig.substring(0, realSig.length - 4) + 'abcd';

    expect(() => {
      signedUrlService.assertValidSignature({
        resourceId: staffTargetedResource.id,
        profileId: legitimateProfile.id,
        expires,
        action: 'view',
        sig: tamperedSig,
      });
    }).toThrow(ForbiddenException);
  });

  it('Gate 5: Unauthorized outsider profile attempting access is strictly denied (403 Forbidden)', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(outsiderProfile);

    // Even if signature was forged or generated for outsider, audience check rejects
    await expect(
      resourceService.accessResource(
        staffTargetedResource.id,
        outsiderProfile.id,
        'view',
      ),
    ).rejects.toThrow(ForbiddenException);

    // Ensure access log was NEVER created
    expect(mockPrisma.resourceAccess.create).not.toHaveBeenCalled();
  });

  it('Gate 6: Virus-infected resource access is strictly denied (403 Forbidden)', async () => {
    const infectedResource = {
      ...staffTargetedResource,
      virusScanStatus: 'INFECTED',
    };
    mockPrisma.resource.findUnique.mockResolvedValue(infectedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);

    await expect(
      resourceService.accessResource(
        infectedResource.id,
        legitimateProfile.id,
        'download',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.resourceAccess.create).not.toHaveBeenCalled();
  });

  it('Analytics report computes unique readers and category/district demographics', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.resourceAccess.findMany.mockResolvedValue([
      {
        id: 'acc-1',
        profileId: 'p-1',
        openedAt: new Date(),
        downloadedAt: null,
        profile: {
          id: 'p-1',
          name: 'Imam Abdullah',
          mobile: '+8801711111111',
          category: 'STAFF',
          district: { name: 'Dhaka', nameBn: 'ঢাকা' },
        },
      },
      {
        id: 'acc-2',
        profileId: 'p-1',
        openedAt: null,
        downloadedAt: new Date(),
        profile: {
          id: 'p-1',
          name: 'Imam Abdullah',
          mobile: '+8801711111111',
          category: 'STAFF',
          district: { name: 'Dhaka', nameBn: 'ঢাকা' },
        },
      },
      {
        id: 'acc-3',
        profileId: 'p-2',
        openedAt: new Date(),
        downloadedAt: new Date(),
        profile: {
          id: 'p-2',
          name: 'Partner Tariq',
          mobile: '+8801811111111',
          category: 'PARTNER',
          district: { name: 'Chittagong', nameBn: 'চট্টগ্রাম' },
        },
      },
    ]);

    const analytics = await resourceService.getResourceAnalytics(staffTargetedResource.id);

    expect(analytics.resourceId).toBe(staffTargetedResource.id);
    expect(analytics.totalViews).toBe(staffTargetedResource.viewCount);
    expect(analytics.uniqueViewersCount).toBe(2); // p-1 and p-2 opened
    expect(analytics.uniqueDownloadersCount).toBe(2); // p-1 and p-2 downloaded
    expect(analytics.demographics.byCategory['STAFF']).toBe(2);
    expect(analytics.demographics.byCategory['PARTNER']).toBe(1);
    expect(analytics.recentAccessLogs.length).toBe(3);
  });

  it('Gate 7: Unpublished resource access is strictly denied (403 Forbidden)', async () => {
    const unpublishedResource = {
      ...staffTargetedResource,
      isPublished: false,
    };
    mockPrisma.resource.findUnique.mockResolvedValue(unpublishedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);

    await expect(
      resourceService.accessResource(
        unpublishedResource.id,
        legitimateProfile.id,
        'view',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPrisma.resourceAccess.create).not.toHaveBeenCalled();
    expect(mockPrisma.resourceAccess.update).not.toHaveBeenCalled();
  });

  it('Gate 8: Per-profile access tracking preserves openedAt when updating downloadedAt', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);

    const initialOpenedAt = new Date('2026-11-19T08:00:00.000Z');
    const existingLog = {
      id: 'acc-existing-1',
      profileId: legitimateProfile.id,
      resourceId: staffTargetedResource.id,
      openedAt: initialOpenedAt,
      downloadedAt: null,
    };

    // User already opened the file earlier
    mockPrisma.resourceAccess.findFirst.mockResolvedValue(existingLog);
    mockPrisma.resourceAccess.update.mockResolvedValue({
      ...existingLog,
      downloadedAt: new Date(),
    });

    await resourceService.accessResource(
      staffTargetedResource.id,
      legitimateProfile.id,
      'download',
    );

    expect(mockPrisma.resourceAccess.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: existingLog.id },
        data: expect.objectContaining({
          openedAt: initialOpenedAt,
          downloadedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('Gate 9: Signed URL generation endpoint strictly denies unauthorized profiles (404 Not Found)', async () => {
    mockPrisma.resource.findUnique.mockResolvedValue(staffTargetedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(outsiderProfile);

    await expect(
      resourceController.generateSignedUrl(
        staffTargetedResource.id,
        { action: 'view' },
        { user: { profileId: outsiderProfile.id, userId: outsiderProfile.id } } as any,
        'localhost:3001',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('Gate 10: Signed URL generation endpoint rejects virus-infected or unpublished resources (403 Forbidden)', async () => {
    const infectedResource = { ...staffTargetedResource, virusScanStatus: 'INFECTED' };
    mockPrisma.resource.findUnique.mockResolvedValue(infectedResource);
    mockPrisma.profile.findUnique.mockResolvedValue(legitimateProfile);

    await expect(
      resourceController.generateSignedUrl(
        infectedResource.id,
        { action: 'view' },
        { user: { profileId: legitimateProfile.id, userId: legitimateProfile.id } } as any,
        'localhost:3001',
      ),
    ).rejects.toThrow(ForbiddenException);

    const unpublishedResource = { ...staffTargetedResource, isPublished: false };
    mockPrisma.resource.findUnique.mockResolvedValue(unpublishedResource);

    await expect(
      resourceController.generateSignedUrl(
        unpublishedResource.id,
        { action: 'view' },
        { user: { profileId: legitimateProfile.id, userId: legitimateProfile.id } } as any,
        'localhost:3001',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
