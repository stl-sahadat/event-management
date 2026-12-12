import { describe, it, expect, vi } from "vitest";
import { AuditService } from "./audit.service";

describe("SEC-011: AuditService Integrity & Fail-Closed Behavior", () => {
  it("never falls back to adminUser.findFirst() for an unknown adminId", async () => {
    const mockPrisma: any = {
      adminUser: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue({ id: "other-real-admin" }),
        upsert: vi.fn().mockResolvedValue({ id: "system-admin-id" }),
      },
      role: {
        upsert: vi.fn().mockResolvedValue({ id: "system-role-id" }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: "log-1" }),
      },
    };

    const svc = new AuditService(mockPrisma);
    await expect(
      svc.logAction("non-existent-admin", "SENSITIVE_DELETE", { target: "1" }),
    ).rejects.toThrow();
    expect(mockPrisma.adminUser.findFirst).not.toHaveBeenCalled();
  });

  it("retries on DB failure, raises alert, and refuses sensitive action instead of silently swallowing", async () => {
    const mockPrisma: any = {
      adminUser: {
        findUnique: vi.fn().mockResolvedValue({ id: "admin-1" }),
      },
      auditLog: {
        create: vi.fn().mockRejectedValue(new Error("DB connection lost")),
      },
    };

    const svc = new AuditService(mockPrisma);
    await expect(
      svc.logAction("admin-1", "ADMIN_ROLE_CHANGE", { role: "super_admin" }),
    ).rejects.toThrow(/Audit log write failed/i);

    // Must retry before failing
    expect(mockPrisma.auditLog.create.mock.calls.length).toBeGreaterThanOrEqual(
      2,
    );
  });
});
