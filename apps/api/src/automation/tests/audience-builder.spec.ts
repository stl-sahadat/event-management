// Test Suite: Dynamic Audience Builder
// Purpose: Verify runtime dynamic audience query compilation, geospatial boundaries, star band filtering, and list normalization

import { describe, it, expect, beforeEach, vi } from "vitest";
import { AudienceBuilderService } from "../audience-builder.service";
import { PrismaService } from "../../prisma/prisma.service";
import { ProfileCategory, ProfileStatus } from "@prisma/client";

describe("AudienceBuilderService", () => {
  let service: AudienceBuilderService;
  let prisma: PrismaService;

  beforeEach(() => {
    prisma = {
      profile: {
        findMany: vi.fn(),
        count: vi.fn(),
      },
    } as any;
    service = new AudienceBuilderService(prisma);
  });

  describe("buildWhereClause", () => {
    it("should default to deletedAt: null, mergedIntoId: null and status: ACTIVE when empty criteria given", () => {
      const clause = service.buildWhereClause({}) as any;
      expect(clause.AND).toBeDefined();
      expect(clause.AND).toContainEqual({ deletedAt: null });
      expect(clause.AND).toContainEqual({ mergedIntoId: null });
      expect(clause.AND).toContainEqual({ status: ProfileStatus.ACTIVE });
    });

    it("should handle 'all: true' by only checking deletedAt, mergedIntoId, and status", () => {
      const clause = service.buildWhereClause({ all: true }) as any;
      expect(clause.AND).toContainEqual({ deletedAt: null });
      expect(clause.AND).toContainEqual({ mergedIntoId: null });
      expect(clause.AND).toContainEqual({ status: ProfileStatus.ACTIVE });
      // Should not add division or tags
      expect(clause.divisionId).toBeUndefined();
    });

    it("should filter by category", () => {
      const clause = service.buildWhereClause({
        category: [ProfileCategory.USER, ProfileCategory.PARTNER],
      }) as any;
      expect(clause.AND).toContainEqual({
        category: { in: [ProfileCategory.USER, ProfileCategory.PARTNER] },
      });
    });

    it("should filter by eventId via submissions, checkIns, attendances and certificates", () => {
      const eventId = "event-123";
      const clause = service.buildWhereClause({ eventId }) as any;
      const orCondition = clause.AND.find((c: any) => c.OR);
      expect(orCondition).toBeDefined();
      expect(orCondition.OR).toContainEqual({
        submissions: {
          some: {
            formVersion: {
              formDefinition: { eventId },
            },
          },
        },
      });
      expect(orCondition.OR).toContainEqual({
        checkIns: { some: { eventId } },
      });
      expect(orCondition.OR).toContainEqual({
        attendances: { some: { classSession: { eventId } } },
      });
      expect(orCondition.OR).toContainEqual({
        certificates: { some: { eventId } },
      });
    });

    it("should filter by batchId (classSessionId in attendances)", () => {
      const batchId = "session-batch-456";
      const clause = service.buildWhereClause({ batchId }) as any;
      expect(clause.AND).toContainEqual({
        attendances: { some: { classSessionId: batchId } },
      });
    });

    it("should filter by geospatial hierarchy (division, district, upazila, union)", () => {
      const clause = service.buildWhereClause({
        divisionId: "div-1",
        districtId: "dist-2",
        upazilaId: "upz-3",
        unionId: "uni-4",
      }) as any;
      expect(clause.AND).toContainEqual({ divisionId: "div-1" });
      expect(clause.AND).toContainEqual({ districtId: "dist-2" });
      expect(clause.AND).toContainEqual({ upazilaId: "upz-3" });
      expect(clause.AND).toContainEqual({ unionId: "uni-4" });
    });

    it("should filter by star band (min and max rating)", () => {
      const clause = service.buildWhereClause({
        starBand: { min: 3, max: 5 },
      }) as any;
      expect(clause.AND).toContainEqual({
        stars: { gte: 3, lte: 5 },
      });
    });

    it("should clamp and order star band within valid 1-5 range", () => {
      const clause = service.buildWhereClause({
        starBand: { min: 5, max: 2 },
      }) as any;
      expect(clause.AND).toContainEqual({
        stars: { gte: 2, lte: 5 },
      });
    });

    it("should filter by red_flag status", () => {
      const clause = service.buildWhereClause({ redFlag: true }) as any;
      expect(clause.AND).toContainEqual({ red_flag: true });
    });

    it("should filter by inactivity (last_activity_at older than N days)", () => {
      const clause = service.buildWhereClause({ inactiveDays: 60 }) as any;
      const condition = clause.AND.find((c: any) => c.last_activity_at);
      expect(condition).toBeDefined();
      expect(condition.last_activity_at.lt).toBeInstanceOf(Date);
    });

    it("should normalize and filter by uploadedList of mobiles and UUIDs", () => {
      const uuid = "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d";
      const rawMobile = "01712345678";
      const clause = service.buildWhereClause({
        uploadedList: [uuid, rawMobile],
      }) as any;

      const uploadOr = clause.AND.find((c: any) => c.OR && c.OR[0]?.id);
      expect(uploadOr).toBeDefined();
      expect(uploadOr.OR).toContainEqual({ id: { in: [uuid] } });
      expect(uploadOr.OR).toContainEqual({
        mobile: { in: ["+8801712345678"] },
      });
    });

    it("should handle email addresses in uploadedList", () => {
      const email = "trainee@as-sunnah.org";
      const clause = service.buildWhereClause({
        uploadedList: [email],
      }) as any;

      const uploadOr = clause.AND.find((c: any) => c.OR);
      expect(uploadOr).toBeDefined();
      expect(uploadOr.OR).toContainEqual({ email: { in: [email] } });
    });
  });

  describe("resolveAudience & estimateAudienceSize", () => {
    it("should call prisma.profile.findMany with constructed where clause and support take limit", async () => {
      const mockProfiles = [
        { id: "p1", name: "মুহাম্মদ", mobile: "+8801711111111" },
        { id: "p2", name: "আব্দুল্লাহ", mobile: "+8801722222222" },
      ];
      (prisma.profile.findMany as any).mockResolvedValue(mockProfiles);

      const result = await service.resolveAudience(
        { districtId: "dist-dhaka" },
        5,
      );
      expect(prisma.profile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 5 }),
      );
      expect(result).toHaveLength(2);
      expect(result[0].mobile).toBe("+8801711111111");
    });

    it("should call prisma.profile.count for fast audience estimation", async () => {
      (prisma.profile.count as any).mockResolvedValue(150);

      const count = await service.estimateAudienceSize({
        divisionId: "div-dhaka",
      });
      expect(prisma.profile.count).toHaveBeenCalled();
      expect(count).toBe(150);
    });
  });
});
