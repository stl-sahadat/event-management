import { describe, it, expect, vi, beforeEach } from "vitest";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { AdminUsersService } from "./admin-users.service";

describe("AdminUsersService RBAC & Invariants", () => {
  let service: AdminUsersService;
  let prisma: any;
  let auditService: any;
  let redisService: any;
  let authService: any;

  beforeEach(() => {
    prisma = {
      adminUser: {
        findUnique: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
      },
      role: {
        upsert: vi.fn(),
      },
    };
    auditService = { logAction: vi.fn().mockResolvedValue(undefined) };
    redisService = { del: vi.fn().mockResolvedValue(undefined) };
    authService = { hashPassword: vi.fn().mockResolvedValue("hashed") };
    service = new AdminUsersService(
      prisma,
      auditService,
      redisService,
      authService,
    );
  });

  it("forbids non-super_admin from creating users or changing roles", async () => {
    await expect(
      service.createUser(
        {
          email: "new@assunnah.org",
          role: "admin",
          temporaryPassword: "Password123!",
        },
        { id: "adm-1", email: "adm@assunnah.org", role: "admin" },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.changeRole("u-2", "super_admin", {
        id: "adm-1",
        email: "adm@assunnah.org",
        role: "admin",
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("forbids self-elevation / self-role-change and self-deactivation", async () => {
    await expect(
      service.changeRole("sup-1", "admin", {
        id: "sup-1",
        email: "sup@assunnah.org",
        role: "super_admin",
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.setStatus("sup-1", false, {
        id: "sup-1",
        email: "sup@assunnah.org",
        role: "super_admin",
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("forbids demoting or deactivating the last active super_admin", async () => {
    prisma.adminUser.findUnique.mockResolvedValue({
      id: "sup-last",
      email: "last@assunnah.org",
      isActive: true,
      role: { name: "super_admin" },
    });
    prisma.adminUser.count.mockResolvedValue(1);

    await expect(
      service.changeRole("sup-last", "admin", {
        id: "sup-other",
        email: "other@assunnah.org",
        role: "super_admin",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.setStatus("sup-last", false, {
        id: "sup-other",
        email: "other@assunnah.org",
        role: "super_admin",
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
