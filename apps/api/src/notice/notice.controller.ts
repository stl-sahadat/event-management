// Module: Notice Controller
// Purpose: REST controller handling public notice reads and authenticated administrative notice CRUD
// Key Features: Pagination, search query parsing, admin role enforcement, rich-text HTML validation

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseBoolPipe,
  Header,
} from "@nestjs/common";
import { NoticeService } from "./notice.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";

@Controller()
export class NoticeController {
  constructor(private readonly noticeService: NoticeService) {}

  // --- Public Read APIs ---

  @Public()
  @Get("notices")
  @Header(
    "Cache-Control",
    "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
  )
  findPublished(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
  ) {
    return this.noticeService.findPublished({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      search,
    });
  }

  @Public()
  @Get("notices/:id")
  @Header(
    "Cache-Control",
    "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
  )
  findOnePublished(@Param("id") id: string) {
    return this.noticeService.findOnePublished(id);
  }

  // --- Backward-compatible Admin Creation ---

  @Post("notices")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  createLegacy(
    @Body()
    data: {
      title: string;
      content: string;
      isPinned?: boolean;
      isPublished?: boolean;
      expiresAt?: Date | string;
      eventId?: string;
      link?: string;
    },
  ) {
    return this.noticeService.create(data);
  }

  // --- Admin CRUD APIs ---

  @Get("admin/notices")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
    @Query("isPublished") isPublished?: string,
  ) {
    return this.noticeService.findAdminAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      search,
      isPublished:
        isPublished !== undefined
          ? isPublished === "true" || isPublished === "1"
          : undefined,
    });
  }

  @Get("admin/notices/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminOne(@Param("id") id: string) {
    return this.noticeService.findAdminOne(id);
  }

  @Post("admin/notices")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  createAdmin(
    @Body()
    data: {
      title: string;
      content: string;
      isPinned?: boolean;
      isPublished?: boolean;
      expiresAt?: Date | string;
      eventId?: string;
      link?: string;
    },
  ) {
    return this.noticeService.create(data);
  }

  @Put("admin/notices/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  updateAdmin(
    @Param("id") id: string,
    @Body()
    data: {
      title?: string;
      content?: string;
      isPinned?: boolean;
      isPublished?: boolean;
      expiresAt?: Date | string;
      eventId?: string;
      link?: string;
    },
  ) {
    return this.noticeService.update(id, data);
  }

  @Delete("admin/notices/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  deleteAdmin(@Param("id") id: string) {
    return this.noticeService.delete(id);
  }
}
