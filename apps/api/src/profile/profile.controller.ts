// Module: Profile Controller
// Purpose: Admin endpoints for profile directory, batch imports, merges, and privacy exports
// Key Features: Admin RBAC protection, pagination, multi-criteria filtering, privacy-aware export

import {
  Controller,
  Get,
  Query,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  Req,
} from "@nestjs/common";
import { ProfileService } from "./profile.service";
import { MergeProfilesDto, SetPortalAccessDto } from "./profile.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("profiles")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  async findAll(
    @Query("page") page: number = 1,
    @Query("limit") limit: number = 10,
    @Query("search") search?: string,
    @Query("category") category?: string,
    @Query("status") status?: string,
    @Query("divisionId") divisionId?: string,
    @Query("districtId") districtId?: string,
    @Query("upazilaId") upazilaId?: string,
    @Query("unionId") unionId?: string,
    @Query("redFlag") redFlag?: boolean,
    @Query("minStars") minStars?: number,
  ) {
    return this.profileService.findAll({
      page,
      limit,
      search,
      category,
      status,
      divisionId,
      districtId,
      upazilaId,
      unionId,
      redFlag: redFlag ? String(redFlag) === "true" : undefined,
      minStars: minStars ? Number(minStars) : undefined,
    });
  }

  @Post("import")
  async importProfiles(@Req() req: any, @Body("data") data: any[]) {
    return this.profileService.importProfiles(
      data,
      req.user?.userId || "admin",
    );
  }

  @Post("merge")
  async mergeProfiles(@Req() req: any, @Body() dto: MergeProfilesDto) {
    const isDryRun =
      dto?.dryRun === true || String(dto?.dryRun).toLowerCase() === "true";
    return this.profileService.mergeProfiles(
      dto?.sourceMobile,
      dto?.targetMobile,
      req.user?.userId || "admin",
      isDryRun,
    );
  }

  @Patch(":id/portal-access")
  async setPortalAccess(
    @Param("id") id: string,
    @Body() dto: SetPortalAccessDto,
    @Req() req: any,
  ) {
    return this.profileService.setPortalAccess(
      id,
      dto.enabled,
      dto.reason,
      req.user?.userId || "admin",
    );
  }

  @Post("export")
  async exportProfiles(@Req() req: any, @Body("filters") filters: any) {
    return this.profileService.exportProfiles(
      filters,
      req.user?.userId || "admin",
    );
  }
}
