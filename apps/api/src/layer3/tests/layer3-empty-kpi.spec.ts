import { describe, it, expect, vi } from "vitest";
import { Layer3DashboardService } from "../layer3-dashboard.service";

describe("Item 1: Layer3DashboardService empty-state KPIs (no fake 65.5% fallback)", () => {
  it("returns null metrics with hasData: false when database has no records", async () => {
    const emptyPrisma: any = {
      profile: { count: vi.fn().mockResolvedValue(0) },
      activitySubmission: { count: vi.fn().mockResolvedValue(0) },
      notificationLog: { count: vi.fn().mockResolvedValue(0) },
      classSession: { count: vi.fn().mockResolvedValue(0) },
      classAttendance: { count: vi.fn().mockResolvedValue(0) },
      resource: { count: vi.fn().mockResolvedValue(0) },
      resourceEngagement: { count: vi.fn().mockResolvedValue(0) },
    };

    const service = new Layer3DashboardService(emptyPrisma, {} as any);
    const widgets = await service.getWidgets();

    expect(widgets.activePercentage.current).toBeNull();
    expect(widgets.activePercentage.hasData).toBe(false);
    expect(widgets.activePercentage.status).toBe("NO_DATA");

    expect(widgets.khutbaDelivery.current).toBeNull();
    expect(widgets.khutbaDelivery.hasData).toBe(false);
    expect(widgets.khutbaDelivery.status).toBe("NO_DATA");

    expect(widgets.khutbaReadRate.rate).toBeNull();
    expect(widgets.khutbaReadRate.hasData).toBe(false);

    expect(widgets.classAttendance.averageAttendanceRate).toBeNull();
    expect(widgets.classAttendance.hasData).toBe(false);

    expect(widgets.messageDeliveryHealth.deliveryRate).toBeNull();
    expect(widgets.messageDeliveryHealth.hasData).toBe(false);
  });
});
