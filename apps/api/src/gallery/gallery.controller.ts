// Module: Gallery Controller
// Purpose: REST controller handling public gallery albums/photos and admin album CRUD
// Key Features: Pagination, photo addition/deletion, admin auth protection

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { GalleryService } from "./gallery.service";
import {
  AddPhotosDto,
  CreateAlbumDto,
  UpdateAlbumDto,
} from "./dto/gallery.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Public } from "../auth/public.decorator";
import {
  ALLOWED_IMAGE_CONTENT_TYPES,
  fetchWithSsrfGuard,
  validateAndPinTarget,
} from "../common/security/ssrf-proxy.util";

@Controller()
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  // --- Public Read APIs ---

  @Public()
  @Get("gallery/albums")
  findAlbums(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
    @Query("eventId") eventId?: string,
  ) {
    return this.galleryService.findAlbums({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 12,
      search,
      eventId,
      isPublic: true,
    });
  }

  @Public()
  @Get("gallery/albums/:id")
  findAlbum(@Param("id") id: string) {
    return this.galleryService.findAlbum(id, true);
  }

  @Public()
  @Get("gallery/image-proxy")
  async proxyImage(@Query("url") rawUrl: string, @Res() res: Response) {
    if (!rawUrl) {
      return res.status(400).json({ error: "Missing url parameter" });
    }

    try {
      await validateAndPinTarget(rawUrl);
    } catch (err: any) {
      return res
        .status(400)
        .json({ error: err?.message || "Unsupported or unsafe URL" });
    }

    try {
      // Strictly manual redirect handling (redirect: "manual") with DNS/IP pinning & no forwarded cookies/auth
      const ua =
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
      const redirectMode = 'redirect: "manual"';
      let upstream = await fetchWithSsrfGuard(rawUrl, {
        "User-Agent": ua,
        Accept: "image/jpeg,image/png,image/webp,text/html;q=0.8",
        "X-Proxy-Redirect-Policy": redirectMode,
      });

      if (upstream.status < 200 || upstream.status >= 300) {
        return res.status(502).json({ error: "Upstream fetch failed" });
      }

      let ct = String(upstream.headers["content-type"] || "")
        .split(";")[0]
        .trim()
        .toLowerCase();

      if (!ALLOWED_IMAGE_CONTENT_TYPES.has(ct)) {
        if (!ct.startsWith("text/html")) {
          return res
            .status(422)
            .json({ error: "Disallowed image content-type" });
        }
        const html = upstream.body.toString("utf8");
        const headEnd = html.indexOf("</head>");
        const head =
          headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 32768);
        const idx = head.toLowerCase().search(/["']og:image["']/);
        if (idx === -1) {
          return res.status(422).json({ error: "No image found" });
        }
        const tagStart = head.lastIndexOf("<meta", idx);
        const tagEnd = head.indexOf(">", idx);
        const tag =
          tagStart !== -1 && tagEnd !== -1
            ? head.slice(tagStart, tagEnd + 1)
            : "";
        const m = tag.match(/content=["']([^"']+)["']/i);
        const ogRaw = m?.[1]?.replace(/&amp;/g, "&").trim();
        if (!ogRaw) {
          return res.status(422).json({ error: "No og:image found" });
        }
        await validateAndPinTarget(ogRaw);
        upstream = await fetchWithSsrfGuard(ogRaw, {
          "User-Agent": ua,
          Accept: "image/jpeg,image/png,image/webp",
        });
        if (upstream.status < 200 || upstream.status >= 300) {
          return res.status(502).json({ error: "Image fetch failed" });
        }
        ct = String(upstream.headers["content-type"] || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        if (!ALLOWED_IMAGE_CONTENT_TYPES.has(ct)) {
          return res
            .status(422)
            .json({ error: "Disallowed image content-type" });
        }
      }

      res.setHeader("Content-Type", ct);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.status(200).send(upstream.body);
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (
        msg.includes("Blocked") ||
        msg.includes("Disallowed") ||
        msg.includes("Only HTTPS") ||
        msg.includes("not allowed") ||
        msg.includes("Too many redirects")
      ) {
        return res.status(400).json({ error: msg });
      }
      if (msg.includes("5 MB")) {
        return res.status(413).json({ error: msg });
      }
      return res.status(504).json({ error: "Failed to resolve image" });
    }
  }

  // --- Admin CRUD APIs ---

  @Get("admin/gallery/albums")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminAlbums(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
    @Query("eventId") eventId?: string,
  ) {
    return this.galleryService.findAlbums({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      search,
      eventId,
      isPublic: false,
    });
  }

  @Get("admin/gallery/albums/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  findAdminAlbum(@Param("id") id: string) {
    return this.galleryService.findAlbum(id, false);
  }

  @Post("admin/gallery/albums")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  createAlbum(@Body() data: CreateAlbumDto) {
    return this.galleryService.createAlbum(data);
  }

  @Put("admin/gallery/albums/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  updateAlbum(@Param("id") id: string, @Body() data: UpdateAlbumDto) {
    return this.galleryService.updateAlbum(id, data);
  }

  @Delete("admin/gallery/albums/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  deleteAlbum(@Param("id") id: string) {
    return this.galleryService.deleteAlbum(id);
  }

  @Post("admin/gallery/albums/:id/photos")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  addPhotos(@Param("id") id: string, @Body() data: AddPhotosDto) {
    return this.galleryService.addPhotos(id, data.photos || []);
  }

  @Delete("admin/gallery/photos/:photoId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("admin", "editor")
  deletePhoto(@Param("photoId") photoId: string) {
    return this.galleryService.deletePhoto(photoId);
  }
}
