// Module: Article / Blog Service
// Purpose: Manage published blog articles and administrative blog CRUD
// Key Features: Category and tag filtering, published status enforcement, server-side HTML sanitization

import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Article, ArticleStatus } from "@prisma/client";
import { HtmlSanitizerService } from "../common/html-sanitizer.service";

export interface ArticleQueryOptions {
  page?: number;
  limit?: number;
  category?: string;
  tag?: string;
  search?: string;
  status?: ArticleStatus;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ArticleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly htmlSanitizer: HtmlSanitizerService,
  ) {}

  /**
   * Public: List only published articles with pagination and filtering
   */
  async findPublished(
    options: ArticleQueryOptions = {},
  ): Promise<PaginatedResult<Article>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    const where: any = {
      status: ArticleStatus.PUBLISHED,
    };

    if (options.category && options.category.trim()) {
      where.category = { equals: options.category.trim(), mode: "insensitive" };
    }

    if (options.tag && options.tag.trim()) {
      where.tags = { has: options.tag.trim() };
    }

    if (options.search && options.search.trim()) {
      where.OR = [
        { title: { contains: options.search.trim(), mode: "insensitive" } },
        { content: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.article.findMany({
        where,
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.article.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Public: Retrieve a single published article by ID
   */
  async findOnePublished(id: string): Promise<Article> {
    const article = await this.prisma.article.findUnique({ where: { id } });
    if (!article || article.status !== ArticleStatus.PUBLISHED) {
      throw new NotFoundException("ব্লগ নিবন্ধ পাওয়া যায়নি (Article not found)");
    }
    return article;
  }

  /**
   * Admin: List all articles (drafts, scheduled, published)
   */
  async findAdminAll(
    options: ArticleQueryOptions = {},
  ): Promise<PaginatedResult<Article>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.status) {
      where.status = options.status;
    }
    if (options.category && options.category.trim()) {
      where.category = { equals: options.category.trim(), mode: "insensitive" };
    }
    if (options.tag && options.tag.trim()) {
      where.tags = { has: options.tag.trim() };
    }
    if (options.search && options.search.trim()) {
      where.OR = [
        { title: { contains: options.search.trim(), mode: "insensitive" } },
        { content: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.article.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.article.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Admin: Get article by ID
   */
  async findAdminOne(id: string): Promise<Article> {
    const article = await this.prisma.article.findUnique({ where: { id } });
    if (!article) {
      throw new NotFoundException("ব্লগ নিবন্ধ পাওয়া যায়নি (Article not found)");
    }
    return article;
  }

  /**
   * Admin: Create article with HTML sanitization
   */
  async create(data: {
    title: string;
    content: string;
    category?: string;
    tags?: string[];
    status?: ArticleStatus;
    authorId?: string;
    publishedAt?: Date | string | null;
  }): Promise<Article> {
    const sanitizedContent = this.htmlSanitizer.sanitize(data.content);
    const status = data.status || ArticleStatus.DRAFT;
    const publishedAt =
      status === ArticleStatus.PUBLISHED
        ? data.publishedAt
          ? new Date(data.publishedAt)
          : new Date()
        : data.publishedAt
          ? new Date(data.publishedAt)
          : null;

    return this.prisma.article.create({
      data: {
        title: data.title,
        content: sanitizedContent,
        category: data.category || "সাধারণ",
        tags: Array.isArray(data.tags) ? data.tags : [],
        status,
        authorId: data.authorId || "admin",
        publishedAt,
      },
    });
  }

  /**
   * Admin: Update article with HTML sanitization
   */
  async update(
    id: string,
    data: Partial<{
      title: string;
      content: string;
      category: string;
      tags: string[];
      status: ArticleStatus;
      publishedAt: Date | string | null;
    }>,
  ): Promise<Article> {
    const existing = await this.findAdminOne(id);

    const updateData: any = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.content !== undefined)
      updateData.content = this.htmlSanitizer.sanitize(data.content);
    if (data.category !== undefined) updateData.category = data.category;
    if (data.tags !== undefined)
      updateData.tags = Array.isArray(data.tags) ? data.tags : [];
    if (data.status !== undefined) {
      updateData.status = data.status;
      if (
        data.status === ArticleStatus.PUBLISHED &&
        !existing.publishedAt &&
        !data.publishedAt
      ) {
        updateData.publishedAt = new Date();
      }
    }
    if (data.publishedAt !== undefined) {
      updateData.publishedAt = data.publishedAt
        ? new Date(data.publishedAt)
        : null;
    }

    return this.prisma.article.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Admin: Delete article
   */
  async delete(id: string): Promise<Article> {
    await this.findAdminOne(id);
    return this.prisma.article.delete({ where: { id } });
  }

  /**
   * Public meta: Distinct categories
   */
  async getCategories(): Promise<string[]> {
    const articles = await this.prisma.article.findMany({
      where: { status: ArticleStatus.PUBLISHED },
      select: { category: true },
      distinct: ["category"],
    });
    return articles.map((a) => a.category).filter(Boolean);
  }
}
