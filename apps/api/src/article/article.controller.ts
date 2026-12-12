// Module: Article Controller
// Purpose: REST controller handling public blog/article reads and admin article management
// Key Features: Pagination, category/tag query filtering, admin auth protection, dual route prefixing (articles & blog)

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
  Request,
  Header,
} from "@nestjs/common";
import { ArticleService } from "./article.service";
import { ArticleStatus } from "@prisma/client";
import { CreateArticleDto, UpdateArticleDto } from "./dto/article.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";

@Controller()
export class ArticleController {
  constructor(private readonly articleService: ArticleService) {}

  // --- Public Read APIs (supports /articles and /blog) ---

  @Public()
  @Get("articles")
  @Header("Cache-Control", "no-store, max-age=0")
  findArticles(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("category") category?: string,
    @Query("tag") tag?: string,
    @Query("search") search?: string,
  ) {
    return this.articleService.findPublished({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      category,
      tag,
      search,
    });
  }

  @Public()
  @Get("blog")
  findBlog(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("category") category?: string,
    @Query("tag") tag?: string,
    @Query("search") search?: string,
  ) {
    return this.articleService.findPublished({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      category,
      tag,
      search,
    });
  }

  @Public()
  @Get("articles/categories")
  getCategories() {
    return this.articleService.getCategories();
  }

  @Public()
  @Get("articles/:id")
  findOneArticle(@Param("id") id: string) {
    return this.articleService.findOnePublished(id);
  }

  @Public()
  @Get("blog/:id")
  findOneBlog(@Param("id") id: string) {
    return this.articleService.findOnePublished(id);
  }

  // --- Admin CRUD APIs ---

  @Get("admin/articles")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("category") category?: string,
    @Query("tag") tag?: string,
    @Query("search") search?: string,
    @Query("status") status?: ArticleStatus,
  ) {
    return this.articleService.findAdminAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      category,
      tag,
      search,
      status,
    });
  }

  @Get("admin/articles/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminOne(@Param("id") id: string) {
    return this.articleService.findAdminOne(id);
  }

  @Post("admin/articles")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  createAdmin(@Body() data: CreateArticleDto, @Request() req?: any) {
    const authorId = req?.user?.id || req?.user?.userId || "admin";
    return this.articleService.create({ ...data, authorId });
  }

  @Put("admin/articles/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  updateAdmin(@Param("id") id: string, @Body() data: UpdateArticleDto) {
    return this.articleService.update(id, data);
  }

  @Delete("admin/articles/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  deleteAdmin(@Param("id") id: string) {
    return this.articleService.delete(id);
  }
}
