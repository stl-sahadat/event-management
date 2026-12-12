// Module: Profile Merge Integrity Regression Suite
// Purpose: Tests for transactional merge, certificate preservation, soft-delete, dry-run simulation, and collision handling
// Key Features: Atomic rollback verification, unique-constraint collision detection, zero data loss

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileService } from '../profile.service';
import { ProfileController } from '../profile.controller';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('Profile Merge Integrity & Certificate Preservation', () => {
  let service: ProfileService;
  let controller: ProfileController;
  let prisma: any;
  let audit: any;
  let otpService: any;

  beforeEach(() => {
    prisma = {
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        count: vi.fn(),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      checkIn: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      formSubmission: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      deviceSession: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      magicLink: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      resourceAccess: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      mobileChangeRequest: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation(async (cb: any) => {
        if (typeof cb === 'function') {
          return cb(prisma);
        }
        return Promise.all(cb);
      }),
    };

    audit = {
      logAction: vi.fn().mockResolvedValue(undefined),
    };

    otpService = {
      sendOtp: vi.fn().mockResolvedValue({ message: 'OTP sent' }),
      verifyOtp: vi.fn().mockResolvedValue({ verified: true }),
    };

    service = new ProfileService(prisma, audit, otpService);
    controller = new ProfileController(service);
  });

  describe('1. Certificate Preservation Across Merge', () => {
    it('should reassign all non-conflicting certificates to target so target leaves with all certificates', async () => {
      const sourceProfile = {
        id: 'source-p-1',
        mobile: '+8801711111111',
        total_points: 30,
        stars: 2,
        metadata: {},
      };
      const targetProfile = {
        id: 'target-p-2',
        mobile: '+8801722222222',
        total_points: 70,
        stars: 4,
        metadata: {},
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      // Source has 2 certificates (for Event A and Event B)
      const sourceCerts = [
        { id: 'cert-src-1', eventId: 'event-A', certificateNumber: 'CERT-A', eventTitle: 'Workshop A' },
        { id: 'cert-src-2', eventId: 'event-B', certificateNumber: 'CERT-B', eventTitle: 'Workshop B' },
      ];
      // Target already has 1 certificate (for Event C)
      const targetCerts = [
        { id: 'cert-tgt-1', eventId: 'event-C', certificateNumber: 'CERT-C', eventTitle: 'Workshop C' },
      ];

      prisma.certificate.findMany
        .mockResolvedValueOnce(sourceCerts) // source
        .mockResolvedValueOnce(targetCerts); // target

      const result = await service.mergeProfiles(
        '01711111111',
        '01722222222',
        'admin-user-1',
      );

      expect(result.success).toBe(true);
      expect(result.counts.certificates).toBe(2);
      expect(result.conflicts).toHaveLength(0);

      // Both source certificates reassigned to target profile
      expect(prisma.certificate.update).toHaveBeenCalledWith({
        where: { id: 'cert-src-1' },
        data: { profileId: 'target-p-2' },
      });
      expect(prisma.certificate.update).toHaveBeenCalledWith({
        where: { id: 'cert-src-2' },
        data: { profileId: 'target-p-2' },
      });

      // No certificates deleted
      expect(prisma.certificate.delete).not.toHaveBeenCalled();

      // Source profile soft-deleted (NOT deleted)
      expect(prisma.profile.delete).not.toHaveBeenCalled();
      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: 'source-p-1' },
        data: expect.objectContaining({
          status: 'INACTIVE',
          mergedIntoId: 'target-p-2',
          mergedAt: expect.any(Date),
          deletedAt: expect.any(Date),
        }),
      });
    });
  });

  describe('2. Atomic Transaction Rollback on Mid-Operation Failure', () => {
    it('should abort and rollback if an error occurs midway through the merge transaction', async () => {
      const sourceProfile = {
        id: 'source-p-1',
        mobile: '+8801711111111',
        total_points: 10,
        stars: 1,
      };
      const targetProfile = {
        id: 'target-p-2',
        mobile: '+8801722222222',
        total_points: 20,
        stars: 2,
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      prisma.certificate.findMany
        .mockResolvedValueOnce([{ id: 'cert-1', eventId: 'ev-1' }])
        .mockResolvedValueOnce([]);

      // Simulate mid-transaction database failure on certificate update
      prisma.certificate.update.mockRejectedValueOnce(
        new Error('PostgreSQL deadlock or constraint error midway'),
      );

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-user-1'),
      ).rejects.toThrow('PostgreSQL deadlock or constraint error midway');

      // Audit log must NOT be written when transaction fails
      expect(audit.logAction).not.toHaveBeenCalled();

      // Source profile must NOT be marked inactive if rollback occurs
      expect(prisma.profile.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'source-p-1' } }),
      );
    });
  });

  describe('3. Dry Run Simulation Mode', () => {
    it('should return simulated counts and conflicts without mutating the database or writing audit log', async () => {
      const sourceProfile = {
        id: 'source-p-1',
        mobile: '+8801711111111',
        total_points: 50,
        stars: 2,
      };
      const targetProfile = {
        id: 'target-p-2',
        mobile: '+8801722222222',
        total_points: 50,
        stars: 3,
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      // Source and target have a certificate collision on event-X
      prisma.certificate.findMany
        .mockResolvedValueOnce([
          { id: 'sc-1', eventId: 'event-X', certificateNumber: 'CERT-SRC-X', eventTitle: 'Event X' },
          { id: 'sc-2', eventId: 'event-Y', certificateNumber: 'CERT-SRC-Y', eventTitle: 'Event Y' },
        ])
        .mockResolvedValueOnce([
          { id: 'tc-1', eventId: 'event-X', certificateNumber: 'CERT-TGT-X', eventTitle: 'Event X' },
        ]);

      // Check-ins: duplicate on event-X
      prisma.checkIn.findMany
        .mockResolvedValueOnce([{ id: 'chk-s', eventId: 'event-X' }])
        .mockResolvedValueOnce([{ id: 'chk-t', eventId: 'event-X' }]);

      prisma.deviceSession.findMany.mockResolvedValueOnce([{ id: 'ds-1' }, { id: 'ds-2' }]);
      prisma.magicLink.findMany.mockResolvedValueOnce([{ id: 'ml-1' }]);
      prisma.resourceAccess.findMany.mockResolvedValueOnce([{ id: 'ra-1' }]);
      prisma.mobileChangeRequest.findMany.mockResolvedValueOnce([]);

      const result = await service.mergeProfiles(
        '01711111111',
        '01722222222',
        'admin-user-1',
        true, // dryRun: true
      );

      expect(result.dryRun).toBe(true);
      expect(result.success).toBe(true);
      expect(result.sourceId).toBe('source-p-1');
      expect(result.targetId).toBe('target-p-2');

      // Counts what WOULD move
      expect(result.counts).toEqual({
        certificates: 1, // sc-2 moves, sc-1 collides
        submissions: 0,
        checkIns: 0, // chk-s collides
        deviceSessions: 2,
        magicLinks: 1,
        resourceAccesses: 1,
        mobileChangeRequests: 0,
      });

      // Conflicts detected
      expect(result.conflicts).toHaveLength(2);
      expect(result.conflicts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'CERTIFICATE_EVENT_COLLISION',
            table: 'Certificate',
            sourceRecordId: 'sc-1',
            targetRecordId: 'tc-1',
            identifier: 'event-X',
          }),
          expect.objectContaining({
            type: 'CHECKIN_EVENT_COLLISION',
            table: 'CheckIn',
            sourceRecordId: 'chk-s',
            targetRecordId: 'chk-t',
            identifier: 'event-X',
          }),
        ]),
      );

      // Verify ZERO database mutations
      expect(prisma.profile.update).not.toHaveBeenCalled();
      expect(prisma.profile.delete).not.toHaveBeenCalled();
      expect(prisma.certificate.update).not.toHaveBeenCalled();
      expect(prisma.checkIn.update).not.toHaveBeenCalled();
      expect(prisma.deviceSession.updateMany).not.toHaveBeenCalled();
      expect(prisma.magicLink.updateMany).not.toHaveBeenCalled();
      expect(prisma.resourceAccess.updateMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(audit.logAction).not.toHaveBeenCalled();
    });
  });

  describe('4. Unique-Constraint Collisions & Resolution Rules', () => {
    it('should detect certificate, check-in, and submission collisions, preserve target, retain source, and report all', async () => {
      const sourceProfile = {
        id: 'source-p-1',
        mobile: '+8801711111111',
        total_points: 40,
        stars: 3,
        metadata: { a: 1 },
      };
      const targetProfile = {
        id: 'target-p-2',
        mobile: '+8801722222222',
        total_points: 60,
        stars: 3,
        metadata: { b: 2 },
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      // 1. Certificate collision on event-1, non-collision on event-2
      prisma.certificate.findMany
        .mockResolvedValueOnce([
          { id: 'sc-1', eventId: 'event-1', certificateNumber: 'C-SRC-1', eventTitle: 'Event 1' },
          { id: 'sc-2', eventId: 'event-2', certificateNumber: 'C-SRC-2', eventTitle: 'Event 2' },
        ])
        .mockResolvedValueOnce([
          { id: 'tc-1', eventId: 'event-1', certificateNumber: 'C-TGT-1', eventTitle: 'Event 1' },
        ]);

      // 2. Check-in collision on event-1, non-collision on event-3
      prisma.checkIn.findMany
        .mockResolvedValueOnce([
          { id: 'chk-s1', eventId: 'event-1', checkInTime: new Date('2026-01-01') },
          { id: 'chk-s2', eventId: 'event-3', checkInTime: new Date('2026-01-03') },
        ])
        .mockResolvedValueOnce([
          { id: 'chk-t1', eventId: 'event-1', checkInTime: new Date('2026-01-01') },
        ]);

      // 3. FormSubmission collision on event-1, non-collision on event-4
      prisma.formSubmission.findMany
        .mockResolvedValueOnce([
          {
            id: 'sub-s1',
            formVersionId: 'fv-1',
            createdAt: new Date(),
            formVersion: { formDefinition: { eventId: 'event-1' } },
          },
          {
            id: 'sub-s2',
            formVersionId: 'fv-4',
            createdAt: new Date(),
            formVersion: { formDefinition: { eventId: 'event-4' } },
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'sub-t1',
            formVersionId: 'fv-1',
            createdAt: new Date(),
            formVersion: { formDefinition: { eventId: 'event-1' } },
          },
        ]);

      const result = await service.mergeProfiles(
        '01711111111',
        '01722222222',
        'admin-user-1',
      );

      expect(result.success).toBe(true);

      // Conflicts list must record all three collisions
      expect(result.conflicts).toHaveLength(3);
      expect(result.conflicts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'CERTIFICATE_EVENT_COLLISION',
            table: 'Certificate',
            sourceRecordId: 'sc-1',
            targetRecordId: 'tc-1',
            resolution: expect.stringContaining('Target certificate preserved'),
          }),
          expect.objectContaining({
            type: 'CHECKIN_EVENT_COLLISION',
            table: 'CheckIn',
            sourceRecordId: 'chk-s1',
            targetRecordId: 'chk-t1',
            resolution: expect.stringContaining('Target check-in preserved'),
          }),
          expect.objectContaining({
            type: 'FORM_SUBMISSION_EVENT_COLLISION',
            table: 'FormSubmission',
            sourceRecordId: 'sub-s1',
            targetRecordId: 'sub-t1',
            resolution: expect.stringContaining('Target submission preserved'),
          }),
        ]),
      );

      // Verify non-colliding records WERE reassigned to target
      expect(prisma.certificate.update).toHaveBeenCalledWith({
        where: { id: 'sc-2' },
        data: { profileId: 'target-p-2' },
      });
      expect(prisma.checkIn.update).toHaveBeenCalledWith({
        where: { id: 'chk-s2' },
        data: { profileId: 'target-p-2' },
      });
      expect(prisma.formSubmission.update).toHaveBeenCalledWith({
        where: { id: 'sub-s2' },
        data: { profileId: 'target-p-2' },
      });

      // Verify colliding records were NOT updated to target profile (avoiding unique violation)
      expect(prisma.certificate.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'sc-1' } }),
      );
      expect(prisma.checkIn.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'chk-s1' } }),
      );
      expect(prisma.formSubmission.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'sub-s1' } }),
      );

      // Verify audit log received full details
      expect(audit.logAction).toHaveBeenCalledWith(
        'admin-user-1',
        'MERGE_PROFILES',
        expect.objectContaining({
          sourceId: 'source-p-1',
          targetId: 'target-p-2',
          counts: {
            certificates: 1,
            submissions: 1,
            checkIns: 1,
            deviceSessions: 0,
            magicLinks: 0,
            resourceAccesses: 0,
            mobileChangeRequests: 0,
          },
          conflicts: result.conflicts,
        }),
      );
    });
  });

  describe('5. Merge Guard Invariants', () => {
    it('should reject merge if source profile has already been merged into another profile', async () => {
      prisma.profile.findUnique.mockResolvedValueOnce({
        id: 'source-p-1',
        mobile: '+8801711111111',
        mergedIntoId: 'target-p-previous',
      });

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject merge if source profile is soft-deleted or inactive', async () => {
      prisma.profile.findUnique.mockResolvedValueOnce({
        id: 'source-p-1',
        mobile: '+8801711111111',
        deletedAt: new Date(),
        status: 'INACTIVE',
      });

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject merge if target profile has already been merged into another profile', async () => {
      prisma.profile.findUnique
        .mockResolvedValueOnce({ id: 'source-p-1', mobile: '+8801711111111' })
        .mockResolvedValueOnce({ id: 'target-p-2', mobile: '+8801722222222', mergedIntoId: 'other-profile' });

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject merge if target profile is soft-deleted or inactive', async () => {
      prisma.profile.findUnique
        .mockResolvedValueOnce({ id: 'source-p-1', mobile: '+8801711111111' })
        .mockResolvedValueOnce({ id: 'target-p-2', mobile: '+8801722222222', deletedAt: new Date(), status: 'INACTIVE' });

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject merge when sourceMobile and targetMobile normalize to the same number', async () => {
      await expect(
        service.mergeProfiles('01712345678', '+8801712345678', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject merge with BadRequestException when mobile format is invalid', async () => {
      await expect(
        service.mergeProfiles('invalid-mobile', '01722222222', 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should abort merge if concurrent operation marked source profile merged inside transaction', async () => {
      const sourceProfile = { id: 'source-p-1', mobile: '+8801711111111', total_points: 0, stars: 0 };
      const targetProfile = { id: 'target-p-2', mobile: '+8801722222222', total_points: 0, stars: 0 };

      // Initial read: both valid
      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile)
        // Inside transaction re-verification: source was merged concurrently!
        .mockResolvedValueOnce({ ...sourceProfile, mergedIntoId: 'other-target' });

      await expect(
        service.mergeProfiles('01711111111', '01722222222', 'admin-1'),
      ).rejects.toThrow('Source profile has already been deleted or merged');
    });

    it('should preserve red_flag, name, districtId and flatten previous merges', async () => {
      const sourceProfile = {
        id: 'source-p-1',
        mobile: '+8801711111111',
        name: 'Source Name',
        districtId: 'district-xyz',
        red_flag: true, // Flagged bad actor!
        total_points: 10,
        stars: 2,
      };
      const targetProfile = {
        id: 'target-p-2',
        mobile: '+8801722222222',
        name: null,
        districtId: null,
        red_flag: false,
        total_points: 20,
        stars: 3,
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      prisma.profile.updateMany = vi.fn().mockResolvedValue({ count: 1 });

      await service.mergeProfiles('01711111111', '01722222222', 'admin-1');

      // Target profile receives red_flag, name, districtId, merged points and max stars
      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: 'target-p-2' },
        data: expect.objectContaining({
          name: 'Source Name',
          districtId: 'district-xyz',
          red_flag: true,
          total_points: 30,
          stars: 3,
        }),
      });

      // Flatten chained merges
      expect(prisma.profile.updateMany).toHaveBeenCalledWith({
        where: { mergedIntoId: 'source-p-1' },
        data: { mergedIntoId: 'target-p-2' },
      });
    });
  });

  describe('6. Controller DTO & dryRun Integration', () => {
    it('should pass dryRun parameter from controller DTO to service', async () => {
      const spy = vi.spyOn(service, 'mergeProfiles').mockResolvedValueOnce({
        success: true,
        dryRun: true,
        message: 'Dry run completed',
        sourceId: 'src-1',
        targetId: 'tgt-1',
        counts: {} as any,
        conflicts: [],
      });

      const res = await controller.mergeProfiles(
        { user: { userId: 'admin-super' } },
        { sourceMobile: '01711111111', targetMobile: '01722222222', dryRun: true },
      );

      expect(spy).toHaveBeenCalledWith(
        '01711111111',
        '01722222222',
        'admin-super',
        true,
      );
      expect(res.dryRun).toBe(true);
    });

    it('should safely treat string "false" as dryRun: false instead of truthy', async () => {
      const spy = vi.spyOn(service, 'mergeProfiles').mockResolvedValueOnce({
        success: true,
        dryRun: false,
        message: 'Merged',
        sourceId: 'src-1',
        targetId: 'tgt-1',
        counts: {} as any,
        conflicts: [],
      });

      await controller.mergeProfiles(
        { user: { userId: 'admin-super' } },
        { sourceMobile: '01711111111', targetMobile: '01722222222', dryRun: 'false' as any },
      );

      expect(spy).toHaveBeenCalledWith(
        '01711111111',
        '01722222222',
        'admin-super',
        false,
      );
    });

    it('should treat string "true" as dryRun: true', async () => {
      const spy = vi.spyOn(service, 'mergeProfiles').mockResolvedValueOnce({
        success: true,
        dryRun: true,
        message: 'Dry run',
        sourceId: 'src-1',
        targetId: 'tgt-1',
        counts: {} as any,
        conflicts: [],
      });

      await controller.mergeProfiles(
        { user: { userId: 'admin-super' } },
        { sourceMobile: '01711111111', targetMobile: '01722222222', dryRun: 'true' as any },
      );

      expect(spy).toHaveBeenCalledWith(
        '01711111111',
        '01722222222',
        'admin-super',
        true,
      );
    });
  });
});

