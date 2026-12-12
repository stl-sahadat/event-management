// Module: Resource Service
// Purpose: Core business logic for resource management, audience-targeted notifications, access tracking, and analytics
// Key Features: CRUD, virus status enforcement, audience-filtered access logging, analytics aggregation, trainee library

import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional,
} from "@nestjs/common";
import * as path from "path";
import * as fs from "fs";
import { PrismaService } from "../prisma/prisma.service";
import { SignedUrlService } from "./signed-url.service";
import { AudienceTargetingService } from "./audience-targeting.service";
import { VirusScannerService } from "./virus-scanner.service";
import { PdfPreviewService } from "./pdf-preview.service";
import { TemplateService } from "../notification/template.service";
import { NotificationService } from "../notification/notification.service";
import { StorageService } from "../common/storage/storage.service";
import { normalizeStorageKey } from "../common/storage/storage.types";
import { retryAsync } from "../common/utils/retry.util";
import {
  ResourceType,
  IAudienceCriteria,
  NotificationChannel,
} from "../../../../packages/shared/src";

export interface CreateResourceDto {
  title: string;
  type: ResourceType;
  topic: string;
  language?: string;
  publishDate?: Date | string;
  fileUrl: string;
  previewUrl?: string;
  checksum?: string;
  fileSize?: number;
  mimeType?: string;
  audienceCriteria?: IAudienceCriteria;
  isPublished?: boolean;
}

export interface ResourceFilterDto {
  type?: ResourceType;
  topic?: string;
  search?: string;
  isPublished?: boolean;
  limit?: number;
  offset?: number;
}

@Injectable()
export class ResourceService {
  private readonly logger = new Logger(ResourceService.name);

  constructor(
    private prisma: PrismaService,
    private signedUrlService: SignedUrlService,
    private audienceTargetingService: AudienceTargetingService,
    private virusScannerService: VirusScannerService,
    private pdfPreviewService: PdfPreviewService,
    @Optional()
    private templateService?: TemplateService,
    @Optional()
    private notificationService?: NotificationService,
    @Optional()
    private objectStorage?: StorageService,
  ) {}

  private getStorage(): StorageService {
    if (!this.objectStorage) {
      this.objectStorage = new StorageService();
    }
    return this.objectStorage;
  }

  /**
   * Creates a new resource and initiates security checks
   */
  async createResource(dto: CreateResourceDto): Promise<any> {
    const resource = await this.prisma.resource.create({
      data: {
        title: dto.title,
        type: dto.type,
        topic: dto.topic,
        language: dto.language || "bn",
        publishDate: dto.publishDate ? new Date(dto.publishDate) : new Date(),
        fileUrl: dto.fileUrl,
        previewUrl: dto.previewUrl,
        checksum: dto.checksum,
        fileSize: dto.fileSize,
        mimeType: dto.mimeType,
        virusScanStatus: "PENDING",
        audienceCriteria: (dto.audienceCriteria as any) || {},
        analytics: { views: 0, downloads: 0 },
        isPublished: dto.isPublished ?? true,
      },
    });

    // Resolve local file path and trigger initial security scan if file exists
    const localFilePath = this.resolveLocalFilePath(dto.fileUrl);
    if (localFilePath && fs.existsSync(localFilePath)) {
      try {
        await retryAsync(
          () =>
            this.virusScannerService.scanAndUpdateResource(
              resource.id,
              localFilePath,
            ),
          {
            retries: 2,
            logger: this.logger,
            context: `ResourceService.scan(${resource.id})`,
          },
        );
      } catch (err) {
        await this.prisma.resource.update({
          where: { id: resource.id },
          data: { virusScanStatus: "INFECTED" },
        });
        throw err;
      }
    }

    return this.getResourceById(resource.id);
  }

  /**
   * Retrieves a single resource by ID
   */
  async getResourceById(id: string): Promise<any> {
    const resource = await this.prisma.resource.findUnique({
      where: { id },
      include: {
        khutbaSchedules: true,
      },
    });

    if (!resource) {
      throw new NotFoundException(`Resource with ID ${id} not found`);
    }

    return resource;
  }

  /**
   * Lists resources with filtering and pagination
   */
  async findResources(
    filter: ResourceFilterDto = {},
  ): Promise<{ items: any[]; total: number }> {
    const where: any = {};

    if (filter.type) {
      where.type = filter.type;
    }

    if (filter.topic) {
      where.topic = { contains: filter.topic, mode: "insensitive" };
    }

    if (typeof filter.isPublished === "boolean") {
      where.isPublished = filter.isPublished;
    }

    if (filter.search) {
      where.OR = [
        { title: { contains: filter.search, mode: "insensitive" } },
        { topic: { contains: filter.search, mode: "insensitive" } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        orderBy: { publishDate: "desc" },
        take: filter.limit || 50,
        skip: filter.offset || 0,
      }),
      this.prisma.resource.count({ where }),
    ]);

    return { items, total };
  }

  /**
   * Publishes a resource and dispatches notifications to targeted audience
   */
  async publishResource(id: string): Promise<any> {
    const resource = await this.getResourceById(id);

    const updated = await this.prisma.resource.update({
      where: { id },
      data: {
        isPublished: true,
        publishDate: new Date(),
      },
    });

    // Trigger audience notification
    await this.notifyAudience(id);

    return updated;
  }

  /**
   * Dispatches automatic notification to targeted audience on resource publish
   */
  async notifyAudience(resourceId: string): Promise<{ notifiedCount: number }> {
    const resource = await this.getResourceById(resourceId);
    if (!resource || !resource.isPublished) {
      return { notifiedCount: 0 };
    }

    const targetProfiles =
      await this.audienceTargetingService.findTargetProfiles(
        resource.audienceCriteria as IAudienceCriteria,
      );

    let notifiedCount = 0;

    for (const profile of targetProfiles) {
      if (!profile.mobile && !profile.email) continue;

      // Generate personalized signed expiring URL valid for 72 hours for notification recipients
      const { signedUrl } = this.signedUrlService.generateSignedUrl({
        resourceId: resource.id,
        profileId: profile.id,
        action: "view",
        expiresInSeconds: 72 * 3600,
      });

      const variables = {
        resourceTitle: resource.title,
        topic: resource.topic,
        type: resource.type,
        link: signedUrl,
      };

      if (this.templateService && this.notificationService) {
        try {
          const content = `New Foundation Resource: ${resource.title} (${resource.topic}). Access your copy: ${signedUrl}`;
          await this.notificationService.send(
            {
              templateId: "RESOURCE_PUBLISHED",
              to: profile.mobile || profile.email,
              content,
              variables,
            },
            {
              channel: profile.mobile
                ? NotificationChannel.SMS
                : NotificationChannel.EMAIL,
              priority: "normal",
            },
          );
          notifiedCount++;
        } catch (err) {
          this.logger.error(
            `Failed to send notification to profile ${profile.id}:`,
            err,
          );
        }
      } else {
        // Fallback: log notification record
        try {
          await this.prisma.notificationLog.create({
            data: {
              templateId: "RESOURCE_PUBLISHED",
              receiverId: profile.id,
              channel: profile.mobile ? "SMS" : "EMAIL",
              status: "SENT",
              idempotencyKey: `res-${resource.id}-${profile.id}`,
            },
          });
          notifiedCount++;
        } catch (err: any) {
          if (err?.code === "P2002") {
            // Idempotent skip ONLY for already-dispatched duplicate constraint
            continue;
          }
          this.logger.error(
            `ALERT: Failed recording notification log for resource ${resource.id}, profile ${profile.id}: ${err?.message || err}`,
          );
          throw err;
        }
      }
    }

    this.logger.log(
      `Dispatched notifications for resource ${resourceId} to ${notifiedCount} profiles`,
    );
    return { notifiedCount };
  }

  /**
   * Authorizes profile and records access (opened_at or downloaded_at), incrementing metrics
   */
  async accessResource(
    resourceId: string,
    profileId: string,
    action: "view" | "download",
    meta: { ipAddress?: string; userAgent?: string } = {},
  ): Promise<{
    resource: any;
    filePath?: string;
    presignedUrl?: string;
    fileUrl: string;
  }> {
    const resource = await this.getResourceById(resourceId);

    // 1. Strict virus scan status check
    if (resource.virusScanStatus === "INFECTED") {
      throw new ForbiddenException(
        "Access denied: Resource failed security virus scan",
      );
    }

    // 2. Strict publish status check
    if (!resource.isPublished) {
      throw new ForbiddenException(
        "Access denied: Resource is not published yet",
      );
    }

    // 3. Strict audience targeting authorization check
    await this.audienceTargetingService.assertProfileAuthorized(
      profileId,
      resource.audienceCriteria as IAudienceCriteria,
    );

    // 4. Record or update access log per profile
    const now = new Date();
    const existingAccess = await this.prisma.resourceAccess.findFirst({
      where: { profileId, resourceId },
    });

    if (existingAccess) {
      await this.prisma.resourceAccess.update({
        where: { id: existingAccess.id },
        data: {
          openedAt: action === "view" ? now : existingAccess.openedAt,
          downloadedAt:
            action === "download" ? now : existingAccess.downloadedAt,
          ipAddress: meta.ipAddress || existingAccess.ipAddress,
          userAgent: meta.userAgent || existingAccess.userAgent,
        },
      });
    } else {
      await this.prisma.resourceAccess.create({
        data: {
          profileId,
          resourceId,
          openedAt: action === "view" ? now : undefined,
          downloadedAt: action === "download" ? now : undefined,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    }

    // 4. Increment resource counters
    const updateData: any = {};
    if (action === "view") {
      updateData.viewCount = { increment: 1 };
    } else if (action === "download") {
      updateData.downloadCount = { increment: 1 };
    }

    const currentAnalytics = (resource.analytics as any) || {
      views: 0,
      downloads: 0,
    };
    updateData.analytics = {
      views: (currentAnalytics.views || 0) + (action === "view" ? 1 : 0),
      downloads:
        (currentAnalytics.downloads || 0) + (action === "download" ? 1 : 0),
    };

    await this.prisma.resource.update({
      where: { id: resourceId },
      data: updateData,
    });

    const storage = this.getStorage();
    if (storage.isS3Active()) {
      const key = normalizeStorageKey(resource.fileUrl);
      const filename = path.basename(resource.fileUrl);
      const presignedUrl = await storage.getPresignedDownloadUrl(key, {
        expiresInSeconds: 120,
        disposition: action === "download" ? "attachment" : "inline",
        filename,
        contentType: resource.mimeType || "application/pdf",
      });

      return {
        resource,
        presignedUrl: presignedUrl || undefined,
        fileUrl: resource.fileUrl,
      };
    }

    const localFilePath = this.resolveLocalFilePath(resource.fileUrl);

    return {
      resource,
      filePath: localFilePath,
      fileUrl: resource.fileUrl,
    };
  }

  /**
   * Returns comprehensive analytics for a resource in the admin dashboard
   */
  async getResourceAnalytics(resourceId: string): Promise<any> {
    const resource = await this.getResourceById(resourceId);

    const accessLogs = await this.prisma.resourceAccess.findMany({
      where: { resourceId },
      include: {
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            category: true,
            district: {
              select: { id: true, name: true, nameBn: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    // Calculate unique readers & downloaders
    const uniqueViewers = new Set<string>();
    const uniqueDownloaders = new Set<string>();
    const categoryCounts: Record<string, number> = {};
    const districtCounts: Record<string, number> = {};

    for (const log of accessLogs) {
      if (log.openedAt) uniqueViewers.add(log.profileId);
      if (log.downloadedAt) uniqueDownloaders.add(log.profileId);

      const cat = log.profile?.category || "UNKNOWN";
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

      const dist = log.profile?.district?.name || "Unassigned";
      districtCounts[dist] = (districtCounts[dist] || 0) + 1;
    }

    return {
      resourceId: resource.id,
      title: resource.title,
      type: resource.type,
      topic: resource.topic,
      totalViews: resource.viewCount,
      totalDownloads: resource.downloadCount,
      uniqueViewersCount: uniqueViewers.size,
      uniqueDownloadersCount: uniqueDownloaders.size,
      demographics: {
        byCategory: categoryCounts,
        byDistrict: districtCounts,
      },
      recentAccessLogs: accessLogs.map((log) => ({
        id: log.id,
        profileId: log.profileId,
        profileName: log.profile?.name || "Anonymous",
        mobile: log.profile?.mobile,
        category: log.profile?.category,
        district:
          log.profile?.district?.nameBn ||
          log.profile?.district?.name ||
          "Unassigned",
        openedAt: log.openedAt,
        downloadedAt: log.downloadedAt,
        ipAddress: log.ipAddress,
      })),
    };
  }

  /**
   * Retrieves resources accessible to a specific profile
   */
  async getProfileLibrary(profileId: string): Promise<any[]> {
    const allPublished = await this.prisma.resource.findMany({
      where: {
        isPublished: true,
        virusScanStatus: { not: "INFECTED" },
      },
      orderBy: { publishDate: "desc" },
    });

    const accessibleResources: any[] = [];

    for (const res of allPublished) {
      const evaluation =
        await this.audienceTargetingService.isProfileAuthorized(
          profileId,
          res.audienceCriteria as IAudienceCriteria,
        );
      if (evaluation.authorized) {
        // Find profile's access records
        const access = await this.prisma.resourceAccess.findFirst({
          where: { resourceId: res.id, profileId },
          orderBy: { createdAt: "desc" },
        });

        accessibleResources.push({
          ...res,
          userAccess: {
            openedAt: access?.openedAt || null,
            downloadedAt: access?.downloadedAt || null,
          },
        });
      }
    }

    return accessibleResources;
  }

  private resolveLocalFilePath(fileUrl: string): string {
    const resolved = this.getStorage().resolveLocalFilePath(fileUrl);
    if (resolved) return resolved;
    const baseStorage = path.resolve(
      process.env.STORAGE_DIR || path.join(process.cwd(), "uploads"),
    );
    const key = normalizeStorageKey(fileUrl);
    const fallbackResolved = path.resolve(baseStorage, key);
    if (
      fallbackResolved !== baseStorage &&
      !fallbackResolved.startsWith(baseStorage + path.sep)
    ) {
      throw new ForbiddenException("Access denied: path outside storage root");
    }
    return fallbackResolved;
  }
}
