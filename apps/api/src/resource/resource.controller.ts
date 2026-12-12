// Module: Resource Controller
// Purpose: Exposes HTTP endpoints for resource management, chunked uploads, signed expiring URL access, and Khutba calendar
// Key Features: Timing-safe signed URL access verification, streaming downloads, chunk assembly, analytics reporting

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  Res,
  Headers,
  UseGuards,
  UseInterceptors,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  Optional,
} from "@nestjs/common";
import { Response, Request } from "express";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import * as jwt from "jsonwebtoken";
import { ResourceService, CreateResourceDto } from "./resource.service";
import { ResourceStorageService } from "./resource-storage.service";
import { SignedUrlService } from "./signed-url.service";
import {
  KhutbaCalendarService,
  AssignKhutbaDto,
} from "./khutba-calendar.service";
import { PdfPreviewService } from "./pdf-preview.service";
import { VirusScannerService } from "./virus-scanner.service";
import { AudienceTargetingService } from "./audience-targeting.service";
import { PrismaService } from "../prisma/prisma.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import { TraineeAuthGuard } from "../trainee/trainee-auth.guard";
import { DeviceSessionService } from "../trainee/device-session.service";
import { StorageService } from "../common/storage/storage.service";
import { normalizeStorageKey } from "../common/storage/storage.types";
import * as os from "os";
import {
  ResourceType,
  IAudienceCriteria,
} from "../../../../packages/shared/src";
import { TraineeSanitizerInterceptor } from "../common/interceptors/trainee-sanitizer.interceptor";

@Controller("resources")
@UseInterceptors(TraineeSanitizerInterceptor)
export class ResourceController {
  constructor(
    private resourceService: ResourceService,
    private storageService: ResourceStorageService,
    private signedUrlService: SignedUrlService,
    private audienceTargetingService: AudienceTargetingService,
    private khutbaCalendarService: KhutbaCalendarService,
    private pdfPreviewService: PdfPreviewService,
    private virusScannerService: VirusScannerService,
    private prisma: PrismaService,
    @Optional() private deviceSessionService?: DeviceSessionService,
    @Optional() private objectStorageService?: StorageService,
  ) {}

  private getObjectStorage(): StorageService {
    if (!this.objectStorageService) {
      this.objectStorageService = new StorageService();
    }
    return this.objectStorageService;
  }

  private hasAudienceRestriction(criteria: any): boolean {
    let parsed = criteria;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return true;
      }
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return false;
    }
    const arrayKeys = [
      "categories",
      "divisionIds",
      "districtIds",
      "upazilaIds",
      "unionIds",
      "eventIds",
      "batchIds",
    ];
    for (const key of arrayKeys) {
      if (Array.isArray(parsed[key]) && parsed[key].length > 0) {
        return true;
      }
    }
    const scalarKeys = [
      "isVerifiedImam",
      "minPoints",
      "imamRole",
      "role",
      "batchId",
      "eventId",
    ];
    for (const key of scalarKeys) {
      if (
        parsed[key] !== undefined &&
        parsed[key] !== null &&
        parsed[key] !== false &&
        parsed[key] !== ""
      ) {
        return true;
      }
    }
    return false;
  }

  private async resolveCallerIdentity(
    req: any,
  ): Promise<
    | { kind: "admin" }
    | { kind: "trainee"; profileId: string }
    | { kind: "anonymous" }
  > {
    // 1. Check Admin JWT (cookie or 3-part Bearer JWT)
    let adminJwt: string | null = req?.cookies?.admin_token || null;
    if (!adminJwt && typeof req?.headers?.cookie === "string") {
      const m = req.headers.cookie.match(/(?:^|;\s*)admin_token=([^;]+)/);
      if (m) adminJwt = decodeURIComponent(m[1]);
    }
    const authHeader = req?.headers?.authorization;
    if (
      !adminJwt &&
      typeof authHeader === "string" &&
      authHeader.startsWith("Bearer ")
    ) {
      const tok = authHeader.substring(7).trim();
      if (tok.split(".").length === 3) {
        adminJwt = tok;
      }
    }
    if (adminJwt && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(adminJwt, process.env.JWT_SECRET) as any;
        if (decoded && decoded.role !== "trainee") {
          return { kind: "admin" };
        }
      } catch {
        // invalid admin JWT, fall through
      }
    }

    // 2. Check Trainee Session
    let traineeTok: string | null = null;
    const xTok = req?.headers?.["x-trainee-session-token"];
    if (typeof xTok === "string" && xTok.trim()) {
      traineeTok = xTok.trim();
    } else if (
      typeof authHeader === "string" &&
      authHeader.startsWith("Bearer ")
    ) {
      const tok = authHeader.substring(7).trim();
      if (tok && tok.split(".").length !== 3) {
        traineeTok = tok;
      }
    } else if (req?.cookies?.trainee_session) {
      traineeTok = req.cookies.trainee_session;
    } else if (typeof req?.headers?.cookie === "string") {
      const m = req.headers.cookie.match(/(?:^|;\s*)trainee_session=([^;]+)/);
      if (m) traineeTok = decodeURIComponent(m[1]);
    }

    if (traineeTok && this.deviceSessionService) {
      const session =
        await this.deviceSessionService.findValidSession(traineeTok);
      if (session?.profileId) {
        return { kind: "trainee", profileId: session.profileId };
      }
    }

    return { kind: "anonymous" };
  }

  private async assertResourceVisible(resource: any, req: any): Promise<void> {
    const caller = await this.resolveCallerIdentity(req);
    if (caller.kind === "admin") {
      return;
    }
    if (!resource.isPublished) {
      throw new NotFoundException(`Resource with ID ${resource.id} not found`);
    }
    if (this.hasAudienceRestriction(resource.audienceCriteria)) {
      if (caller.kind === "anonymous") {
        throw new UnauthorizedException(
          "এই রিসোর্সটি দেখতে প্রশিক্ষণার্থী লগইন আবশ্যক",
        );
      }
      const evalRes = await this.audienceTargetingService.isProfileAuthorized(
        caller.profileId,
        resource.audienceCriteria as IAudienceCriteria,
      );
      if (!evalRes.authorized) {
        throw new ForbiddenException(
          evalRes.reason || "এই রিসোর্সটি আপনার জন্য অনুমোদিত নয়",
        );
      }
    }
  }

  // --- Chunked Upload Endpoints ---

  @Post("upload/initiate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async initiateUpload(
    @Body()
    dto: {
      fileName: string;
      fileSize: number;
      totalChunks: number;
      mimeType?: string;
    },
  ) {
    return this.storageService.initiateChunkedUpload(
      {
        fileName: dto.fileName,
        fileSize: dto.fileSize,
        totalChunks: dto.totalChunks,
        mimeType: dto.mimeType || "application/pdf",
      },
      { strict: true },
    );
  }

  @Post("upload/chunk")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async uploadChunk(
    @Body()
    dto: {
      uploadId: string;
      chunkIndex: number;
      chunkData: string; // base64 encoded chunk data
    },
  ) {
    if (!dto.uploadId || typeof dto.chunkIndex !== "number" || !dto.chunkData) {
      throw new BadRequestException(
        "Missing uploadId, chunkIndex, or chunkData",
      );
    }

    const buffer = Buffer.from(dto.chunkData, "base64");
    return this.storageService.uploadChunk(
      dto.uploadId,
      dto.chunkIndex,
      buffer,
    );
  }

  @Post("upload/complete")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async completeUpload(
    @Body()
    dto: {
      uploadId: string;
      fileName?: string;
    },
  ) {
    if (!dto.uploadId) {
      throw new BadRequestException("uploadId is required");
    }

    return this.storageService.completeChunkedUpload(
      dto.uploadId,
      dto.fileName,
      {
        strict: true,
      },
    );
  }

  // --- Resource CRUD & Admin Endpoints ---

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async createResource(@Body() dto: CreateResourceDto) {
    return this.resourceService.createResource(dto);
  }

  @Public()
  @Get()
  async listResources(
    @Req() req: any,
    @Query("type") type?: ResourceType,
    @Query("topic") topic?: string,
    @Query("search") search?: string,
    @Query("isPublished") isPublished?: string,
  ) {
    const caller = await this.resolveCallerIdentity(req);
    if (caller.kind === "admin") {
      return this.resourceService.findResources({
        type,
        topic,
        search,
        isPublished:
          isPublished !== undefined ? isPublished === "true" : undefined,
      });
    }

    const res = await this.resourceService.findResources({
      type,
      topic,
      search,
      isPublished: true,
      limit: 200,
    });

    const visibleItems: any[] = [];
    for (const item of res.items || []) {
      if (!this.hasAudienceRestriction(item.audienceCriteria)) {
        visibleItems.push(item);
      } else if (caller.kind === "trainee") {
        const evalRes = await this.audienceTargetingService.isProfileAuthorized(
          caller.profileId,
          item.audienceCriteria as IAudienceCriteria,
        );
        if (evalRes.authorized) {
          visibleItems.push(item);
        }
      }
    }

    return {
      items: visibleItems,
      total: visibleItems.length,
    };
  }

  @Public()
  @Get("khutba/slots")
  async getKhutbaSlots(@Query("count") count?: string) {
    const num = count ? parseInt(count, 10) : 8;
    return this.khutbaCalendarService.getUpcomingSlots(num);
  }

  @Post("khutba/assign")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async assignKhutba(@Body() dto: AssignKhutbaDto) {
    return this.khutbaCalendarService.assignKhutba(dto);
  }

  @Post("khutba/release-cron")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async triggerTuesdayRelease(@Body() body?: { referenceTime?: string }) {
    const ref = body?.referenceTime ? new Date(body.referenceTime) : new Date();
    return this.khutbaCalendarService.triggerScheduledReleases(
      ref,
      async (resId) => {
        await this.resourceService.notifyAudience(resId);
      },
    );
  }

  @Get("trainee/library")
  @UseGuards(TraineeAuthGuard)
  async getTraineeLibrary(@Req() req: any) {
    const profileId = req?.user?.profileId || req?.user?.userId;
    if (!profileId) {
      throw new UnauthorizedException("Trainee authentication required");
    }
    return this.resourceService.getProfileLibrary(profileId);
  }

  @Public()
  @Get(":id")
  async getResource(@Param("id") id: string, @Req() req: any) {
    const resource = await this.resourceService.getResourceById(id);
    await this.assertResourceVisible(resource, req);
    return resource;
  }

  @Post(":id/publish")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async publishResource(@Param("id") id: string) {
    return this.resourceService.publishResource(id);
  }

  @Post(":id/scan")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async scanResource(@Param("id") id: string) {
    const resource = await this.resourceService.getResourceById(id);
    const storage = this.getObjectStorage();
    if (storage.isS3Active()) {
      const key = normalizeStorageKey(resource.fileUrl);
      const buffer = await storage.getObject(key);
      const tempScanFile = path.join(
        os.tmpdir(),
        `scan_${id}_${Date.now()}${path.extname(resource.fileUrl || "")}`,
      );
      await fs.promises.writeFile(tempScanFile, buffer);
      try {
        return await this.virusScannerService.scanAndUpdateResource(
          id,
          tempScanFile,
        );
      } finally {
        await fs.promises.unlink(tempScanFile).catch(() => {});
      }
    }
    const localFilePath =
      storage.resolveLocalFilePath(resource.fileUrl) || resource.fileUrl;
    return this.virusScannerService.scanAndUpdateResource(id, localFilePath);
  }

  @Get(":id/analytics")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "super_admin")
  async getResourceAnalytics(@Param("id") id: string) {
    return this.resourceService.getResourceAnalytics(id);
  }

  @Post(":id/signed-url")
  @UseGuards(TraineeAuthGuard)
  async generateSignedUrl(
    @Param("id") resourceId: string,
    @Body()
    dto: {
      action?: "view" | "download";
      expiresInSeconds?: number;
    },
    @Req() req: any,
    @Headers("host") host: string,
  ) {
    const profileId = req?.user?.profileId || req?.user?.userId;
    if (!profileId) {
      throw new UnauthorizedException("Trainee authentication required");
    }

    if (dto?.action && dto.action !== "view" && dto.action !== "download") {
      throw new BadRequestException(
        'Action must be either "view" or "download"',
      );
    }

    const resource = await this.resourceService.getResourceById(resourceId);

    // 1. Strict audience targeting entitlement check (batch / event / category)
    // MUST be evaluated before publish/virus checks to return 404 (not 403) and prevent resource enumeration
    const evaluation = await this.audienceTargetingService.isProfileAuthorized(
      profileId,
      resource.audienceCriteria as IAudienceCriteria,
    );
    if (!evaluation.authorized) {
      throw new NotFoundException("Resource not found");
    }

    // 2. Strict published status check
    if (!resource.isPublished) {
      throw new ForbiddenException("Resource is not published yet");
    }

    // 3. Strict virus check
    if (resource.virusScanStatus === "INFECTED") {
      throw new ForbiddenException(
        "Resource failed virus scan and cannot be accessed",
      );
    }

    const action = dto?.action || "view";
    const baseUrl = host ? `http://${host}` : "";
    const rawExpiry =
      typeof dto?.expiresInSeconds === "number" &&
      Number.isFinite(dto.expiresInSeconds)
        ? dto.expiresInSeconds
        : 300;
    const boundedExpiry = Math.min(Math.max(rawExpiry, 60), 300);

    return this.signedUrlService.generateSignedUrl({
      resourceId,
      profileId,
      action,
      expiresInSeconds: boundedExpiry,
      baseUrl,
    });
  }

  @Public()
  @Get(":id/preview")
  async getPreview(
    @Param("id") resourceId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const resource = await this.resourceService.getResourceById(resourceId);
    await this.assertResourceVisible(resource, req);
    let pages = 1;
    const storage = this.getObjectStorage();
    if (resource.fileUrl && resource.type?.includes("PDF")) {
      if (storage.isS3Active()) {
        try {
          const key = normalizeStorageKey(resource.fileUrl);
          const buffer = await storage.getObject(key);
          const tempPreviewFile = path.join(
            os.tmpdir(),
            `preview_${resourceId}_${Date.now()}.pdf`,
          );
          await fs.promises.writeFile(tempPreviewFile, buffer);
          try {
            const meta =
              await this.pdfPreviewService.extractPdfMetadata(tempPreviewFile);
            if (meta.isPdf && meta.estimatedPages > 0) {
              pages = meta.estimatedPages;
            }
          } finally {
            await fs.promises.unlink(tempPreviewFile).catch(() => {});
          }
        } catch {
          // Fallback to default page estimate if object unavailable
        }
      } else {
        const localFilePath = storage.resolveLocalFilePath(resource.fileUrl);
        if (localFilePath && fs.existsSync(localFilePath)) {
          const meta =
            await this.pdfPreviewService.extractPdfMetadata(localFilePath);
          if (meta.isPdf && meta.estimatedPages > 0) {
            pages = meta.estimatedPages;
          }
        }
      }
    }

    const svg = this.pdfPreviewService.generatePreviewSvg(
      resource.title,
      resource.topic,
      resource.type,
      pages,
    );
    res.setHeader("Content-Type", "image/svg+xml");
    res.send(svg);
  }

  @Public()
  @Get(":id/download")
  async downloadResource(
    @Param("id") resourceId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const authHeader = req.headers?.authorization;
    let token = "";
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    }
    let profileId = req.user?.userId || req.trainee?.id;
    if (!profileId && token) {
      if (this.deviceSessionService) {
        const session = await this.deviceSessionService.findValidSession(token);
        if (session) {
          profileId = session.profileId;
        }
      } else {
        const tokenHash = crypto
          .createHash("sha256")
          .update(token)
          .digest("hex");
        const session = await this.prisma.deviceSession.findUnique({
          where: { tokenHash },
        });
        if (session && !session.isRevoked && session.expiresAt > new Date()) {
          profileId = session.profileId;
        }
      }
    }
    if (!profileId) {
      throw new ForbiddenException("Profile authentication required");
    }
    const resource = await this.resourceService.getResourceById(resourceId);
    await this.audienceTargetingService.assertProfileAuthorized(
      profileId,
      resource.audienceCriteria as IAudienceCriteria,
    );
    const storage = this.getObjectStorage();
    let downloadUrl = resource.fileUrl;
    if (storage.isS3Active() && resource.fileUrl) {
      const key = normalizeStorageKey(resource.fileUrl);
      const presigned = await storage.getPresignedDownloadUrl(key, {
        expiresInSeconds: 120,
        disposition: "attachment",
        filename: path.basename(resource.fileUrl),
        contentType: resource.mimeType || "application/pdf",
      });
      if (presigned) downloadUrl = presigned;
    }
    return res.json({
      success: true,
      resourceId,
      downloadUrl,
    });
  }

  @Public()
  @Get(":id/access")
  async accessResource(
    @Param("id") resourceId: string,
    @Query("profileId") profileId: string,
    @Query("expires") expiresStr: string,
    @Query("action") action: "view" | "download",
    @Query("sig") sig: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // 1. Verify HMAC-SHA256 signature and expiration
    const expires = Number(expiresStr);
    this.signedUrlService.assertValidSignature({
      resourceId,
      profileId,
      expires,
      action,
      sig,
    });

    // 2. Perform audience targeting verification and access logging
    const result = await this.resourceService.accessResource(
      resourceId,
      profileId,
      action,
      {
        ipAddress: req.ip || (req.socket?.remoteAddress as string),
        userAgent: req.headers["user-agent"],
      },
    );

    // 3. Redirect to provider pre-signed URL when S3 is active, else stream local file
    if (result.presignedUrl) {
      return res.redirect(302, result.presignedUrl);
    }

    if (result.filePath && fs.existsSync(result.filePath)) {
      const stat = fs.statSync(result.filePath);
      res.setHeader("Content-Length", stat.size);
      res.setHeader(
        "Content-Type",
        result.resource.mimeType || "application/pdf",
      );

      if (action === "download") {
        const filename = path.basename(result.resource.fileUrl);
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${filename}"`,
        );
      } else {
        res.setHeader("Content-Disposition", "inline");
      }

      const stream = fs.createReadStream(result.filePath);
      stream.pipe(res);
    } else {
      res.json({
        success: true,
        action,
        resource: result.resource,
        fileUrl: result.fileUrl,
      });
    }
  }
}
