import { describe, it, expect, vi, beforeEach } from "vitest";
import { WebPushService } from "../web-push.service";

describe("WebPushService", () => {
  const mockPrisma: any = {
    pushSubscription: {
      upsert: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };

  let service: WebPushService;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    service = new WebPushService(mockPrisma);
  });

  it("reports disabled when VAPID keys are absent", () => {
    expect(service.getPublicKey()).toEqual({ publicKey: null, enabled: false });
  });

  it("reports enabled when VAPID keys are configured", () => {
    process.env.VAPID_PUBLIC_KEY = "test-pub-key";
    process.env.VAPID_PRIVATE_KEY = "test-priv-key";
    expect(service.getPublicKey()).toEqual({
      publicKey: "test-pub-key",
      enabled: true,
    });
  });

  it("upserts push subscription for a profile", async () => {
    mockPrisma.pushSubscription.upsert.mockResolvedValue({ id: "sub-1" });

    await service.subscribe(
      "prof-1",
      {
        endpoint: "https://push.example/123",
        keys: { p256dh: "p256dh-val", auth: "auth-val" },
      },
      "Mozilla/5.0",
    );

    expect(mockPrisma.pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { endpoint: "https://push.example/123" },
        create: expect.objectContaining({
          profileId: "prof-1",
          isActive: true,
        }),
      }),
    );
  });

  it("deactivates subscription on unsubscribe", async () => {
    mockPrisma.pushSubscription.updateMany.mockResolvedValue({ count: 1 });

    const res = await service.unsubscribe("prof-1", "https://push.example/123");

    expect(res).toEqual({ success: true });
    expect(mockPrisma.pushSubscription.updateMany).toHaveBeenCalledWith({
      where: { profileId: "prof-1", endpoint: "https://push.example/123" },
      data: { isActive: false },
    });
  });

  it("sends safely in unconfigured VAPID mode for active subscriptions", async () => {
    mockPrisma.pushSubscription.findMany.mockResolvedValue([
      {
        id: "sub-1",
        endpoint: "https://push.example/123",
        p256dh: "p256dh-val",
        auth: "auth-val",
      },
    ]);

    const res = await service.sendToProfile("prof-1", {
      title: "আমলের রিমাইন্ডার",
      body: "আগামীকাল সোমবার নফল রোজা",
    });

    expect(res).toEqual({ sent: 1, failed: 0 });
  });
});
