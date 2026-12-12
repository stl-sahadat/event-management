import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SyncService } from './sync.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

vi.mock('@prisma/client', () => ({
    PrismaClient: class {},
    CheckInStatus: { CHECKED_IN: 'CHECKED_IN', WALK_IN: 'WALK_IN' },
    CheckInSyncStatus: { SYNCED: 'SYNCED', PENDING: 'PENDING' },
}));

describe('SyncService', () => {
    let syncService: SyncService;
    let prisma: PrismaService;
    let auditService: AuditService;

    beforeEach(() => {
        prisma = {
            checkIn: {
                createMany: vi.fn(),
            },
        } as unknown as PrismaService;
        auditService = {
            logAction: vi.fn(),
        } as unknown as AuditService;
        syncService = new SyncService(prisma, auditService);
    });

    it('should process batch records correctly (atomicity)', async () => {
        const records = Array.from({ length: 200 }, (_, i) => ({
            profileId: `profile-${i}`,
            eventId: 'event-1',
            gateId: 'gate-1',
            status: 'CHECKED_IN',
            offlineId: `offline-${i}`,
        }));

        prisma.checkIn.createMany = vi.fn().mockResolvedValue({ count: 200 });

        const result = await syncService.sync(records);

        expect(prisma.checkIn.createMany).toHaveBeenCalledWith({
            data: expect.any(Array),
            skipDuplicates: true,
        });
        expect(result.count).toBe(200);
        expect(auditService.logAction).toHaveBeenCalled();
    });

    it('should handle duplicates (idempotency)', async () => {
        const records = [
            { profileId: 'p1', eventId: 'e1', gateId: 'g1', status: 'CHECKED_IN', offlineId: 'o1' },
            { profileId: 'p1', eventId: 'e1', gateId: 'g1', status: 'CHECKED_IN', offlineId: 'o1' },
        ];

        prisma.checkIn.createMany = vi.fn().mockResolvedValue({ count: 1 });

        const result = await syncService.sync(records);

        expect(prisma.checkIn.createMany).toHaveBeenCalledWith({
            data: expect.any(Array),
            skipDuplicates: true,
        });
        expect(result.count).toBe(1);
    });

    it('should log action with correct adminId', async () => {
        const adminId = 'test-admin';
        prisma.checkIn.createMany = vi.fn().mockResolvedValue({ count: 0 });
        await syncService.sync([], adminId);
        expect(auditService.logAction).toHaveBeenCalledWith(adminId, 'SYNC_CHECKINS', expect.any(Object));
    });
});
