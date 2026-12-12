import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { normalizeMobile } from "@as-sunnah/shared";

export interface UpsertVerifiedImamDto {
  name: string;
  mobile: string;
  email?: string | null;
  imamRole?: string | null;
  isVerified?: boolean;
}

export interface UpdateVerifiedImamDto {
  name?: string;
  mobile?: string;
  email?: string | null;
  imamRole?: string | null;
  isVerified?: boolean;
  status?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
}

@Injectable()
export class VerifiedImamsService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeRequiredMobile(mobile: string): string {
    try {
      return normalizeMobile(mobile);
    } catch {
      throw new BadRequestException(
        "সঠিক বাংলাদেশি মোবাইল নম্বর প্রদান করুন (যেমন: 017XXXXXXXX)",
      );
    }
  }

  private cleanOptional(value?: string | null): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  async list(options: { search?: string; filter?: string } = {}) {
    const search = options.search?.trim();
    const filter = options.filter || "all";

    const where: any = {
      deletedAt: null,
    };

    if (filter === "verified") {
      where.is_verified_imam = true;
      where.status = "ACTIVE";
    } else if (filter === "unverified") {
      where.OR = [{ is_verified_imam: false }, { status: { not: "ACTIVE" } }];
    }

    if (search) {
      const searchConditions = [
        { name: { contains: search, mode: "insensitive" } },
        { mobile: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { imam_role: { contains: search, mode: "insensitive" } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const [profiles, total, verified] = await Promise.all([
      this.prisma.profile.findMany({
        where,
        orderBy: [{ is_verified_imam: "desc" }, { updatedAt: "desc" }],
        take: 200,
        select: {
          id: true,
          name: true,
          mobile: true,
          email: true,
          imam_role: true,
          is_verified_imam: true,
          status: true,
          category: true,
          total_points: true,
          createdAt: true,
          updatedAt: true,
          division: { select: { id: true, nameBn: true } },
          district: { select: { id: true, nameBn: true } },
        },
      }),
      this.prisma.profile.count({ where: { deletedAt: null } }),
      this.prisma.profile.count({
        where: { deletedAt: null, is_verified_imam: true, status: "ACTIVE" },
      }),
    ]);

    return {
      data: profiles,
      stats: {
        total,
        verified,
        unverified: Math.max(0, total - verified),
      },
    };
  }

  async upsert(dto: UpsertVerifiedImamDto) {
    if (!dto.name || !dto.name.trim()) {
      throw new BadRequestException("ইমাম বা ট্রেইনির নাম প্রদান করুন");
    }
    if (!dto.mobile || !dto.mobile.trim()) {
      throw new BadRequestException("মোবাইল নম্বর প্রদান করুন");
    }

    const normalizedMobile = this.normalizeRequiredMobile(dto.mobile);
    const email = this.cleanOptional(dto.email);
    const imamRole = this.cleanOptional(dto.imamRole) || "ইমাম ও খতীব";
    const isVerified = dto.isVerified !== false;

    if (email) {
      const emailOwner = await this.prisma.profile.findFirst({
        where: { email, mobile: { not: normalizedMobile } },
      });
      if (emailOwner) {
        throw new ConflictException("এই ইমেইলটি অন্য একটি প্রোফাইলে ব্যবহৃত হচ্ছে");
      }
    }

    const existing = await this.prisma.profile.findUnique({
      where: { mobile: normalizedMobile },
    });

    if (
      isVerified &&
      existing &&
      (existing.category !== "USER" ||
        /teacher|volunteer|স্বেচ্ছাসেবক|শিক্ষক/i.test(
          `${imamRole} ${String((existing.metadata as any)?.designation || "")}`,
        ))
    ) {
      throw new BadRequestException(
        "শুধুমাত্র ইমাম ক্যাটাগরির প্রোফাইলকে ভেরিফাইড ইমাম হিসেবে চিহ্নিত করা যাবে",
      );
    }

    if (existing) {
      return this.prisma.profile.update({
        where: { id: existing.id },
        data: {
          name: dto.name.trim(),
          email,
          imam_role: imamRole,
          is_verified_imam: isVerified,
          ...(isVerified && !existing.portal_enabled
            ? {
                portal_enabled: true,
                portal_enabled_at: new Date(),
                portal_enabled_reason: "admin",
              }
            : {}),
          status: isVerified ? "ACTIVE" : existing.status,
          deletedAt: null,
        },
      });
    }

    return this.prisma.profile.create({
      data: {
        name: dto.name.trim(),
        mobile: normalizedMobile,
        email,
        imam_role: imamRole,
        is_verified_imam: isVerified,
        ...(isVerified
          ? {
              portal_enabled: true,
              portal_enabled_at: new Date(),
              portal_enabled_reason: "admin",
            }
          : {}),
        status: "ACTIVE",
        category: "USER",
      },
    });
  }

  async update(id: string, dto: UpdateVerifiedImamDto) {
    const existing = await this.prisma.profile.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("প্রোফাইল পাওয়া যায়নি");
    }

    const nextMobile = dto.mobile
      ? this.normalizeRequiredMobile(dto.mobile)
      : existing.mobile;
    const nextEmail =
      dto.email !== undefined ? this.cleanOptional(dto.email) : existing.email;

    if (nextMobile !== existing.mobile) {
      const mobileOwner = await this.prisma.profile.findUnique({
        where: { mobile: nextMobile },
      });
      if (mobileOwner) {
        throw new ConflictException("এই মোবাইল নম্বরটি অন্য প্রোফাইলে ব্যবহৃত হচ্ছে");
      }
    }

    if (nextEmail && nextEmail !== existing.email) {
      const emailOwner = await this.prisma.profile.findFirst({
        where: { email: nextEmail, id: { not: id } },
      });
      if (emailOwner) {
        throw new ConflictException("এই ইমেইলটি অন্য প্রোফাইলে ব্যবহৃত হচ্ছে");
      }
    }

    if (
      dto.isVerified === true &&
      (existing.category !== "USER" ||
        /teacher|volunteer|স্বেচ্ছাসেবক|শিক্ষক/i.test(
          `${dto.imamRole ?? existing.imam_role ?? ""} ${String((existing.metadata as any)?.designation || "")}`,
        ))
    ) {
      throw new BadRequestException(
        "শুধুমাত্র ইমাম ক্যাটাগরির প্রোফাইলকে ভেরিফাইড ইমাম হিসেবে চিহ্নিত করা যাবে",
      );
    }

    return this.prisma.profile.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        mobile: nextMobile,
        email: nextEmail,
        ...(dto.imamRole !== undefined
          ? { imam_role: this.cleanOptional(dto.imamRole) }
          : {}),
        ...(dto.isVerified !== undefined
          ? { is_verified_imam: dto.isVerified }
          : {}),
        ...(dto.isVerified === true && !existing.portal_enabled
          ? {
              portal_enabled: true,
              portal_enabled_at: new Date(),
              portal_enabled_reason: "admin",
            }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async revokeVerification(id: string) {
    const existing = await this.prisma.profile.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("প্রোফাইল পাওয়া যায়নি");
    }

    return this.prisma.profile.update({
      where: { id },
      data: { is_verified_imam: false },
    });
  }
}
