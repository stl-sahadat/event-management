import { describe, it, expect, beforeEach, vi } from "vitest";
import { Layer3FeedService } from "../layer3-feed.service";
import { FeedItemEvent } from "../dto/layer3.dto";
import { firstValueFrom, take, toArray } from "rxjs";

describe("Layer3FeedService - Real-time SSE Stream & Controls", () => {
  let service: Layer3FeedService;
  let mockPrisma: any;
  let mockPointsService: any;
  let mockActivitySubmissionService: any;

  beforeEach(() => {
    mockPrisma = {
      activitySubmission: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      profile: {
        findUnique: vi.fn(),
      },
      pointLedger: {
        aggregate: vi.fn(),
      },
    };

    mockPointsService = {
      reversePoints: vi.fn(),
      getProfilePoints: vi.fn().mockResolvedValue({ currentBalance: 80 }),
    };

    mockActivitySubmissionService = {
      cancelSubmission: vi.fn(),
    };

    service = new Layer3FeedService(
      mockPrisma,
      mockPointsService,
      mockActivitySubmissionService,
    );
  });

  it("should broadcast a formatted submission event to the stream within 3 seconds", async () => {
    const stream$ = service.getFeedStream();

    const eventPromise = firstValueFrom(stream$);

    const submissionPayload = {
      id: "sub-101",
      profileId: "prof-001",
      traineeName: "মাওলানা আব্দুর রহমান",
      photoUrl: "https://example.com/cleanup.jpg",
      district: "কুমিল্লা",
      division: "চট্টগ্রাম",
      category: "ইমাম",
      activityCode: "CLEANUP_CAMPAIGN",
      activityNameBn: "পরিচ্ছন্নতা অভিযান",
      activityNameEn: "Cleanup Campaign",
      pointsAwarded: 20,
      currentPoints: 80,
      createdAt: new Date().toISOString(),
      status: "APPROVED",
      feedHidden: false,
    };

    const startTime = Date.now();
    service.broadcastSubmission(submissionPayload);
    const event = await eventPromise;
    const duration = Date.now() - startTime;

    expect(duration).toBeLessThan(3000); // Latency requirement: under 3 seconds
    expect(event.data).toBeDefined();
    expect(event.data.id).toBe("sub-101");
    expect(event.data.headlineBn).toContain("কুমিল্লা");
    expect(event.data.headlineBn).toContain("মাওলানা আব্দুর রহমান");
    expect(event.data.headlineBn).toContain("পরিচ্ছন্নতা অভিযান");
    expect(event.data.headlineBn).toContain("৮০"); // Bengali numeral or points
  });

  it("should hide an item from the live feed when requested by admin", async () => {
    mockPrisma.activitySubmission.update.mockResolvedValue({
      id: "sub-101",
      feedHidden: true,
    });

    const stream$ = service.getFeedStream();
    const eventPromise = firstValueFrom(stream$);

    const result = await service.hideFeedItem("sub-101", true);

    expect(result.feedHidden).toBe(true);
    expect(mockPrisma.activitySubmission.update).toHaveBeenCalledWith({
      where: { id: "sub-101" },
      data: { feedHidden: true },
    });

    const event = await eventPromise;
    expect(event.type).toBe("item_hidden");
    expect(event.data.id).toBe("sub-101");
  });

  it("should cancel an item and trigger point reversal with broadcast", async () => {
    mockActivitySubmissionService.cancelSubmission.mockResolvedValue({
      id: "sub-101",
      status: "CANCELLED",
      pointsReversed: 20,
    });

    const stream$ = service.getFeedStream();
    const eventPromise = firstValueFrom(stream$);

    const result = await service.cancelFeedItem(
      "sub-101",
      "অপ্রাসঙ্গিক ছবি",
      "admin-1",
    );

    expect(result?.status).toBe("CANCELLED");
    expect(mockActivitySubmissionService.cancelSubmission).toHaveBeenCalledWith(
      "sub-101",
      "admin-1",
      {
        reason: "অপ্রাসঙ্গিক ছবি",
        notifyTrainee: false,
      },
    );

    const event = await eventPromise;
    expect(event.type).toBe("item_cancelled");
    expect(event.data.id).toBe("sub-101");
  });
});
