// Module: Khutba Calendar Service Unit Tests
// Purpose: Test Tuesday morning 06:00 Asia/Dhaka schedule calculations and automated release worker
// Key Features: Date arithmetic, Asia/Dhaka time synchronization, release trigger execution, audience notification triggers

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { KhutbaCalendarService } from '../khutba-calendar.service';

describe('KhutbaCalendarService', () => {
  let service: KhutbaCalendarService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      khutbaSchedule: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      resource: {
        update: vi.fn(),
      },
    };
    service = new KhutbaCalendarService(mockPrisma);
  });

  it('should calculate Tuesday 06:00 Asia/Dhaka (00:00 UTC) corresponding to any Friday', () => {
    // Friday: 2026-11-20
    const friday = new Date(Date.UTC(2026, 10, 20, 10, 0, 0)); // Nov 20, 2026 is a Friday
    const tuesdayRelease = service.calculateTuesdayReleaseDate(friday);

    // Tuesday is 2026-11-17
    expect(tuesdayRelease.getUTCFullYear()).toBe(2026);
    expect(tuesdayRelease.getUTCMonth()).toBe(10); // November (0-indexed)
    expect(tuesdayRelease.getUTCDate()).toBe(17); // Nov 17
    expect(tuesdayRelease.getUTCHours()).toBe(0); // 00:00 UTC
    expect(tuesdayRelease.getUTCMinutes()).toBe(0);

    // 00:00 UTC is exactly 06:00 in Asia/Dhaka (UTC+6)
  });

  it('assignKhutba creates a new schedule with Tuesday release date when not already present', async () => {
    mockPrisma.khutbaSchedule.findFirst.mockResolvedValue(null);
    mockPrisma.khutbaSchedule.create.mockImplementation(async ({ data }: any) => ({
      id: 'sched-1',
      ...data,
    }));

    const result = await service.assignKhutba({
      fridayDate: '2026-11-20',
      resourceId: 'res-khutba-1',
      topic: 'Gratitude & Patience',
      notes: 'Prepare slide deck for imams',
    });

    expect(result.id).toBe('sched-1');
    expect(result.topic).toBe('Gratitude & Patience');
    expect(result.scheduledReleaseDate).toBeDefined();
    expect(mockPrisma.khutbaSchedule.create).toHaveBeenCalled();
  });

  it('triggerScheduledReleases releases pending schedules when scheduledReleaseDate <= referenceTime', async () => {
    const dueTuesday = new Date(Date.UTC(2026, 10, 17, 0, 0, 0));
    const now = new Date(Date.UTC(2026, 10, 17, 1, 0, 0)); // 1 hour past Tuesday release

    mockPrisma.khutbaSchedule.findMany.mockResolvedValue([
      {
        id: 'sched-due',
        fridayDate: new Date('2026-11-20'),
        scheduledReleaseDate: dueTuesday,
        resourceId: 'res-khutba-due',
        topic: 'Virtues of Sadaqah',
        published: false,
      },
    ]);

    mockPrisma.khutbaSchedule.update.mockResolvedValue({
      id: 'sched-due',
      published: true,
      publishedAt: now,
    });

    const notifyCallback = vi.fn().mockResolvedValue(undefined);

    const report = await service.triggerScheduledReleases(now, notifyCallback);

    expect(report.releasedCount).toBe(1);
    expect(mockPrisma.khutbaSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sched-due' },
        data: expect.objectContaining({ published: true }),
      }),
    );
    expect(mockPrisma.resource.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'res-khutba-due' },
        data: expect.objectContaining({ isPublished: true }),
      }),
    );
    expect(notifyCallback).toHaveBeenCalledWith('res-khutba-due', 'Virtues of Sadaqah');
  });
});
