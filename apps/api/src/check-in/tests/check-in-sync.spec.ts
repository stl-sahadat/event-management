import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SyncService } from '../sync.service';
import { CheckInService } from '../check-in.service';
import { CertificateService } from '../../certificate/certificate.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { PdfGeneratorService } from '../../certificate/pdf-generator.service';

vi.mock('@prisma/client', () => ({
  PrismaClient: class {},
  CheckInStatus: { CHECKED_IN: 'CHECKED_IN', WALK_IN: 'WALK_IN' },
  CheckInSyncStatus: { SYNCED: 'SYNCED', PENDING: 'PENDING' },
}));

describe('Offline Check-In Sync & Idempotency Regression Suite', () => {
  let syncService: SyncService;
  let checkInService: CheckInService;
  let certificateService: CertificateService;
  let auditService: AuditService;
  let prisma: any;

  // In-memory data store to simulate live database state across repeated operations
  let dbEvents: Map<string, any>;
  let dbProfiles: Map<string, any>;
  let dbInvitations: Map<string, any>;
  let dbCheckIns: Map<string, any>; // key: `${profileId}:${eventId}`
  let dbCertificates: Map<string, any>; // key: `${profileId}:${eventId}`
  let dbTemplates: Map<string, any>;

  beforeEach(() => {
    dbEvents = new Map();
    dbProfiles = new Map();
    dbInvitations = new Map();
    dbCheckIns = new Map();
    dbCertificates = new Map();
    dbTemplates = new Map();

    // Seed test events
    dbEvents.set('event-1', {
      id: 'event-1',
      title: 'জাতীয় ইমাম সম্মেলন ২০২৬',
      seats: 500,
      state: 'ONGOING',
      attendeeCount: 0,
      reportText: null,
    });

    dbEvents.set('event-2', {
      id: 'event-2',
      title: 'উচ্চতর দাওয়াহ কর্মশালা',
      seats: 100,
      state: 'ONGOING',
      attendeeCount: 0,
      reportText: null,
    });

    // Seed default template
    dbTemplates.set('tmpl-default', {
      id: 'tmpl-default',
      title: 'আদর্শ প্রশিক্ষণ সনদপত্র',
      wording: 'তিনি {{event_title}} সফলভাবে সম্পন্ন করেছেন।',
      signatoryName: 'মাওলানা আহমাদুল্লাহ',
      signatoryTitle: 'চেয়ারম্যান',
      signatureUrl: null,
      logoUrl: '/assets/logo.png',
      isDefault: true,
    });

    // Construct mock Prisma with in-memory fidelity
    prisma = {
      event: {
        findUnique: vi.fn(async ({ where }) => dbEvents.get(where.id) || null),
        findMany: vi.fn(async ({ where }) => {
          let list = Array.from(dbEvents.values());
          if (where?.id?.in) {
            list = list.filter((e) => where.id.in.includes(e.id));
          }
          return list;
        }),
        update: vi.fn(async ({ where, data }) => {
          const ev = dbEvents.get(where.id);
          if (!ev) throw new Error(`Event not found: ${where.id}`);
          const updated = { ...ev, ...data };
          dbEvents.set(where.id, updated);
          return updated;
        }),
      },

      profile: {
        findUnique: vi.fn(async ({ where }) => {
          if (where.id) return dbProfiles.get(where.id) || null;
          if (where.mobile) {
            return (
              Array.from(dbProfiles.values()).find(
                (p) => p.mobile === where.mobile,
              ) || null
            );
          }
          return null;
        }),
        findMany: vi.fn(async ({ where }) => {
          let list = Array.from(dbProfiles.values());
          if (where?.id?.in) {
            list = list.filter((p) => where.id.in.includes(p.id));
          }
          return list;
        }),
        create: vi.fn(async ({ data }) => {
          const profile = {
            id: data.id || `prof-${Date.now()}-${Math.random()}`,
            name: data.name,
            mobile: data.mobile,
            category: data.category || 'USER',
            status: data.status || 'ACTIVE',
            metadata: data.metadata || {},
          };
          dbProfiles.set(profile.id, profile);
          return profile;
        }),
      },

      eventInvitation: {
        findUnique: vi.fn(async ({ where }) => {
          if (where.qrToken) {
            return dbInvitations.get(where.qrToken) || null;
          }
          return null;
        }),
        findFirst: vi.fn(async ({ where }) => {
          let list = Array.from(dbInvitations.values());
          if (where.eventId) list = list.filter((i) => i.eventId === where.eventId);
          if (where.status) list = list.filter((i) => i.status === where.status);
          if (where.submission?.profileId) {
            list = list.filter(
              (i) => i.submission?.profileId === where.submission.profileId,
            );
          }
          return list[0] || null;
        }),
        findMany: vi.fn(async ({ where }) => {
          let list = Array.from(dbInvitations.values());
          if (where?.qrToken?.in) {
            list = list.filter((i) => where.qrToken.in.includes(i.qrToken));
          }
          if (where?.eventId) {
            list = list.filter((i) => i.eventId === where.eventId);
          }
          if (where?.status) {
            list = list.filter((i) => i.status === where.status);
          }
          return list;
        }),
        count: vi.fn(async ({ where }) => {
          let list = Array.from(dbInvitations.values());
          if (where?.eventId) {
            list = list.filter((i) => i.eventId === where.eventId);
          }
          if (where?.status?.in) {
            list = list.filter((i) => where.status.in.includes(i.status));
          }
          return list.length;
        }),
        updateMany: vi.fn(async ({ where, data }) => {
          let count = 0;
          for (const [key, inv] of dbInvitations.entries()) {
            let match = true;
            if (where.eventId && inv.eventId !== where.eventId) match = false;
            if (
              where.submission?.profileId?.in &&
              !where.submission.profileId.in.includes(inv.submission?.profileId)
            ) {
              match = false;
            }
            if (where.qrToken?.in && !where.qrToken.in.includes(inv.qrToken)) {
              match = false;
            }
            if (match) {
              dbInvitations.set(key, { ...inv, ...data });
              count++;
            }
          }
          return { count };
        }),
      },

      checkIn: {
        findUnique: vi.fn(async ({ where }) => {
          const key = `${where.profileId_eventId.profileId}:${where.profileId_eventId.eventId}`;
          return dbCheckIns.get(key) || null;
        }),
        findMany: vi.fn(async ({ where }) => {
          let list = Array.from(dbCheckIns.values());
          if (where?.eventId?.in) {
            list = list.filter((c) => where.eventId.in.includes(c.eventId));
          } else if (where?.eventId) {
            list = list.filter((c) => c.eventId === where.eventId);
          }
          if (where?.profileId?.in) {
            list = list.filter((c) => where.profileId.in.includes(c.profileId));
          }
          return list;
        }),
        count: vi.fn(async ({ where }) => {
          let list = Array.from(dbCheckIns.values());
          if (where?.eventId) {
            list = list.filter((c) => c.eventId === where.eventId);
          }
          return list.length;
        }),
        create: vi.fn(async ({ data }) => {
          const key = `${data.profileId}:${data.eventId}`;
          const ci = {
            id: `ci-${Date.now()}-${Math.random()}`,
            profileId: data.profileId,
            eventId: data.eventId,
            gateId: data.gateId || 'Main Gate',
            status: data.status || 'CHECKED_IN',
            syncStatus: data.syncStatus || 'SYNCED',
            offlineId: data.offlineId || null,
            checkInTime: data.checkInTime || new Date(),
            profile: dbProfiles.get(data.profileId) || null,
            createdAt: new Date(),
          };
          dbCheckIns.set(key, ci);
          return ci;
        }),
        createMany: vi.fn(async ({ data }) => {
          let inserted = 0;
          for (const item of data) {
            const key = `${item.profileId}:${item.eventId}`;
            if (!dbCheckIns.has(key)) {
              const ci = {
                id: `ci-${Date.now()}-${Math.random()}`,
                profileId: item.profileId,
                eventId: item.eventId,
                gateId: item.gateId || 'Main Gate',
                status: item.status || 'CHECKED_IN',
                syncStatus: item.syncStatus || 'SYNCED',
                offlineId: item.offlineId || null,
                checkInTime: item.checkInTime || new Date(),
                profile: dbProfiles.get(item.profileId) || null,
                createdAt: new Date(),
              };
              dbCheckIns.set(key, ci);
              inserted++;
            }
          }
          return { count: inserted };
        }),
      },

      certificate: {
        findUnique: vi.fn(async ({ where }) => {
          if (where.profileId_eventId) {
            const key = `${where.profileId_eventId.profileId}:${where.profileId_eventId.eventId}`;
            return dbCertificates.get(key) || null;
          }
          if (where.certificateNumber) {
            return (
              Array.from(dbCertificates.values()).find(
                (c) => c.certificateNumber === where.certificateNumber,
              ) || null
            );
          }
          return null;
        }),
        findMany: vi.fn(async ({ where }) => {
          let list = Array.from(dbCertificates.values());
          if (where?.eventId) {
            list = list.filter((c) => c.eventId === where.eventId);
          }
          return list;
        }),
        count: vi.fn(async () => dbCertificates.size),
        create: vi.fn(async ({ data }) => {
          const key = `${data.profileId}:${data.eventId}`;
          const cert = {
            id: `cert-${Date.now()}-${Math.random()}`,
            ...data,
            profile: dbProfiles.get(data.profileId) || null,
          };
          dbCertificates.set(key, cert);
          return cert;
        }),
        createMany: vi.fn(async ({ data }) => {
          let count = 0;
          for (const item of data) {
            const key = `${item.profileId}:${item.eventId}`;
            if (!dbCertificates.has(key)) {
              dbCertificates.set(key, {
                id: `cert-${Date.now()}-${Math.random()}`,
                ...item,
                profile: dbProfiles.get(item.profileId) || null,
              });
              count++;
            }
          }
          return { count };
        }),
      },

      certificateTemplate: {
        findFirst: vi.fn(async () => dbTemplates.get('tmpl-default')),
        findUnique: vi.fn(async () => dbTemplates.get('tmpl-default')),
      },

      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === 'function') {
          return cb(prisma);
        }
        return Promise.all(cb);
      }),
    };

    auditService = {
      logAction: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    const fakePdfGenerator = {
      generateCertificatePdf: vi.fn().mockResolvedValue({
        pdfPath: '/uploads/certificates/test.pdf',
        pdfBuffer: Buffer.from('%PDF-1.4 test'),
      }),
    } as unknown as PdfGeneratorService;

    certificateService = new CertificateService(
      prisma as unknown as PrismaService,
      fakePdfGenerator,
    );

    checkInService = new CheckInService(
      prisma as unknown as PrismaService,
      certificateService,
    );

    syncService = new SyncService(
      prisma as unknown as PrismaService,
      auditService,
    );
  });

  // Helper to generate 200 attendee records with invitation QR passes
  function seed200Attendees(eventId: string) {
    const scans: any[] = [];
    for (let i = 1; i <= 200; i++) {
      const profileId = `prof-${i}`;
      const mobile = `+8801700${i.toString().padStart(5, '0')}`;
      const qrToken = `QR-TOKEN-${eventId}-${i}`;

      const profile = {
        id: profileId,
        name: `Attendee ${i}`,
        mobile,
        category: 'USER',
        status: 'ACTIVE',
      };
      dbProfiles.set(profileId, profile);

      const invitation = {
        id: `inv-${eventId}-${i}`,
        eventId,
        submissionId: `sub-${i}`,
        qrToken,
        status: 'INVITED',
        submission: {
          id: `sub-${i}`,
          profileId,
          profile,
        },
      };
      dbInvitations.set(qrToken, invitation);

      scans.push({
        id: `scan-${i}`,
        offlineId: `offline-uuid-${i}`,
        eventId,
        qrToken,
        gateId: 'Main Gate',
        checkInTime: new Date().toISOString(),
      });
    }
    return scans;
  }

  describe('1. Idempotency & Batch Processing (200 Scans)', () => {
    it('batch of 200 scans synced twice gives the right count once (idempotent)', async () => {
      const scans200 = seed200Attendees('event-1');

      // First Sync: all 200 should be inserted
      const syncResult1 = await syncService.sync(scans200, 'admin-1');

      expect(syncResult1.total).toBe(200);
      expect(syncResult1.created).toBe(200);
      expect(syncResult1.duplicate).toBe(0);
      expect(syncResult1.invalid).toBe(0);
      expect(syncResult1.count).toBe(200);
      expect(syncResult1.results).toHaveLength(200);
      expect(syncResult1.results.every((r) => r.status === 'created')).toBe(true);

      // Verify database state after first sync
      expect(dbCheckIns.size).toBe(200);
      const eventAfterSync1 = dbEvents.get('event-1');
      expect(eventAfterSync1.attendeeCount).toBe(200);

      // Verify invitations are marked ATTENDED
      const invitations = Array.from(dbInvitations.values());
      expect(invitations.every((inv) => inv.status === 'ATTENDED')).toBe(true);

      // Second Sync: identical 200 scans re-sent
      const syncResult2 = await syncService.sync(scans200, 'admin-1');

      expect(syncResult2.total).toBe(200);
      expect(syncResult2.created).toBe(0);
      expect(syncResult2.duplicate).toBe(200);
      expect(syncResult2.invalid).toBe(0);
      expect(syncResult2.count).toBe(0);
      expect(syncResult2.results).toHaveLength(200);
      expect(syncResult2.results.every((r) => r.status === 'duplicate')).toBe(true);
      expect(syncResult2.results[0].reason).toContain('already');

      // Verify ZERO state changes in DB on second sync
      expect(dbCheckIns.size).toBe(200);
      const eventAfterSync2 = dbEvents.get('event-1');
      expect(eventAfterSync2.attendeeCount).toBe(200);
      expect(prisma.event.update).toHaveBeenCalledTimes(1);

      // Audit logs called on both runs
      expect(auditService.logAction).toHaveBeenCalledTimes(2);
    });

    it('should handle in-batch duplicate scans gracefully', async () => {
      seed200Attendees('event-1');

      const batch = [
        { id: 's1', eventId: 'event-1', qrToken: 'QR-TOKEN-event-1-1' },
        { id: 's2', eventId: 'event-1', qrToken: 'QR-TOKEN-event-1-1' }, // identical scan in same batch
        { id: 's3', eventId: 'event-1', qrToken: 'QR-TOKEN-event-1-2' },
      ];

      const res = await syncService.sync(batch, 'admin-volunteer');

      expect(res.total).toBe(3);
      expect(res.created).toBe(2);
      expect(res.duplicate).toBe(1);
      expect(res.invalid).toBe(0);

      expect(res.results[0]).toMatchObject({ id: 's1', status: 'created' });
      expect(res.results[1]).toMatchObject({ id: 's2', status: 'duplicate', reason: expect.stringContaining('within batch') });
      expect(res.results[2]).toMatchObject({ id: 's3', status: 'created' });

      expect(dbEvents.get('event-1').attendeeCount).toBe(2);
    });
  });

  describe('2. Validation & Edge Cases (Invalid Tokens & Event Mismatches)', () => {
    it('unknown QR token is reported as invalid', async () => {
      seed200Attendees('event-1');

      const batch = [
        {
          id: 'scan-unknown',
          eventId: 'event-1',
          qrToken: 'COMPLETELY-UNKNOWN-TOKEN',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.total).toBe(1);
      expect(res.created).toBe(0);
      expect(res.invalid).toBe(1);
      expect(res.results[0]).toMatchObject({
        id: 'scan-unknown',
        status: 'invalid',
        reason: 'Invalid or unrecognised QR pass',
      });

      expect(dbCheckIns.size).toBe(0);
      expect(dbEvents.get('event-1').attendeeCount).toBe(0);
    });

    it('scan for another event is rejected as invalid', async () => {
      seed200Attendees('event-1');
      seed200Attendees('event-2');

      // Pass from event-2 scanned at gate for event-1
      const batch = [
        {
          id: 'scan-mismatched',
          eventId: 'event-1',
          qrToken: 'QR-TOKEN-event-2-5', // belongs to event-2!
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.total).toBe(1);
      expect(res.created).toBe(0);
      expect(res.invalid).toBe(1);
      expect(res.results[0]).toMatchObject({
        id: 'scan-mismatched',
        status: 'invalid',
        reason: 'Pass is not valid for this event',
      });

      expect(dbCheckIns.size).toBe(0);
    });

    it('rejects scan when event ID does not exist', async () => {
      const batch = [
        {
          id: 'scan-bad-event',
          eventId: 'non-existent-event-id',
          profileId: 'some-prof',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.invalid).toBe(1);
      expect(res.results[0].status).toBe('invalid');
      expect(res.results[0].reason).toContain('not found');
    });

    it('rejects scan when missing all identifiers', async () => {
      const batch = [
        {
          id: 'scan-empty',
          eventId: 'event-1',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.invalid).toBe(1);
      expect(res.results[0].status).toBe('invalid');
      expect(res.results[0].reason).toContain('Either profileId, qrToken, or mobile');
    });

    it('supports walk-in registration via mobile number', async () => {
      const batch = [
        {
          id: 'scan-walkin',
          eventId: 'event-1',
          mobile: '+8801899999999',
          name: 'Walk-in Guest',
          status: 'WALK_IN',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.created).toBe(1);
      expect(res.results[0].status).toBe('created');

      const walkInProfile = Array.from(dbProfiles.values()).find(
        (p) => p.mobile === '+8801899999999',
      );
      expect(walkInProfile).toBeDefined();
      expect(walkInProfile?.name).toBe('Walk-in Guest');

      const checkInRecord = Array.from(dbCheckIns.values())[0];
      expect(checkInRecord.status).toBe('WALK_IN');
      expect(dbEvents.get('event-1').attendeeCount).toBe(1);
    });

    it('rejects scan when direct profileId does not exist in DB', async () => {
      const batch = [
        {
          id: 'scan-ghost-profile',
          eventId: 'event-1',
          profileId: 'non-existent-prof-id',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.invalid).toBe(1);
      expect(res.created).toBe(0);
      expect(res.results[0]).toMatchObject({
        id: 'scan-ghost-profile',
        status: 'invalid',
        reason: "Profile 'non-existent-prof-id' not found",
      });
      expect(dbCheckIns.size).toBe(0);
    });

    it('resolves merged profileId to active target profile', async () => {
      // Set up source profile merged into target profile
      dbProfiles.set('target-prof', {
        id: 'target-prof',
        name: 'Target Profile',
        mobile: '+8801700000001',
        category: 'USER',
        status: 'ACTIVE',
      });
      dbProfiles.set('source-prof', {
        id: 'source-prof',
        name: 'Source Profile',
        mobile: '+8801700000002',
        category: 'USER',
        status: 'INACTIVE',
        mergedIntoId: 'target-prof',
      });

      const batch = [
        {
          id: 'scan-merged',
          eventId: 'event-1',
          profileId: 'source-prof',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.created).toBe(1);
      expect(res.results[0].status).toBe('created');
      expect(res.results[0].profileId).toBe('target-prof');
      expect(dbCheckIns.has('target-prof:event-1')).toBe(true);
    });

    it('rejects QR pass when invitation has been REJECTED or CANCELLED', async () => {
      // Seed a profile and a rejected invitation
      dbProfiles.set('prof-rejected', {
        id: 'prof-rejected',
        name: 'Rejected Candidate',
        mobile: '+8801799999991',
        category: 'USER',
        status: 'ACTIVE',
      });
      dbInvitations.set('QR-TOKEN-REJECTED', {
        id: 'inv-rejected',
        eventId: 'event-1',
        status: 'REJECTED',
        qrToken: 'QR-TOKEN-REJECTED',
        qrExpiry: new Date(Date.now() + 86400000),
        submission: { profileId: 'prof-rejected' },
      });

      const batch = [
        {
          id: 'scan-rejected-pass',
          eventId: 'event-1',
          qrToken: 'QR-TOKEN-REJECTED',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.invalid).toBe(1);
      expect(res.created).toBe(0);
      expect(res.results[0]).toMatchObject({
        id: 'scan-rejected-pass',
        status: 'invalid',
        reason: 'Invitation is rejected',
      });
      expect(dbCheckIns.size).toBe(0);
      expect(dbInvitations.get('QR-TOKEN-REJECTED').status).toBe('REJECTED');
    });

    it('handles invalid checkInTime date string safely without throwing', async () => {
      dbProfiles.set('prof-date-test', {
        id: 'prof-date-test',
        name: 'Date Test User',
        mobile: '+8801799999992',
        category: 'USER',
        status: 'ACTIVE',
      });

      const batch = [
        {
          id: 'scan-bad-date',
          eventId: 'event-1',
          profileId: 'prof-date-test',
          checkInTime: 'totally-invalid-timestamp-string',
        },
      ];

      const res = await syncService.sync(batch, 'admin-1');

      expect(res.created).toBe(1);
      expect(res.results[0].status).toBe('created');
      const ci = dbCheckIns.get('prof-date-test:event-1');
      expect(ci).toBeDefined();
      expect(ci.checkInTime).toBeInstanceOf(Date);
      expect(isNaN(ci.checkInTime.getTime())).toBe(false);
    });
  });

  describe('3. Certificate Eligibility & Completion Reporting Reflects Offline Sync', () => {
    it('makes offline attendees eligible for certificates and accurately reflects in completion reports', async () => {
      const scans200 = seed200Attendees('event-1');
      const testProfileId = 'prof-1';

      // Prior to sync: attendee has NOT attended
      const preEligibility = await certificateService.checkEligibility(
        testProfileId,
        'event-1',
      );
      expect(preEligibility.eligible).toBe(false);

      // Check-in stats prior to sync
      const preStats = await checkInService.getStats('event-1');
      expect(preStats.checkedIn).toBe(0);

      // Perform offline sync
      const syncResult = await syncService.sync(scans200, 'scanner-volunteer');
      expect(syncResult.created).toBe(200);

      // Post-sync: attendee is now eligible for certificate
      const postEligibility = await certificateService.checkEligibility(
        testProfileId,
        'event-1',
      );
      expect(postEligibility.eligible).toBe(true);

      // Bulk issue certificates for event: all 200 synced attendees receive certificates
      const bulkCertRes = await certificateService.bulkIssueEventCertificates('event-1');
      expect(bulkCertRes.totalAttendees).toBe(200);
      expect(bulkCertRes.newlyIssuedCount).toBe(200);
      expect(dbCertificates.size).toBe(200);

      // Check-in stats now reflect 200 verified attendees
      const postStats = await checkInService.getStats('event-1');
      expect(postStats.checkedIn).toBe(200);
      expect(postStats.totalSeats).toBe(500);
      expect(postStats.occupancyPercentage).toBe(40);

      // Event completion recomputes real count and bulk issues certificates
      const completedEvent = await checkInService.completeEvent(
        'event-1',
        'Official Event Completion Report',
      );
      expect(completedEvent.state).toBe('COMPLETED');
      expect(completedEvent.attendeeCount).toBe(200);
      expect(completedEvent.reportText).toBe('Official Event Completion Report');
    });
  });
});
