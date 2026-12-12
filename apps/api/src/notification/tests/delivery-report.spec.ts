// Test: Delivery Report (DLR) Webhook & Notification Controller Tests
// Purpose: Verify delivery report callback processing, timing-safe shared secret verification,
//          Prisma notification status updates, campaign estimation endpoint, and balance inquiry.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { UnauthorizedException } from "@nestjs/common";
import { NotificationService } from "../notification.service";
import { NotificationController } from "../notification.controller";
import { PrismaService } from "../../prisma/prisma.service";
import { TemplateService } from "../template.service";

describe("Delivery Report (DLR) Webhook & Secret Verification", () => {
  let notificationService: NotificationService;
  let notificationController: NotificationController;
  let mockPrisma: any;
  let mockQueue: any;
  let mockTemplateService: any;

  const TEST_SHARED_SECRET =
    "super-secret-shared-key-for-ssl-callback-32-chars";

  beforeEach(() => {
    process.env.SSL_WIRELESS_CALLBACK_SECRET = TEST_SHARED_SECRET;

    mockPrisma = {
      notificationLog: {
        findFirst: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
        findUnique: vi.fn(),
      },
    };

    mockQueue = {
      add: vi.fn(),
    };

    mockTemplateService = {
      getTemplate: vi.fn(),
      resolveVariables: vi.fn(),
    };

    notificationService = new NotificationService(
      mockQueue,
      mockPrisma as unknown as PrismaService,
      mockTemplateService as unknown as TemplateService,
    );

    notificationController = new NotificationController(notificationService);
  });

  describe("Shared Secret Verification", () => {
    it("should reject callback when secret is missing with 401 Unauthorized", async () => {
      await expect(
        notificationController.handleDeliveryReport(
          { csms_id: "csms-101", status: "DELIVERED" },
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockPrisma.notificationLog.findFirst).not.toHaveBeenCalled();
    });

    it("should reject callback when secret does not match configured secret", async () => {
      await expect(
        notificationController.handleDeliveryReport(
          { csms_id: "csms-101", status: "DELIVERED" },
          "wrong-secret",
        ),
      ).rejects.toThrow("Invalid delivery report callback secret");

      expect(mockPrisma.notificationLog.findFirst).not.toHaveBeenCalled();
    });

    it("should accept callback with valid secret via x-callback-secret header", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue({
        id: "log-uuid-1",
        idempotencyKey: "csms-101",
        status: "SENT",
      });
      mockPrisma.notificationLog.update.mockResolvedValue({
        id: "log-uuid-1",
        status: "DELIVERED",
      });

      const result = await notificationController.handleDeliveryReport(
        {
          csms_id: "csms-101",
          reference_id: "SSL-REF-1",
          msisdn: "8801712345678",
          status: "DELIVERED",
        },
        undefined,
        undefined,
        TEST_SHARED_SECRET, // headerSecret
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe("DELIVERED");
      expect(mockPrisma.notificationLog.update).toHaveBeenCalledWith({
        where: { id: "log-uuid-1" },
        data: {
          status: "DELIVERED",
          updatedAt: expect.any(Date),
        },
      });
    });

    it("should accept callback with valid secret via query parameter ?secret=...", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue({
        id: "log-uuid-2",
        providerId: "SSL-REF-2",
        status: "SENT",
      });
      mockPrisma.notificationLog.update.mockResolvedValue({
        id: "log-uuid-2",
        status: "DELIVERED",
      });

      const result = await notificationController.handleDeliveryReport(
        {
          reference_id: "SSL-REF-2",
          status: "SUCCESS",
        },
        TEST_SHARED_SECRET, // querySecret
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe("DELIVERED");
      expect(mockPrisma.notificationLog.update).toHaveBeenCalledWith({
        where: { id: "log-uuid-2" },
        data: {
          status: "DELIVERED",
          updatedAt: expect.any(Date),
        },
      });
    });

    it("should accept callback with valid secret via Authorization: Bearer token header", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue({
        id: "log-uuid-3",
        idempotencyKey: "csms-bearer",
        status: "SENT",
      });
      mockPrisma.notificationLog.update.mockResolvedValue({
        id: "log-uuid-3",
        status: "DELIVERED",
      });

      const result = await notificationController.handleDeliveryReport(
        { csms_id: "csms-bearer", status: "DELIVERED" },
        undefined,
        undefined,
        undefined,
        undefined,
        `Bearer ${TEST_SHARED_SECRET}`, // authHeader
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe("DELIVERED");
    });

    it("should mark status as FAILED when delivery fails (UNDELIVERED / REJECTED / EXPIRED)", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue({
        id: "log-uuid-4",
        idempotencyKey: "csms-failed",
        status: "SENT",
      });
      mockPrisma.notificationLog.update.mockResolvedValue({
        id: "log-uuid-4",
        status: "FAILED",
      });

      const result = await notificationController.handleDeliveryReport(
        {
          csms_id: "csms-failed",
          sms_status: "UNDELIVERED",
        },
        TEST_SHARED_SECRET,
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe("FAILED");
      expect(mockPrisma.notificationLog.update).toHaveBeenCalledWith({
        where: { id: "log-uuid-4" },
        data: {
          status: "FAILED",
          updatedAt: expect.any(Date),
        },
      });
    });

    it("should acknowledge callback gracefully when no matching log is found", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue(null);

      const result = await notificationController.handleDeliveryReport(
        { csms_id: "unknown-csms", status: "DELIVERED" },
        TEST_SHARED_SECRET,
      );

      expect(result.success).toBe(true);
      expect(result.message).toContain("log not found");
      expect(mockPrisma.notificationLog.update).not.toHaveBeenCalled();
    });

    it("should reject secret with mismatched length safely via timingSafeEqual without leaking length", async () => {
      await expect(
        notificationController.handleDeliveryReport(
          { csms_id: "csms-101", status: "DELIVERED" },
          "short",
        ),
      ).rejects.toThrow("Invalid delivery report callback secret");
    });

    it("should handle batch / array of delivery report items", async () => {
      mockPrisma.notificationLog.findFirst
        .mockResolvedValueOnce({
          id: "log-batch-1",
          idempotencyKey: "csms-b1",
          status: "SENT",
        })
        .mockResolvedValueOnce({
          id: "log-batch-2",
          idempotencyKey: "csms-b2",
          status: "SENT",
        });
      mockPrisma.notificationLog.update.mockResolvedValue({
        status: "DELIVERED",
      });

      const batchResult = await notificationController.handleDeliveryReport(
        [
          { csms_id: "csms-b1", status: "DELIVERED" },
          { csms_id: "csms-b2", status: "FAILED" },
        ],
        TEST_SHARED_SECRET,
      );

      expect((batchResult as any).count).toBe(2);
      expect((batchResult as any).results[0].status).toBe("DELIVERED");
      expect((batchResult as any).results[1].status).toBe("FAILED");
    });

    it("should safely handle delivery report without csms_id or reference_id without crashing", async () => {
      const result = await notificationController.handleDeliveryReport(
        { status: "DELIVERED" },
        TEST_SHARED_SECRET,
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain("No csms_id or reference_id provided");
      expect(mockPrisma.notificationLog.findFirst).not.toHaveBeenCalled();
    });
  });

  describe("Campaign Cost Estimate Endpoint", () => {
    it("should return accurate segments and cost estimate for campaign via POST /notification/estimate", async () => {
      const banglaMessage = "আস-সালামু আলাইকুম। কর্মশালায় উপস্থিতির জন্য ধন্যবাদ।"; // 52 chars
      const response = await notificationController.estimateCampaign({
        text: banglaMessage,
        recipientCount: 500,
        costPerSegment: 0.35,
      });

      expect(response.recipientCount).toBe(500);
      expect(response.isUnicode).toBe(true);
      expect(response.encoding).toBe("UCS-2");
      expect(response.segmentsPerMessage).toBe(1);
      expect(response.totalSegments).toBe(500);
      expect(response.totalEstimatedCost).toBe(175); // 500 * 1 * 0.35 = 175.00
      expect(response.currency).toBe("BDT");
    });

    it("should calculate multi-part campaign costs accurately for 71-char Unicode message", async () => {
      const text71 = "ক".repeat(71);
      const response = await notificationController.estimateCampaign({
        text: text71,
        recipientCount: 2000,
      });

      expect(response.recipientCount).toBe(2000);
      expect(response.segmentsPerMessage).toBe(2);
      expect(response.totalSegments).toBe(4000);
      expect(response.totalEstimatedCost).toBe(1400); // 4000 * 0.35 = 1400.00
    });
  });

  describe("Balance Endpoint", () => {
    it("should return gateway balance via GET /notification/balance", async () => {
      // In test/sandbox environment, checkBalance returns mock balance
      const response = await notificationController.getBalance();
      expect(response.status).toBe("SUCCESS");
      expect(response.currency).toBe("BDT");
      expect(typeof response.balance).toBe("number");
    });
  });

  describe("HTTP Pipeline & RolesGuard Integration", () => {
    let nestApp: any;
    let serverUrl: string;

    beforeAll(async () => {
      const { Test } = await import("@nestjs/testing");
      const { Reflector } = await import("@nestjs/core");
      const { RolesGuard } = await import("../../auth/roles.guard");

      const moduleRef = await Test.createTestingModule({
        controllers: [NotificationController],
        providers: [
          { provide: NotificationService, useValue: notificationService },
          RolesGuard,
          Reflector,
        ],
      }).compile();

      nestApp = moduleRef.createNestApplication();
      nestApp.useGlobalGuards(new RolesGuard(nestApp.get(Reflector)));
      await nestApp.listen(0);
      const server: any = nestApp.getHttpServer();
      const port = server.address().port;
      serverUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      if (nestApp) {
        await nestApp.close();
      }
    });

    it("should allow anonymous telco gateway request to POST /notification/sms/delivery-report with valid secret through RolesGuard", async () => {
      mockPrisma.notificationLog.findFirst.mockResolvedValue({
        id: "log-uuid-http",
        idempotencyKey: "csms-http",
        status: "SENT",
      });
      mockPrisma.notificationLog.update.mockResolvedValue({
        id: "log-uuid-http",
        status: "DELIVERED",
      });

      const res = await fetch(`${serverUrl}/notification/sms/delivery-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-secret": TEST_SHARED_SECRET,
        },
        body: JSON.stringify({
          csms_id: "csms-http",
          status: "DELIVERED",
        }),
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.status).toBe("DELIVERED");
    });

    it("should reject request to POST /notification/sms/delivery-report with invalid secret", async () => {
      const res = await fetch(`${serverUrl}/notification/sms/delivery-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-secret": "wrong-secret",
        },
        body: JSON.stringify({
          csms_id: "csms-http",
          status: "DELIVERED",
        }),
      });

      expect(res.status).toBe(401);
    });
  });
});
