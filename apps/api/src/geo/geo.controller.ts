// Module: Geo Controller
// Purpose: REST endpoints for administrative geography (divisions, districts, upazilas, unions)
// Key Features: Cascading queries by type and parentId, complete tree hierarchy, single lookup

import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { GeoService } from "./geo.service";
import { Public } from "../auth/public.decorator";

@Public()
@Controller("geo")
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  /**
   * GET /geo/units?type=division|district|upazila|union&parentId=...
   */
  @Get("units")
  @Header(
    "Cache-Control",
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  )
  async getUnits(
    @Query("type") type?: string,
    @Query("parentId") parentId?: string,
  ) {
    return this.geoService.getUnits(type, parentId);
  }

  /**
   * GET /geo/hierarchy
   * Returns full 4-tier tree (Division > District > Upazila > Union)
   */
  @Get("hierarchy")
  @Header(
    "Cache-Control",
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  )
  async getHierarchy() {
    return this.geoService.getHierarchy();
  }

  /**
   * GET /geo/lookup/:id
   * Returns a unit and its upward breadcrumbs
   */
  @Get("lookup/:id")
  @Header(
    "Cache-Control",
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  )
  async getLookup(@Param("id") id: string) {
    return this.geoService.getLookup(id);
  }
}
