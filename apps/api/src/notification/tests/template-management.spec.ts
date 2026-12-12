import { describe, it, expect, beforeEach, vi } from "vitest";
import { TemplateService } from "../template.service";
import { TemplateManagementController } from "../template-management.controller";

describe("TemplateManagement Suite", () => {
  let templateService: TemplateService;
  let controller: TemplateManagementController;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      notificationTemplate: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn((callback) => callback(mockPrisma)),
    };

    templateService = new TemplateService(mockPrisma);
    controller = new TemplateManagementController(templateService);
  });

  describe("1. Template Listing & Version Grouping", () => {
    it("should list all distinct templates and identify their total versions", async () => {
      mockPrisma.notificationTemplate.findMany.mockResolvedValue([
        {
          id: "t1",
          name: "j1_weekly_khutba",
          version: 2,
          isActive: true,
          channel: "SMS",
          body: "v2",
        },
        {
          id: "t2",
          name: "j1_weekly_khutba",
          version: 1,
          isActive: false,
          channel: "SMS",
          body: "v1",
        },
        {
          id: "t3",
          name: "j2_nafl_fast_reminder",
          version: 1,
          isActive: true,
          channel: "SMS",
          body: "v1",
        },
      ]);

      const list = await controller.listTemplates();
      expect(list.length).toBe(2);

      const j1 = list.find((t: any) => t.name === "j1_weekly_khutba");
      expect(j1.totalVersions).toBe(2);
      expect(j1.version).toBe(2);
      expect(j1.allVersions).toEqual([2, 1]);
    });

    it("should retrieve full version history for a given template", async () => {
      mockPrisma.notificationTemplate.findMany.mockResolvedValue([
        {
          id: "v2",
          name: "j1_weekly_khutba",
          version: 2,
          isActive: true,
          body: "v2 body",
        },
        {
          id: "v1",
          name: "j1_weekly_khutba",
          version: 1,
          isActive: false,
          body: "v1 body",
        },
      ]);

      const history = await controller.getTemplateHistory("j1_weekly_khutba");
      expect(history.length).toBe(2);
      expect(history[0].version).toBe(2);
      expect(history[1].version).toBe(1);
    });
  });

  describe("2. Template Creation & Version Increments", () => {
    it("should create a new template as Version 1", async () => {
      mockPrisma.notificationTemplate.findFirst.mockResolvedValue(null);
      mockPrisma.notificationTemplate.create.mockResolvedValue({
        id: "new-1",
        name: "custom_reminder",
        version: 1,
        isActive: true,
        channel: "SMS",
        body: "নমুনা বার্তা",
      });

      const res = await controller.createTemplate(
        {
          name: "custom_reminder",
          body: "নমুনা বার্তা",
          channel: "SMS",
        },
        { user: { userId: "admin-1" } },
      );

      expect(res.version).toBe(1);
      expect(mockPrisma.notificationTemplate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "custom_reminder",
            version: 1,
            isActive: true,
          }),
        }),
      );
    });

    it("should reject creating a template if name already exists", async () => {
      mockPrisma.notificationTemplate.findFirst.mockResolvedValue({
        id: "exist",
        name: "j1_weekly_khutba",
      });

      await expect(
        controller.createTemplate(
          { name: "j1_weekly_khutba", body: "test", channel: "SMS" },
          { user: { userId: "admin-1" } },
        ),
      ).rejects.toThrow(/already exists/i);
    });

    it("should reject creating a template if name, body, or channel is empty or missing", async () => {
      await expect(
        controller.createTemplate(
          { name: "", body: "test", channel: "SMS" },
          { user: { userId: "admin-1" } },
        ),
      ).rejects.toThrow(/required/i);

      await expect(
        controller.createTemplate(
          { name: "valid_name", body: "   ", channel: "SMS" },
          { user: { userId: "admin-1" } },
        ),
      ).rejects.toThrow(/required/i);
    });

    it("should reject creating a template version if body is empty or whitespace", async () => {
      mockPrisma.notificationTemplate.findFirst.mockResolvedValue({
        id: "prev-1",
        name: "j1_weekly_khutba",
        version: 1,
        channel: "SMS",
      });

      await expect(
        controller.createTemplateVersion(
          "j1_weekly_khutba",
          { body: "  " },
          { user: { userId: "admin-1" } },
        ),
      ).rejects.toThrow(/required/i);
    });

    it("should create version N+1 and archive older versions", async () => {
      mockPrisma.notificationTemplate.findFirst.mockResolvedValue({
        id: "prev-1",
        name: "j1_weekly_khutba",
        version: 1,
        channel: "SMS",
        subject: "Old subject",
      });

      mockPrisma.notificationTemplate.create.mockResolvedValue({
        id: "new-v2",
        name: "j1_weekly_khutba",
        version: 2,
        isActive: true,
        channel: "SMS",
        body: "আপডেট বার্তা",
      });

      const res = await controller.createTemplateVersion(
        "j1_weekly_khutba",
        {
          body: "আপডেট বার্তা",
        },
        { user: { userId: "admin-1" } },
      );

      expect(res.version).toBe(2);
      expect(mockPrisma.notificationTemplate.updateMany).toHaveBeenCalledWith({
        where: { name: "j1_weekly_khutba", isActive: true },
        data: { isActive: false },
      });
      expect(mockPrisma.notificationTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "j1_weekly_khutba",
          version: 2,
          isActive: true,
        }),
      });
    });
  });

  describe("3. Live Bengali Preview, Variable Interpolation & Segment Calculation", () => {
    it("should interpolate Bengali variable placeholders correctly", async () => {
      const template = "আস-সালামু আলাইকুম {নাম}। আপনার জেলা {জেলা}।";
      const preview = await controller.previewTemplate({
        body: template,
        variables: {
          নাম: "আব্দুল্লাহ",
          জেলা: "ঢাকা",
        },
      });

      expect(preview.renderedText).toBe(
        "আস-সালামু আলাইকুম আব্দুল্লাহ। আপনার জেলা ঢাকা।",
      );
      expect(preview.isUnicode).toBe(true);
      expect(preview.segmentCount).toBe(1);
    });

    it("should accurately calculate multi-segment Unicode SMS limits (67 chars/segment)", async () => {
      // Create a Bengali string of 100 characters (> 70 chars limit)
      const longBengali =
        "আস-সালামু আলাইকুম। আস-সুন্নাহ ফাউন্ডেশনের পক্ষ থেকে চলতি সপ্তাহের জুমার খুতবা নির্দেশিকা ও আলোচনা সহায়িকা পোর্টালে প্রকাশ করা হয়েছে।";
      const preview = await controller.previewTemplate({
        body: longBengali,
      });

      expect(preview.isUnicode).toBe(true);
      expect(preview.characterCount).toBeGreaterThan(70);
      expect(preview.segmentCount).toBeGreaterThanOrEqual(2);
      expect(preview.estimatedCost).toBeGreaterThan(0.45);
    });
  });
});
