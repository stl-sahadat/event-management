// Module: Resource Interfaces
// Purpose: Type definitions and interfaces for the Resource Library and Khutba Distribution Engine
// Key Features: Strong typing for Resource types, audience criteria, signed URLs, and analytics

export type ResourceType =
  "KHUTBA_PDF" | "BOOK_PDF" | "ARTICLE" | "VIDEO" | "SLIDE_DECK";

export type VirusScanStatus = "PENDING" | "CLEAN" | "INFECTED";

export interface IAudienceCriteria {
  batchIds?: string[];
  eventIds?: string[];
  categories?: ("USER" | "PARTNER" | "STAFF")[];
  divisionIds?: string[];
  districtIds?: string[];
  upazilaIds?: string[];
  unionIds?: string[];
}

export interface IResourceAnalytics {
  views: number;
  downloads: number;
}

export interface IResource {
  id: string;
  title: string;
  type: ResourceType;
  topic: string;
  language: string;
  publishDate: Date | string;
  fileUrl: string;
  previewUrl?: string | null;
  checksum?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  virusScanStatus: VirusScanStatus;
  audienceCriteria?: IAudienceCriteria | null;
  analytics?: IResourceAnalytics | null;
  viewCount: number;
  downloadCount: number;
  isPublished: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IResourceAccess {
  id: string;
  profileId: string;
  resourceId: string;
  openedAt?: Date | string | null;
  downloadedAt?: Date | string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IKhutbaSchedule {
  id: string;
  fridayDate: Date | string;
  scheduledReleaseDate: Date | string;
  resourceId?: string | null;
  topic: string;
  published: boolean;
  publishedAt?: Date | string | null;
  notes?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ISignedUrlParams {
  resourceId: string;
  profileId: string;
  expires: number;
  action: "view" | "download";
  sig: string;
}

export interface IChunkUploadInitiateDto {
  fileName: string;
  fileSize: number;
  totalChunks: number;
  mimeType: string;
}

export interface IChunkUploadInitiateResponse {
  uploadId: string;
  chunkSize: number;
  totalChunks: number;
}

export interface IChunkUploadCompleteDto {
  uploadId: string;
  fileName: string;
  mimeType?: string;
}
