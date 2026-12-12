// Module: Gallery Service
// Purpose: Manage albums, event photos, and lightbox photo collections
// Key Features: Pagination, photo cascading, album admin CRUD

import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Album } from "@prisma/client";

export interface AlbumPaginationOptions {
  page?: number;
  limit?: number;
  search?: string;
  eventId?: string;
  isPublic?: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class GalleryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Public: List gallery albums with photos and event details
   */
  async findAlbums(
    options: AlbumPaginationOptions = {},
  ): Promise<PaginatedResult<any>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 12));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.eventId) {
      where.eventId = options.eventId;
    }
    if (options.search && options.search.trim()) {
      where.title = { contains: options.search.trim(), mode: "insensitive" };
    }
    if (options.isPublic) {
      where.OR = [{ eventId: null }, { event: { state: { not: "DRAFT" } } }];
    }

    const [data, total] = await Promise.all([
      this.prisma.album.findMany({
        where,
        include: {
          photos: {
            orderBy: { createdAt: "desc" },
          },
          event: {
            select: {
              id: true,
              title: true,
              state: true,
              scheduleStart: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.album.count({ where }),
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
   * Public: Retrieve a single album with all photos for lightbox display
   */
  async findAlbum(id: string, isPublic = false): Promise<any> {
    const album = await this.prisma.album.findUnique({
      where: { id },
      include: {
        photos: {
          orderBy: { createdAt: "desc" },
        },
        event: {
          select: {
            id: true,
            title: true,
            state: true,
            scheduleStart: true,
            venue: true,
          },
        },
      },
    });

    if (!album) {
      throw new NotFoundException(
        "গ্যালারি অ্যালবাম পাওয়া যায়নি (Album not found)",
      );
    }

    if (isPublic && album.event && album.event.state === "DRAFT") {
      throw new NotFoundException(
        "গ্যালারি অ্যালবাম পাওয়া যায়নি (Album not found)",
      );
    }

    return album;
  }

  /**
   * Admin: Create an album with initial photo URLs
   */
  async createAlbum(data: {
    title: string;
    eventId?: string | null;
    photos?: { url: string; title?: string }[];
  }): Promise<Album> {
    return this.prisma.album.create({
      data: {
        title: data.title,
        eventId: data.eventId || null,
        photos:
          data.photos && data.photos.length > 0
            ? {
                create: data.photos.map((p) => ({
                  url: p.url,
                  title: p.title || null,
                })),
              }
            : undefined,
      },
      include: { photos: true, event: true },
    });
  }

  /**
   * Admin: Update album metadata
   */
  async updateAlbum(
    id: string,
    data: { title?: string; eventId?: string | null },
  ): Promise<Album> {
    await this.findAlbum(id);
    return this.prisma.album.update({
      where: { id },
      data: {
        title: data.title,
        eventId: data.eventId !== undefined ? data.eventId : undefined,
      },
      include: { photos: true, event: true },
    });
  }

  /**
   * Admin: Delete album and all associated photos
   */
  async deleteAlbum(id: string): Promise<Album> {
    await this.findAlbum(id);
    await this.prisma.photo.deleteMany({ where: { albumId: id } });
    return this.prisma.album.delete({ where: { id } });
  }

  /**
   * Admin: Add photos to an existing album
   */
  async addPhotos(
    albumId: string,
    photos: { url: string; title?: string }[],
  ): Promise<any> {
    await this.findAlbum(albumId);
    await this.prisma.photo.createMany({
      data: photos.map((p) => ({
        url: p.url,
        title: p.title || null,
        albumId,
      })),
    });
    return this.findAlbum(albumId);
  }

  /**
   * Admin: Delete a single photo
   */
  async deletePhoto(photoId: string): Promise<any> {
    const photo = await this.prisma.photo.findUnique({
      where: { id: photoId },
    });
    if (!photo) {
      throw new NotFoundException("ছবি পাওয়া যায়নি (Photo not found)");
    }
    return this.prisma.photo.delete({ where: { id: photoId } });
  }
}
