import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Query,
  Param,
  UseGuards,
  Req,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { RetentionService } from "./retention.service";
import {
  CreateCallLogDto,
  UpdateRetentionSettingsDto,
  RedFlagFilterDto,
  InactivitySweepDto,
} from "./dto/retention.dto";

@Controller("admin/retention")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class RetentionController {
  constructor(private readonly retentionService: RetentionService) {}

  @Get("red-flags")
  async getRedFlaggedImams(@Query() query: RedFlagFilterDto) {
    return this.retentionService.getRedFlaggedImams(query);
  }

  @Post(":profileId/call-logs")
  async recordCallLog(
    @Param("profileId") profileId: string,
    @Body() dto: CreateCallLogDto,
    @Req() req: any,
  ) {
    const adminId = req?.user?.id || "SYSTEM";
    return this.retentionService.recordCallLog(adminId, profileId, dto);
  }

  @Get(":profileId/call-logs")
  async getCallHistory(@Param("profileId") profileId: string) {
    return this.retentionService.getCallHistory(profileId);
  }

  @Post("sweep")
  async runInactivitySweep(@Body() dto: InactivitySweepDto) {
    const refDate = dto?.referenceDate
      ? new Date(dto.referenceDate)
      : new Date();
    return this.retentionService.runDailyInactivitySweep(refDate);
  }

  @Get("settings")
  async getSettings() {
    return this.retentionService.getSetting();
  }

  @Put("settings")
  async updateSettings(
    @Body() dto: UpdateRetentionSettingsDto,
    @Req() req: any,
  ) {
    const adminId = req?.user?.id || "SYSTEM";
    return this.retentionService.updateSetting(adminId, dto);
  }
}
