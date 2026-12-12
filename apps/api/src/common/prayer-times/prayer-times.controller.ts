// Module: Prayer Times Controller
// Purpose: Administrative REST endpoints for Bangladesh prayer times, district queries, and admin overrides
// Key Features: RolesGuard authentication, 64-district coordinates resolution, override configuration, audit logging

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard";
import { RolesGuard } from "../../auth/roles.guard";
import { Roles } from "../../auth/roles.decorator";
import {
  JuristicSchool,
  PrayerTimeOverridesConfig,
  PrayerTimesService,
} from "./prayer-times.service";

@Controller("admin/prayer-times")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PrayerTimesController {
  constructor(private readonly prayerTimesService: PrayerTimesService) {}

  @Get("")
  @Roles("super_admin", "admin", "editor")
  async getPrayerTimes(
    @Query("district") district?: string,
    @Query("date") dateStr?: string,
    @Query("madhab") madhab?: string,
  ) {
    const targetDistrict = district?.trim() || "Dhaka";
    let date = new Date();
    if (dateStr) {
      date = new Date(dateStr);
      if (isNaN(date.getTime())) {
        throw new BadRequestException(`Invalid date provided: "${dateStr}"`);
      }
    }
    const juristicMadhab: JuristicSchool =
      madhab === "Shafii" ? "Shafii" : "Hanafi";

    return this.prayerTimesService.getPrayerTimesForDistrictWithOverrides(
      targetDistrict,
      date,
      { madhab: juristicMadhab },
    );
  }

  @Get("districts")
  @Roles("super_admin", "admin", "editor")
  async listDistricts() {
    const districts = this.prayerTimesService.getAllDistricts();
    return {
      total: Object.keys(districts).length,
      districts: Object.values(districts),
    };
  }

  @Get("overrides")
  @Roles("super_admin", "admin", "editor")
  async getOverrides() {
    return this.prayerTimesService.getPrayerTimeOverrides();
  }

  @Put("overrides")
  @Roles("super_admin", "admin")
  async updateOverrides(
    @Body()
    body: {
      config: PrayerTimeOverridesConfig;
      reason?: string;
    },
    @Request() req: any,
  ) {
    const adminId = req?.user?.userId || req?.user?.id || req?.user?.email;
    return this.prayerTimesService.setPrayerTimeOverrides(
      body.config,
      adminId,
      body.reason,
    );
  }
}
