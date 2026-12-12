// Module: Template Management Controller
// Purpose: Administrative REST endpoints for managing notification templates, versions, and live preview
// Key Features: RBAC role boundaries, immutable versioning, live preview with character/cost calculations

import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { TemplateService } from "./template.service";
import {
  CreateTemplateDto,
  CreateTemplateVersionDto,
  PreviewTemplateDto,
} from "./dto/template-management.dto";

@Controller("admin/templates")
@UseGuards(JwtAuthGuard, RolesGuard)
export class TemplateManagementController {
  constructor(private readonly templateService: TemplateService) {}

  @Get()
  @Roles("super_admin", "admin", "editor")
  async listTemplates() {
    return this.templateService.listTemplates();
  }

  @Get(":name/versions")
  @Roles("super_admin", "admin", "editor")
  async getTemplateHistory(@Param("name") name: string) {
    return this.templateService.getTemplateHistory(name);
  }

  @Post()
  @Roles("super_admin", "admin")
  async createTemplate(@Body() dto: CreateTemplateDto, @Request() req: any) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.templateService.createTemplate(dto, adminId);
  }

  @Post(":name/versions")
  @Roles("super_admin", "admin")
  async createTemplateVersion(
    @Param("name") name: string,
    @Body() dto: CreateTemplateVersionDto,
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.templateService.createTemplateVersion(name, dto, adminId);
  }

  @Post("preview")
  @Roles("super_admin", "admin", "editor")
  async previewTemplate(@Body() dto: PreviewTemplateDto) {
    return this.templateService.previewText(dto.body, dto.variables || {});
  }
}
