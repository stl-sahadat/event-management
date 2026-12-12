// Module: Template Service
// Purpose: Manage and resolve notification templates with contextual Smart Magic Link generator support,
//          immutable versioning, and live character/segment preview.
// Key Features: Template version management, variable replacement, smart magic link generation, Bangla Unicode support.

import {
  Injectable,
  Optional,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MagicLinkService } from "../magic-link/magic-link.service";
import { CreateMagicLinkDto } from "../magic-link/magic-link.types";
import {
  CreateTemplateDto,
  CreateTemplateVersionDto,
} from "./dto/template-management.dto";

@Injectable()
export class TemplateService {
  constructor(
    private prisma: PrismaService,
    @Optional()
    private magicLinkService?: MagicLinkService,
  ) {}

  async getTemplate(name: string, version?: number): Promise<any> {
    return this.prisma.notificationTemplate.findUnique({
      where: {
        name_version: {
          name,
          version: version || 1,
        },
      },
    });
  }

  async getLatestActiveTemplate(name: string): Promise<any> {
    return this.prisma.notificationTemplate.findFirst({
      where: {
        name,
        isActive: true,
      },
      orderBy: {
        version: "desc",
      },
    });
  }

  /**
   * Lists all distinct notification templates with their latest active version.
   */
  async listTemplates(): Promise<any[]> {
    const templates = await this.prisma.notificationTemplate.findMany({
      orderBy: [{ name: "asc" }, { version: "desc" }],
    });

    // Group by template name and pick latest active or highest version
    const grouped = new Map<string, any>();
    for (const t of templates) {
      if (!grouped.has(t.name)) {
        grouped.set(t.name, {
          ...t,
          totalVersions: 1,
          allVersions: [t.version],
        });
      } else {
        const item = grouped.get(t.name);
        item.totalVersions += 1;
        item.allVersions.push(t.version);
      }
    }

    return Array.from(grouped.values());
  }

  /**
   * Retrieves full version history for a given template name.
   */
  async getTemplateHistory(name: string): Promise<any[]> {
    const versions = await this.prisma.notificationTemplate.findMany({
      where: { name },
      orderBy: { version: "desc" },
    });

    if (versions.length === 0) {
      throw new NotFoundException(`Template "${name}" not found`);
    }

    return versions;
  }

  /**
   * Creates a new notification template (Version 1).
   */
  async createTemplate(
    dto: CreateTemplateDto,
    _adminId?: string,
  ): Promise<any> {
    if (!dto?.name?.trim() || !dto?.body?.trim() || !dto?.channel?.trim()) {
      throw new BadRequestException(
        "Template name, body, and channel are required",
      );
    }

    const existing = await this.prisma.notificationTemplate.findFirst({
      where: { name: dto.name.trim() },
    });

    if (existing) {
      throw new BadRequestException(
        `Template "${dto.name}" already exists. Create a new version instead.`,
      );
    }

    return this.prisma.notificationTemplate.create({
      data: {
        name: dto.name.trim(),
        subject: dto.subject || null,
        body: dto.body,
        channel: dto.channel.trim(),
        version: 1,
        isActive: true,
      },
    });
  }

  /**
   * Creates a new version of an existing template, archiving the previous version.
   */
  async createTemplateVersion(
    name: string,
    dto: CreateTemplateVersionDto,
    _adminId?: string,
  ): Promise<any> {
    if (!name?.trim()) {
      throw new BadRequestException("Template name is required");
    }
    if (!dto?.body?.trim()) {
      throw new BadRequestException(
        "Template body is required for new version",
      );
    }

    const latest = await this.prisma.notificationTemplate.findFirst({
      where: { name: name.trim() },
      orderBy: { version: "desc" },
    });

    if (!latest) {
      throw new NotFoundException(`Template "${name}" not found`);
    }

    const nextVersion = latest.version + 1;

    // Use transaction to deactivate prior versions and insert new active version
    return this.prisma.$transaction(async (tx) => {
      await tx.notificationTemplate.updateMany({
        where: { name, isActive: true },
        data: { isActive: false },
      });

      return tx.notificationTemplate.create({
        data: {
          name,
          subject: dto.subject !== undefined ? dto.subject : latest.subject,
          body: dto.body,
          channel: latest.channel,
          version: nextVersion,
          isActive: true,
        },
      });
    });
  }

  /**
   * Live preview of template with variable interpolation, Unicode segment count, and cost.
   */
  async previewTemplate(
    templateName: string,
    variables: Record<string, string>,
  ): Promise<string> {
    const template = await this.getLatestActiveTemplate(templateName);
    if (!template) throw new Error("Template not found");
    return this.resolveVariables(template.body, variables);
  }

  /**
   * Calculates Unicode SMS segments and estimated cost for arbitrary text and variables.
   */
  previewText(
    body: string,
    variables: Record<string, string> = {},
  ): {
    renderedText: string;
    characterCount: number;
    segmentCount: number;
    estimatedCost: number;
    isUnicode: boolean;
  } {
    const renderedText = this.resolveVariables(body, variables);
    const characterCount = Array.from(renderedText).length;

    // Detect non-GSM characters (Bengali is Unicode UTF-16)
    // Unicode SMS rule: 1 segment <= 70 chars, multi-segment <= 67 chars per segment
    const isUnicode = /[^\x20-\x7E\r\n]/.test(renderedText);
    let segmentCount = 1;

    if (isUnicode) {
      if (characterCount > 70) {
        segmentCount = Math.ceil(characterCount / 67);
      }
    } else {
      if (characterCount > 160) {
        segmentCount = Math.ceil(characterCount / 153);
      }
    }

    const costPerSegment = parseFloat(
      process.env.SMS_COST_PER_SEGMENT || "0.45",
    );
    const estimatedCost = parseFloat(
      (segmentCount * costPerSegment).toFixed(2),
    );

    return {
      renderedText,
      characterCount,
      segmentCount,
      estimatedCost,
      isUnicode,
    };
  }

  /**
   * Resolves a notification template, generating and substituting a Smart Magic Link into {link}
   */
  async renderWithMagicLink(
    templateName: string,
    linkOptions: CreateMagicLinkDto,
    variables: Record<string, string> = {},
  ): Promise<{ text: string; link: string; rawToken: string }> {
    const template = await this.getLatestActiveTemplate(templateName);
    if (!template) throw new Error("Template not found");

    let link = variables.link;
    let rawToken = "";

    if (this.magicLinkService) {
      const generated =
        await this.magicLinkService.createMagicLink(linkOptions);
      link = generated.shortUrl;
      rawToken = generated.rawToken;
    }

    const mergedVariables = { ...variables, link: link || "" };
    const text = this.resolveVariables(template.body, mergedVariables);

    return { text, link: link || "", rawToken };
  }

  resolveVariables(
    template: any,
    variables: Record<string, string> = {},
  ): string {
    let text = typeof template === "string" ? template : template?.body || "";
    for (const [key, value] of Object.entries(variables || {})) {
      text = text.replace(new RegExp(`\\{${key}\\}`, "g"), String(value));
    }
    return text;
  }
}
