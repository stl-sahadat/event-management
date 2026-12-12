// Module: Trainee Sanitizer Interceptor Tests
// Purpose: Unit and regression tests for deep stripping of forbidden internal evaluation fields

import { describe, it, expect, vi } from "vitest";
import { InternalServerErrorException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  isForbiddenKey,
  sanitizeForbiddenKeys,
  findForbiddenKeys,
  TraineeSanitizerInterceptor,
} from "./trainee-sanitizer.interceptor";
import { of, firstValueFrom } from "rxjs";

describe("TraineeSanitizerInterceptor & Security Sanitizer", () => {
  describe("isForbiddenKey", () => {
    it("should correctly identify all forbidden internal evaluation key patterns", () => {
      const forbidden = [
        "stars",
        "Stars",
        "STARS",
        "star",
        "rating",
        "Rating",
        "ratings",
        "redFlag",
        "RedFlag",
        "red_flag",
        "RED_FLAG",
        "redflag",
        "internalNotes",
        "InternalNotes",
        "internal_notes",
        "internalnotes",
        "callLog",
        "CallLog",
        "call_log",
        "callLogs",
        "call_logs",
      ];

      for (const key of forbidden) {
        expect(isForbiddenKey(key)).toBe(true);
      }
    });

    it("should allow legitimate trainee fields", () => {
      const allowed = [
        "id",
        "name",
        "email",
        "mobile",
        "category",
        "status",
        "total_points",
        "districtId",
        "district",
        "submissions",
        "checkIns",
        "createdAt",
        "updatedAt",
        "trainings",
        "batchName",
        "progress",
        "title",
        "venue",
      ];

      for (const key of allowed) {
        expect(isForbiddenKey(key)).toBe(false);
      }
    });
  });

  describe("sanitizeForbiddenKeys (Recursive Deep Stripper)", () => {
    it("should recursively strip forbidden keys at all nesting levels", () => {
      const input = {
        id: "prof-1",
        name: "Imam Abu Hanifa",
        stars: 5,
        rating: 4.9,
        red_flag: true,
        nested: {
          title: "Class 1",
          internalNotes: "Must monitor attendance",
          callLog: [{ date: "2026-11-20", note: "Called candidate" }],
          deep: {
            stars: 3,
            redFlag: false,
            safeField: "This is safe",
          },
        },
        items: [
          { id: 1, stars: 4, name: "Item A" },
          { id: 2, rating: 5, name: "Item B" },
        ],
      };

      const result = sanitizeForbiddenKeys(input);

      expect(result).toEqual({
        id: "prof-1",
        name: "Imam Abu Hanifa",
        nested: {
          title: "Class 1",
          deep: {
            safeField: "This is safe",
          },
        },
        items: [
          { id: 1, name: "Item A" },
          { id: 2, name: "Item B" },
        ],
      });

      // Verify deep search confirms zero violations
      const violations = findForbiddenKeys(result);
      expect(violations).toHaveLength(0);
    });

    it("should preserve Dates, Buffers, null, and primitives", () => {
      const testDate = new Date("2026-11-20T12:00:00Z");
      const testBuffer = Buffer.from("test-data");
      const input = {
        date: testDate,
        buffer: testBuffer,
        primitive: 123,
        flag: true,
        empty: null,
        stars: 5,
      };

      const result = sanitizeForbiddenKeys(input);
      expect(result.date).toBe(testDate);
      expect(result.buffer).toBe(testBuffer);
      expect(result.primitive).toBe(123);
      expect(result.flag).toBe(true);
      expect(result.empty).toBeNull();
      expect((result as any).stars).toBeUndefined();
    });
  });

  describe("TraineeSanitizerInterceptor Execution", () => {
    it("should sanitize trainee-facing responses", async () => {
      const interceptor = new TraineeSanitizerInterceptor();
      const mockExecutionContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            url: "/trainee/profile",
            user: { role: "trainee" },
          }),
        }),
      } as any;

      const mockCallHandler = {
        handle: () =>
          of({
            profile: {
              id: "prof-1",
              name: "Rahim",
              stars: 4,
              red_flag: false,
              internalNotes: "Staff note",
            },
          }),
      };

      const observable = interceptor.intercept(
        mockExecutionContext,
        mockCallHandler,
      );
      let sanitizedData: any;
      observable.subscribe((data) => {
        sanitizedData = data;
      });

      expect(sanitizedData.profile.id).toBe("prof-1");
      expect(sanitizedData.profile.name).toBe("Rahim");
      expect(sanitizedData.profile.stars).toBeUndefined();
      expect(sanitizedData.profile.red_flag).toBeUndefined();
      expect(sanitizedData.profile.internalNotes).toBeUndefined();
    });

    it("should not strip fields on admin routes for admin users", async () => {
      const interceptor = new TraineeSanitizerInterceptor();
      const mockExecutionContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            url: "/admin/profiles",
            user: { role: "admin" },
          }),
        }),
      } as any;

      const mockCallHandler = {
        handle: () =>
          of({
            profile: {
              id: "prof-1",
              name: "Rahim",
              stars: 4,
              red_flag: false,
            },
          }),
      };

      const observable = interceptor.intercept(
        mockExecutionContext,
        mockCallHandler,
      );
      let adminData: any;
      observable.subscribe((data) => {
        adminData = data;
      });

      expect(adminData.profile.stars).toBe(4);
      expect(adminData.profile.red_flag).toBe(false);
    });

    it("should handle circular references and Express ServerResponse objects without throwing RangeError", () => {
      const circular: any = { id: "c-1", stars: 5 };
      circular.self = circular;
      const sanitizedCircular = sanitizeForbiddenKeys(circular);
      expect(sanitizedCircular.id).toBe("c-1");
      expect(sanitizedCircular.stars).toBeUndefined();

      const fakeRes: any = { setHeader: vi.fn() };
      fakeRes.req = { res: fakeRes };
      expect(sanitizeForbiddenKeys(fakeRes)).toBe(fakeRes);
    });

    it("should handle 10,000-level deep nesting iteratively without RangeError and strip leaf secrets", () => {
      const root: Record<string, any> = { name: "top", stars: 5 };
      let cursor = root;
      for (let i = 0; i < 10_000; i++) {
        cursor.next = { level: i };
        cursor = cursor.next;
      }
      cursor.stars = 4;
      cursor.rating = 4.9;
      cursor.red_flag = true;
      cursor.safe = "leaf-ok";

      const sanitized = sanitizeForbiddenKeys(root);
      expect(sanitized.name).toBe("top");
      expect((sanitized as any).stars).toBeUndefined();

      let cur: any = sanitized;
      for (let i = 0; i < 10_000; i++) {
        cur = cur.next;
      }
      expect(cur.safe).toBe("leaf-ok");
      expect(cur.stars).toBeUndefined();
      expect(cur.rating).toBeUndefined();
      expect(cur.red_flag).toBeUndefined();
      expect(findForbiddenKeys(sanitized)).toEqual([]);
    });

    it("should sanitize Map, Set, BigInt, Prisma.Decimal, and custom class instances with toJSON()", () => {
      class CustomEntityWithToJson {
        toJSON() {
          return {
            id: "ent-1",
            stars: 5,
            rating: 4.8,
            red_flag: true,
            safeField: "visible",
          };
        }
      }

      const decimalVal = new Prisma.Decimal("123.45");
      const input = {
        big: BigInt("9007199254740993"),
        amount: decimalVal,
        date: new Date("2026-11-28T00:00:00Z"),
        buf: Buffer.from("abc"),
        mapVal: new Map<any, any>([
          ["stars", 5],
          ["safeKey", { rating: 4.5, ok: true }],
        ]),
        setVal: new Set([{ red_flag: true, name: "kept" }]),
        entity: new CustomEntityWithToJson(),
      };

      const result = sanitizeForbiddenKeys(input);

      expect(result.big).toBe(BigInt("9007199254740993"));
      expect(String(result.amount)).toBe("123.45");
      expect(result.date).toBeInstanceOf(Date);
      expect(Buffer.isBuffer(result.buf)).toBe(true);

      // Map entries with forbidden keys must be stripped and nested values sanitized
      expect((result.mapVal as Map<any, any>).has("stars")).toBe(false);
      expect((result.mapVal as Map<any, any>).get("safeKey")).toEqual({
        ok: true,
      });

      // Set elements must be sanitized
      const setItems = Array.from(result.setVal as Set<any>);
      expect(setItems).toEqual([{ name: "kept" }]);

      // Class instances with toJSON() must have toJSON() output sanitized
      expect((result.entity as any).stars).toBeUndefined();
      expect((result.entity as any).rating).toBeUndefined();
      expect((result.entity as any).red_flag).toBeUndefined();
      expect((result.entity as any).safeField).toBe("visible");

      expect(findForbiddenKeys(result)).toEqual([]);
    });

    it("should fail closed with generic InternalServerErrorException and log when sanitization throws", async () => {
      const interceptor = new TraineeSanitizerInterceptor();
      const logErrorSpy = vi
        .spyOn((interceptor as any).logger, "error")
        .mockImplementation(() => {});

      const badPayload = {
        get boom(): string {
          throw new Error("Sensitive internal getter failure");
        },
      };

      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({
            url: "/trainee/profile",
            user: { role: "trainee" },
          }),
        }),
      } as any;

      await expect(
        firstValueFrom(
          interceptor.intercept(ctx, { handle: () => of(badPayload) }),
        ),
      ).rejects.toThrow(InternalServerErrorException);

      expect(logErrorSpy).toHaveBeenCalled();
      logErrorSpy.mockRestore();
    });
  });
});
