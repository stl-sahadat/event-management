import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard";
import { RolesGuard } from "../../auth/roles.guard";
import { Roles } from "../../auth/roles.decorator";
import {
  VerifiedImamsService,
  UpsertVerifiedImamDto,
  UpdateVerifiedImamDto,
} from "./verified-imams.service";

@Controller("admin/imams")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class VerifiedImamsController {
  constructor(private readonly verifiedImamsService: VerifiedImamsService) {}

  @Get()
  list(@Query("search") search?: string, @Query("filter") filter?: string) {
    return this.verifiedImamsService.list({ search, filter });
  }

  @Post()
  upsert(@Body() dto: UpsertVerifiedImamDto) {
    return this.verifiedImamsService.upsert(dto);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateVerifiedImamDto) {
    return this.verifiedImamsService.update(id, dto);
  }

  @Delete(":id")
  revoke(@Param("id") id: string) {
    return this.verifiedImamsService.revokeVerification(id);
  }
}
