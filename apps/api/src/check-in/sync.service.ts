import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CheckInStatus, CheckInSyncStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';

export interface SyncScanItem {
  id?: string;
  offlineId?: string;
  eventId?: string;
  profileId?: string;
  qrToken?: string;
  mobile?: string;
  name?: string;
  gateId?: string;
  status?: string;
  checkInTime?: string | Date;
}

export interface SyncItemResult {
  id: string;
  status: 'created' | 'duplicate' | 'invalid';
  reason?: string;
  profileId?: string;
  eventId?: string;
}

export interface SyncResponse {
  count: number;
  total: number;
  created: number;
  duplicate: number;
  invalid: number;
  summary: {
    total: number;
    created: number;
    duplicate: number;
    invalid: number;
  };
  results: SyncItemResult[];
  items: SyncItemResult[];
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  async sync(
    data: any[] | { eventId?: string; items?: any[]; scans?: any[] },
    adminId: string = 'system',
  ): Promise<SyncResponse> {
    const rawItems: any[] = Array.isArray(data)
      ? data
      : (data?.items || data?.scans || []);
    const defaultEventId: string | undefined = !Array.isArray(data) ? data?.eventId : undefined;

    if (!rawItems || rawItems.length === 0) {
      await this.auditService.logAction(adminId, 'SYNC_CHECKINS', {
        count: 0,
        inserted: 0,
        total: 0,
        created: 0,
        duplicate: 0,
        invalid: 0,
      });

      return {
        count: 0,
        total: 0,
        created: 0,
        duplicate: 0,
        invalid: 0,
        summary: { total: 0, created: 0, duplicate: 0, invalid: 0 },
        results: [],
        items: [],
      };
    }

    const txRunner = this.prisma.$transaction
      ? (cb: (tx: any) => Promise<any>) => this.prisma.$transaction(cb)
      : (cb: (tx: any) => Promise<any>) => cb(this.prisma);

    const { results, insertedCount, duplicateCount, invalidCount } = await txRunner(async (tx: any) => {
      // 1. Normalize items and assign tracking id
      const normalizedItems = rawItems.map((item, index) => {
        const id =
          item?.id ||
          item?.offlineId ||
          item?.qrToken ||
          item?.profileId ||
          `scan-${index + 1}`;
        const eventId = item?.eventId || defaultEventId;
        return {
          originalIndex: index,
          raw: item,
          id,
          eventId,
          profileId: item?.profileId,
          qrToken: item?.qrToken ? String(item.qrToken).trim() : undefined,
          mobile: item?.mobile ? String(item.mobile).trim() : undefined,
          gateId: item?.gateId || 'Main Gate',
          status: item?.status,
          offlineId: item?.offlineId,
          checkInTime: item?.checkInTime,
        };
      });

      // 2. Bulk fetch event data to validate event existence
      const targetEventIds = Array.from(
        new Set(normalizedItems.map((i) => i.eventId).filter(Boolean)),
      ) as string[];

      let hasCheckedEvents = false;
      const validEventIds = new Set<string>();
      if (tx.event?.findMany && targetEventIds.length > 0) {
        hasCheckedEvents = true;
        const foundEvents = await tx.event.findMany({
          where: { id: { in: targetEventIds } },
          select: { id: true },
        });
        for (const e of foundEvents) {
          validEventIds.add(e.id);
        }
      }

      // 3. Bulk fetch invitations for QR tokens and profiles for direct profileIds
      const qrTokens = normalizedItems
        .map((i) => i.qrToken)
        .filter(Boolean) as string[];

      const invitationByQr = new Map<string, any>();
      if (tx.eventInvitation?.findMany && qrTokens.length > 0) {
        const invitations = await tx.eventInvitation.findMany({
          where: { qrToken: { in: qrTokens } },
          include: { submission: { include: { profile: true } } },
        });
        for (const inv of invitations) {
          invitationByQr.set(inv.qrToken, inv);
        }
      }

      const directProfileIds = Array.from(
        new Set(
          normalizedItems
            .filter((i) => !i.qrToken && i.profileId)
            .map((i) => i.profileId as string),
        ),
      );

      const profileById = new Map<string, any>();
      let hasCheckedProfiles = false;
      if (tx.profile?.findMany && directProfileIds.length > 0) {
        hasCheckedProfiles = true;
        const foundProfiles = await tx.profile.findMany({
          where: { id: { in: directProfileIds } },
          select: { id: true, mergedIntoId: true },
        });
        for (const p of foundProfiles) {
          profileById.set(p.id, p);
        }
      }

      // 4. Validate each item and resolve profileId
      const itemResultsMap = new Map<number, SyncItemResult>();
      const validCandidates: Array<{
        originalIndex: number;
        id: string;
        eventId: string;
        resolvedProfileId: string;
        gateId: string;
        status?: string;
        offlineId?: string;
        checkInTime?: any;
        qrToken?: string;
      }> = [];

      const walkInProfilesByMobile = new Map<string, any>();

      for (const item of normalizedItems) {
        if (!item.eventId) {
          itemResultsMap.set(item.originalIndex, {
            id: item.id,
            status: 'invalid',
            reason: 'Missing event ID',
          });
          continue;
        }

        if (hasCheckedEvents && !validEventIds.has(item.eventId)) {
          itemResultsMap.set(item.originalIndex, {
            id: item.id,
            status: 'invalid',
            reason: `Event '${item.eventId}' not found`,
            eventId: item.eventId,
          });
          continue;
        }

        let resolvedProfileId = item.profileId;

        // Validate direct profileId existence if provided without QR
        if (!item.qrToken && item.profileId) {
          if (hasCheckedProfiles) {
            const prof = profileById.get(item.profileId);
            if (!prof) {
              itemResultsMap.set(item.originalIndex, {
                id: item.id,
                status: 'invalid',
                reason: `Profile '${item.profileId}' not found`,
                eventId: item.eventId,
              });
              continue;
            }
            if (prof.mergedIntoId) {
              resolvedProfileId = prof.mergedIntoId;
            }
          }
        }

        // Resolve by QR token if present
        if (item.qrToken) {
          const inv = invitationByQr.get(item.qrToken);
          if (!inv) {
            itemResultsMap.set(item.originalIndex, {
              id: item.id,
              status: 'invalid',
              reason: 'Invalid or unrecognised QR pass',
              eventId: item.eventId,
            });
            continue;
          }

          if (inv.eventId !== item.eventId) {
            itemResultsMap.set(item.originalIndex, {
              id: item.id,
              status: 'invalid',
              reason: 'Pass is not valid for this event',
              eventId: item.eventId,
            });
            continue;
          }

          if (inv.status === 'REJECTED' || inv.status === 'CANCELLED') {
            itemResultsMap.set(item.originalIndex, {
              id: item.id,
              status: 'invalid',
              reason: `Invitation is ${inv.status.toLowerCase()}`,
              eventId: item.eventId,
            });
            continue;
          }

          resolvedProfileId = inv.submission?.profileId || inv.profileId;
          if (!resolvedProfileId) {
            itemResultsMap.set(item.originalIndex, {
              id: item.id,
              status: 'invalid',
              reason: 'QR pass is missing associated profile',
              eventId: item.eventId,
            });
            continue;
          }
        }

        // Resolve by mobile if profileId still absent
        if (!resolvedProfileId && item.mobile) {
          if (walkInProfilesByMobile.has(item.mobile)) {
            resolvedProfileId = walkInProfilesByMobile.get(item.mobile).id;
          } else if (tx.profile?.findUnique) {
            let profile = await tx.profile.findUnique({
              where: { mobile: item.mobile },
            });
            if (!profile && tx.profile?.create) {
              profile = await tx.profile.create({
                data: {
                  mobile: item.mobile,
                  name: item.raw?.name || `Walk-in (${item.mobile})`,
                  category: 'USER',
                  status: 'ACTIVE',
                  metadata: { walkIn: true, eventId: item.eventId },
                },
              });
            }
            if (profile) {
              resolvedProfileId = profile.id;
              walkInProfilesByMobile.set(item.mobile, profile);
            }
          }
        }

        if (!resolvedProfileId) {
          itemResultsMap.set(item.originalIndex, {
            id: item.id,
            status: 'invalid',
            reason: 'Either profileId, qrToken, or mobile must be provided',
            eventId: item.eventId,
          });
          continue;
        }

        validCandidates.push({
          originalIndex: item.originalIndex,
          id: item.id,
          eventId: item.eventId,
          resolvedProfileId,
          gateId: item.gateId,
          status: item.status,
          offlineId: item.offlineId,
          checkInTime: item.checkInTime,
          qrToken: item.qrToken,
        });
      }

      // 5. Bulk check existing check-ins in DB to prevent duplicates
      const candidateProfileIds = Array.from(
        new Set(validCandidates.map((c) => c.resolvedProfileId)),
      );
      const existingCheckInsSet = new Set<string>();

      if (tx.checkIn?.findMany && candidateProfileIds.length > 0 && targetEventIds.length > 0) {
        const existingRecords = await tx.checkIn.findMany({
          where: {
            eventId: { in: targetEventIds },
            profileId: { in: candidateProfileIds },
          },
          select: { profileId: true, eventId: true },
        });
        for (const ci of existingRecords) {
          existingCheckInsSet.add(`${ci.profileId}:${ci.eventId}`);
        }
      }

      // 6. Partition into new check-ins vs duplicates (both DB duplicates & in-batch duplicates)
      const inBatchSeen = new Set<string>();
      const toInsert: any[] = [];
      const newValidCandidates: typeof validCandidates = [];

      for (const cand of validCandidates) {
        const key = `${cand.resolvedProfileId}:${cand.eventId}`;
        if (existingCheckInsSet.has(key)) {
          itemResultsMap.set(cand.originalIndex, {
            id: cand.id,
            status: 'duplicate',
            reason: 'Attendee has already been checked in',
            profileId: cand.resolvedProfileId,
            eventId: cand.eventId,
          });
        } else if (inBatchSeen.has(key)) {
          itemResultsMap.set(cand.originalIndex, {
            id: cand.id,
            status: 'duplicate',
            reason: 'Duplicate scan within batch',
            profileId: cand.resolvedProfileId,
            eventId: cand.eventId,
          });
        } else {
          inBatchSeen.add(key);

          let checkInDate = new Date();
          if (cand.checkInTime) {
            const parsed = new Date(cand.checkInTime);
            if (!isNaN(parsed.getTime())) {
              checkInDate = parsed;
            }
          }

          toInsert.push({
            profileId: cand.resolvedProfileId,
            eventId: cand.eventId,
            gateId: cand.gateId,
            status: cand.status === 'WALK_IN' ? CheckInStatus.WALK_IN : CheckInStatus.CHECKED_IN,
            syncStatus: CheckInSyncStatus.SYNCED,
            offlineId: cand.offlineId || null,
            checkInTime: checkInDate,
          });
          newValidCandidates.push(cand);
          itemResultsMap.set(cand.originalIndex, {
            id: cand.id,
            status: 'created',
            profileId: cand.resolvedProfileId,
            eventId: cand.eventId,
          });
        }
      }

      // 7. Insert ONLY new check-ins
      if (toInsert.length > 0 && tx.checkIn?.createMany) {
        await tx.checkIn.createMany({
          data: toInsert,
          skipDuplicates: true,
        });
      }

      // 8. Mark matching invitations as ATTENDED for newly created check-ins
      const insertedProfilesByEvent = new Map<string, Set<string>>();
      for (const item of toInsert) {
        if (!insertedProfilesByEvent.has(item.eventId)) {
          insertedProfilesByEvent.set(item.eventId, new Set());
        }
        insertedProfilesByEvent.get(item.eventId)!.add(item.profileId);
      }

      if (tx.eventInvitation?.updateMany) {
        for (const [evtId, pIds] of insertedProfilesByEvent.entries()) {
          await tx.eventInvitation.updateMany({
            where: {
              eventId: evtId,
              submission: { profileId: { in: Array.from(pIds) } },
              status: { not: 'ATTENDED' },
            },
            data: { status: 'ATTENDED' },
          });
        }

        const qrTokensToMark = newValidCandidates
          .map((c) => c.qrToken)
          .filter(Boolean) as string[];
        if (qrTokensToMark.length > 0) {
          await tx.eventInvitation.updateMany({
            where: {
              qrToken: { in: qrTokensToMark },
              status: { not: 'ATTENDED' },
            },
            data: { status: 'ATTENDED' },
          });
        }
      }

      // 9. Recompute Event.attendeeCount from actual attendance rows (avoid blind increment)
      const eventsToUpdate = Array.from(
        new Set(validCandidates.map((c) => c.eventId)),
      ).filter((id) => !hasCheckedEvents || validEventIds.has(id));
      for (const evtId of eventsToUpdate) {
        if (tx.checkIn?.count && tx.event?.update) {
          const attendeeCount = await tx.checkIn.count({ where: { eventId: evtId } });
          if (tx.event?.findUnique) {
            const currentEvent = await tx.event.findUnique({
              where: { id: evtId },
              select: { attendeeCount: true },
            });
            if (currentEvent && currentEvent.attendeeCount === attendeeCount) {
              continue;
            }
          }
          await tx.event.update({
            where: { id: evtId },
            data: { attendeeCount },
          });
        }
      }

      // 10. Assemble complete results
      const results: SyncItemResult[] = normalizedItems.map((item) => {
        return (
          itemResultsMap.get(item.originalIndex) || {
            id: item.id,
            status: 'invalid',
            reason: 'Unknown processing error',
          }
        );
      });

      const insertedCount = results.filter((r) => r.status === 'created').length;
      const duplicateCount = results.filter((r) => r.status === 'duplicate').length;
      const invalidCount = results.filter((r) => r.status === 'invalid').length;

      return { results, insertedCount, duplicateCount, invalidCount };
    });

    await this.auditService.logAction(adminId, 'SYNC_CHECKINS', {
      count: rawItems.length,
      inserted: insertedCount,
      total: rawItems.length,
      created: insertedCount,
      duplicate: duplicateCount,
      invalid: invalidCount,
    });

    return {
      count: insertedCount,
      total: rawItems.length,
      created: insertedCount,
      duplicate: duplicateCount,
      invalid: invalidCount,
      summary: {
        total: rawItems.length,
        created: insertedCount,
        duplicate: duplicateCount,
        invalid: invalidCount,
      },
      results,
      items: results,
    };
  }
}
