// Module: Session DTOs
// Purpose: Type definitions and request structures for Online Sessions, Tracking, and Attendance Reconciliation
// Key Features: Strong typing, Asia/Dhaka time compatibility, platform support (Zoom / Google Meet)

export type SessionPlatform = "ZOOM" | "GOOGLE_MEET";
export type SessionCategory =
  "SKILL_SESSION" | "SHEIKH_CONSULTATION" | "GENERAL_CLASS";
export type SessionStatus = "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
export type AttendanceStatus = "PRESENT" | "ABSENT";

export interface CreateSessionDto {
  title: string;
  startTime: string; // ISO 8601
  endTime: string; // ISO 8601
  platform: SessionPlatform;
  meetingUrl: string;
  venue?: string;
  eventId?: string;
  trainerId?: string;
  sessionCategory?: SessionCategory;
  audienceFilter?: {
    category?: string[];
    eventId?: string;
    division?: string;
    district?: string;
    tags?: string[];
    profileIds?: string[];
  };
  minimumDurationMinutes?: number;
}

export interface UpdateSessionDto {
  title?: string;
  startTime?: string;
  endTime?: string;
  platform?: SessionPlatform;
  meetingUrl?: string;
  venue?: string;
  eventId?: string;
  trainerId?: string;
  sessionCategory?: SessionCategory;
  audienceFilter?: Record<string, any>;
  minimumDurationMinutes?: number;
  status?: SessionStatus;
}

export interface DispatchSessionLinksDto {
  channel?: "SMS" | "PUSH" | "ALL";
}

export interface ZoomAttendanceRecordDto {
  user_name?: string;
  user_email?: string;
  mobile?: string;
  duration_minutes: number;
  join_time?: string;
  leave_time?: string;
}

export interface ImportZoomAttendanceDto {
  records: ZoomAttendanceRecordDto[];
}

export interface SessionRosterItem {
  profileId: string;
  name: string;
  mobile: string;
  category?: string;
  district?: string;
  status: AttendanceStatus;
  attendedAt?: string;
  joinCount: number;
  firstJoinedAt?: string;
  lastJoinedAt?: string;
  durationMinutes: number;
  source: string;
  meetsMinimumDuration: boolean;
  notes?: string;
}

export interface SessionAttendanceSummary {
  sessionId: string;
  title: string;
  sessionCategory: string;
  platform: string;
  meetingUrl: string;
  startTime: string;
  endTime: string;
  duration: string;
  status: string;
  minimumDurationMinutes: number;
  reconciledAt?: string;
  totalInvited: number;
  presentCount: number;
  absentCount: number;
  attendanceRate: number; // percentage 0-100
  roster: SessionRosterItem[];
}
