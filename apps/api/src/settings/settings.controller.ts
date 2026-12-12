import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { SettingsService } from "./settings.service";
import { UpdateSettingsDto } from "./dto/settings.dto";

@Controller("admin/settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("super_admin")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings() {
    return this.settingsService.getAllSettings();
  }

  @Get("hijri-preview")
  getHijriPreview(@Query("offset") offset?: string) {
    let parsed: number | undefined;
    if (offset !== undefined && offset !== "") {
      parsed = Number(offset);
      if (!Number.isInteger(parsed) || ![-1, 0, 1].includes(parsed)) {
        throw new BadRequestException("offset must be -1, 0, or 1");
      }
    }
    return this.settingsService.getHijriPreview(parsed);
  }

  @Get("history")
  getHistory(@Query("limit") limit?: string) {
    const parsedLimit = limit ? parseInt(limit, 10) : 30;
    return this.settingsService.getChangeHistory(
      Number.isFinite(parsedLimit) ? parsedLimit : 30,
    );
  }

  @Put()
  updateSettings(@Body() dto: UpdateSettingsDto, @Req() req: any) {
    const actorId = req.user?.userId || req.user?.id || "system";
    return this.settingsService.updateSettings(dto, actorId);
  }
}
