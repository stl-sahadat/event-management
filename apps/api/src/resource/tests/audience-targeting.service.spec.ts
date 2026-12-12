// Module: Audience Targeting Service Unit Tests
// Purpose: Test profile authorization rules across category, district, and event affiliations
// Key Features: Mocked Prisma queries, multi-criteria validation, edge cases (empty criteria, inactive profiles)

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudienceTargetingService } from '../audience-targeting.service';
import { ForbiddenException } from '@nestjs/common';

describe('AudienceTargetingService', () => {
  let service: AudienceTargetingService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
    };
    service = new AudienceTargetingService(mockPrisma);
  });

  const baseProfile = {
    id: 'prof-1',
    category: 'PARTNER',
    status: 'ACTIVE',
    districtId: 'dist-dhaka',
    district: { id: 'dist-dhaka', name: 'Dhaka' },
    submissions: [
      {
        formVersion: {
          formDefinition: { eventId: 'event-ramadan-2026' },
        },
      },
    ],
    checkIns: [{ eventId: 'event-dhaka-conference' }],
  };

  it('should authorize any active profile when audience criteria is empty or undefined', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {});
    expect(result.authorized).toBe(true);

    const resultNull = await service.isProfileAuthorized('prof-1', null);
    expect(resultNull.authorized).toBe(true);
  });

  it('should reject when profile does not exist', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(null);

    const result = await service.isProfileAuthorized('non-existent', {});
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('does not exist');
  });

  it('should reject when profile is inactive or suspended', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      ...baseProfile,
      status: 'SUSPENDED',
    });

    const result = await service.isProfileAuthorized('prof-1', {});
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('not active');
  });

  it('should authorize when profile category matches allowed categories', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      categories: ['PARTNER', 'STAFF'],
    });
    expect(result.authorized).toBe(true);
  });

  it('should reject when profile category does not match allowed categories', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile); // category is PARTNER

    const result = await service.isProfileAuthorized('prof-1', {
      categories: ['STAFF'],
    });
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('not in allowed categories');
  });

  it('should authorize when profile district matches allowed districtIds', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      districtIds: ['dist-dhaka', 'dist-chittagong'],
    });
    expect(result.authorized).toBe(true);
  });

  it('should reject when profile district does not match allowed districtIds', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      districtIds: ['dist-sylhet', 'dist-khulna'],
    });
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('not in allowed districts');
  });

  it('should authorize when profile participated in specified event via submission', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      eventIds: ['event-ramadan-2026'],
    });
    expect(result.authorized).toBe(true);
  });

  it('should authorize when profile participated in specified event via checkIn', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      eventIds: ['event-dhaka-conference'],
    });
    expect(result.authorized).toBe(true);
  });

  it('should reject when profile has no participation in specified events', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    const result = await service.isProfileAuthorized('prof-1', {
      eventIds: ['event-unrelated'],
    });
    expect(result.authorized).toBe(false);
    expect(result.reason).toContain('not registered or participated');
  });

  it('should enforce multi-criteria: all specified criteria must be satisfied', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    // Matching category, district, and event
    const successResult = await service.isProfileAuthorized('prof-1', {
      categories: ['PARTNER'],
      districtIds: ['dist-dhaka'],
      eventIds: ['event-ramadan-2026'],
    });
    expect(successResult.authorized).toBe(true);

    // Matching category and district, but wrong event
    const failResult = await service.isProfileAuthorized('prof-1', {
      categories: ['PARTNER'],
      districtIds: ['dist-dhaka'],
      eventIds: ['event-wrong'],
    });
    expect(failResult.authorized).toBe(false);
  });

  it('assertProfileAuthorized throws ForbiddenException when unauthorized', async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(baseProfile);

    await expect(
      service.assertProfileAuthorized('prof-1', { categories: ['STAFF'] }),
    ).rejects.toThrow(ForbiddenException);
  });
});
