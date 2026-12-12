// Module: Certificate Service
// Purpose: Core business logic for certificate templates, issuance, PDF rendering, verification, re-issue, and revocation
// Key Features: Complex Bangla conjunct support, unique formatted numbering, QR verification, and admin audit trails

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../common/storage/storage.service";
import { AuditService } from "../audit/audit.service";
import { logAuditOrRetry } from "../common/utils/retry.util";
import {
  PdfGeneratorService,
  escapeHtml,
  sanitizeWording,
} from "./pdf-generator.service";
import {
  CreateTemplateDto,
  UpdateTemplateDto,
  ReissueCertificateDto,
} from "./certificate.dto";

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const BANGLA_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

export function toBanglaNumber(num: number | string): string {
  return String(num).replace(/[0-9]/g, (d) => BANGLA_DIGITS[parseInt(d, 10)]);
}

export function formatBanglaDate(date: Date): string {
  const d = date.getDate();
  const m = date.getMonth();
  const y = date.getFullYear();
  return `${toBanglaNumber(d)} ${BANGLA_MONTHS[m]} ${toBanglaNumber(y)}`;
}

export const DEFAULT_TEMPLATE = {
  title: "আস্-সুন্নাহ আদর্শ প্রশিক্ষণ সনদপত্র",
  layout: "CLASSIC_LANDSCAPE",
  wording:
    'তিনি আস্-সুন্নাহ ফাউন্ডেশন কর্তৃক আয়োজিত "{{event_title}}" সফলভাবে ও কৃতিত্বের সহিত সম্পন্ন করেছেন। প্রশিক্ষণ কার্যক্রমে তার সক্রিয় অংশগ্রহণ ও মেধা প্রশংসার দাবিদার। কোর্স মূল্যায়নে তার ফলাফল: {{grade}}।',
  signatoryName: "মাওলানা আহমাদুল্লাহ",
  signatoryTitle: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
  signatureUrl: null,
  logoUrl: "/assets/logo.png",
  isDefault: true,
};

@Injectable()
export class CertificateService {
  private readonly logger = new Logger(CertificateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfGenerator: PdfGeneratorService,
    @Optional() private readonly storageService?: StorageService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  /**
   * Safe placeholder interpolation for Bengali certificate wording
   */
  interpolateWording(
    templateWording: string,
    vars: Record<string, string>,
  ): string {
    let result = templateWording || DEFAULT_TEMPLATE.wording;
    for (const [key, val] of Object.entries(vars)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, "g");
      result = result.replace(regex, escapeHtml(val || ""));
    }
    return sanitizeWording(result);
  }

  /**
   * Secret key used for signing short-lived certificate download tokens
   */
  private getSigningSecret(): string {
    const secret =
      process.env.RESOURCE_SIGNING_SECRET || process.env.JWT_SECRET;
    if (!secret) {
      throw new Error(
        "RESOURCE_SIGNING_SECRET or JWT_SECRET environment variable is required",
      );
    }
    return secret;
  }

  /**
   * Generates a short-lived HMAC-SHA256 download token for a certificate
   */
  generateDownloadToken(
    certId: string,
    certNumber: string,
    expiresInSeconds = 900,
  ): string {
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const payload = `${certId}:${certNumber.toUpperCase()}:${expires}`;
    const sig = crypto
      .createHmac("sha256", this.getSigningSecret())
      .update(payload)
      .digest("hex");
    return `${expires}.${sig}`;
  }

  /**
   * Verifies the cryptographic HMAC-SHA256 signature and expiry of a download token
   */
  verifyDownloadToken(
    certId: string,
    certNumber: string,
    token: string,
  ): boolean {
    if (!token || typeof token !== "string") return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [expiresStr, sig] = parts;
    const expires = parseInt(expiresStr, 10);
    if (!Number.isFinite(expires) || Math.floor(Date.now() / 1000) > expires) {
      return false;
    }
    const payload = `${certId}:${certNumber.toUpperCase()}:${expires}`;
    const expectedSig = crypto
      .createHmac("sha256", this.getSigningSecret())
      .update(payload)
      .digest("hex");
    try {
      const sigBuf = Buffer.from(sig, "hex");
      const expBuf = Buffer.from(expectedSig, "hex");
      if (sigBuf.length !== expBuf.length) return false;
      return crypto.timingSafeEqual(sigBuf, expBuf);
    } catch {
      return false;
    }
  }

  /**
   * Masks trainee full name for public verification privacy protection (first name or masked)
   */
  maskTraineeName(name: string): string {
    if (!name || typeof name !== "string") return "";
    const parts = name.trim().split(/\s+/);
    if (parts.length <= 1) {
      const word = parts[0];
      if (word.length <= 2) return word;
      return word.slice(0, 2) + "***";
    }
    const first = parts[0];
    const maskedRest = parts
      .slice(1)
      .map((p) => p[0] + "***")
      .join(" ");
    return `${first} ${maskedRest}`;
  }

  /**
   * Looks up a certificate by either ID or certificate number (case-insensitive)
   */
  async getCertificateByIdOrNumber(idOrNumber: string) {
    const cleanKey = idOrNumber?.trim();
    if (!cleanKey) return null;
    return this.prisma.certificate.findFirst({
      where: {
        OR: [
          { id: cleanKey },
          { certificateNumber: { equals: cleanKey, mode: "insensitive" } },
        ],
      },
      include: { template: true },
    });
  }

  /**
   * Generates formatted unguessable certificate number: ASF-CERT-YYYY-[10+ RANDOM CHARS]
   */
  async generateCertificateNumber(year?: number): Promise<string> {
    const yr = year || new Date().getFullYear();
    let attempts = 0;
    while (attempts < 20) {
      // Cryptographically secure 12-char hex random suffix (10+ characters)
      const randomSuffix = crypto.randomBytes(6).toString("hex").toUpperCase();
      const candidate = `ASF-CERT-${yr}-${randomSuffix}`;
      const exists = await this.prisma.certificate.findUnique({
        where: { certificateNumber: candidate },
      });
      if (!exists) {
        return candidate;
      }
      attempts++;
    }
    // High-entropy unique suffix
    const highEntropySuffix = `${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    return `ASF-CERT-${yr}-${highEntropySuffix}`;
  }

  // --- Template Management ---

  async getDefaultTemplate(eventId?: string) {
    if (eventId) {
      const eventTemplate = await this.prisma.certificateTemplate.findFirst({
        where: { eventId },
      });
      if (eventTemplate) return eventTemplate;
    }

    let defaultTemplate = await this.prisma.certificateTemplate.findFirst({
      where: { isDefault: true },
    });

    if (!defaultTemplate) {
      defaultTemplate = await this.prisma.certificateTemplate.create({
        data: DEFAULT_TEMPLATE,
      });
    }

    return defaultTemplate;
  }

  async getTemplates() {
    return this.prisma.certificateTemplate.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        event: {
          select: { id: true, title: true },
        },
        _count: {
          select: { certificates: true },
        },
      },
    });
  }

  async getTemplateById(id: string) {
    const template = await this.prisma.certificateTemplate.findUnique({
      where: { id },
      include: { event: true },
    });
    if (!template) throw new NotFoundException("Template not found");
    return template;
  }

  async createTemplate(dto: CreateTemplateDto) {
    if (dto.isDefault) {
      // Unset previous defaults
      await this.prisma.certificateTemplate.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.certificateTemplate.create({
      data: {
        title: dto.title,
        eventId: dto.eventId || null,
        layout: dto.layout || "CLASSIC_LANDSCAPE",
        wording: dto.wording || DEFAULT_TEMPLATE.wording,
        signatoryName: dto.signatoryName || DEFAULT_TEMPLATE.signatoryName,
        signatoryTitle: dto.signatoryTitle || DEFAULT_TEMPLATE.signatoryTitle,
        signatureUrl: dto.signatureUrl || null,
        logoUrl: dto.logoUrl || DEFAULT_TEMPLATE.logoUrl,
        isDefault: Boolean(dto.isDefault),
      },
    });
  }

  async updateTemplate(id: string, dto: UpdateTemplateDto) {
    await this.getTemplateById(id);

    if (dto.isDefault) {
      await this.prisma.certificateTemplate.updateMany({
        where: { isDefault: true, NOT: { id } },
        data: { isDefault: false },
      });
    }

    return this.prisma.certificateTemplate.update({
      where: { id },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(dto.eventId !== undefined && { eventId: dto.eventId || null }),
        ...(dto.layout && { layout: dto.layout }),
        ...(dto.wording && { wording: dto.wording }),
        ...(dto.signatoryName && { signatoryName: dto.signatoryName }),
        ...(dto.signatoryTitle && { signatoryTitle: dto.signatoryTitle }),
        ...(dto.signatureUrl !== undefined && {
          signatureUrl: dto.signatureUrl,
        }),
        ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      },
    });
  }

  async deleteTemplate(id: string) {
    const template = await this.getTemplateById(id);
    if (template.isDefault) {
      throw new BadRequestException("ডিফল্ট টেমপ্লেট মুছে ফেলা যাবে না");
    }
    return this.prisma.certificateTemplate.delete({ where: { id } });
  }

  // --- Certificate Issuance & Rendering ---

  /**
   * Issues or retrieves an individual certificate for a profile and event
   */
  async issueCertificate(
    profileIdOrDto:
      | string
      | {
          profileId: string;
          eventId: string;
          templateId?: string;
          grade?: string;
          renderPdf?: boolean;
          traineeName?: string;
        },
    eventIdArg?: string,
    optionsArg?: {
      templateId?: string;
      grade?: string;
      renderPdf?: boolean;
      traineeName?: string;
    },
  ) {
    let profileId: string;
    let eventId: string;
    let options:
      | {
          templateId?: string;
          grade?: string;
          renderPdf?: boolean;
          traineeName?: string;
        }
      | undefined;

    if (typeof profileIdOrDto === "object" && profileIdOrDto !== null) {
      profileId = profileIdOrDto.profileId;
      eventId = profileIdOrDto.eventId;
      options = {
        templateId: profileIdOrDto.templateId,
        grade: profileIdOrDto.grade,
        renderPdf: profileIdOrDto.renderPdf,
        traineeName: profileIdOrDto.traineeName,
      };
    } else {
      profileId = profileIdOrDto;
      eventId = eventIdArg!;
      options = optionsArg;
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) throw new NotFoundException("প্রোফাইল খুঁজে পাওয়া যায়নি");

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("ইভেন্ট খুঁজে পাওয়া যায়নি");

    // Check existing certificate
    const existing = await this.prisma.certificate.findUnique({
      where: {
        profileId_eventId: { profileId, eventId },
      },
      include: { template: true },
    });

    if (existing) {
      return existing;
    }

    const template = options?.templateId
      ? await this.getTemplateById(options.templateId)
      : await this.getDefaultTemplate(eventId);

    let certificateNumber = await this.generateCertificateNumber();
    const traineeName =
      options?.traineeName || profile.name || "সম্মানিত প্রশিক্ষণার্থী";
    const eventTitle = event.title;
    const grade = options?.grade || "উত্তীর্ণ (A+)";
    const issueDate = new Date();
    const completionDateBn = formatBanglaDate(issueDate);

    const wording = this.interpolateWording(template.wording, {
      trainee_name: traineeName,
      event_title: eventTitle,
      completion_date: completionDateBn,
      certificate_number: certificateNumber,
      grade,
      signatory_name: template.signatoryName,
      signatory_title: template.signatoryTitle,
    });

    // Verification URL pointing to public verify route
    const baseUrl = process.env.APP_URL || "http://localhost:3000";
    const verificationUrl = `${baseUrl}/verify/${certificateNumber}`;
    const pdfPath = `/uploads/certificates/${certificateNumber}.pdf`;

    // Only render synchronously if requested (defaults to true for single issuance, false for bulk)
    const shouldRenderPdf = options?.renderPdf ?? true;
    if (shouldRenderPdf) {
      try {
        await this.pdfGenerator.generateCertificatePdf({
          certificateNumber,
          traineeName,
          eventTitle,
          completionDateBn,
          grade,
          wording,
          signatoryName: template.signatoryName,
          signatoryTitle: template.signatoryTitle,
          signatureUrl: template.signatureUrl,
          logoUrl: template.logoUrl,
          verificationUrl,
          status: "VALID",
          version: 1,
        });
      } catch (err: any) {
        this.logger.warn(
          `Deferred PDF rendering for certificate ${certificateNumber}: ${err?.message}`,
        );
      }
    }

    // Persist to DB with retry on collision
    let cert: any = null;
    let attempts = 0;
    while (!cert && attempts < 5) {
      try {
        cert = await this.prisma.certificate.create({
          data: {
            certificateNumber,
            eventId,
            profileId,
            templateId: template.id,
            traineeName,
            eventTitle,
            issueDate,
            grade,
            status: "VALID",
            version: 1,
            qrToken: certificateNumber,
            pdfPath,
            metadata: {
              verificationUrl,
              issuedBy: "SYSTEM_EVENT_COMPLETION",
            },
          },
          include: { template: true },
        });
      } catch (err: any) {
        if (err?.code === "P2002" && attempts < 4) {
          certificateNumber = await this.generateCertificateNumber();
          attempts++;
        } else {
          throw err;
        }
      }
    }

    this.logger.log(
      `Certificate ${certificateNumber} issued successfully for profile ${profileId}`,
    );
    return cert;
  }

  /**
   * Evaluates if an attendee is eligible for a certificate based on CheckIn or ATTENDED invitation
   */
  async checkEligibility(
    profileId: string,
    eventId: string,
  ): Promise<{
    eligible: boolean;
    checkIn?: any;
    invitation?: any;
    reason?: string;
  }> {
    let targetProfileId = profileId;
    if (this.prisma.profile?.findUnique) {
      const p = await this.prisma.profile.findUnique({
        where: { id: profileId },
        select: { id: true, mergedIntoId: true },
      });
      if (p?.mergedIntoId) {
        targetProfileId = p.mergedIntoId;
      }
    }

    let checkIn = await this.prisma.checkIn.findUnique({
      where: { profileId_eventId: { profileId, eventId } },
    });
    if (!checkIn && targetProfileId !== profileId) {
      checkIn = await this.prisma.checkIn.findUnique({
        where: { profileId_eventId: { profileId: targetProfileId, eventId } },
      });
    }
    if (checkIn) {
      return { eligible: true, checkIn };
    }

    if (this.prisma.eventInvitation?.findFirst) {
      const invitation = await this.prisma.eventInvitation.findFirst({
        where: {
          eventId,
          submission: { profileId: { in: [profileId, targetProfileId] } },
          status: "ATTENDED",
        },
      });
      if (invitation) {
        return { eligible: true, invitation };
      }
    }

    if (this.prisma.attendance?.findFirst) {
      const onlineAttendance = await this.prisma.attendance.findFirst({
        where: {
          classSession: { eventId },
          profileId: { in: [profileId, targetProfileId] },
          status: "PRESENT",
        },
      });
      if (onlineAttendance) {
        return { eligible: true, checkIn: onlineAttendance };
      }
    }

    return {
      eligible: false,
      reason: "Attendee has not checked in or attended this event",
    };
  }

  /**
   * Bulk generates certificates for all attendees of an event who checked in
   */
  async bulkIssueEventCertificates(
    eventId: string,
    templateId?: string,
    grade?: string,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException("Event not found");

    const checkIns = await this.prisma.checkIn.findMany({
      where: { eventId },
      include: { profile: true },
    });

    const attendedInvitations = this.prisma.eventInvitation?.findMany
      ? await this.prisma.eventInvitation.findMany({
          where: { eventId, status: "ATTENDED" },
          include: { submission: { include: { profile: true } } },
        })
      : [];

    const onlineAttendances = this.prisma.attendance?.findMany
      ? await this.prisma.attendance.findMany({
          where: {
            classSession: { eventId },
            status: "PRESENT",
          },
          include: { profile: true },
        })
      : [];

    const attendeeMap = new Map<string, { profileId: string; profile: any }>();
    for (const ci of checkIns) {
      if (ci.profileId) {
        attendeeMap.set(ci.profileId, {
          profileId: ci.profileId,
          profile: ci.profile,
        });
      }
    }
    for (const inv of attendedInvitations) {
      const pid = inv.submission?.profileId;
      if (pid && !attendeeMap.has(pid)) {
        attendeeMap.set(pid, {
          profileId: pid,
          profile: inv.submission?.profile,
        });
      }
    }
    for (const att of onlineAttendances) {
      if (att.profileId && !attendeeMap.has(att.profileId)) {
        attendeeMap.set(att.profileId, {
          profileId: att.profileId,
          profile: att.profile,
        });
      }
    }

    const attendees = Array.from(attendeeMap.values());

    if (attendees.length === 0) {
      return {
        eventId,
        totalAttendees: 0,
        newlyIssuedCount: 0,
        existingCount: 0,
        certificates: [],
        message: "কোনো উপস্থিত প্রশিক্ষণার্থী পাওয়া যায়নি",
      };
    }

    const template = templateId
      ? await this.getTemplateById(templateId)
      : await this.getDefaultTemplate(eventId);

    const existingCerts = await this.prisma.certificate.findMany({
      where: { eventId },
      include: { template: true },
    });
    const existingMap = new Map<string, any>(
      existingCerts.map((c) => [c.profileId, c]),
    );

    const attendeesNeedingCerts = attendees.filter(
      (a) => !existingMap.has(a.profileId),
    );

    if (attendeesNeedingCerts.length === 0) {
      return {
        eventId,
        totalAttendees: attendees.length,
        newlyIssuedCount: 0,
        existingCount: existingCerts.length,
        certificates: existingCerts,
        message: `মোট ${attendees.length} জনের মধ্যে 0 টি নতুন সনদ ইস্যু করা হয়েছে`,
      };
    }

    const yr = new Date().getFullYear();
    const existingNumberRecords = await this.prisma.certificate.findMany({
      where: { certificateNumber: { startsWith: `ASF-CERT-${yr}-` } },
      select: { certificateNumber: true },
    });
    const usedNumbers = new Set(
      existingNumberRecords.map((r) => r.certificateNumber),
    );

    const generateNextNumber = () => {
      while (true) {
        const randomSuffix = crypto
          .randomBytes(6)
          .toString("hex")
          .toUpperCase();
        const candidate = `ASF-CERT-${yr}-${randomSuffix}`;
        if (!usedNumbers.has(candidate)) {
          usedNumbers.add(candidate);
          return candidate;
        }
      }
    };

    const baseUrl = process.env.APP_URL || "http://localhost:3000";
    const issueDate = new Date();
    const completionDateBn = formatBanglaDate(issueDate);
    const certGrade = grade || "উত্তীর্ণ (A+)";

    const recordsToInsert = [];
    for (const attendee of attendeesNeedingCerts) {
      const certNum = generateNextNumber();
      const traineeName = attendee.profile?.name || "সম্মানিত প্রশিক্ষণার্থী";
      const eventTitle = event.title;
      const wording = this.interpolateWording(template.wording, {
        trainee_name: traineeName,
        event_title: eventTitle,
        completion_date: completionDateBn,
        certificate_number: certNum,
        grade: certGrade,
        signatory_name: template.signatoryName,
        signatory_title: template.signatoryTitle,
      });
      const verificationUrl = `${baseUrl}/verify/${certNum}`;
      recordsToInsert.push({
        certificateNumber: certNum,
        eventId,
        profileId: attendee.profileId,
        templateId: template.id,
        traineeName,
        eventTitle,
        issueDate,
        grade: certGrade,
        status: "VALID" as const,
        version: 1,
        qrToken: certNum,
        pdfPath: `/uploads/certificates/${certNum}.pdf`,
        metadata: {
          verificationUrl,
          issuedBy: "SYSTEM_EVENT_COMPLETION",
        },
      });
    }

    if (recordsToInsert.length > 0) {
      await this.prisma.certificate.createMany({
        data: recordsToInsert,
        skipDuplicates: true,
      });
    }

    const allCerts = await this.prisma.certificate.findMany({
      where: { eventId },
      include: { template: true },
    });

    this.logger.log(
      `Bulk issued ${recordsToInsert.length} certificates for event ${eventId}`,
    );

    return {
      eventId,
      totalAttendees: attendees.length,
      newlyIssuedCount: recordsToInsert.length,
      existingCount: existingCerts.length,
      certificates: allCerts,
      message: `মোট ${attendees.length} জনের মধ্যে ${recordsToInsert.length} টি নতুন সনদ ইস্যু করা হয়েছে`,
    };
  }

  /**
   * Issues certificates specifically for online event participants who attended via virtual session
   */
  async issueCertificatesForOnlineAttendees(eventId: string, adminId?: string) {
    const result = await this.bulkIssueEventCertificates(eventId);
    if (adminId && adminId !== "SYSTEM") {
      await logAuditOrRetry({
        auditService: this.auditService,
        prisma: this.prisma,
        adminId,
        action: "ONLINE_EVENT_CERTIFICATES_ISSUED",
        details: {
          eventId,
          issuedCount: result.newlyIssuedCount,
          totalAttendees: result.totalAttendees,
        },
        logger: this.logger,
        context: `CertificateService.issueCertificatesForOnlineAttendees(${eventId})`,
      });
    }
    return result;
  }

  /**
   * Re-issues an existing certificate (increments version, updates date, regenerates PDF)
   */
  async reissueCertificate(idOrNumber: string, dto?: ReissueCertificateDto) {
    const cleanKey = idOrNumber?.trim();
    if (!cleanKey) throw new BadRequestException("সনদ নম্বর প্রদান করুন");

    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [
          { id: cleanKey },
          { certificateNumber: { equals: cleanKey, mode: "insensitive" } },
        ],
      },
      include: { template: true, event: true, profile: true },
    });
    if (!cert) throw new NotFoundException("সনদপত্রটি পাওয়া যায়নি");

    const newVersion = cert.version + 1;
    const newIssueDate = new Date();
    const completionDateBn = formatBanglaDate(newIssueDate);
    const newGrade = dto?.grade || cert.grade || "উত্তীর্ণ (A+)";

    const template = dto?.templateId
      ? await this.getTemplateById(dto.templateId)
      : cert.template || (await this.getDefaultTemplate(cert.eventId));

    const wording = this.interpolateWording(template.wording, {
      trainee_name: cert.traineeName,
      event_title: cert.eventTitle,
      completion_date: completionDateBn,
      certificate_number: cert.certificateNumber,
      grade: newGrade,
      signatory_name: template.signatoryName,
      signatory_title: template.signatoryTitle,
    });

    const baseUrl = process.env.APP_URL || "http://localhost:3000";
    const verificationUrl = `${baseUrl}/verify/${cert.certificateNumber}`;

    // Re-render PDF with new date & version
    const renderResult = await this.pdfGenerator.generateCertificatePdf({
      certificateNumber: cert.certificateNumber,
      traineeName: cert.traineeName,
      eventTitle: cert.eventTitle,
      completionDateBn,
      grade: newGrade,
      wording,
      signatoryName: template.signatoryName,
      signatoryTitle: template.signatoryTitle,
      signatureUrl: template.signatureUrl,
      logoUrl: template.logoUrl,
      verificationUrl,
      status: "VALID",
      version: newVersion,
    });

    // Update DB record
    const updated = await this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        version: newVersion,
        issueDate: newIssueDate,
        grade: newGrade,
        status: "VALID",
        revokedAt: null,
        revocationReason: null,
        templateId: template.id,
        pdfPath: renderResult.pdfPath,
        metadata: {
          ...(typeof cert.metadata === "object" && cert.metadata
            ? cert.metadata
            : {}),
          reissuedAt: newIssueDate.toISOString(),
          reissueReason: dto?.reason || "Administrative re-issuance",
        },
      },
      include: { template: true },
    });

    this.logger.log(
      `Certificate ${cert.certificateNumber} re-issued to version v${newVersion}`,
    );
    return updated;
  }

  /**
   * Revokes a certificate with reason
   */
  async revokeCertificate(idOrNumber: string, reason: string) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException("সনদ বাতিলের কারণ উল্লেখ করা বাধ্যতামূলক");
    }

    const cleanKey = idOrNumber?.trim();
    if (!cleanKey) throw new BadRequestException("সনদ নম্বর প্রদান করুন");

    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [
          { id: cleanKey },
          { certificateNumber: { equals: cleanKey, mode: "insensitive" } },
        ],
      },
      include: { template: true },
    });
    if (!cert) throw new NotFoundException("সনদপত্রটি পাওয়া যায়নি");

    const template =
      cert.template || (await this.getDefaultTemplate(cert.eventId));
    const completionDateBn = formatBanglaDate(cert.issueDate);

    const wording = this.interpolateWording(template.wording, {
      trainee_name: cert.traineeName,
      event_title: cert.eventTitle,
      completion_date: completionDateBn,
      certificate_number: cert.certificateNumber,
      grade: cert.grade || "",
      signatory_name: template.signatoryName,
      signatory_title: template.signatoryTitle,
    });

    const baseUrl = process.env.APP_URL || "http://localhost:3000";
    const verificationUrl = `${baseUrl}/verify/${cert.certificateNumber}`;

    // Re-render PDF with revoked watermark
    const renderResult = await this.pdfGenerator.generateCertificatePdf({
      certificateNumber: cert.certificateNumber,
      traineeName: cert.traineeName,
      eventTitle: cert.eventTitle,
      completionDateBn,
      grade: cert.grade || "",
      wording,
      signatoryName: template.signatoryName,
      signatoryTitle: template.signatoryTitle,
      signatureUrl: template.signatureUrl,
      logoUrl: template.logoUrl,
      verificationUrl,
      status: "REVOKED",
      version: cert.version,
    });

    const revoked = await this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revocationReason: reason.trim(),
        pdfPath: renderResult.pdfPath,
      },
    });

    this.logger.log(
      `Certificate ${cert.certificateNumber} REVOKED. Reason: ${reason}`,
    );
    return revoked;
  }

  /**
   * Public verification endpoint returning minimal public data
   * Does NOT expose private attendee details (phone, email, notes)
   */
  async verifyCertificate(certificateNumber: string) {
    const cleanNumber = certificateNumber?.trim();
    if (!cleanNumber) {
      throw new BadRequestException("সনদ নম্বর প্রদান করুন");
    }

    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [
          {
            certificateNumber: {
              equals: cleanNumber,
              mode: "insensitive",
            },
          },
          { id: cleanNumber },
        ],
      },
    });

    if (!cert) {
      throw new NotFoundException(
        "সনদপত্রটি খুঁজে পাওয়া যায়নি (Certificate not found)",
      );
    }

    const downloadToken = this.generateDownloadToken(
      cert.id,
      cert.certificateNumber,
    );

    return {
      found: true,
      certificateNumber: cert.certificateNumber,
      traineeName: this.maskTraineeName(cert.traineeName),
      eventTitle: cert.eventTitle,
      issueDate: formatBanglaDate(cert.issueDate),
      issueDateIso: cert.issueDate.toISOString(),
      status: cert.status,
      statusBn: cert.status === "VALID" ? "বৈধ" : "বাতিলকৃত",
      isValid: cert.status === "VALID",
      revocationReason:
        cert.status === "REVOKED" ? cert.revocationReason : null,
      revokedAt:
        cert.status === "REVOKED" && cert.revokedAt
          ? cert.revokedAt.toISOString()
          : null,
      grade: cert.grade,
      version: cert.version,
      downloadToken,
      downloadUrl: `/api/certificates/number/${encodeURIComponent(cert.certificateNumber)}/pdf?token=${downloadToken}`,
    };
  }

  /**
   * List certificates with pagination and filters
   */
  async listCertificates(query?: {
    eventId?: string;
    status?: string;
    search?: string;
  }) {
    const where: any = {};
    if (query?.eventId) where.eventId = query.eventId;
    if (query?.status) where.status = query.status;
    if (query?.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { certificateNumber: { contains: q, mode: "insensitive" } },
        { traineeName: { contains: q, mode: "insensitive" } },
        { eventTitle: { contains: q, mode: "insensitive" } },
      ];
    }

    return this.prisma.certificate.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        template: { select: { id: true, title: true } },
        event: { select: { id: true, title: true } },
      },
    });
  }

  /**
   * Get certificates earned by a trainee for the portal
   */
  async getTraineeCertificates(profileId: string) {
    const certs = await this.prisma.certificate.findMany({
      where: {
        profileId,
      },
      include: {
        template: true,
        event: true,
      },
      orderBy: { issueDate: "desc" },
    });

    return certs.map((c) => {
      const downloadToken = this.generateDownloadToken(
        c.id,
        c.certificateNumber,
      );
      return {
        id: c.id,
        certificateNumber: c.certificateNumber,
        trainingTitle: c.eventTitle,
        traineeName: c.traineeName,
        issueDate: formatBanglaDate(c.issueDate),
        verificationCode: c.certificateNumber,
        grade: c.grade || "উত্তীর্ণ (A+)",
        trainerName:
          c.template?.signatoryName || DEFAULT_TEMPLATE.signatoryName,
        trainerTitle:
          c.template?.signatoryTitle || DEFAULT_TEMPLATE.signatoryTitle,
        qrToken: c.qrToken,
        downloadToken,
        pdfUrl: `/api/certificates/${c.id}/pdf?token=${downloadToken}`,
        status: c.status,
        version: c.version,
        hasPass: c.status === "VALID",
      };
    });
  }

  /**
   * Fetches or generates the PDF buffer for download, caching in storage keyed by certificate id and version
   */
  async getCertificatePdf(idOrNumber: string): Promise<{
    buffer: Buffer;
    filename: string;
    fromCache: boolean;
    presignedUrl?: string;
  }> {
    const cleanKey = idOrNumber?.trim();
    if (!cleanKey) {
      throw new NotFoundException("সনদপত্র পাওয়া যায়নি");
    }

    const cert = await this.getCertificateByIdOrNumber(cleanKey);

    if (!cert) {
      throw new NotFoundException("সনদপত্র পাওয়া যায়নি");
    }

    const cacheKey = `cert_${cert.id}_v${cert.version}`;
    const filename = `${cert.certificateNumber}.pdf`;

    if (this.storageService?.isS3Active()) {
      const versionObjectKey = `certificates/${cacheKey}.pdf`;
      const legacyObjectKey = `certificates/${cert.certificateNumber}.pdf`;

      if (await this.storageService.exists(versionObjectKey)) {
        const presignedUrl =
          (await this.storageService.getPresignedDownloadUrl(versionObjectKey, {
            filename,
            disposition: "inline",
            contentType: "application/pdf",
            expiresInSeconds: 300,
          })) || undefined;
        return {
          buffer: Buffer.alloc(0),
          filename,
          fromCache: true,
          presignedUrl,
        };
      }

      if (await this.storageService.exists(legacyObjectKey)) {
        const presignedUrl =
          (await this.storageService.getPresignedDownloadUrl(legacyObjectKey, {
            filename,
            disposition: "inline",
            contentType: "application/pdf",
            expiresInSeconds: 300,
          })) || undefined;
        return {
          buffer: Buffer.alloc(0),
          filename,
          fromCache: true,
          presignedUrl,
        };
      }

      const template =
        cert.template || (await this.getDefaultTemplate(cert.eventId));
      const completionDateBn = formatBanglaDate(cert.issueDate);
      const wording = this.interpolateWording(template.wording, {
        trainee_name: cert.traineeName,
        event_title: cert.eventTitle,
        completion_date: completionDateBn,
        certificate_number: cert.certificateNumber,
        grade: cert.grade || "",
        signatory_name: template.signatoryName,
        signatory_title: template.signatoryTitle,
      });
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      const result = await this.pdfGenerator.generateCertificatePdf({
        certificateId: cert.id,
        certificateNumber: cert.certificateNumber,
        traineeName: cert.traineeName,
        eventTitle: cert.eventTitle,
        completionDateBn,
        grade: cert.grade || "",
        wording,
        signatoryName: template.signatoryName,
        signatoryTitle: template.signatoryTitle,
        signatureUrl: template.signatureUrl,
        logoUrl: template.logoUrl,
        verificationUrl: `${baseUrl}/verify/${cert.certificateNumber}`,
        status: cert.status as any,
        version: cert.version,
      });
      await this.storageService.putObject(
        versionObjectKey,
        result.pdfBuffer,
        "application/pdf",
      );
      const presignedUrl =
        (await this.storageService.getPresignedDownloadUrl(versionObjectKey, {
          filename,
          disposition: "inline",
          contentType: "application/pdf",
          expiresInSeconds: 300,
        })) || undefined;
      return {
        buffer: result.pdfBuffer,
        filename,
        fromCache: false,
        presignedUrl,
      };
    }

    // Try reading cached file keyed by certificate id and version
    let buffer = this.pdfGenerator.getStoredPdfBufferByKey(cacheKey);
    if (!buffer) {
      // Fallback: also check legacy storage keyed by certificateNumber
      buffer = this.pdfGenerator.getStoredPdfBufferByKey(
        cert.certificateNumber,
      );
    }

    let fromCache = true;
    if (!buffer) {
      fromCache = false;
      // Regenerate on-the-fly under bounded concurrency
      const template =
        cert.template || (await this.getDefaultTemplate(cert.eventId));
      const completionDateBn = formatBanglaDate(cert.issueDate);
      const wording = this.interpolateWording(template.wording, {
        trainee_name: cert.traineeName,
        event_title: cert.eventTitle,
        completion_date: completionDateBn,
        certificate_number: cert.certificateNumber,
        grade: cert.grade || "",
        signatory_name: template.signatoryName,
        signatory_title: template.signatoryTitle,
      });
      const baseUrl = process.env.APP_URL || "http://localhost:3000";
      const result = await this.pdfGenerator.generateCertificatePdf({
        certificateId: cert.id,
        certificateNumber: cert.certificateNumber,
        traineeName: cert.traineeName,
        eventTitle: cert.eventTitle,
        completionDateBn,
        grade: cert.grade || "",
        wording,
        signatoryName: template.signatoryName,
        signatoryTitle: template.signatoryTitle,
        signatureUrl: template.signatureUrl,
        logoUrl: template.logoUrl,
        verificationUrl: `${baseUrl}/verify/${cert.certificateNumber}`,
        status: cert.status as any,
        version: cert.version,
      });
      buffer = result.pdfBuffer;
      // Save in storage keyed by id and version
      this.pdfGenerator.savePdfBufferByKey(cacheKey, buffer);
    }

    return {
      buffer,
      filename,
      fromCache,
    };
  }
}
