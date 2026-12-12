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
import { RbacGuard } from "../admin/rbac.guard";
import { Permissions } from "../admin/permissions.decorator";
import { StarRatingService } from "./star-rating.service";
import {
  RecomputeRatingsDto,
  ShortlistFilterDto,
  UpdateBandingRulesDto,
} from "./dto/rating.dto";

@Controller("admin/ratings")
@UseGuards(JwtAuthGuard, RolesGuard, RbacGuard)
@Roles("admin", "super_admin")
export class StarRatingController {
  constructor(private readonly starRatingService: StarRatingService) {}

  @Post("recompute")
  @Permissions("rating.view")
  async recomputeRatings(@Body() dto: RecomputeRatingsDto, @Req() req: any) {
    const adminId = req?.user?.id || "SYSTEM";
    return this.starRatingService.recomputeAllRatings(adminId, dto);
  }

  @Get("shortlist")
  @Permissions("rating.view")
  async getShortlist(@Query() query: ShortlistFilterDto) {
    return this.starRatingService.getShortlist(query);
  }

  @Get("snapshots/:profileId")
  @Permissions("rating.view")
  async getSnapshotHistory(@Param("profileId") profileId: string) {
    return this.starRatingService.getSnapshotHistory(profileId);
  }

  @Get("rules")
  @Permissions("rating.view")
  async getBandingRules() {
    return this.starRatingService.getBandingRules();
  }

  @Put("rules")
  @Permissions("rating.view")
  async updateBandingRules(
    @Body() dto: UpdateBandingRulesDto,
    @Req() req: any,
  ) {
    const adminId = req?.user?.id || "SYSTEM";
    return this.starRatingService.updateBandingRules(adminId, dto.rules);
  }
}
