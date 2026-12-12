// Module: Geo Service
// Purpose: Query administrative geospatial units (Division > District > Upazila > Union)
// Key Features: Fast indexed queries, full hierarchy tree, ancestor lookup, bilingual support

import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface GeoUnitDto {
  id: string;
  name: string;
  nameBn: string | null;
  type: string;
  parentId: string | null;
}

export interface GeoHierarchyNode extends GeoUnitDto {
  children?: GeoHierarchyNode[];
}

@Injectable()
export class GeoService {
  private hierarchyCache: GeoHierarchyNode[] | null = null;
  private cacheTimestamp: number = 0;
  private readonly CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns geo units filtered by type and/or parentId.
   */
  async getUnits(type?: string, parentId?: string): Promise<GeoUnitDto[]> {
    const where: any = {};
    if (type) where.type = type.toLowerCase();
    if (parentId) where.parentId = parentId;

    return this.prisma.geoUnit.findMany({
      where,
      select: {
        id: true,
        name: true,
        nameBn: true,
        type: true,
        parentId: true,
      },
      orderBy: [{ nameBn: "asc" }, { name: "asc" }],
    });
  }

  /**
   * Returns divisions (top level).
   */
  async getDivisions(): Promise<GeoUnitDto[]> {
    return this.getUnits("division");
  }

  /**
   * Returns districts, optionally filtered by division.
   */
  async getDistricts(divisionId?: string): Promise<GeoUnitDto[]> {
    return this.getUnits("district", divisionId);
  }

  /**
   * Returns upazilas, optionally filtered by district.
   */
  async getUpazilas(districtId?: string): Promise<GeoUnitDto[]> {
    return this.getUnits("upazila", districtId);
  }

  /**
   * Returns unions, optionally filtered by upazila.
   */
  async getUnions(upazilaId?: string): Promise<GeoUnitDto[]> {
    return this.getUnits("union", upazilaId);
  }

  /**
   * Returns a single GeoUnit with its complete ancestor chain up to division.
   */
  async getLookup(id: string) {
    const unit = await this.prisma.geoUnit.findUnique({
      where: { id },
      include: {
        parent: {
          include: {
            parent: {
              include: {
                parent: true,
              },
            },
          },
        },
      },
    });

    if (!unit) {
      throw new NotFoundException(`GeoUnit not found: ${id}`);
    }

    // Determine ancestors
    let division: any = null;
    let district: any = null;
    let upazila: any = null;
    let union: any = null;

    if (unit.type === "union") {
      union = {
        id: unit.id,
        name: unit.name,
        nameBn: unit.nameBn,
        type: unit.type,
      };
      upazila = unit.parent;
      district = unit.parent?.parent;
      division = unit.parent?.parent?.parent;
    } else if (unit.type === "upazila") {
      upazila = {
        id: unit.id,
        name: unit.name,
        nameBn: unit.nameBn,
        type: unit.type,
      };
      district = unit.parent;
      division = unit.parent?.parent;
    } else if (unit.type === "district") {
      district = {
        id: unit.id,
        name: unit.name,
        nameBn: unit.nameBn,
        type: unit.type,
      };
      division = unit.parent;
    } else if (unit.type === "division") {
      division = {
        id: unit.id,
        name: unit.name,
        nameBn: unit.nameBn,
        type: unit.type,
      };
    }

    return {
      id: unit.id,
      name: unit.name,
      nameBn: unit.nameBn,
      type: unit.type,
      parentId: unit.parentId,
      unit,
      breadcrumbs: {
        division: division
          ? {
              id: division.id,
              name: division.name,
              nameBn: division.nameBn,
              type: "division",
            }
          : null,
        district: district
          ? {
              id: district.id,
              name: district.name,
              nameBn: district.nameBn,
              type: "district",
            }
          : null,
        upazila: upazila
          ? {
              id: upazila.id,
              name: upazila.name,
              nameBn: upazila.nameBn,
              type: "upazila",
            }
          : null,
        union: union
          ? {
              id: union.id,
              name: union.name,
              nameBn: union.nameBn,
              type: "union",
            }
          : null,
      },
    };
  }

  /**
   * Returns the entire nested hierarchy tree.
   * Cached in memory for high-throughput client requests.
   */
  async getHierarchy(): Promise<GeoHierarchyNode[]> {
    const now = Date.now();
    if (this.hierarchyCache && now - this.cacheTimestamp < this.CACHE_TTL_MS) {
      return this.hierarchyCache;
    }

    const allUnits = await this.prisma.geoUnit.findMany({
      select: {
        id: true,
        name: true,
        nameBn: true,
        type: true,
        parentId: true,
      },
      orderBy: [{ nameBn: "asc" }, { name: "asc" }],
    });

    const unitsByParent = new Map<string | null, GeoUnitDto[]>();
    for (const u of allUnits) {
      const pid = u.parentId;
      if (!unitsByParent.has(pid)) {
        unitsByParent.set(pid, []);
      }
      unitsByParent.get(pid)!.push(u);
    }

    const divisions = unitsByParent.get(null) || [];
    const tree: GeoHierarchyNode[] = divisions.map((div) => {
      const districts = unitsByParent.get(div.id) || [];
      return {
        ...div,
        children: districts.map((dist) => {
          const upazilas = unitsByParent.get(dist.id) || [];
          return {
            ...dist,
            children: upazilas.map((upa) => {
              const unions = unitsByParent.get(upa.id) || [];
              return {
                ...upa,
                children: unions,
              };
            }),
          };
        }),
      };
    });

    this.hierarchyCache = tree;
    this.cacheTimestamp = now;
    return tree;
  }
}
