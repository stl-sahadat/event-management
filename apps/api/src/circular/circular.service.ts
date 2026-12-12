import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { FormsService } from "../forms/forms.service";
import { NoticeService } from "../notice/notice.service";
import { AuditService } from "../audit/audit.service";
import { OtpService } from "../otp/otp.service";
import { ScreeningService } from "../screening/screening.service";
import { ExportService } from "../events/export.service";
import { HtmlSanitizerService } from "../common/html-sanitizer.service";
import { CaptchaService } from "../common/captcha/captcha.service";
import { NotificationService } from "../notification/notification.service";
import { TemplateService } from "../notification/template.service";
import { AutomationService } from "../automation/automation.service";
import { isDistrictCircularsEnabled } from "./circular-feature.guard";
import {
  normalizeMobile,
  NotificationChannel,
  estimateCampaignCost,
} from "@as-sunnah/shared";
import {
  AddApplicationNoteDto,
  AnnounceCircularDto,
  ApplyCircularDto,
  BulkApplicationActionDto,
  CreateCircularDto,
  CreateCircularRemindersDto,
  DistrictAllocationItemDto,
  OverrideCircularApplicationDto,
  PromoteWaitlistDto,
  RunCircularScreeningDto,
  SendSelectionMessagesDto,
  TrackEditDto,
  TrackRequestOtpDto,
  TrackVerifyDto,
  UpdateApplicationStatusDto,
  UpdateCircularDto,
  UpsertDistrictsDto,
  UpsertSubjectsDto,
} from "./dto/circular.dto";
import {
  buildAcknowledgementPdfHtml,
  buildCircularExportPdfHtml,
  buildDistrictSummaryPdfHtml,
  buildOfficialCircularHtml,
  renderBanglaHtmlToPdf,
} from "./circular-pdf.util";

const DEFAULT_IMAM_FORM_SCHEMA = {
  title: "Imam Training Application",
  fields: [
    {
      id: "name",
      name: "name",
      label: "পূর্ণ নাম",
      type: "short-text",
      required: true,
    },
    {
      id: "districtId",
      name: "districtId",
      label: "জেলা",
      type: "short-text",
      required: true,
    },
    {
      id: "upazilaId",
      name: "upazilaId",
      label: "উপজেলা",
      type: "short-text",
      required: false,
    },
    {
      id: "mosqueName",
      name: "mosqueName",
      label: "মসজিদ / প্রতিষ্ঠানের নাম",
      type: "short-text",
      required: false,
    },
    {
      id: "education",
      name: "education",
      label: "শিক্ষাগত যোগ্যতা",
      type: "short-text",
      required: false,
    },
    {
      id: "experienceYears",
      name: "experienceYears",
      label: "খিদমতের অভিজ্ঞতা (বছর)",
      type: "number",
      required: false,
    },
  ],
};

function stripAllHtml(input: string): string {
  return String(input || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

@Injectable()
export class CircularService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsService: EventsService,
    private readonly formsService: FormsService,
    private readonly noticeService: NoticeService,
    private readonly auditService: AuditService,
    private readonly otpService: OtpService,
    private readonly screeningService: ScreeningService,
    private readonly exportService: ExportService,
    private readonly htmlSanitizer: HtmlSanitizerService,
    private readonly captchaService: CaptchaService,
    @Optional() private readonly notificationService?: NotificationService,
    @Optional() private readonly templateService?: TemplateService,
    @Optional() private readonly automationService?: AutomationService,
  ) {}

  // --- Admin Helpers ---

  async listAdmin() {
    const circulars = await this.prisma.trainingCircular.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        event: {
          select: {
            id: true,
            state: true,
            applicationWindowStart: true,
            applicationWindowEnd: true,
          },
        },
        _count: {
          select: {
            applications: true,
            districtAllocations: true,
            subjects: true,
          },
        },
      },
    });
    const unreadCount = await this.prisma.circularApplication.count({
      where: { status: "SUBMITTED" },
    });
    return { data: circulars, unreadCount };
  }

  async getAdminOne(id: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        event: true,
        notice: true,
        subjects: { orderBy: { sortOrder: "asc" } },
        districtAllocations: {
          include: {
            district: { select: { id: true, name: true, nameBn: true } },
            subjectQuotas: true,
          },
          orderBy: { district: { name: "asc" } },
        },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");
    return circular;
  }

  async create(dto: CreateCircularDto, adminId: string) {
    const cleanTitle = stripAllHtml(dto.title);
    const cleanSummary = stripAllHtml(dto.summary);
    const cleanBody = this.htmlSanitizer.sanitize(dto.body);

    const existingSlug = await this.prisma.trainingCircular.findFirst({
      where: { OR: [{ slug: dto.slug }, { circularNo: dto.circularNo }] },
    });
    if (existingSlug) {
      throw new ConflictException(
        "এই স্লাগ বা বিজ্ঞপ্তি নম্বর ইতিমধ্যে ব্যবহৃত হয়েছে",
      );
    }

    const event = await this.eventsService.create(
      {
        title: cleanTitle,
        type: "IMAM_TRAINING_CIRCULAR",
        objective: cleanSummary,
        scheduleStart: dto.scheduleStart,
        scheduleEnd: dto.scheduleEnd,
        venue: dto.venue || "আস-সুন্নাহ প্রশিক্ষণ কেন্দ্র",
        duration: "নির্ধারিত মেয়াদ",
        eligibility: "category=imam",
        content: cleanBody,
        seats: 100,
        applicationWindowStart: dto.applicationWindowStart,
        applicationWindowEnd: dto.applicationWindowEnd,
        instructions: cleanSummary,
        state: "DRAFT",
      },
      adminId,
    );

    const formDef = await this.formsService.createFormDefinition({
      title: "Imam Training Application",
      eventId: event.id,
    });
    await this.formsService.createFormVersion(
      formDef.id,
      dto.formSchema || DEFAULT_IMAM_FORM_SCHEMA,
    );

    const circular = await this.prisma.trainingCircular.create({
      data: {
        eventId: event.id,
        slug: dto.slug.trim(),
        circularNo: dto.circularNo.trim(),
        title: cleanTitle,
        summary: cleanSummary,
        body: cleanBody,
        pdfUrl: dto.pdfUrl || null,
        showInTicker: Boolean(dto.showInTicker),
        tickerText: dto.tickerText ? stripAllHtml(dto.tickerText) : null,
        tickerPriority: dto.tickerPriority ?? 0,
        allowMultipleSubjects: Boolean(dto.allowMultipleSubjects),
        requireProfileDistrictMatch: dto.requireProfileDistrictMatch ?? true,
        allowCrossDistrictWithReview: Boolean(dto.allowCrossDistrictWithReview),
        allowWaitlist: dto.allowWaitlist ?? true,
        showCounts: dto.showCounts ?? true,
      },
      include: { event: true },
    });

    await this.auditService.logAction(adminId, "CIRCULAR_CREATE", {
      circularId: circular.id,
      eventId: event.id,
      circularNo: circular.circularNo,
    });

    return circular;
  }

  async update(id: string, dto: UpdateCircularDto, adminId: string) {
    const existing = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const cleanTitle =
      dto.title !== undefined ? stripAllHtml(dto.title) : undefined;
    const cleanSummary =
      dto.summary !== undefined ? stripAllHtml(dto.summary) : undefined;
    const cleanBody =
      dto.body !== undefined
        ? this.htmlSanitizer.sanitize(dto.body)
        : undefined;

    await this.eventsService.update(
      existing.eventId,
      {
        ...(cleanTitle ? { title: cleanTitle } : {}),
        ...(cleanSummary
          ? { objective: cleanSummary, instructions: cleanSummary }
          : {}),
        ...(cleanBody ? { content: cleanBody } : {}),
        ...(dto.venue ? { venue: dto.venue } : {}),
        ...(dto.applicationWindowStart
          ? { applicationWindowStart: dto.applicationWindowStart }
          : {}),
        ...(dto.applicationWindowEnd
          ? { applicationWindowEnd: dto.applicationWindowEnd }
          : {}),
        ...(dto.scheduleStart ? { scheduleStart: dto.scheduleStart } : {}),
        ...(dto.scheduleEnd ? { scheduleEnd: dto.scheduleEnd } : {}),
      },
      adminId,
    );

    const updated = await this.prisma.trainingCircular.update({
      where: { id },
      data: {
        ...(cleanTitle !== undefined ? { title: cleanTitle } : {}),
        ...(cleanSummary !== undefined ? { summary: cleanSummary } : {}),
        ...(cleanBody !== undefined ? { body: cleanBody } : {}),
        ...(dto.pdfUrl !== undefined ? { pdfUrl: dto.pdfUrl } : {}),
        ...(dto.showInTicker !== undefined
          ? { showInTicker: dto.showInTicker }
          : {}),
        ...(dto.tickerText !== undefined
          ? { tickerText: stripAllHtml(dto.tickerText) }
          : {}),
        ...(dto.tickerPriority !== undefined
          ? { tickerPriority: dto.tickerPriority }
          : {}),
        ...(dto.allowMultipleSubjects !== undefined
          ? { allowMultipleSubjects: dto.allowMultipleSubjects }
          : {}),
        ...(dto.requireProfileDistrictMatch !== undefined
          ? { requireProfileDistrictMatch: dto.requireProfileDistrictMatch }
          : {}),
        ...(dto.allowCrossDistrictWithReview !== undefined
          ? { allowCrossDistrictWithReview: dto.allowCrossDistrictWithReview }
          : {}),
        ...(dto.allowWaitlist !== undefined
          ? { allowWaitlist: dto.allowWaitlist }
          : {}),
        ...(dto.showCounts !== undefined ? { showCounts: dto.showCounts } : {}),
      },
      include: { event: true },
    });

    await this.auditService.logAction(adminId, "CIRCULAR_UPDATE", {
      circularId: id,
    });
    return updated;
  }

  async upsertSubjects(id: string, dto: UpsertSubjectsDto, adminId: string) {
    const existing = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const results = [];
    for (let i = 0; i < dto.subjects.length; i++) {
      const s = dto.subjects[i];
      const rec = await this.prisma.circularSubject.upsert({
        where: { circularId_code: { circularId: id, code: s.code.trim() } },
        update: {
          titleBn: stripAllHtml(s.titleBn),
          titleEn: s.titleEn ? stripAllHtml(s.titleEn) : null,
          sortOrder: s.sortOrder ?? i,
        },
        create: {
          circularId: id,
          code: s.code.trim(),
          titleBn: stripAllHtml(s.titleBn),
          titleEn: s.titleEn ? stripAllHtml(s.titleEn) : null,
          sortOrder: s.sortOrder ?? i,
        },
      });
      results.push(rec);
    }

    await this.auditService.logAction(adminId, "CIRCULAR_SUBJECTS_UPSERT", {
      circularId: id,
      count: results.length,
    });
    return { data: results };
  }

  async upsertDistricts(id: string, dto: UpsertDistrictsDto, adminId: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const upserted = [];
    let totalSeats = 0;
    for (const item of dto.allocations) {
      const geo = await this.prisma.geoUnit.findFirst({
        where: {
          type: "district",
          OR: [
            { id: item.districtId },
            { name: item.districtId },
            { nameBn: item.districtId },
          ],
        },
      });
      if (!geo) {
        throw new BadRequestException(`অবৈধ জেলা: ${item.districtId}`);
      }
      totalSeats += item.seats;
      const row = await this.prisma.circularDistrictAllocation.upsert({
        where: {
          circularId_districtId: { circularId: id, districtId: geo.id },
        },
        update: {
          seats: item.seats,
          waitlistSeats: item.waitlistSeats ?? 0,
          maxApplicationsCap: item.maxApplicationsCap ?? null,
          venue: item.venue ? stripAllHtml(item.venue) : null,
          startAt: item.startAt ? new Date(item.startAt) : null,
          endAt: item.endAt ? new Date(item.endAt) : null,
          coordinatorName: item.coordinatorName
            ? stripAllHtml(item.coordinatorName)
            : null,
          coordinatorMobile: item.coordinatorMobile || null,
          deadlineOverride: item.deadlineOverride
            ? new Date(item.deadlineOverride)
            : null,
          status: item.status || "OPEN",
        },
        create: {
          circularId: id,
          districtId: geo.id,
          seats: item.seats,
          waitlistSeats: item.waitlistSeats ?? 0,
          maxApplicationsCap: item.maxApplicationsCap ?? null,
          venue: item.venue ? stripAllHtml(item.venue) : null,
          startAt: item.startAt ? new Date(item.startAt) : null,
          endAt: item.endAt ? new Date(item.endAt) : null,
          coordinatorName: item.coordinatorName
            ? stripAllHtml(item.coordinatorName)
            : null,
          coordinatorMobile: item.coordinatorMobile || null,
          deadlineOverride: item.deadlineOverride
            ? new Date(item.deadlineOverride)
            : null,
          status: item.status || "OPEN",
        },
      });
      upserted.push(row);
    }

    if (totalSeats > 0) {
      await this.prisma.event.update({
        where: { id: circular.eventId },
        data: { seats: totalSeats },
      });
    }

    await this.auditService.logAction(adminId, "CIRCULAR_DISTRICTS_UPSERT", {
      circularId: id,
      count: upserted.length,
      totalSeats,
    });
    return { data: upserted };
  }

  async upsertDistrictsFromCsv(id: string, csv: string, adminId: string) {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const allocations: DistrictAllocationItemDto[] = [];
    for (const line of lines) {
      if (line.toLowerCase().startsWith("district,")) continue;
      const [district, seatsStr, venue, startAt, coordinatorName] = line
        .split(",")
        .map((c) => c.trim());
      const seats = parseInt(seatsStr || "0", 10);
      if (!district || !Number.isFinite(seats) || seats < 1) {
        throw new BadRequestException(`অবৈধ CSV সারি: ${line}`);
      }
      allocations.push({
        districtId: district,
        seats,
        venue: venue || undefined,
        startAt: startAt || undefined,
        coordinatorName: coordinatorName || undefined,
      });
    }
    return this.upsertDistricts(id, { allocations }, adminId);
  }

  async publish(id: string, adminId: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: { event: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    if (
      circular.status === "PUBLISHED" &&
      circular.noticeId &&
      circular.event.state === "APPLICATIONS_OPEN"
    ) {
      return circular;
    }

    await this.eventsService.publish(circular.eventId, adminId);

    const notice = await this.prisma.notice.findFirst({
      where: { eventId: circular.eventId },
      orderBy: { createdAt: "desc" },
    });

    const updated = await this.prisma.trainingCircular.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        issuedAt: circular.issuedAt || new Date(),
        noticeId: circular.noticeId || notice?.id || null,
        generatedPdfUrl: `/circulars/${circular.slug}/pdf`,
      },
      include: { event: true, notice: true },
    });

    await this.auditService.logAction(adminId, "CIRCULAR_PUBLISH", {
      circularId: id,
      eventId: circular.eventId,
      noticeId: updated.noticeId,
    });
    return updated;
  }

  async unpublish(id: string, adminId: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    await this.eventsService.update(
      circular.eventId,
      { state: "DRAFT" },
      adminId,
    );
    const updated = await this.prisma.trainingCircular.update({
      where: { id },
      data: { status: "DRAFT" },
    });
    await this.auditService.logAction(adminId, "CIRCULAR_UNPUBLISH", {
      circularId: id,
    });
    return updated;
  }

  async closeCircular(id: string, adminId: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    await this.auditService.logAction(adminId, "CIRCULAR_CLOSE", {
      circularId: id,
    });
    await this.eventsService.update(
      circular.eventId,
      { state: "APPLICATIONS_CLOSED" },
      adminId,
    );
    const updated = await this.prisma.trainingCircular.update({
      where: { id },
      data: { status: "CLOSED" },
    });
    return updated;
  }

  async setDistrictStatus(
    id: string,
    districtId: string,
    status: "OPEN" | "CLOSED",
    adminId: string,
  ) {
    const alloc = await this.prisma.circularDistrictAllocation.findUnique({
      where: { circularId_districtId: { circularId: id, districtId } },
    });
    if (!alloc) throw new NotFoundException("জেলা বরাদ্দ পাওয়া যায়নি");

    const updated = await this.prisma.circularDistrictAllocation.update({
      where: { id: alloc.id },
      data: { status },
    });
    await this.auditService.logAction(adminId, "CIRCULAR_DISTRICT_STATUS", {
      circularId: id,
      districtId,
      status,
    });
    return updated;
  }

  async extendDistrictDeadline(
    id: string,
    districtId: string,
    deadlineOverride: string,
    adminId: string,
  ) {
    const alloc = await this.prisma.circularDistrictAllocation.findUnique({
      where: { circularId_districtId: { circularId: id, districtId } },
    });
    if (!alloc) throw new NotFoundException("জেলা বরাদ্দ পাওয়া যায়নি");

    const updated = await this.prisma.circularDistrictAllocation.update({
      where: { id: alloc.id },
      data: { deadlineOverride: new Date(deadlineOverride) },
    });
    await this.auditService.logAction(adminId, "CIRCULAR_DISTRICT_EXTEND", {
      circularId: id,
      districtId,
      deadlineOverride,
    });
    return updated;
  }

  async duplicate(id: string, adminId: string) {
    const src = await this.getAdminOne(id);
    const suffix = Date.now().toString().slice(-6);
    const created = await this.create(
      {
        circularNo: `${src.circularNo}-COPY-${suffix}`,
        slug: `${src.slug}-copy-${suffix}`,
        title: `${src.title} (কপি)`,
        summary: src.summary,
        body: src.body,
        applicationWindowStart: src.event.applicationWindowStart.toISOString(),
        applicationWindowEnd: src.event.applicationWindowEnd.toISOString(),
        scheduleStart: src.event.scheduleStart.toISOString(),
        scheduleEnd: src.event.scheduleEnd.toISOString(),
        venue: src.event.venue,
        pdfUrl: src.pdfUrl || undefined,
        showInTicker: false,
        allowMultipleSubjects: src.allowMultipleSubjects,
        requireProfileDistrictMatch: src.requireProfileDistrictMatch,
        allowCrossDistrictWithReview: src.allowCrossDistrictWithReview,
        allowWaitlist: src.allowWaitlist,
        showCounts: src.showCounts,
      },
      adminId,
    );

    if (src.districtAllocations.length > 0) {
      await this.upsertDistricts(
        created.id,
        {
          allocations: src.districtAllocations.map((d) => ({
            districtId: d.districtId,
            seats: d.seats,
            waitlistSeats: d.waitlistSeats,
            maxApplicationsCap: d.maxApplicationsCap ?? undefined,
            venue: d.venue ?? undefined,
            coordinatorName: d.coordinatorName ?? undefined,
            coordinatorMobile: d.coordinatorMobile ?? undefined,
            status: d.status,
          })),
        },
        adminId,
      );
    }
    await this.auditService.logAction(adminId, "CIRCULAR_DUPLICATE", {
      sourceId: id,
      newId: created.id,
    });
    return created;
  }

  async getDistrictSummary(id: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        districtAllocations: {
          include: {
            district: { select: { id: true, name: true, nameBn: true } },
          },
        },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const apps = await this.prisma.circularApplication.findMany({
      where: { circularId: id },
      include: { formSubmission: { include: { screeningResult: true } } },
    });

    return circular.districtAllocations.map((alloc) => {
      const dApps = apps.filter((a) => a.districtId === alloc.districtId);
      const screened = dApps.filter((a) =>
        Boolean(a.formSubmission?.screeningResult),
      ).length;
      const eligible = dApps.filter(
        (a) => a.formSubmission?.screeningResult?.outcome === "ELIGIBLE",
      ).length;
      const selected = dApps.filter((a) => a.status === "SELECTED").length;
      const waitlisted = dApps.filter((a) => a.status === "WAITLISTED").length;
      return {
        districtId: alloc.districtId,
        districtName: alloc.district.name,
        districtNameBn: alloc.district.nameBn,
        seats: alloc.seats,
        waitlistSeats: alloc.waitlistSeats,
        applications: dApps.length,
        screened,
        eligible,
        selected,
        waitlisted,
        seatsLeft: Math.max(0, alloc.seats - selected),
        status: alloc.status,
        deadlineOverride: alloc.deadlineOverride,
      };
    });
  }

  async listApplications(
    id: string,
    query: {
      districtId?: string;
      status?: string;
      subjectId?: string;
      search?: string;
    },
  ) {
    const where: any = { circularId: id };
    if (query.districtId) where.districtId = query.districtId;
    if (query.status) where.status = query.status;
    if (query.subjectId) where.subjectIds = { has: query.subjectId };
    if (query.search) {
      where.OR = [
        { applicationNo: { contains: query.search, mode: "insensitive" } },
        { profile: { name: { contains: query.search, mode: "insensitive" } } },
        { profile: { mobile: { contains: query.search } } },
      ];
    }

    const data = await this.prisma.circularApplication.findMany({
      where,
      orderBy: { submittedAt: "desc" },
      include: {
        district: { select: { id: true, name: true, nameBn: true } },
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            upazila: { select: { id: true, name: true, nameBn: true } },
          },
        },
        formSubmission: { select: { id: true, data: true } },
      },
    });
    return { data };
  }

  async getApplicationDetail(id: string, appId: string) {
    const app = await this.prisma.circularApplication.findFirst({
      where: { id: appId, circularId: id },
      include: {
        district: true,
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            category: true,
            is_verified_imam: true,
          },
        },
        formSubmission: true,
        edits: { orderBy: { version: "desc" } },
        notes: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");
    return app;
  }

  async updateApplicationStatus(
    id: string,
    appId: string,
    dto: UpdateApplicationStatusDto,
    adminId: string,
  ) {
    const app = await this.prisma.circularApplication.findFirst({
      where: { id: appId, circularId: id },
      include: { profile: true },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");

    const updated = await this.prisma.circularApplication.update({
      where: { id: app.id },
      data: {
        status: dto.status,
        statusReason: stripAllHtml(dto.reason),
        correctionMessage: dto.correctionMessage
          ? stripAllHtml(dto.correctionMessage)
          : app.correctionMessage,
      },
    });

    await this.auditService.logAction(adminId, "CIRCULAR_APP_STATUS", {
      circularId: id,
      applicationId: app.id,
      status: dto.status,
      reason: dto.reason,
    });

    if (this.notificationService) {
      try {
        await this.notificationService.send(
          {
            templateId: `CIRCULAR_STATUS_${dto.status}`,
            to: app.profile.mobile,
            variables: { applicationNo: app.applicationNo, reason: dto.reason },
          },
          { channel: NotificationChannel.SMS },
        );
      } catch {
        // Non-blocking notification failure logged internally by NotificationService
      }
    }
    return updated;
  }

  async bulkAction(id: string, dto: BulkApplicationActionDto, adminId: string) {
    if (dto.action === "MESSAGE") {
      await this.auditService.logAction(adminId, "CIRCULAR_BULK_MESSAGE", {
        circularId: id,
        count: dto.applicationIds.length,
        reason: dto.reason,
      });
      return { updated: dto.applicationIds.length };
    }
    const res = await this.prisma.circularApplication.updateMany({
      where: { circularId: id, id: { in: dto.applicationIds } },
      data: { status: dto.action, statusReason: stripAllHtml(dto.reason) },
    });
    await this.auditService.logAction(adminId, "CIRCULAR_BULK_STATUS", {
      circularId: id,
      action: dto.action,
      count: res.count,
      reason: dto.reason,
    });
    return { updated: res.count };
  }

  async addNote(
    id: string,
    appId: string,
    dto: AddApplicationNoteDto,
    adminId: string,
  ) {
    const app = await this.prisma.circularApplication.findFirst({
      where: { id: appId, circularId: id },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");

    const created = await this.prisma.circularApplicationNote.create({
      data: {
        circularApplicationId: app.id,
        adminId,
        note: stripAllHtml(dto.note),
      },
    });
    await this.auditService.logAction(adminId, "CIRCULAR_APP_NOTE", {
      circularId: id,
      applicationId: app.id,
    });
    return created;
  }

  private async ensureCircularTemplates() {
    if (!this.templateService) return;
    const circularTemplateSpecs = [
      {
        name: "CIRCULAR_ANNOUNCEMENT",
        subject: "নতুন জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার",
        body: "আসসালামু আলাইকুম {name}, {circularTitle} ({district}) প্রকাশিত হয়েছে। ভেন্যু: {venue}, তারিখ: {date}, সমন্বয়কারী: {coordinator}। বিস্তারিত ও আবেদন: {qrUrl}",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_APP_CONFIRMATION",
        subject: "ইমাম প্রশিক্ষণ আবেদন গৃহীত হয়েছে",
        body: "আসসালামু আলাইকুম {name}, {circularTitle} ({district}) এ আপনার আবেদন ({applicationNo}) গৃহীত হয়েছে। ভেন্যু: {venue}, সমন্বয়কারী: {coordinator}।",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_SELECTED",
        subject: "ইমাম প্রশিক্ষণ নির্বাচন নিশ্চিতকরণ",
        body: "আসসালামু আলাইকুম {name}, {circularTitle} ({district}) প্রশিক্ষণে আপনি নির্বাচিত হয়েছেন। আবেদন নং: {applicationNo}, ভেন্যু: {venue}, তারিখ: {date}, সমন্বয়কারী: {coordinator}। QR পাস: {qrUrl}",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_WAITLISTED",
        subject: "ইমাম প্রশিক্ষণ অপেক্ষমাণ তালিকা",
        body: "আসসালামু আলাইকুম {name}, {circularTitle} ({district}) প্রশিক্ষণে আপনার আবেদন ({applicationNo}) অপেক্ষমাণ তালিকায় রয়েছে। আসন খালি হলে জানানো হবে।",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_PROMOTED",
        subject: "ইমাম প্রশিক্ষণ ওয়েটলিস্ট থেকে নির্বাচিত",
        body: "আসসালামু আলাইকুম {name}, অপেক্ষমাণ তালিকা থেকে {circularTitle} ({district}) প্রশিক্ষণে আপনি নির্বাচিত হয়েছেন। আবেদন নং: {applicationNo}, ভেন্যু: {venue}, তারিখ: {date}, সমন্বয়কারী: {coordinator}। QR পাস: {qrUrl}",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_NOT_SELECTED",
        subject: "ইমাম প্রশিক্ষণ আবেদন ফলাফল",
        body: "আসসালামু আলাইকুম {name}, {circularTitle} ({district}) প্রশিক্ষণে এবার আপনার আবেদন ({applicationNo}) নির্বাচিত হয়নি। ভবিষ্যতে আবার চেষ্টা করার অনুরোধ রইল।",
        channel: "SMS",
      },
      {
        name: "CIRCULAR_REMINDER",
        subject: "ইমাম প্রশিক্ষণ আবেদনের সময়সীমা স্মারক",
        body: "আসসালামু আলাইকুম, {circularTitle} এ আবেদনের আর মাত্র {daysLeft} দিন বাকি। নির্ধারিত সময়ের মধ্যে আবেদন সম্পন্ন করুন।",
        channel: "SMS",
      },
    ];
    for (const tpl of circularTemplateSpecs) {
      const existing = await this.prisma.notificationTemplate.findFirst({
        where: { name: tpl.name },
      });
      if (!existing) {
        await this.templateService.createTemplate(tpl);
      }
    }
  }

  async runDistrictScreening(
    id: string,
    adminId: string,
    dto?: RunCircularScreeningDto,
  ) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        districtAllocations: { include: { district: true } },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const districtQuotas: Record<string, number> = {};
    let totalSeats = 0;
    for (const alloc of circular.districtAllocations) {
      if (alloc.district?.name) {
        districtQuotas[alloc.district.name] = alloc.seats;
      }
      totalSeats += alloc.seats;
    }

    const existingCriteria = await this.screeningService.getCriteria(
      circular.eventId,
    );
    const rawRules = (existingCriteria?.rules as Record<string, any>) || {};
    const normalizedRules = rawRules.type
      ? rawRules
      : {
          type: "AND",
          conditions: Array.isArray(rawRules.conditions)
            ? rawRules.conditions
            : [],
        };
    await this.screeningService.saveCriteria(
      circular.eventId,
      { ...normalizedRules, districtQuotas },
      { id: adminId },
    );

    if (totalSeats > 0) {
      await this.prisma.event.update({
        where: { id: circular.eventId },
        data: { seats: totalSeats },
      });
    }

    const result = await this.screeningService.processScreening(
      circular.eventId,
      {
        dryRun: dto?.dryRun,
        preserveOverrides: dto?.preserveOverrides,
      },
    );

    let finalized: any = null;
    if (!dto?.dryRun) {
      const apps = await this.prisma.circularApplication.findMany({
        where: { circularId: id, status: { not: "WITHDRAWN" } },
        select: { id: true, formSubmissionId: true, districtId: true },
      });
      const srRows = await this.prisma.screeningResult.findMany({
        where: {
          formSubmissionId: { in: apps.map((a) => a.formSubmissionId) },
        },
        select: { formSubmissionId: true, outcome: true },
      });
      const outcomeMap = new Map(
        srRows.map((s) => [s.formSubmissionId, s.outcome]),
      );

      const selectedIds: string[] = [];
      const waitlistedIds: string[] = [];
      const notSelectedIds: string[] = [];
      for (const app of apps) {
        const out = outcomeMap.get(app.formSubmissionId);
        if (out === "ELIGIBLE") selectedIds.push(app.id);
        else if (out === "WAITLIST") waitlistedIds.push(app.id);
        else if (out === "NOT_ELIGIBLE") notSelectedIds.push(app.id);
      }

      if (selectedIds.length) {
        await this.prisma.circularApplication.updateMany({
          where: { id: { in: selectedIds } },
          data: { status: "SELECTED" },
        });
      }
      if (waitlistedIds.length) {
        await this.prisma.circularApplication.updateMany({
          where: { id: { in: waitlistedIds } },
          data: { status: "WAITLISTED" },
        });
      }
      if (notSelectedIds.length) {
        await this.prisma.circularApplication.updateMany({
          where: { id: { in: notSelectedIds } },
          data: { status: "NOT_SELECTED" },
        });
      }

      if (dto?.finalize !== false) {
        finalized = await this.screeningService.finalizeSelection(
          circular.eventId,
        );
      }

      await this.auditService.logAction(adminId, "CIRCULAR_SCREENING_RUN", {
        circularId: id,
        eventId: circular.eventId,
        selected: selectedIds.length,
        waitlisted: waitlistedIds.length,
        notSelected: notSelectedIds.length,
      });
    }

    const districtSummary = await this.getReportsSummary(id);
    return {
      ...result,
      finalized,
      districtSummary: districtSummary.districts,
    };
  }

  async overrideApplicationOutcome(
    id: string,
    appId: string,
    dto: OverrideCircularApplicationDto,
    adminId: string,
  ) {
    const app = await this.prisma.circularApplication.findFirst({
      where: { id: appId, circularId: id },
      include: { circular: { select: { eventId: true } } },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");

    const res = await this.screeningService.overrideOutcome(
      app.circular.eventId,
      app.formSubmissionId,
      {
        outcome: dto.outcome,
        reason: stripAllHtml(dto.reason),
        adminId,
      },
      { id: adminId },
    );

    const statusMap: Record<
      string,
      "SELECTED" | "WAITLISTED" | "NOT_SELECTED"
    > = {
      ELIGIBLE: "SELECTED",
      WAITLIST: "WAITLISTED",
      NOT_ELIGIBLE: "NOT_SELECTED",
    };

    const updatedApp = await this.prisma.circularApplication.update({
      where: { id: app.id },
      data: {
        status: statusMap[dto.outcome] || "UNDER_REVIEW",
        statusReason: stripAllHtml(dto.reason),
      },
    });

    await this.auditService.logAction(adminId, "CIRCULAR_APP_OVERRIDE", {
      circularId: id,
      applicationId: app.id,
      outcome: dto.outcome,
      reason: dto.reason,
    });

    return { screeningResult: res, application: updatedApp };
  }

  async promoteDistrictWaitlist(
    id: string,
    districtId: string,
    dto: PromoteWaitlistDto,
    adminId: string,
  ) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    let targetSubmissionId = dto?.submissionId;
    if (!targetSubmissionId) {
      const waitlistedApps = await this.prisma.circularApplication.findMany({
        where: {
          circularId: id,
          districtId,
          status: "WAITLISTED",
        },
        select: { id: true, formSubmissionId: true, submittedAt: true },
        orderBy: { submittedAt: "asc" },
      });
      if (waitlistedApps.length === 0) {
        return {
          promoted: false,
          message: "এই জেলায় কোনো অপেক্ষমাণ আবেদনকারী নেই",
        };
      }
      const srRows = await this.prisma.screeningResult.findMany({
        where: {
          formSubmissionId: {
            in: waitlistedApps.map((w) => w.formSubmissionId),
          },
          outcome: "WAITLIST",
        },
        orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
      });
      targetSubmissionId =
        srRows[0]?.formSubmissionId || waitlistedApps[0].formSubmissionId;
    }

    const promo = await this.screeningService.promoteWaitlist(
      circular.eventId,
      targetSubmissionId,
    );

    if (promo.promoted && targetSubmissionId) {
      await this.prisma.circularApplication.updateMany({
        where: { circularId: id, formSubmissionId: targetSubmissionId },
        data: { status: "SELECTED" },
      });
      await this.auditService.logAction(adminId, "CIRCULAR_WAITLIST_PROMOTE", {
        circularId: id,
        districtId,
        submissionId: targetSubmissionId,
        idempotent: Boolean((promo as any).idempotent),
      });
    }

    return promo;
  }

  async sendSelectionMessages(
    id: string,
    dto: SendSelectionMessagesDto,
    adminId: string,
  ) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: { event: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    await this.ensureCircularTemplates();

    const targetStatus = dto.status || "SELECTED";
    const defaultTemplateMap: Record<string, string> = {
      SELECTED: "CIRCULAR_SELECTED",
      WAITLISTED: "CIRCULAR_WAITLISTED",
      NOT_SELECTED: "CIRCULAR_NOT_SELECTED",
    };
    const templateId = dto.templateId || defaultTemplateMap[targetStatus];

    const apps = await this.prisma.circularApplication.findMany({
      where: {
        circularId: id,
        status: targetStatus,
        ...(dto.districtId ? { districtId: dto.districtId } : {}),
      },
      include: {
        district: true,
        profile: {
          select: { id: true, name: true, mobile: true, metadata: true },
        },
        formSubmission: {
          include: {
            invitation: { select: { qrToken: true } },
          },
        },
      },
    });

    const eligibleApps: typeof apps = [];
    let optedOutCount = 0;
    const byDistrictMap = new Map<
      string,
      { districtId: string; districtName: string; count: number }
    >();

    for (const app of apps) {
      const meta = (app.profile?.metadata as any) || {};
      if (meta.channelPreferences?.smsOptOut === true) {
        optedOutCount++;
        continue;
      }
      eligibleApps.push(app);
      const dKey = app.districtId;
      const cur = byDistrictMap.get(dKey) || {
        districtId: app.districtId,
        districtName: app.district?.nameBn || app.district?.name || dKey,
        count: 0,
      };
      cur.count++;
      byDistrictMap.set(dKey, cur);
    }

    const template = this.templateService
      ? await this.templateService.getTemplate(templateId)
      : null;
    const previewApp = eligibleApps[0] || apps[0];
    const previewVariables = {
      name: previewApp?.profile?.name || "সম্মানিত ইমাম",
      circularTitle: circular.title,
      district:
        previewApp?.district?.nameBn || previewApp?.district?.name || "ঢাকা",
      applicationNo: previewApp?.applicationNo || "CIR-0001",
      qrUrl: previewApp?.formSubmission?.invitation?.qrToken
        ? `/pass/${previewApp.formSubmission.invitation.qrToken}`
        : "/circulars/track",
    };
    const sampleText =
      this.templateService && template
        ? this.templateService.resolveVariables(template, previewVariables)
        : `${circular.title}: আপনার আবেদন (${previewVariables.applicationNo}) ${targetStatus}`;

    const estimate = estimateCampaignCost(sampleText, eligibleApps.length);

    if (dto.dryRun) {
      return {
        dryRun: true,
        templateId,
        targetStatus,
        audienceSize: eligibleApps.length,
        optedOutCount,
        byDistrict: Array.from(byDistrictMap.values()),
        sampleText,
        estimate,
      };
    }

    // Check Asia/Dhaka quiet hours (22:00 - 05:59 Asia/Dhaka) unless explicitly overridden
    if (dto.respectQuietHours !== false) {
      const dhakaHour = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          hour12: false,
        }).format(new Date()),
      );
      if (dhakaHour >= 22 || dhakaHour < 6) {
        return {
          dryRun: false,
          quietHoursBlocked: true,
          sent: 0,
          skipped: eligibleApps.length,
          message:
            "রাত ১০টা থেকে সকাল ৬টা পর্যন্ত (Quiet Hours) এসএমএস পাঠানো স্থগিত থাকে",
        };
      }
    }

    let sent = 0;
    let skipped = optedOutCount;
    for (const app of eligibleApps) {
      if (!this.notificationService || !app.profile?.mobile) {
        skipped++;
        continue;
      }
      const res: any = await this.notificationService.send(
        {
          templateId,
          to: app.profile.mobile,
          variables: {
            name: app.profile?.name || "সম্মানিত ইমাম",
            circularTitle: circular.title,
            district: app.district?.nameBn || app.district?.name || "",
            applicationNo: app.applicationNo,
            qrUrl: app.formSubmission?.invitation?.qrToken
              ? `/pass/${app.formSubmission.invitation.qrToken}`
              : "/circulars/track",
          },
        },
        {
          channel: NotificationChannel.SMS,
          idempotencyKey: `circ-msg-${id}-${targetStatus}-${app.id}`,
        },
      );
      if (res?.skipped) skipped++;
      else sent++;
    }

    await this.auditService.logAction(adminId, "CIRCULAR_SELECTION_MESSAGES", {
      circularId: id,
      templateId,
      targetStatus,
      sent,
      skipped,
    });

    return {
      dryRun: false,
      templateId,
      targetStatus,
      sent,
      skipped,
      estimate,
    };
  }

  async getReportsSummary(id: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        districtAllocations: { include: { district: true } },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const apps = await this.prisma.circularApplication.findMany({
      where: { circularId: id, status: { not: "WITHDRAWN" } },
      select: {
        id: true,
        districtId: true,
        status: true,
        profileId: true,
      },
    });

    const checkIns = await this.prisma.checkIn.findMany({
      where: { eventId: circular.eventId },
      select: { profileId: true },
    });
    const checkedInProfiles = new Set(checkIns.map((c) => c.profileId));

    const districts = circular.districtAllocations.map((alloc) => {
      const dApps = apps.filter((a) => a.districtId === alloc.districtId);
      const selected = dApps.filter((a) => a.status === "SELECTED").length;
      const waitlisted = dApps.filter((a) => a.status === "WAITLISTED").length;
      const notSelected = dApps.filter(
        (a) => a.status === "NOT_SELECTED",
      ).length;
      const checkedIn = dApps.filter((a) =>
        checkedInProfiles.has(a.profileId),
      ).length;
      return {
        districtId: alloc.districtId,
        districtName:
          alloc.district?.nameBn || alloc.district?.name || alloc.districtId,
        seats: alloc.seats,
        applications: dApps.length,
        selected,
        waitlisted,
        notSelected,
        seatsLeft: Math.max(0, alloc.seats - selected),
        checkedIn,
      };
    });

    const totals = districts.reduce(
      (acc, d) => ({
        seats: acc.seats + d.seats,
        applications: acc.applications + d.applications,
        selected: acc.selected + d.selected,
        waitlisted: acc.waitlisted + d.waitlisted,
        notSelected: acc.notSelected + d.notSelected,
        seatsLeft: acc.seatsLeft + d.seatsLeft,
        checkedIn: acc.checkedIn + d.checkedIn,
      }),
      {
        seats: 0,
        applications: 0,
        selected: 0,
        waitlisted: 0,
        notSelected: 0,
        seatsLeft: 0,
        checkedIn: 0,
      },
    );

    return {
      circularId: circular.id,
      title: circular.title,
      circularNo: circular.circularNo,
      districts,
      totals,
    };
  }

  private async getReportRows(
    id: string,
    type: string = "applicants",
    districtId?: string,
  ) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const statusFilter =
      type === "selected" || type === "attendance"
        ? "SELECTED"
        : type === "waitlist"
          ? "WAITLISTED"
          : undefined;

    const apps = await this.prisma.circularApplication.findMany({
      where: {
        circularId: id,
        ...(districtId ? { districtId } : {}),
        ...(statusFilter
          ? { status: statusFilter }
          : { status: { not: "WITHDRAWN" } }),
      },
      orderBy: { submittedAt: "asc" },
      include: {
        district: true,
        profile: { select: { id: true, name: true, mobile: true } },
        formSubmission: {
          include: {
            invitation: { select: { qrToken: true, status: true } },
          },
        },
      },
    });

    if (type === "attendance") {
      const checkIns = await this.prisma.checkIn.findMany({
        where: { eventId: circular.eventId },
        select: { profileId: true, checkInTime: true },
      });
      const checkMap = new Map(
        checkIns.map((c) => [c.profileId, c.checkInTime.toISOString()]),
      );
      return {
        circular,
        reportTitle: "উপস্থিতি তালিকা (Attendance Sheet)",
        headers: [
          "ApplicationNo",
          "Name",
          "Mobile",
          "District",
          "QrToken",
          "CheckedInAt",
        ],
        rows: apps.map((a) => [
          a.applicationNo,
          (a.formSubmission?.data as any)?.name || a.profile?.name || "-",
          a.profile?.mobile || "-",
          a.district?.nameBn || a.district?.name || "-",
          a.formSubmission?.invitation?.qrToken || "-",
          checkMap.get(a.profileId) || "PENDING",
        ]),
      };
    }

    const titleMap: Record<string, string> = {
      applicants: "আবেদনকারী তালিকা",
      selected: "নির্বাচিত তালিকা",
      waitlist: "অপেক্ষমাণ তালিকা",
    };

    return {
      circular,
      reportTitle: titleMap[type] || "আবেদনকারী তালিকা",
      headers: [
        "ApplicationNo",
        "Name",
        "Mobile",
        "District",
        "Status",
        "SubmittedAt",
      ],
      rows: apps.map((a) => [
        a.applicationNo,
        (a.formSubmission?.data as any)?.name || a.profile?.name || "-",
        a.profile?.mobile || "-",
        a.district?.nameBn || a.district?.name || "-",
        a.status,
        a.submittedAt.toISOString(),
      ]),
    };
  }

  async exportCsv(
    id: string,
    districtId: string | undefined,
    adminId: string,
    type: string = "applicants",
  ) {
    const { headers, rows } = await this.getReportRows(id, type, districtId);
    await this.auditService.logAction(adminId, "CIRCULAR_EXPORT_CSV", {
      circularId: id,
      type,
      districtId: districtId || "ALL",
      count: rows.length,
    });
    return this.exportService.generateCsv(headers, rows);
  }

  async exportReportPdf(
    id: string,
    type: string = "applicants",
    districtId: string | undefined,
    adminId: string,
  ): Promise<Buffer> {
    const { circular, reportTitle, headers, rows } = await this.getReportRows(
      id,
      type,
      districtId,
    );
    await this.auditService.logAction(adminId, "CIRCULAR_EXPORT_PDF", {
      circularId: id,
      type,
      districtId: districtId || "ALL",
      count: rows.length,
    });
    const html = buildCircularExportPdfHtml({
      title: circular.title,
      circularNo: circular.circularNo,
      reportTitle,
      headers,
      rows,
    });
    return renderBanglaHtmlToPdf(html);
  }

  async announceToAllocatedImams(
    id: string,
    dto: AnnounceCircularDto,
    adminId: string,
  ) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        event: true,
        districtAllocations: { include: { district: true } },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");
    if (circular.status !== "PUBLISHED") {
      throw new BadRequestException(
        "ঘোষণা পাঠাতে সার্কুলারটি প্রকাশিত (PUBLISHED) হতে হবে",
      );
    }

    await this.ensureCircularTemplates();

    const allocatedDistrictIds = circular.districtAllocations.map(
      (a) => a.districtId,
    );
    if (allocatedDistrictIds.length === 0) {
      throw new BadRequestException("কোনো জেলা বরাদ্দ করা হয়নি");
    }

    const profiles = await this.prisma.profile.findMany({
      where: {
        deletedAt: null,
        mergedIntoId: null,
        status: "ACTIVE",
        is_verified_imam: true,
        category: "USER",
        districtId: { in: allocatedDistrictIds },
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        email: true,
        districtId: true,
        district: { select: { id: true, name: true, nameBn: true } },
        metadata: true,
      },
    });

    const channelChoice = dto.channel || "SMS";
    const eligible: typeof profiles = [];
    let optedOutCount = 0;
    const byDistrictMap = new Map<
      string,
      { districtId: string; districtName: string; count: number }
    >();

    for (const p of profiles) {
      const meta = (p.metadata as any) || {};
      const prefs = meta.channelPreferences || {};
      if (
        meta.optOut === true ||
        prefs.notificationsAllowed === false ||
        (channelChoice !== "EMAIL" && prefs.smsOptOut === true) ||
        (channelChoice === "EMAIL" && prefs.emailOptOut === true)
      ) {
        optedOutCount++;
        continue;
      }
      eligible.push(p);
      const dKey = p.districtId || "UNKNOWN";
      const cur = byDistrictMap.get(dKey) || {
        districtId: dKey,
        districtName: p.district?.nameBn || p.district?.name || dKey,
        count: 0,
      };
      cur.count++;
      byDistrictMap.set(dKey, cur);
    }

    const templateId = dto.templateId || "CIRCULAR_ANNOUNCEMENT";
    const template = this.templateService
      ? await this.templateService.getTemplate(templateId)
      : null;

    const firstAlloc = circular.districtAllocations[0];
    const previewVariables = {
      name: eligible[0]?.name || "সম্মানিত ইমাম",
      circularTitle: circular.title,
      district:
        eligible[0]?.district?.nameBn ||
        firstAlloc?.district?.nameBn ||
        "নির্ধারিত জেলা",
      venue: firstAlloc?.venue || circular.event.venue || "নির্ধারিত কেন্দ্র",
      date: circular.event.scheduleStart.toISOString().slice(0, 10),
      coordinator: firstAlloc?.coordinatorName || "প্রশিক্ষণ সমন্বয়কারী",
      applicationNo: circular.circularNo,
      qrUrl: `/bn/circulars/${circular.slug}`,
    };
    const sampleText =
      this.templateService && template
        ? this.templateService.resolveVariables(template, previewVariables)
        : `${circular.title} প্রকাশিত হয়েছে।`;

    const estimate = estimateCampaignCost(sampleText, eligible.length);
    const isDryRun = dto.dryRun !== false || dto.confirm !== true;

    if (isDryRun) {
      return {
        dryRun: true,
        requiresConfirmation: dto.confirm !== true,
        templateId,
        channel: channelChoice,
        audienceSize: eligible.length,
        optedOutCount,
        byDistrict: Array.from(byDistrictMap.values()),
        sampleText,
        estimate,
      };
    }

    if (dto.respectQuietHours !== false) {
      const quietActive = this.automationService
        ? await this.automationService.isQuietHoursActive()
        : false;
      if (quietActive) {
        return {
          dryRun: false,
          quietHoursBlocked: true,
          sent: 0,
          skipped: eligible.length,
          message: "Quiet Hours চলমান থাকায় ঘোষণা পাঠানো স্থগিত রাখা হয়েছে",
        };
      }
    }

    const allocByDist = new Map(
      circular.districtAllocations.map((a) => [a.districtId, a]),
    );
    let sent = 0;
    let skipped = optedOutCount;
    const channelsToSend: NotificationChannel[] =
      channelChoice === "BOTH"
        ? [NotificationChannel.SMS, NotificationChannel.EMAIL]
        : channelChoice === "EMAIL"
          ? [NotificationChannel.EMAIL]
          : [NotificationChannel.SMS];

    for (const p of eligible) {
      const alloc = p.districtId ? allocByDist.get(p.districtId) : undefined;
      for (const ch of channelsToSend) {
        const target = ch === NotificationChannel.EMAIL ? p.email : p.mobile;
        if (!this.notificationService || !target) {
          skipped++;
          continue;
        }
        const res: any = await this.notificationService.send(
          {
            templateId,
            to: target,
            variables: {
              name: p.name || "সম্মানিত ইমাম",
              circularTitle: circular.title,
              district: p.district?.nameBn || p.district?.name || "",
              venue: alloc?.venue || circular.event.venue || "নির্ধারিত কেন্দ্র",
              date: (alloc?.startAt || circular.event.scheduleStart)
                .toISOString()
                .slice(0, 10),
              coordinator: alloc?.coordinatorName || "প্রশিক্ষণ সমন্বয়কারী",
              applicationNo: circular.circularNo,
              qrUrl: `/bn/circulars/${circular.slug}`,
            },
            priority: "normal",
          },
          {
            channel: ch,
            priority: "normal",
            idempotencyKey: `circ-ann-${circular.id}-${p.id}-${ch}`,
          },
        );
        if (res?.skipped) skipped++;
        else sent++;
      }
    }

    await this.auditService.logAction(adminId, "CIRCULAR_ANNOUNCE_SENT", {
      circularId: circular.id,
      channel: channelChoice,
      sent,
      skipped,
    });

    return {
      dryRun: false,
      templateId,
      channel: channelChoice,
      sent,
      skipped,
      estimate,
    };
  }

  async createDeadlineReminders(
    id: string,
    dto: CreateCircularRemindersDto,
    adminId: string,
  ) {
    if (!isDistrictCircularsEnabled() || !this.automationService) {
      throw new NotFoundException("সার্কুলার ফিচার চালু নেই");
    }
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      include: {
        event: true,
        districtAllocations: true,
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    await this.ensureCircularTemplates();

    const now = new Date();
    const openDistrictIds = circular.districtAllocations
      .filter(
        (a) =>
          a.status === "OPEN" &&
          (a.deadlineOverride || circular.event.applicationWindowEnd) > now,
      )
      .map((a) => a.districtId);

    const createdJobs = [];
    for (const days of dto.daysBeforeDeadline) {
      const jobName = `circular-reminder-${circular.slug}-${days}d`;
      const existing = await this.prisma.automationJob.findUnique({
        where: { name: jobName },
      });
      if (existing) {
        createdJobs.push(existing);
        continue;
      }
      const job = await this.automationService.createJob(
        {
          name: jobName,
          description: `${circular.title} — সময়সীমার ${days} দিন পূর্বের স্মারক`,
          scheduleType: "CRON" as any,
          cronExpression: "0 9 * * *",
          audienceConfig: {
            category: ["USER"] as any,
            districtIds: openDistrictIds,
            isVerifiedImam: true,
          },
          template: {
            subject: `${circular.title} — আবেদন শেষ হওয়ার ${days} দিন বাকি`,
            body: `আসসালামু আলাইকুম {name}, ${circular.title} এর আবেদন সময়সীমা শেষ হতে ${days} দিন বাকি। দ্রুত আবেদন সম্পন্ন করুন।`,
            variables: ["name"],
          },
          channels: (dto.channels || ["SMS"]) as any,
          enabled: true,
        },
        adminId,
      );
      createdJobs.push(job);
    }

    await this.auditService.logAction(adminId, "CIRCULAR_REMINDERS_CREATED", {
      circularId: id,
      days: dto.daysBeforeDeadline,
      openDistrictCount: openDistrictIds.length,
    });

    return { jobs: createdJobs };
  }

  async listReminders(id: string) {
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      select: { slug: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const jobs = await this.prisma.automationJob.findMany({
      where: { name: { startsWith: `circular-reminder-${circular.slug}-` } },
      orderBy: { createdAt: "asc" },
    });
    return { data: jobs };
  }

  async toggleReminder(
    id: string,
    jobId: string,
    enabled: boolean,
    adminId: string,
  ) {
    if (!isDistrictCircularsEnabled() || !this.automationService) {
      throw new NotFoundException("সার্কুলার ফিচার চালু নেই");
    }
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      select: { slug: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const job = await this.prisma.automationJob.findUnique({
      where: { id: jobId },
    });
    if (!job || !job.name.startsWith(`circular-reminder-${circular.slug}-`)) {
      throw new NotFoundException("রিমাইন্ডার জব পাওয়া যায়নি");
    }
    return this.automationService.updateJob(jobId, { enabled }, adminId);
  }

  async triggerReminder(id: string, jobId: string, adminId: string) {
    if (!isDistrictCircularsEnabled() || !this.automationService) {
      throw new NotFoundException("সার্কুলার ফিচার চালু নেই");
    }
    const circular = await this.prisma.trainingCircular.findUnique({
      where: { id },
      select: { slug: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const job = await this.prisma.automationJob.findUnique({
      where: { id: jobId },
    });
    if (!job || !job.name.startsWith(`circular-reminder-${circular.slug}-`)) {
      throw new NotFoundException("রিমাইন্ডার জব পাওয়া যায়নি");
    }
    return this.automationService.triggerRun(jobId, {}, adminId);
  }

  async exportDistrictSummaryPdf(id: string, adminId: string): Promise<Buffer> {
    const summary = await this.getReportsSummary(id);
    await this.auditService.logAction(
      adminId,
      "CIRCULAR_EXPORT_DISTRICT_SUMMARY_PDF",
      { circularId: id, districts: summary.districts.length },
    );
    const html = buildDistrictSummaryPdfHtml({
      title: summary.title,
      circularNo: summary.circularNo,
      generatedAt: new Date(),
      districts: summary.districts,
      totals: summary.totals,
    });
    return renderBanglaHtmlToPdf(html);
  }

  // --- Public API (Zero PII, Zero stars/red_flag) ---

  async getTicker() {
    const now = new Date();
    const rows = await this.prisma.trainingCircular.findMany({
      where: {
        status: "PUBLISHED",
        showInTicker: true,
        event: { applicationWindowEnd: { gte: now } },
      },
      orderBy: [{ tickerPriority: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        tickerText: true,
        tickerPriority: true,
        event: {
          select: { applicationWindowStart: true, applicationWindowEnd: true },
        },
      },
    });

    return rows.map((r) => {
      const start = r.event.applicationWindowStart;
      const end = r.event.applicationWindowEnd;
      const msLeft = end.getTime() - now.getTime();
      const daysLeft = Math.max(0, Math.ceil(msLeft / 86400_000));
      const state =
        now < start ? "COMING_SOON" : daysLeft <= 3 ? "CLOSING_SOON" : "OPEN";
      return {
        id: r.id,
        slug: r.slug,
        title: r.tickerText || r.title,
        state,
        daysLeft,
        applicationWindowStart: start,
        applicationWindowEnd: end,
      };
    });
  }

  async listPublic() {
    const rows = await this.prisma.trainingCircular.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        slug: true,
        circularNo: true,
        title: true,
        summary: true,
        issuedAt: true,
        allowMultipleSubjects: true,
        showCounts: true,
        event: {
          select: {
            id: true,
            applicationWindowStart: true,
            applicationWindowEnd: true,
            scheduleStart: true,
            scheduleEnd: true,
            venue: true,
          },
        },
        _count: { select: { districtAllocations: true } },
      },
    });
    return { data: rows };
  }

  async getPublicDetail(slug: string) {
    const circular = await this.prisma.trainingCircular.findFirst({
      where: { slug, status: "PUBLISHED" },
      select: {
        id: true,
        eventId: true,
        slug: true,
        circularNo: true,
        title: true,
        summary: true,
        body: true,
        issuedAt: true,
        pdfUrl: true,
        generatedPdfUrl: true,
        allowMultipleSubjects: true,
        requireProfileDistrictMatch: true,
        allowCrossDistrictWithReview: true,
        allowWaitlist: true,
        showCounts: true,
        event: {
          select: {
            id: true,
            applicationWindowStart: true,
            applicationWindowEnd: true,
            scheduleStart: true,
            scheduleEnd: true,
            venue: true,
          },
        },
        subjects: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, code: true, titleBn: true, titleEn: true },
        },
        districtAllocations: {
          select: {
            id: true,
            districtId: true,
            seats: true,
            status: true,
            venue: true,
            startAt: true,
            endAt: true,
            deadlineOverride: true,
            district: { select: { id: true, name: true, nameBn: true } },
          },
        },
      },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const now = new Date();
    const countsByDistrict: Record<string, number> = {};
    if (circular.showCounts) {
      const grouped = await this.prisma.circularApplication.groupBy({
        by: ["districtId"],
        where: { circularId: circular.id },
        _count: { _all: true },
      });
      for (const g of grouped) countsByDistrict[g.districtId] = g._count._all;
    }

    const districtBoard = circular.districtAllocations.map((alloc) => {
      const effectiveEnd =
        alloc.deadlineOverride || circular.event.applicationWindowEnd;
      const appCount = circular.showCounts
        ? countsByDistrict[alloc.districtId] || 0
        : undefined;
      const computedStatus =
        alloc.status === "CLOSED" || now > effectiveEnd
          ? "CLOSED"
          : effectiveEnd.getTime() - now.getTime() <= 3 * 86400_000
            ? "CLOSING_SOON"
            : "OPEN";
      return {
        districtId: alloc.districtId,
        districtName: alloc.district.name,
        districtNameBn: alloc.district.nameBn,
        seats: alloc.seats,
        status: computedStatus,
        venue: alloc.venue,
        startAt: alloc.startAt,
        endAt: alloc.endAt,
        deadline: effectiveEnd,
        ...(circular.showCounts ? { applicationCount: appCount } : {}),
      };
    });

    return { ...circular, districtBoard };
  }

  async getCircularPdfBuffer(slug: string): Promise<Buffer> {
    const detail = await this.getPublicDetail(slug);
    const html = buildOfficialCircularHtml({
      circularNo: detail.circularNo,
      title: detail.title,
      summary: detail.summary,
      sanitizedBodyHtml: detail.body,
      windowStart: detail.event.applicationWindowStart,
      windowEnd: detail.event.applicationWindowEnd,
      allocations: detail.districtBoard.map((d) => ({
        districtName: d.districtNameBn || d.districtName,
        seats: d.seats,
        venue: d.venue,
      })),
    });
    return renderBanglaHtmlToPdf(html);
  }

  async apply(slug: string, dto: ApplyCircularDto, remoteIp?: string) {
    await this.captchaService.validateToken(dto.captchaToken, remoteIp);

    const circular = await this.prisma.trainingCircular.findFirst({
      where: { slug, status: "PUBLISHED" },
      include: { event: true },
    });
    if (!circular) throw new NotFoundException("সার্কুলার পাওয়া যায়নি");

    const now = new Date();
    // Row-lock district allocation inside transaction to enforce OPEN status, deadline, and maxApplicationsCap safely
    await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          maxApplicationsCap: number | null;
          deadlineOverride: Date | null;
        }>
      >`SELECT id, status::text, "maxApplicationsCap", "deadlineOverride" FROM "CircularDistrictAllocation" WHERE "circularId" = ${circular.id} AND "districtId" = ${dto.districtId} FOR UPDATE`;

      if (!locked.length) {
        throw new BadRequestException("নির্বাচিত জেলাটি এই সার্কুলারে বরাদ্দকৃত নয়");
      }
      const alloc = locked[0];
      if (alloc.status !== "OPEN") {
        throw new BadRequestException("নির্বাচিত জেলার আবেদন বর্তমানে বন্ধ আছে");
      }
      const effectiveEnd =
        alloc.deadlineOverride || circular.event.applicationWindowEnd;
      if (now < circular.event.applicationWindowStart || now > effectiveEnd) {
        throw new BadRequestException("আবেদনের সময়সীমা শেষ হয়েছে");
      }
      if (alloc.maxApplicationsCap !== null) {
        const currentCount = await tx.circularApplication.count({
          where: { circularId: circular.id, districtId: dto.districtId },
        });
        if (currentCount >= alloc.maxApplicationsCap) {
          throw new BadRequestException("এই জেলার সর্বোচ্চ আবেদন সীমা পূর্ণ হয়েছে");
        }
      }
    });

    const normalized = normalizeMobile(dto.mobile);
    const existingProfile = await this.prisma.profile.findUnique({
      where: { mobile: normalized },
      select: { id: true, districtId: true },
    });

    const profileDistrictId =
      existingProfile?.districtId || dto.profileDistrictId || null;
    const mismatch = Boolean(
      profileDistrictId && profileDistrictId !== dto.districtId,
    );

    if (
      circular.requireProfileDistrictMatch &&
      mismatch &&
      !circular.allowCrossDistrictWithReview
    ) {
      throw new BadRequestException(
        "আপনাকে আপনার প্রোফাইলের নিজস্ব জেলা থেকেই আবেদন করতে হবে",
      );
    }

    const districtGeo = await this.prisma.geoUnit.findUnique({
      where: { id: dto.districtId },
      select: { name: true, nameBn: true },
    });

    const { confirmationNumber } = await this.formsService.submitApplication(
      dto.mobile,
      circular.eventId,
      {
        ...dto.data,
        districtId: dto.districtId,
        district: districtGeo?.name || (dto.data as any)?.district,
      },
    );

    const submission = await this.prisma.formSubmission.findUnique({
      where: { id: confirmationNumber },
    });
    if (!submission) {
      throw new BadRequestException("আবেদন সংরক্ষণে ত্রুটি হয়েছে");
    }

    const applicationNo = `CIR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    try {
      const app = await this.prisma.circularApplication.create({
        data: {
          applicationNo,
          circularId: circular.id,
          districtId: dto.districtId,
          formSubmissionId: submission.id,
          profileId: submission.profileId,
          profileDistrictId,
          districtMismatch: mismatch,
          subjectIds: dto.subjectIds || [],
          status: "SUBMITTED",
        },
        select: {
          id: true,
          applicationNo: true,
          status: true,
          districtMismatch: true,
          submittedAt: true,
        },
      });
      if (this.notificationService) {
        try {
          await this.ensureCircularTemplates();
          const allocInfo =
            await this.prisma.circularDistrictAllocation.findFirst({
              where: { circularId: circular.id, districtId: dto.districtId },
              select: { venue: true, coordinatorName: true, startAt: true },
            });
          await this.notificationService.send(
            {
              templateId: "CIRCULAR_APP_CONFIRMATION",
              to: normalized,
              variables: {
                name: String((dto.data as any)?.name || "সম্মানিত ইমাম"),
                circularTitle: circular.title,
                district: districtGeo?.nameBn || districtGeo?.name || "",
                venue:
                  allocInfo?.venue || circular.event.venue || "নির্ধারিত কেন্দ্র",
                date: (allocInfo?.startAt || circular.event.scheduleStart)
                  .toISOString()
                  .slice(0, 10),
                coordinator: allocInfo?.coordinatorName || "প্রশিক্ষণ সমন্বয়কারী",
                applicationNo: app.applicationNo,
                qrUrl: `/bn/circulars/track`,
              },
              priority: "normal",
            },
            {
              channel: NotificationChannel.SMS,
              priority: "normal",
              idempotencyKey: `circ-app-confirm-${circular.id}-${app.id}`,
            },
          );
        } catch {
          // Non-blocking confirmation notification
        }
      }
      return {
        applicationNo: app.applicationNo,
        status: app.status,
        districtMismatch: app.districtMismatch,
        submittedAt: app.submittedAt,
        acknowledgementToken: this.signAcknowledgementToken(
          circular.slug,
          app.applicationNo,
        ),
      };
    } catch (err: any) {
      if (err?.code === "P2002") {
        throw new ConflictException(
          "এই মোবাইল নম্বর দিয়ে ইতিমধ্যে আবেদন করা হয়েছে",
        );
      }
      throw err;
    }
  }

  // --- Applicant Tracking / Edit / Withdraw (R5) ---

  async requestTrackingOtp(dto: TrackRequestOtpDto, ipAddress = "127.0.0.1") {
    const normalized = normalizeMobile(dto.mobile);
    const app = await this.prisma.circularApplication.findFirst({
      where: {
        applicationNo: dto.applicationNo,
        profile: { mobile: normalized },
      },
    });
    if (!app) throw new NotFoundException("আবেদন নম্বর বা মোবাইল মেলেনি");
    await this.otpService.sendOtp(normalized, ipAddress);
    return { sent: true };
  }

  async getTrackingStatus(dto: TrackVerifyDto, ipAddress = "127.0.0.1") {
    const normalized = normalizeMobile(dto.mobile);
    await this.otpService.verifyOtp(normalized, dto.otp, ipAddress);
    const app = await this.prisma.circularApplication.findFirst({
      where: {
        applicationNo: dto.applicationNo,
        profile: { mobile: normalized },
      },
      select: {
        applicationNo: true,
        status: true,
        statusReason: true,
        correctionMessage: true,
        districtMismatch: true,
        submittedAt: true,
        updatedAt: true,
        district: { select: { id: true, name: true, nameBn: true } },
        circular: {
          select: {
            slug: true,
            title: true,
            event: { select: { applicationWindowEnd: true } },
          },
        },
      },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");
    return app;
  }

  async editApplication(dto: TrackEditDto, ipAddress = "127.0.0.1") {
    const normalized = normalizeMobile(dto.mobile);
    await this.otpService.verifyOtp(normalized, dto.otp, ipAddress);
    const app = await this.prisma.circularApplication.findFirst({
      where: {
        applicationNo: dto.applicationNo,
        profile: { mobile: normalized },
      },
      include: { formSubmission: true, circular: { include: { event: true } } },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");
    if (!["SUBMITTED", "NEEDS_CORRECTION"].includes(app.status)) {
      throw new BadRequestException("বর্তমান অবস্থায় আবেদন সম্পাদনা করা যাবে না");
    }
    if (new Date() > app.circular.event.applicationWindowEnd) {
      throw new BadRequestException("আবেদন সম্পাদনার সময়সীমা শেষ হয়েছে");
    }

    const latestEdit = await this.prisma.circularApplicationEdit.findFirst({
      where: { circularApplicationId: app.id },
      orderBy: { version: "desc" },
    });
    const nextVersion = (latestEdit?.version || 0) + 1;

    await this.prisma.$transaction([
      this.prisma.circularApplicationEdit.create({
        data: {
          circularApplicationId: app.id,
          version: nextVersion,
          previousData: app.formSubmission.data as any,
          newData: dto.data as any,
        },
      }),
      this.prisma.formSubmission.update({
        where: { id: app.formSubmissionId },
        data: { data: dto.data as any },
      }),
      this.prisma.circularApplication.update({
        where: { id: app.id },
        data: {
          ...(dto.subjectIds ? { subjectIds: dto.subjectIds } : {}),
          status: "SUBMITTED",
        },
      }),
    ]);
    return {
      applicationNo: app.applicationNo,
      version: nextVersion,
      status: "SUBMITTED",
    };
  }

  async withdrawApplication(dto: TrackVerifyDto, ipAddress = "127.0.0.1") {
    const normalized = normalizeMobile(dto.mobile);
    await this.otpService.verifyOtp(normalized, dto.otp, ipAddress);
    const app = await this.prisma.circularApplication.findFirst({
      where: {
        applicationNo: dto.applicationNo,
        profile: { mobile: normalized },
      },
    });
    if (!app) throw new NotFoundException("আবেদন পাওয়া যায়নি");

    const updated = await this.prisma.circularApplication.update({
      where: { id: app.id },
      data: { status: "WITHDRAWN", statusReason: "Applicant withdrew via OTP" },
      select: { applicationNo: true, status: true },
    });
    return updated;
  }

  private signAcknowledgementToken(
    slug: string,
    applicationNo: string,
  ): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new InternalServerErrorException("JWT_SECRET is not configured");
    }
    return crypto
      .createHmac("sha256", secret)
      .update(`${slug}:${applicationNo}`)
      .digest("hex");
  }

  async getAcknowledgementPdfBuffer(
    slug: string,
    applicationNo: string,
    token: string,
  ): Promise<Buffer> {
    if (!applicationNo || !token) {
      throw new ForbiddenException("অবৈধ স্বীকৃতিপত্র টোকেন");
    }
    const expected = this.signAcknowledgementToken(slug, applicationNo);
    const a = Buffer.from(token, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new ForbiddenException("অবৈধ স্বীকৃতিপত্র টোকেন");
    }
    const app = await this.prisma.circularApplication.findFirst({
      where: {
        applicationNo,
        circular: { slug, status: "PUBLISHED" },
      },
      include: {
        circular: { select: { title: true, circularNo: true, subjects: true } },
        district: { select: { name: true, nameBn: true } },
        formSubmission: { select: { data: true } },
        profile: { select: { name: true, mobile: true } },
      },
    });
    if (!app) {
      throw new NotFoundException("আবেদন পাওয়া যায়নি");
    }
    const subData = (app.formSubmission?.data || {}) as Record<string, any>;
    const subjectTitles = app.circular.subjects
      .filter((s) => app.subjectIds.includes(s.id))
      .map((s) => s.titleBn || s.titleEn || s.code)
      .join(", ");
    const html = buildAcknowledgementPdfHtml({
      applicationNo: app.applicationNo,
      circularTitle: app.circular.title,
      circularNo: app.circular.circularNo,
      applicantName: String(subData.name || app.profile?.name || "-"),
      mobile: String(app.profile?.mobile || subData.mobile || "-"),
      districtName: app.district?.nameBn || app.district?.name || "-",
      subjectTitle: subjectTitles || null,
      submittedAtDhaka: app.submittedAt.toLocaleString("bn-BD", {
        timeZone: "Asia/Dhaka",
      }),
    });
    return renderBanglaHtmlToPdf(html);
  }
}
