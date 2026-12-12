// Module: Forms Service
// Purpose: Form builder definitions, versions, and application submissions with profile merging
// Key Features: Repeat application identity merge, dynamic form versions, notification triggers

import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";
import { ProfileService } from "../profile/profile.service";
import { FormValidationService } from "./form-validation.service";
import {
  NotificationChannel,
  normalizeMobile,
  isValidBuilderFormFields,
} from "@as-sunnah/shared";

@Injectable()
export class FormsService {
  private readonly logger = new Logger(FormsService.name);

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private notificationService: NotificationService,
    private profileService: ProfileService,
    private formValidationService: FormValidationService = new FormValidationService(),
  ) {}

  async submitApplication(mobile: string, eventId: string, data: any) {
    if (
      !eventId ||
      typeof eventId !== "string" ||
      eventId.trim().length === 0
    ) {
      throw new BadRequestException({
        statusCode: 400,
        message: "ইভেন্ট আইডি আবশ্যক",
        errors: { eventId: "ইভেন্ট আইডি আবশ্যক" },
      });
    }

    if (
      !mobile ||
      (typeof mobile !== "string" && typeof mobile !== "number") ||
      String(mobile).trim().length === 0
    ) {
      throw new BadRequestException({
        statusCode: 400,
        message: "মোবাইল নম্বর আবশ্যক",
        errors: { mobile: "মোবাইল নম্বর আবশ্যক" },
      });
    }

    const rawMobileStr = String(mobile).trim();
    let normalizedMobile: string;
    try {
      normalizedMobile = normalizeMobile(rawMobileStr);
    } catch {
      throw new BadRequestException({
        statusCode: 400,
        message: "অবৈধ মোবাইল নম্বর ফরম্যাট",
        errors: { mobile: "অবৈধ মোবাইল নম্বর ফরম্যাট" },
      });
    }

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event || event.state !== "APPLICATIONS_OPEN") {
      throw new BadRequestException("Application not open");
    }
    if (
      new Date() < event.applicationWindowStart ||
      new Date() > event.applicationWindowEnd
    ) {
      throw new BadRequestException("Application window closed");
    }

    const formDef = await this.getFormByEvent(eventId);
    if (!formDef || !formDef.versions.length) {
      throw new BadRequestException("Form not found");
    }
    const formVersion = formDef.versions[0];

    // Validate the submitted answers against FormVersion schema, size limits, and nesting depth
    this.formValidationService.validate(formVersion.schema, data);

    // Robustly extract geo fields from top-level keys or nested selector objects
    let divisionId =
      typeof data?.divisionId === "string"
        ? data.divisionId
        : typeof data?.division === "string"
          ? data.division
          : undefined;
    let districtId =
      typeof data?.districtId === "string"
        ? data.districtId
        : typeof data?.district === "string"
          ? data.district
          : undefined;
    let upazilaId =
      typeof data?.upazilaId === "string"
        ? data.upazilaId
        : typeof data?.upazila === "string"
          ? data.upazila
          : undefined;
    let unionId =
      typeof data?.unionId === "string"
        ? data.unionId
        : typeof data?.union === "string"
          ? data.union
          : undefined;

    // If any form field is an object containing geo properties (e.g., district-selector or geo-selector value)
    for (const val of Object.values(data || {})) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const obj = val as Record<string, any>;
        if (typeof obj.unionId === "string" && !unionId) unionId = obj.unionId;
        if (typeof obj.upazilaId === "string" && !upazilaId)
          upazilaId = obj.upazilaId;
        if (typeof obj.districtId === "string" && !districtId)
          districtId = obj.districtId;
        if (typeof obj.divisionId === "string" && !divisionId)
          divisionId = obj.divisionId;
      }
    }

    const profile = await this.profileService.findOrCreateOrMergeProfile(
      normalizedMobile,
      {
        name: data?.name || data?.fullName,
        email: data?.email,
        divisionId,
        districtId,
        upazilaId,
        unionId,
        metadata: data,
      },
    );

    const existing = await this.prisma.formSubmission.findFirst({
      where: {
        profileId: profile.id,
        formVersion: { formDefinition: { eventId } },
      },
    });
    if (existing) {
      throw new ConflictException({
        statusCode: 409,
        message: "Already applied for this event / form version",
        applicationNumber: existing.id,
        submittedAt: existing.createdAt,
      });
    }

    // Keep GPS only in a separate, access-controlled column if collected with consent
    const cleanData = { ...(data ?? {}) };
    const hasConsent = Boolean(
      cleanData.consentGps || cleanData.gpsConsent || cleanData.locationConsent,
    );
    const rawGps =
      cleanData.gpsLocation || cleanData.gpsCoordinates || cleanData.gps;
    let gpsLocation: any = null;
    if (hasConsent && rawGps) {
      gpsLocation = typeof rawGps === "object" ? rawGps : { raw: rawGps };
    }
    // Delete GPS fields from public data object so it is only in the separate access-controlled column
    delete cleanData.gpsLocation;
    delete cleanData.gpsCoordinates;
    delete cleanData.gps;
    delete cleanData.consentGps;
    delete cleanData.gpsConsent;
    delete cleanData.locationConsent;

    let submission: any;
    try {
      submission = await this.prisma.formSubmission.create({
        data: {
          formVersionId: formVersion.id,
          profileId: profile.id,
          data: cleanData,
          gpsLocation,
        },
      });
    } catch (error: any) {
      if (
        error?.code === "P2002" ||
        error?.message?.includes("Unique constraint") ||
        error?.message?.includes("duplicate key")
      ) {
        let existingSubmission = await this.prisma.formSubmission.findFirst({
          where: {
            profileId: profile.id,
            formVersionId: formVersion.id,
          },
        });
        if (!existingSubmission) {
          existingSubmission = await this.prisma.formSubmission.findFirst({
            where: {
              profileId: profile.id,
              formVersion: { formDefinition: { eventId } },
            },
          });
        }
        throw new ConflictException({
          statusCode: 409,
          message: "Already applied for this event / form version",
          applicationNumber: existingSubmission?.id,
          submittedAt: existingSubmission?.createdAt,
        });
      }
      throw error;
    }

    try {
      await this.notificationService.send(
        {
          templateId: "CONFIRMATION",
          to: profile.mobile,
          variables: { confirmationNumber: submission.id },
        },
        { channel: NotificationChannel.SMS },
      );
    } catch (notifyErr: any) {
      this.logger.warn(
        `Failed to send confirmation SMS for submission ${submission.id}: ${notifyErr?.message}`,
      );
    }

    return { confirmationNumber: submission.id };
  }

  async createFormDefinition(data: { title: string; eventId: string }) {
    const existing = await this.prisma.formDefinition.findUnique({
      where: { eventId: data.eventId },
    });
    if (existing) {
      return existing;
    }
    const form = await this.prisma.formDefinition.create({ data });
    await this.audit.log("FORM_CREATED", {
      formId: form.id,
      eventId: data.eventId,
    });
    return form;
  }

  async getFormByEvent(eventId: string) {
    const def = await this.prisma.formDefinition.findUnique({
      where: { eventId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (def?.versions?.length) {
      const fields = (def.versions[0]?.schema as { fields?: unknown })?.fields;
      if (!isValidBuilderFormFields(fields)) {
        this.logger.error(
          `ALERT: Invalid stored FormVersion schema detected for event ${eventId}`,
        );
      }
    }
    return def;
  }

  async getFormVersionsByEvent(eventId: string) {
    const formDef = await this.prisma.formDefinition.findUnique({
      where: { eventId },
      include: {
        versions: {
          orderBy: { version: "desc" },
          include: {
            _count: { select: { submissions: true } },
          },
        },
      },
    });
    return formDef;
  }

  async duplicateForm(sourceEventId: string, targetEventId: string) {
    if (sourceEventId === targetEventId) {
      throw new BadRequestException("একই ইভেন্টে ফর্ম কপি করা যাবে না");
    }
    const sourceForm = await this.getFormByEvent(sourceEventId);
    if (!sourceForm || !sourceForm.versions.length) {
      throw new BadRequestException("উৎস ইভেন্টের কোনো প্রকাশিত ফর্ম পাওয়া যায়নি");
    }

    const targetEvent = await this.prisma.event.findUnique({
      where: { id: targetEventId },
      select: { id: true, title: true },
    });
    if (!targetEvent) {
      throw new BadRequestException("লক্ষ্য ইভেন্ট খুঁজে পাওয়া যায়নি");
    }

    const targetForm = await this.createFormDefinition({
      title: `${targetEvent.title} আবেদন ফর্ম`,
      eventId: targetEventId,
    });

    const newVersion = await this.createFormVersion(
      targetForm.id,
      sourceForm.versions[0].schema,
    );

    await this.audit.log("FORM_DUPLICATED", {
      sourceEventId,
      targetEventId,
      formDefinitionId: targetForm.id,
      version: newVersion.version,
    });

    return { formDefinition: targetForm, version: newVersion };
  }

  async getSubmissionsByEvent(eventId: string) {
    return this.prisma.formSubmission.findMany({
      where: {
        formVersion: {
          formDefinition: { eventId },
        },
      },
      orderBy: { createdAt: "desc" },
      include: {
        profile: {
          select: { id: true, name: true, mobile: true },
        },
        formVersion: {
          select: { id: true, version: true, schema: true },
        },
        screeningResult: true,
      },
    });
  }

  async createFormVersion(formDefinitionId: string, schema: any) {
    const latestVersion = await this.prisma.formVersion.findFirst({
      where: { formDefinitionId },
      orderBy: { version: "desc" },
    });

    const newVersionNumber = (latestVersion?.version || 0) + 1;

    const version = await this.prisma.formVersion.create({
      data: {
        formDefinitionId,
        version: newVersionNumber,
        schema,
        isActive: true,
      },
    });
    await this.audit.log("FORM_VERSION_CREATED", {
      formDefinitionId,
      version: newVersionNumber,
    });
    return version;
  }

  async checkApplicationStatus(trackingNumber: string, mobile: string) {
    const trimmedTracking = String(trackingNumber || "").trim();
    const rawMobile = String(mobile || "").trim();
    if (!trimmedTracking || !rawMobile) {
      throw new BadRequestException("ট্র্যাকিং নম্বর এবং মোবাইল নম্বর উভয়ই আবশ্যক");
    }

    let normalizedMobile: string;
    try {
      normalizedMobile = normalizeMobile(rawMobile);
    } catch {
      throw new BadRequestException("অবৈধ মোবাইল নম্বর ফরম্যাট");
    }

    const submission = await this.prisma.formSubmission.findFirst({
      where: {
        id: trimmedTracking,
        profile: { mobile: normalizedMobile },
      },
      include: {
        profile: { select: { name: true } },
        screeningResult: {
          select: { outcome: true, updatedAt: true },
        },
        invitation: {
          select: { id: true, status: true },
        },
        formVersion: {
          select: {
            formDefinition: {
              select: {
                event: {
                  select: {
                    id: true,
                    title: true,
                    scheduleStart: true,
                    venue: true,
                    state: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!submission) {
      return {
        found: false,
        message: "প্রদত্ত ট্র্যাকিং নম্বর ও মোবাইল নম্বরের সাথে মিল কোনো আবেদন পাওয়া যায়নি।",
      };
    }

    const outcome = submission.invitation
      ? "SELECTED"
      : submission.screeningResult?.outcome || "PENDING";

    const statusBnMap: Record<string, string> = {
      SELECTED: "চূড়ান্তভাবে নির্বাচিত",
      APPROVED: "চূড়ান্তভাবে নির্বাচিত",
      ELIGIBLE: "প্রাথমিকভাবে যোগ্য (পর্যালোচনাধীন)",
      WAITLISTED: "অপেক্ষমাণ তালিকা",
      WAITLIST: "অপেক্ষমাণ তালিকা",
      REJECTED: "নির্বাচিত হয়নি",
      INELIGIBLE: "যোগ্যতা পূরণ হয়নি",
      NOT_ELIGIBLE: "যোগ্যতা পূরণ হয়নি",
      PENDING: "আবেদন গৃহীত — যাচাই চলছে",
    };

    const event = submission.formVersion?.formDefinition?.event;

    return {
      found: true,
      trackingNumber: submission.id,
      applicantName: submission.profile?.name || "আবেদনকারী",
      submittedAt: submission.createdAt,
      status: outcome,
      statusBn: statusBnMap[outcome] || "আবেদন গৃহীত — যাচাই চলছে",
      paymentStatus: submission.paymentStatus,
      event: event
        ? {
            id: event.id,
            title: event.title,
            scheduleStart: event.scheduleStart,
            venue: event.venue,
            state: event.state,
          }
        : null,
    };
  }
}
