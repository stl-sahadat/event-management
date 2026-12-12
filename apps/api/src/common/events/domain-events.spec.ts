// Test: DomainEventsService & Acyclic Activity -> Layer3 Feed Integration
// Purpose: Verify that DomainEventsService decouples ActivitySubmissionService and Layer3FeedService
//          without circular dependencies while preserving real-time SSE emission.

import { describe, it, expect, vi } from "vitest";
import { Test } from "@nestjs/testing";
import { firstValueFrom } from "rxjs";
import { DomainEventsModule } from "./domain-events.module";
import { DomainEventsService } from "./domain-events.service";
import { Layer3FeedService } from "../../layer3/layer3-feed.service";
import { PrismaService } from "../../prisma/prisma.service";
import { PointsService } from "../../points/points.service";
import { ActivitySubmissionService } from "../../activity/activity-submission.service";

describe("ARCH-002: DomainEventsService Decoupling", () => {
  it("delivers activity.submitted domain events to Layer3FeedService SSE stream cleanly", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DomainEventsModule],
      providers: [
        Layer3FeedService,
        { provide: PrismaService, useValue: {} },
        { provide: PointsService, useValue: {} },
        {
          provide: ActivitySubmissionService,
          useValue: { cancelSubmission: vi.fn() },
        },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const domainEvents = moduleRef.get(DomainEventsService);
    const feedService = moduleRef.get(Layer3FeedService);

    const streamPromise = firstValueFrom(feedService.getFeedStream());

    domainEvents.emitActivitySubmitted({
      id: "sub-arch-1",
      profileId: "prof-arch-1",
      traineeName: "মাওলানা করিম",
      photoUrl: null,
      district: "ঢাকা",
      division: "ঢাকা",
      category: "TRAINEE",
      activityCode: "CLEANUP",
      activityNameBn: "পরিচ্ছন্নতা অভিযান",
      activityNameEn: "CLEANUP",
      pointsAwarded: 20,
      currentPoints: 100,
      createdAt: "2026-11-25T05:00:00.000Z",
      status: "APPROVED",
      feedHidden: false,
    });

    const received = await streamPromise;
    expect(received.type).toBe("activity_submission");
    expect(received.data.id).toBe("sub-arch-1");
    expect(received.data.headlineBn).toContain("মাওলানা করিম");

    await app.close();
  });
});
