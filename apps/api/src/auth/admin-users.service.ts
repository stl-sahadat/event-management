import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { RedisService } from "../common/redis/redis.service";
import { AuthService } from "./auth.service";
import { CreateAdminUserDto } from "./dto/admin-users.dto";

export interface AdminActor {
  id: string;
  email: string;
  role: string;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly redisService: RedisService,
    private readonly authService: AuthService,
  ) {}

  async listUsers() {
    const users = await this.prisma.adminUser.findMany({
      select: {
        id: true,
        email: true,
        totpEnabled: true,
        isActive: true,
        mustChangePassword: true,
        failedLoginCount: true,
        lockedUntil: true,
        lastLoginAt: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        email: "asc",
      },
    });

    const now = new Date();
    return {
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        role: u.role?.name || "admin",
        totpEnabled: u.totpEnabled,
        isActive: u.isActive,
        mustChangePassword: u.mustChangePassword,
        failedLoginCount: u.failedLoginCount,
        lockedUntil: u.lockedUntil,
        isLocked: Boolean(u.lockedUntil && u.lockedUntil > now),
        lastLoginAt: u.lastLoginAt,
      })),
    };
  }

  async createUser(dto: CreateAdminUserDto, actor: AdminActor) {
    if (actor.role !== "super_admin") {
      throw new ForbiddenException(
        "শুধুমাত্র সুপার অ্যাডমিন নতুন অ্যাডমিন তৈরি ও রোল নির্ধারণ করতে পারবেন",
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.adminUser.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException("এই ইমেইলে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে");
    }

    const roleRecord = await this.prisma.role.upsert({
      where: { name: dto.role },
      update: {},
      create: { name: dto.role },
    });

    const passwordHash = await this.authService.hashPassword(
      dto.temporaryPassword,
    );

    const created = await this.prisma.adminUser.create({
      data: {
        email,
        passwordHash,
        roleId: roleRecord.id,
        isActive: true,
        mustChangePassword: true,
        totpEnabled: false,
        tokenVersion: 1,
      },
      include: { role: true },
    });

    await this.auditService.logAction(actor.id, "ADMIN_USER_CREATED", {
      entityType: "AdminUser",
      entityId: created.id,
      targetEmail: created.email,
      role: roleRecord.name,
      mustChangePassword: true,
    });

    return {
      id: created.id,
      email: created.email,
      role: roleRecord.name,
      isActive: created.isActive,
      mustChangePassword: created.mustChangePassword,
      totpEnabled: created.totpEnabled,
    };
  }

  async changeRole(targetId: string, newRole: string, actor: AdminActor) {
    if (actor.role !== "super_admin") {
      throw new ForbiddenException(
        "শুধুমাত্র সুপার অ্যাডমিন রোল পরিবর্তন করতে পারবেন",
      );
    }

    if (targetId === actor.id) {
      throw new ForbiddenException("নিজের রোল পরিবর্তন বা উন্নীত করা যাবে না");
    }

    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new NotFoundException("অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি");
    }

    const currentRole = target.role?.name || "admin";
    if (currentRole === "super_admin" && newRole !== "super_admin") {
      const activeSuperAdmins = await this.prisma.adminUser.count({
        where: {
          isActive: true,
          role: { name: "super_admin" },
        },
      });
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException(
          "সর্বশেষ সুপার অ্যাডমিনকে অপসারণ বা ডিমোট করা যাবে না",
        );
      }
    }

    const roleRecord = await this.prisma.role.upsert({
      where: { name: newRole },
      update: {},
      create: { name: newRole },
    });

    const updated = await this.prisma.adminUser.update({
      where: { id: targetId },
      data: {
        roleId: roleRecord.id,
        tokenVersion: { increment: 1 },
      },
      include: { role: true },
    });

    await this.auditService.logAction(actor.id, "ADMIN_USER_ROLE_CHANGED", {
      entityType: "AdminUser",
      entityId: targetId,
      targetEmail: target.email,
      fromRole: currentRole,
      toRole: newRole,
    });

    return {
      id: updated.id,
      email: updated.email,
      role: updated.role.name,
    };
  }

  async setStatus(targetId: string, isActive: boolean, actor: AdminActor) {
    if (targetId === actor.id && !isActive) {
      throw new ForbiddenException("নিজের অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না");
    }

    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new NotFoundException("অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি");
    }

    if (target.role?.name === "super_admin" && actor.role !== "super_admin") {
      throw new ForbiddenException(
        "সুপার অ্যাডমিনের অ্যাকাউন্ট পরিবর্তন করার অনুমতি নেই",
      );
    }

    if (!isActive && target.role?.name === "super_admin") {
      const activeSuperAdmins = await this.prisma.adminUser.count({
        where: {
          isActive: true,
          role: { name: "super_admin" },
        },
      });
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException(
          "সর্বশেষ সুপার অ্যাডমিনকে নিষ্ক্রিয় করা যাবে না",
        );
      }
    }

    const updated = await this.prisma.adminUser.update({
      where: { id: targetId },
      data: {
        isActive,
        ...(isActive ? {} : { tokenVersion: { increment: 1 } }),
      },
    });

    await this.auditService.logAction(
      actor.id,
      isActive ? "ADMIN_USER_REACTIVATED" : "ADMIN_USER_DEACTIVATED",
      {
        entityType: "AdminUser",
        entityId: targetId,
        targetEmail: target.email,
        isActive,
      },
    );

    return {
      id: updated.id,
      email: updated.email,
      isActive: updated.isActive,
    };
  }

  async unlockUser(targetId: string, actor: AdminActor) {
    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetId },
    });
    if (!target) {
      throw new NotFoundException("অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি");
    }

    await this.prisma.adminUser.update({
      where: { id: targetId },
      data: {
        failedLoginCount: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await this.redisService.del(`auth:locked:user:${targetId}`);
    await this.redisService.del(`auth:failed_login:user:${targetId}`);

    await this.auditService.logAction(actor.id, "ADMIN_USER_UNLOCKED", {
      entityType: "AdminUser",
      entityId: targetId,
      targetEmail: target.email,
    });

    return {
      success: true,
      id: target.id,
      email: target.email,
      isLocked: false,
    };
  }

  async resetTotp(targetId: string, actor: AdminActor) {
    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new NotFoundException("অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি");
    }

    if (target.role?.name === "super_admin" && actor.role !== "super_admin") {
      throw new ForbiddenException("সুপার অ্যাডমিনের TOTP রিসেট করার অনুমতি নেই");
    }

    await this.prisma.adminUser.update({
      where: { id: targetId },
      data: {
        totpSecret: null,
        totpEnabled: false,
        tokenVersion: { increment: 1 },
      },
    });

    await this.auditService.logAction(actor.id, "ADMIN_USER_TOTP_RESET", {
      entityType: "AdminUser",
      entityId: targetId,
      targetEmail: target.email,
    });

    return {
      success: true,
      id: target.id,
      email: target.email,
      totpEnabled: false,
    };
  }

  async forceLogout(targetId: string, actor: AdminActor) {
    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new NotFoundException("অ্যাডমিন ব্যবহারকারী পাওয়া যায়নি");
    }

    if (target.role?.name === "super_admin" && actor.role !== "super_admin") {
      throw new ForbiddenException("সুপার অ্যাডমিনের সেশন বাতিল করার অনুমতি নেই");
    }

    const updated = await this.prisma.adminUser.update({
      where: { id: targetId },
      data: {
        tokenVersion: { increment: 1 },
      },
    });

    await this.auditService.logAction(actor.id, "ADMIN_USER_FORCE_LOGOUT", {
      entityType: "AdminUser",
      entityId: targetId,
      targetEmail: target.email,
      tokenVersion: updated.tokenVersion,
    });

    return {
      success: true,
      id: target.id,
      email: target.email,
      tokenVersion: updated.tokenVersion,
    };
  }
}
