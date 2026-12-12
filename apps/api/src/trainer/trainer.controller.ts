// Module: Trainer Controller
// Purpose: REST controller handling public trainer reads and admin trainer CRUD + photo upload
// Key Features: Pagination, event inclusion, photo upload with limits, soft-delete, RBAC & audit logging

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  Header,
} from "@nestjs/common";
import type { Response } from "express";
import { TrainerService } from "./trainer.service";
import {
  CreateTrainerDto,
  UpdateTrainerDto,
  UploadTrainerPhotoDto,
} from "./dto/trainer.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";

@Controller()
export class TrainerController {
  constructor(private readonly trainerService: TrainerService) {}

  // --- Public Read APIs ---

  @Public()
  @Get("trainers")
  @Header(
    "Cache-Control",
    "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
  )
  findPublished(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
  ) {
    return this.trainerService.findPublished({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 12,
      search,
    });
  }

  @Public()
  @Get("trainers/photo/:filename")
  async getPhoto(@Param("filename") filename: string, @Res() res: Response) {
    const { buffer, mimeType } =
      await this.trainerService.getPhotoFile(filename);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(buffer);
  }

  @Public()
  @Get("trainers/:id")
  findOne(@Param("id") id: string) {
    return this.trainerService.findOne(id);
  }

  // --- Admin CRUD APIs ---

  @Get("admin/trainers")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "event_manager")
  findAllAdmin(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
  ) {
    return this.trainerService.findAllAdmin({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
      search,
    });
  }

  @Post("admin/trainers/photo-upload")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "event_manager")
  uploadPhoto(@Body() dto: UploadTrainerPhotoDto, @Req() req: any) {
    const actorId = req.user?.userId || req.user?.id || "system";
    return this.trainerService.uploadPhoto(dto.data, actorId);
  }

  @Post("admin/trainers")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "event_manager")
  create(@Body() data: CreateTrainerDto, @Req() req: any) {
    const actorId = req.user?.userId || req.user?.id || "system";
    return this.trainerService.create(data, actorId);
  }

  @Put("admin/trainers/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "event_manager")
  update(
    @Param("id") id: string,
    @Body() data: UpdateTrainerDto,
    @Req() req: any,
  ) {
    const actorId = req.user?.userId || req.user?.id || "system";
    return this.trainerService.update(id, data, actorId);
  }

  @Delete("admin/trainers/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "admin", "event_manager")
  delete(@Param("id") id: string, @Req() req: any) {
    const actorId = req.user?.userId || req.user?.id || "system";
    return this.trainerService.delete(id, actorId);
  }
}
