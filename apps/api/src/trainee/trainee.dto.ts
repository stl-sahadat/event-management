import { Allow, IsOptional } from "class-validator";
// Module: Trainee DTOs & Allow-List Select Projections
// Purpose: Explicit allow-lists for trainee profile and personal export to strictly prevent internal field leaks

export class TraineeGeoUnitDto {
  @Allow()
  id!: string;
  @IsOptional()
  @Allow()
  name?: string | null;
  @IsOptional()
  @Allow()
  nameBn?: string | null;
  @IsOptional()
  @Allow()
  type?: string | null;
}

export class TraineeDistrictDto extends TraineeGeoUnitDto {}

export class TraineeSubmissionDto {
  @Allow()
  id!: string;
  @Allow()
  formVersionId!: string;
  @Allow()
  paymentStatus!: string;
  @Allow()
  createdAt!: Date | string;
}

export class TraineeCheckInDto {
  @Allow()
  id!: string;
  @Allow()
  eventId!: string;
  @Allow()
  checkInTime!: Date | string;
  @Allow()
  status!: string;
  @Allow()
  createdAt!: Date | string;
}

export class TraineeSessionDto {
  @Allow()
  id!: string;
  @IsOptional()
  @Allow()
  deviceId?: string | null;
  @IsOptional()
  @Allow()
  deviceName?: string | null;
  @IsOptional()
  @Allow()
  ipAddress?: string | null;
  @IsOptional()
  @Allow()
  lastActive?: Date | string | null;
  @Allow()
  createdAt!: Date | string;
}

export class TraineeProfileDto {
  @Allow()
  id!: string;
  @IsOptional()
  @Allow()
  name?: string | null;
  @IsOptional()
  @Allow()
  email?: string | null;
  @Allow()
  mobile!: string;
  @Allow()
  category!: string;
  @Allow()
  status!: string;
  @Allow()
  total_points!: number;
  @IsOptional()
  @Allow()
  divisionId?: string | null;
  @IsOptional()
  @Allow()
  division?: TraineeGeoUnitDto | null;
  @IsOptional()
  @Allow()
  districtId?: string | null;
  @IsOptional()
  @Allow()
  district?: TraineeGeoUnitDto | null;
  @IsOptional()
  @Allow()
  upazilaId?: string | null;
  @IsOptional()
  @Allow()
  upazila?: TraineeGeoUnitDto | null;
  @IsOptional()
  @Allow()
  unionId?: string | null;
  @IsOptional()
  @Allow()
  union?: TraineeGeoUnitDto | null;
  @IsOptional()
  @Allow()
  submissions?: TraineeSubmissionDto[];
  @IsOptional()
  @Allow()
  checkIns?: TraineeCheckInDto[];
  @Allow()
  createdAt!: Date | string;
  @Allow()
  updatedAt!: Date | string;
  @IsOptional()
  @Allow()
  last_activity_at?: Date | string | null;
}

export class TraineeExportDataDto {
  @Allow()
  exportedAt!: string;
  profile!: TraineeProfileDto & {
    sessions?: TraineeSessionDto[];
  };
}

/**
 * Strict allow-list Prisma projection for GET /trainee/profile.
 * Deliberately excludes internal fields: stars, red_flag, metadata.
 */
export const TRAINEE_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  category: true,
  status: true,
  total_points: true,
  divisionId: true,
  districtId: true,
  upazilaId: true,
  unionId: true,
  createdAt: true,
  updatedAt: true,
  last_activity_at: true,
  division: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  district: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  upazila: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  union: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  submissions: {
    select: {
      id: true,
      formVersionId: true,
      paymentStatus: true,
      createdAt: true,
    },
  },
  checkIns: {
    select: {
      id: true,
      eventId: true,
      checkInTime: true,
      status: true,
      createdAt: true,
    },
  },
} as const;

/**
 * Strict allow-list Prisma projection for GET /trainee/export-data.
 * Deliberately excludes internal fields: stars, red_flag, metadata.
 */
export const TRAINEE_EXPORT_SELECT = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  category: true,
  status: true,
  total_points: true,
  divisionId: true,
  districtId: true,
  upazilaId: true,
  unionId: true,
  createdAt: true,
  updatedAt: true,
  last_activity_at: true,
  division: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  district: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  upazila: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  union: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      type: true,
    },
  },
  submissions: {
    select: {
      id: true,
      formVersionId: true,
      paymentStatus: true,
      createdAt: true,
    },
  },
  checkIns: {
    select: {
      id: true,
      eventId: true,
      checkInTime: true,
      status: true,
      createdAt: true,
    },
  },
  sessions: {
    select: {
      id: true,
      deviceId: true,
      deviceName: true,
      ipAddress: true,
      lastActive: true,
      createdAt: true,
    },
  },
} as const;

/**
 * Safe profile projection for device sessions.
 * Excludes stars, red_flag, and metadata.
 */
export const TRAINEE_SAFE_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  category: true,
  status: true,
  total_points: true,
  districtId: true,
  deletedAt: true,
} as const;
