-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ProfileStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "ProfileCategory" AS ENUM ('USER', 'PARTNER', 'STAFF');

-- CreateEnum
CREATE TYPE "EventState" AS ENUM ('DRAFT', 'UPCOMING', 'APPLICATIONS_OPEN', 'APPLICATIONS_CLOSED', 'SCREENING', 'ONGOING', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ArticleStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "MagicLinkPurpose" AS ENUM ('ACTION', 'SESSION');

-- CreateEnum
CREATE TYPE "MagicLinkScope" AS ENUM ('REPORT_UPLOAD', 'KHUTBA_CONFIRMATION', 'CLASS_JOIN', 'POLL_RESPONSE', 'PORTAL_LOGIN');

-- CreateEnum
CREATE TYPE "CheckInSyncStatus" AS ENUM ('SYNCED', 'PENDING');

-- CreateEnum
CREATE TYPE "CheckInStatus" AS ENUM ('CHECKED_IN', 'WALK_IN');

-- CreateEnum
CREATE TYPE "ResourceType" AS ENUM ('KHUTBA_PDF', 'BOOK_PDF', 'ARTICLE', 'VIDEO', 'SLIDE_DECK');

-- CreateEnum
CREATE TYPE "VirusScanStatus" AS ENUM ('PENDING', 'CLEAN', 'INFECTED');

-- CreateEnum
CREATE TYPE "CertificateStatus" AS ENUM ('VALID', 'REVOKED');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('KHUTBA', 'CLEANUP_CAMPAIGN', 'TREE_PLANTING', 'ONLINE_CLASS', 'HALAQA', 'OTHER');

-- CreateEnum
CREATE TYPE "ActivitySubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "AutomationScheduleType" AS ENUM ('CRON', 'HIJRI', 'MANUAL', 'EVENT_DRIVEN');

-- CreateEnum
CREATE TYPE "AutomationRunStatus" AS ENUM ('PENDING', 'PLANNING', 'QUEUED', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExecutionLogStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "BroadcastType" AS ENUM ('HALAQA_ALERT', 'SHEIKH_VISIT', 'GENERAL_ALERT');

-- CreateEnum
CREATE TYPE "BroadcastStatus" AS ENUM ('DRAFT', 'PROCESSING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmergencyStatus" AS ENUM ('ACTIVE', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EmergencyResponseStatus" AS ENUM ('PENDING', 'YES_READY', 'NO_UNABLE');

-- CreateEnum
CREATE TYPE "AwardCycleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'INITIATED', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentGateway" AS ENUM ('SSLCOMMERZ', 'BKASH', 'NAGAD', 'SHURJOPAY');

-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "mobile" TEXT NOT NULL,
    "category" "ProfileCategory" NOT NULL DEFAULT 'USER',
    "status" "ProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "red_flag" BOOLEAN NOT NULL DEFAULT false,
    "stars" INTEGER NOT NULL DEFAULT 0,
    "total_points" INTEGER NOT NULL DEFAULT 0,
    "divisionId" TEXT,
    "districtId" TEXT,
    "upazilaId" TEXT,
    "unionId" TEXT,
    "mergedIntoId" TEXT,
    "mergedAt" TIMESTAMP(3),
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "totpSecret" TEXT,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "resetToken" TEXT,
    "resetTokenExpires" TIMESTAMP(3),
    "roleId" TEXT NOT NULL,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormDefinition" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FormDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormVersion" (
    "id" TEXT NOT NULL,
    "formDefinitionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "schema" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormSubmission" (
    "id" TEXT NOT NULL,
    "formVersionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "gpsLocation" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',

    CONSTRAINT "FormSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupersededFormSubmission" (
    "id" TEXT NOT NULL,
    "originalSubmissionId" TEXT NOT NULL,
    "formVersionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "gpsLocation" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "supersededAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL DEFAULT 'DUPLICATE_SUBMISSION',

    CONSTRAINT "SupersededFormSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScreeningCriteria" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "rules" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScreeningCriteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScreeningResult" (
    "id" TEXT NOT NULL,
    "formSubmissionId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reasonCode" TEXT,
    "reasonEn" TEXT,
    "reasonBn" TEXT,
    "rank" INTEGER,
    "points" INTEGER,
    "isOverridden" BOOLEAN NOT NULL DEFAULT false,
    "overriddenBy" TEXT,
    "overrideReason" TEXT,
    "overriddenAt" TIMESTAMP(3),
    "originalOutcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScreeningResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeoUnit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "type" TEXT NOT NULL,
    "parentId" TEXT,

    CONSTRAINT "GeoUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "NotificationTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "receiverId" TEXT,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "cost" DECIMAL(65,30),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualFix" (
    "id" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "itemMobile" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManualFix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "scheduleStart" TIMESTAMP(3) NOT NULL,
    "scheduleEnd" TIMESTAMP(3) NOT NULL,
    "venue" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "eligibility" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "applicationWindowStart" TIMESTAMP(3) NOT NULL,
    "applicationWindowEnd" TIMESTAMP(3) NOT NULL,
    "instructions" TEXT NOT NULL,
    "bannerUrl" TEXT,
    "state" "EventState" NOT NULL DEFAULT 'DRAFT',
    "attendeeCount" INTEGER NOT NULL DEFAULT 0,
    "reportText" TEXT,
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "fee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "meetingPlatform" TEXT DEFAULT 'ZOOM',
    "meetingUrl" TEXT,
    "meetingPassword" TEXT,
    "autoCreateMeeting" BOOLEAN NOT NULL DEFAULT true,
    "recordingUrl" TEXT,
    "recordingNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trainer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bio" TEXT,
    "photoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trainer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Album" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "eventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Album_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "albumId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventVideo" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "eventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventVideo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "eventId" TEXT,
    "link" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Article" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "tags" TEXT[],
    "status" "ArticleStatus" NOT NULL DEFAULT 'DRAFT',
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "Article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OTP" (
    "id" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiry" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "ipAddress" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'AUTH',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OTP_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceSession" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceName" TEXT,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "lastActive" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagicLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "token" TEXT,
    "profileId" TEXT,
    "mobile" TEXT,
    "purpose" "MagicLinkPurpose" NOT NULL DEFAULT 'ACTION',
    "scope" "MagicLinkScope" NOT NULL DEFAULT 'PORTAL_LOGIN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "used" BOOLEAN NOT NULL DEFAULT false,
    "clickedAt" TIMESTAMP(3),
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "channel" TEXT,
    "campaign" TEXT,
    "isSingleUse" BOOLEAN NOT NULL DEFAULT true,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagicLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MobileChangeRequest" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "oldMobile" TEXT NOT NULL,
    "newMobile" TEXT NOT NULL,
    "oldVerified" BOOLEAN NOT NULL DEFAULT false,
    "newVerified" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "stepUpToken" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MobileChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpAuditLog" (
    "id" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactInquiry" (
    "id" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobile" TEXT,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNREAD',
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventInvitation" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INVITED',
    "qrToken" TEXT NOT NULL,
    "qrExpiry" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckIn" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "gateId" TEXT NOT NULL,
    "checkInTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "CheckInStatus" NOT NULL,
    "syncStatus" "CheckInSyncStatus" NOT NULL DEFAULT 'SYNCED',
    "offlineId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicantNote" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicantNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "ResourceType" NOT NULL,
    "topic" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'bn',
    "publishDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fileUrl" TEXT NOT NULL,
    "previewUrl" TEXT,
    "checksum" TEXT,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "virusScanStatus" "VirusScanStatus" NOT NULL DEFAULT 'PENDING',
    "audienceCriteria" JSONB DEFAULT '{}',
    "analytics" JSONB DEFAULT '{"views": 0, "downloads": 0}',
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceAccess" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3),
    "downloadedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KhutbaSchedule" (
    "id" TEXT NOT NULL,
    "fridayDate" TIMESTAMP(3) NOT NULL,
    "scheduledReleaseDate" TIMESTAMP(3) NOT NULL,
    "resourceId" TEXT,
    "topic" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KhutbaSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CertificateTemplate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "eventId" TEXT,
    "layout" TEXT NOT NULL DEFAULT 'CLASSIC_LANDSCAPE',
    "wording" TEXT NOT NULL,
    "signatoryName" TEXT NOT NULL,
    "signatoryTitle" TEXT NOT NULL,
    "signatureUrl" TEXT,
    "logoUrl" TEXT DEFAULT '/assets/logo.png',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CertificateTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certificate" (
    "id" TEXT NOT NULL,
    "certificateNumber" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "templateId" TEXT,
    "traineeName" TEXT NOT NULL,
    "eventTitle" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grade" TEXT DEFAULT 'উত্তীর্ণ (A+)',
    "status" "CertificateStatus" NOT NULL DEFAULT 'VALID',
    "revokedAt" TIMESTAMP(3),
    "revocationReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "qrToken" TEXT NOT NULL,
    "pdfPath" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassSession" (
    "id" TEXT NOT NULL,
    "eventId" TEXT,
    "trainerId" TEXT,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ONLINE',
    "platform" TEXT DEFAULT 'ZOOM',
    "venue" TEXT,
    "meetingUrl" TEXT,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "duration" TEXT,
    "sessionCategory" TEXT DEFAULT 'SKILL_SESSION',
    "minimumDurationMinutes" INTEGER DEFAULT 0,
    "audienceFilter" JSONB,
    "t1DaySent" BOOLEAN NOT NULL DEFAULT false,
    "t1HourSent" BOOLEAN NOT NULL DEFAULT false,
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "classSessionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "attendedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "joinCount" INTEGER NOT NULL DEFAULT 1,
    "firstJoinedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "lastJoinedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "durationMinutes" INTEGER DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'MAGIC_LINK',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityTypeConfig" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "monthlyCap" INTEGER,
    "evidenceType" TEXT NOT NULL DEFAULT 'PHOTO',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivityTypeConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivitySubmission" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "activityCode" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "photoUrl" TEXT,
    "pHash" TEXT,
    "isSuspicious" BOOLEAN NOT NULL DEFAULT false,
    "suspiciousReasons" JSONB DEFAULT '[]',
    "autoVerified" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'MAGIC_LINK',
    "isMonthlyReport" BOOLEAN NOT NULL DEFAULT false,
    "reportMonth" TEXT,
    "capturedAt" TIMESTAMP(3),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "gpsLocation" JSONB,
    "status" "ActivitySubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "feedHidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivitySubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionPhoto" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "pHash" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sizeBytes" INTEGER,
    "mimeType" TEXT,
    "exifDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PointLedger" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "submissionId" TEXT,
    "activityType" "ActivityType" NOT NULL DEFAULT 'OTHER',
    "activityCode" TEXT NOT NULL DEFAULT 'OTHER',
    "activityTypeConfigId" TEXT,
    "classSessionId" TEXT,
    "points" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "adminId" TEXT,
    "createdBy" TEXT,
    "reversedBy" TEXT,
    "isReversal" BOOLEAN NOT NULL DEFAULT false,
    "reversalOfId" TEXT,
    "monthKey" TEXT,
    "termesterKey" TEXT,
    "yearKey" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PointLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RatingSnapshot" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "pointsRolling12M" INTEGER NOT NULL DEFAULT 0,
    "activityBreadth" INTEGER NOT NULL DEFAULT 0,
    "monthlyConsistency" INTEGER NOT NULL DEFAULT 0,
    "percentile" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "period" TEXT NOT NULL,
    "batchId" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RatingSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RatingBandingConfig" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'default',
    "rules" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RatingBandingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "callerAdminId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "resultCode" TEXT,
    "notes" TEXT NOT NULL,
    "nextAction" TEXT,
    "callbackDate" TIMESTAMP(3),
    "followUpDate" TIMESTAMP(3),
    "clearedRedFlag" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetentionSetting" (
    "id" TEXT NOT NULL,
    "inactivityDays" INTEGER NOT NULL DEFAULT 60,
    "responseCriteria" TEXT NOT NULL DEFAULT 'ANY',
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetentionSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IslamicCalendarSetting" (
    "id" TEXT NOT NULL,
    "hijriYear" INTEGER NOT NULL,
    "hijriMonth" INTEGER NOT NULL,
    "offsetDays" INTEGER NOT NULL DEFAULT 0,
    "adjustedBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IslamicCalendarSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationJob" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scheduleType" "AutomationScheduleType" NOT NULL DEFAULT 'CRON',
    "cronExpression" TEXT,
    "hijriRule" JSONB,
    "audienceConfig" JSONB NOT NULL DEFAULT '{}',
    "template" JSONB NOT NULL,
    "channels" TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationJobRun" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "runType" TEXT NOT NULL DEFAULT 'MANUAL',
    "status" "AutomationRunStatus" NOT NULL DEFAULT 'PENDING',
    "period" TEXT NOT NULL,
    "audienceSize" INTEGER NOT NULL DEFAULT 0,
    "queuedCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "clickedCount" INTEGER NOT NULL DEFAULT 0,
    "estimatedCost" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "sampleMessage" TEXT,
    "sampleRecipients" JSONB,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationJobRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecutionLog" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" "ExecutionLogStatus" NOT NULL DEFAULT 'QUEUED',
    "recipient" TEXT NOT NULL,
    "messageContent" TEXT,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "externalId" TEXT,
    "error" TEXT,
    "clickedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationExecutionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationAlert" (
    "id" TEXT NOT NULL,
    "jobId" TEXT,
    "runId" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "message" TEXT NOT NULL,
    "details" JSONB DEFAULT '{}',
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomationAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewPack" (
    "id" TEXT NOT NULL,
    "termesterKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summaryStats" JSONB NOT NULL DEFAULT '{}',
    "awardsCandidates" JSONB NOT NULL DEFAULT '[]',
    "inactiveFollowUp" JSONB NOT NULL DEFAULT '[]',
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewPack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportEmailSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "recipients" JSONB NOT NULL DEFAULT '[]',
    "monthlyAutoSend" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportEmailSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegionalBroadcast" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "BroadcastType" NOT NULL DEFAULT 'GENERAL_ALERT',
    "message" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'SMS',
    "divisionId" TEXT,
    "districtId" TEXT,
    "upazilaId" TEXT,
    "unionId" TEXT,
    "locationName" TEXT,
    "eventTime" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "includeRsvp" BOOLEAN NOT NULL DEFAULT false,
    "dryRun" BOOLEAN NOT NULL DEFAULT false,
    "status" "BroadcastStatus" NOT NULL DEFAULT 'COMPLETED',
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "rsvpYesCount" INTEGER NOT NULL DEFAULT 0,
    "rsvpNoCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "RegionalBroadcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BroadcastRecipient" (
    "id" TEXT NOT NULL,
    "broadcastId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "magicToken" TEXT,
    "rsvpStatus" TEXT,
    "rsvpAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BroadcastRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmergencyCampaign" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "disasterType" TEXT NOT NULL DEFAULT 'FLOOD',
    "status" "EmergencyStatus" NOT NULL DEFAULT 'ACTIVE',
    "divisionId" TEXT,
    "districtId" TEXT,
    "upazilaId" TEXT,
    "unionId" TEXT,
    "affectedAreaName" TEXT,
    "priorityLane" BOOLEAN NOT NULL DEFAULT true,
    "totalContacted" INTEGER NOT NULL DEFAULT 0,
    "yesCount" INTEGER NOT NULL DEFAULT 0,
    "noCount" INTEGER NOT NULL DEFAULT 0,
    "pendingCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmergencyRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "magicToken" TEXT NOT NULL,
    "status" "EmergencyResponseStatus" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3),
    "reminderCount" INTEGER NOT NULL DEFAULT 0,
    "lastReminderAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalReliefTeam" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "mosqueName" TEXT,
    "mosqueAddress" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocalReliefTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmergencyFollowUp" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "recipientCount" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "EmergencyFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialPromotionCard" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT,
    "profileId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "highlightQuote" TEXT NOT NULL,
    "locationText" TEXT,
    "authorName" TEXT NOT NULL,
    "captionBangla" TEXT NOT NULL,
    "templateTheme" TEXT NOT NULL DEFAULT 'EMERALD_GOLD',
    "cardImageUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPromotionCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AwardCycle" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL DEFAULT 2026,
    "cycleNumber" INTEGER NOT NULL,
    "status" "AwardCycleStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "topPerformerCount" INTEGER NOT NULL DEFAULT 10,
    "completedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AwardCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AwardWinner" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "totalPoints" INTEGER NOT NULL,
    "awardCategory" TEXT NOT NULL DEFAULT 'শীর্ষ ইমাম সম্মাননা',
    "certificateIssued" BOOLEAN NOT NULL DEFAULT false,
    "certificateNumber" TEXT,
    "congratsMessageSent" BOOLEAN NOT NULL DEFAULT false,
    "congratsSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AwardWinner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReunionEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL DEFAULT 2026,
    "eventDate" TIMESTAMP(3) NOT NULL,
    "venue" TEXT NOT NULL,
    "totalCapacity" INTEGER NOT NULL DEFAULT 500,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReunionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReunionInvitation" (
    "id" TEXT NOT NULL,
    "reunionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "magicToken" TEXT NOT NULL,
    "rsvpStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "rsvpAt" TIMESTAMP(3),
    "seatNumber" TEXT,
    "isTopPerformer" BOOLEAN NOT NULL DEFAULT false,
    "specialHonourNote" TEXT,
    "checkedIn" BOOLEAN NOT NULL DEFAULT false,
    "checkedInAt" TIMESTAMP(3),
    "qrToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReunionInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "submissionId" TEXT,
    "eventId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "gateway" "PaymentGateway" NOT NULL DEFAULT 'BKASH',
    "paymentMethod" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'INITIATED',
    "bankTranId" TEXT,
    "gatewayResponse" JSONB,
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "refundReason" TEXT,
    "refundAdminId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_PermissionToRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PermissionToRole_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_EventTrainers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EventTrainers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Profile_email_key" ON "Profile"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Profile_mobile_key" ON "Profile"("mobile");

-- CreateIndex
CREATE INDEX "Profile_divisionId_idx" ON "Profile"("divisionId");

-- CreateIndex
CREATE INDEX "Profile_districtId_idx" ON "Profile"("districtId");

-- CreateIndex
CREATE INDEX "Profile_upazilaId_idx" ON "Profile"("upazilaId");

-- CreateIndex
CREATE INDEX "Profile_unionId_idx" ON "Profile"("unionId");

-- CreateIndex
CREATE INDEX "Profile_category_idx" ON "Profile"("category");

-- CreateIndex
CREATE INDEX "Profile_stars_idx" ON "Profile"("stars");

-- CreateIndex
CREATE INDEX "Profile_last_activity_at_idx" ON "Profile"("last_activity_at");

-- CreateIndex
CREATE INDEX "Profile_mergedIntoId_idx" ON "Profile"("mergedIntoId");

-- CreateIndex
CREATE INDEX "Profile_status_category_idx" ON "Profile"("status", "category");

-- CreateIndex
CREATE INDEX "Profile_total_points_idx" ON "Profile"("total_points");

-- CreateIndex
CREATE INDEX "Profile_districtId_status_idx" ON "Profile"("districtId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_name_key" ON "Permission"("name");

-- CreateIndex
CREATE INDEX "AuditLog_adminId_createdAt_idx" ON "AuditLog"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FormDefinition_eventId_key" ON "FormDefinition"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "FormVersion_formDefinitionId_version_key" ON "FormVersion"("formDefinitionId", "version");

-- CreateIndex
CREATE INDEX "FormSubmission_formVersionId_createdAt_idx" ON "FormSubmission"("formVersionId", "createdAt");

-- CreateIndex
CREATE INDEX "FormSubmission_profileId_createdAt_idx" ON "FormSubmission"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "FormSubmission_paymentStatus_idx" ON "FormSubmission"("paymentStatus");

-- CreateIndex
CREATE INDEX "FormSubmission_createdAt_idx" ON "FormSubmission"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FormSubmission_formVersionId_profileId_key" ON "FormSubmission"("formVersionId", "profileId");

-- CreateIndex
CREATE INDEX "SupersededFormSubmission_formVersionId_profileId_idx" ON "SupersededFormSubmission"("formVersionId", "profileId");

-- CreateIndex
CREATE UNIQUE INDEX "ScreeningCriteria_eventId_key" ON "ScreeningCriteria"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "ScreeningResult_formSubmissionId_key" ON "ScreeningResult"("formSubmissionId");

-- CreateIndex
CREATE INDEX "ScreeningResult_outcome_idx" ON "ScreeningResult"("outcome");

-- CreateIndex
CREATE INDEX "ScreeningResult_rank_idx" ON "ScreeningResult"("rank");

-- CreateIndex
CREATE INDEX "ScreeningResult_isOverridden_idx" ON "ScreeningResult"("isOverridden");

-- CreateIndex
CREATE INDEX "GeoUnit_parentId_idx" ON "GeoUnit"("parentId");

-- CreateIndex
CREATE INDEX "GeoUnit_type_idx" ON "GeoUnit"("type");

-- CreateIndex
CREATE INDEX "Message_senderId_idx" ON "Message"("senderId");

-- CreateIndex
CREATE INDEX "Message_receiverId_idx" ON "Message"("receiverId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_reference_key" ON "Delivery"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationTemplate_name_version_key" ON "NotificationTemplate"("name", "version");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationLog_idempotencyKey_key" ON "NotificationLog"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Event_state_applicationWindowStart_applicationWindowEnd_idx" ON "Event"("state", "applicationWindowStart", "applicationWindowEnd");

-- CreateIndex
CREATE INDEX "Event_state_scheduleStart_idx" ON "Event"("state", "scheduleStart");

-- CreateIndex
CREATE INDEX "Event_createdAt_idx" ON "Event"("createdAt");

-- CreateIndex
CREATE INDEX "Notice_isPublished_idx" ON "Notice"("isPublished");

-- CreateIndex
CREATE INDEX "Notice_eventId_idx" ON "Notice"("eventId");

-- CreateIndex
CREATE INDEX "OTP_mobile_idx" ON "OTP"("mobile");

-- CreateIndex
CREATE INDEX "OTP_purpose_idx" ON "OTP"("purpose");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceSession_tokenHash_key" ON "DeviceSession"("tokenHash");

-- CreateIndex
CREATE INDEX "DeviceSession_profileId_idx" ON "DeviceSession"("profileId");

-- CreateIndex
CREATE INDEX "DeviceSession_deviceId_idx" ON "DeviceSession"("deviceId");

-- CreateIndex
CREATE UNIQUE INDEX "MagicLink_tokenHash_key" ON "MagicLink"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "MagicLink_token_key" ON "MagicLink"("token");

-- CreateIndex
CREATE INDEX "MagicLink_profileId_idx" ON "MagicLink"("profileId");

-- CreateIndex
CREATE INDEX "MagicLink_mobile_idx" ON "MagicLink"("mobile");

-- CreateIndex
CREATE INDEX "MagicLink_purpose_scope_idx" ON "MagicLink"("purpose", "scope");

-- CreateIndex
CREATE INDEX "MagicLink_expiresAt_idx" ON "MagicLink"("expiresAt");

-- CreateIndex
CREATE INDEX "MobileChangeRequest_profileId_idx" ON "MobileChangeRequest"("profileId");

-- CreateIndex
CREATE INDEX "OtpAuditLog_mobile_idx" ON "OtpAuditLog"("mobile");

-- CreateIndex
CREATE INDEX "OtpAuditLog_ipAddress_idx" ON "OtpAuditLog"("ipAddress");

-- CreateIndex
CREATE INDEX "OtpAuditLog_createdAt_idx" ON "OtpAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "ContactMessage_status_idx" ON "ContactMessage"("status");

-- CreateIndex
CREATE INDEX "ContactMessage_createdAt_idx" ON "ContactMessage"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EventInvitation_submissionId_key" ON "EventInvitation"("submissionId");

-- CreateIndex
CREATE UNIQUE INDEX "EventInvitation_qrToken_key" ON "EventInvitation"("qrToken");

-- CreateIndex
CREATE UNIQUE INDEX "CheckIn_profileId_eventId_key" ON "CheckIn"("profileId", "eventId");

-- CreateIndex
CREATE INDEX "ApplicantNote_submissionId_idx" ON "ApplicantNote"("submissionId");

-- CreateIndex
CREATE INDEX "Resource_type_idx" ON "Resource"("type");

-- CreateIndex
CREATE INDEX "Resource_topic_idx" ON "Resource"("topic");

-- CreateIndex
CREATE INDEX "Resource_publishDate_idx" ON "Resource"("publishDate");

-- CreateIndex
CREATE INDEX "Resource_virusScanStatus_idx" ON "Resource"("virusScanStatus");

-- CreateIndex
CREATE INDEX "Resource_isPublished_idx" ON "Resource"("isPublished");

-- CreateIndex
CREATE INDEX "ResourceAccess_profileId_idx" ON "ResourceAccess"("profileId");

-- CreateIndex
CREATE INDEX "ResourceAccess_resourceId_idx" ON "ResourceAccess"("resourceId");

-- CreateIndex
CREATE INDEX "ResourceAccess_openedAt_idx" ON "ResourceAccess"("openedAt");

-- CreateIndex
CREATE INDEX "ResourceAccess_downloadedAt_idx" ON "ResourceAccess"("downloadedAt");

-- CreateIndex
CREATE INDEX "KhutbaSchedule_fridayDate_idx" ON "KhutbaSchedule"("fridayDate");

-- CreateIndex
CREATE INDEX "KhutbaSchedule_scheduledReleaseDate_idx" ON "KhutbaSchedule"("scheduledReleaseDate");

-- CreateIndex
CREATE INDEX "KhutbaSchedule_published_idx" ON "KhutbaSchedule"("published");

-- CreateIndex
CREATE INDEX "CertificateTemplate_eventId_idx" ON "CertificateTemplate"("eventId");

-- CreateIndex
CREATE INDEX "CertificateTemplate_isDefault_idx" ON "CertificateTemplate"("isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_certificateNumber_key" ON "Certificate"("certificateNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_qrToken_key" ON "Certificate"("qrToken");

-- CreateIndex
CREATE INDEX "Certificate_eventId_idx" ON "Certificate"("eventId");

-- CreateIndex
CREATE INDEX "Certificate_profileId_idx" ON "Certificate"("profileId");

-- CreateIndex
CREATE INDEX "Certificate_status_idx" ON "Certificate"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_profileId_eventId_key" ON "Certificate"("profileId", "eventId");

-- CreateIndex
CREATE INDEX "ClassSession_eventId_idx" ON "ClassSession"("eventId");

-- CreateIndex
CREATE INDEX "ClassSession_trainerId_idx" ON "ClassSession"("trainerId");

-- CreateIndex
CREATE INDEX "ClassSession_startTime_idx" ON "ClassSession"("startTime");

-- CreateIndex
CREATE INDEX "ClassSession_status_idx" ON "ClassSession"("status");

-- CreateIndex
CREATE INDEX "Attendance_classSessionId_idx" ON "Attendance"("classSessionId");

-- CreateIndex
CREATE INDEX "Attendance_profileId_idx" ON "Attendance"("profileId");

-- CreateIndex
CREATE INDEX "Attendance_status_idx" ON "Attendance"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_profileId_classSessionId_key" ON "Attendance"("profileId", "classSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityTypeConfig_code_key" ON "ActivityTypeConfig"("code");

-- CreateIndex
CREATE INDEX "ActivityTypeConfig_active_idx" ON "ActivityTypeConfig"("active");

-- CreateIndex
CREATE INDEX "ActivitySubmission_profileId_idx" ON "ActivitySubmission"("profileId");

-- CreateIndex
CREATE INDEX "ActivitySubmission_type_idx" ON "ActivitySubmission"("type");

-- CreateIndex
CREATE INDEX "ActivitySubmission_activityCode_idx" ON "ActivitySubmission"("activityCode");

-- CreateIndex
CREATE INDEX "ActivitySubmission_status_idx" ON "ActivitySubmission"("status");

-- CreateIndex
CREATE INDEX "ActivitySubmission_pHash_idx" ON "ActivitySubmission"("pHash");

-- CreateIndex
CREATE INDEX "ActivitySubmission_createdAt_idx" ON "ActivitySubmission"("createdAt");

-- CreateIndex
CREATE INDEX "ActivitySubmission_createdAt_status_feedHidden_idx" ON "ActivitySubmission"("createdAt", "status", "feedHidden");

-- CreateIndex
CREATE INDEX "SubmissionPhoto_submissionId_idx" ON "SubmissionPhoto"("submissionId");

-- CreateIndex
CREATE INDEX "SubmissionPhoto_pHash_idx" ON "SubmissionPhoto"("pHash");

-- CreateIndex
CREATE INDEX "PointLedger_profileId_idx" ON "PointLedger"("profileId");

-- CreateIndex
CREATE INDEX "PointLedger_submissionId_idx" ON "PointLedger"("submissionId");

-- CreateIndex
CREATE INDEX "PointLedger_activityType_idx" ON "PointLedger"("activityType");

-- CreateIndex
CREATE INDEX "PointLedger_activityCode_idx" ON "PointLedger"("activityCode");

-- CreateIndex
CREATE INDEX "PointLedger_monthKey_idx" ON "PointLedger"("monthKey");

-- CreateIndex
CREATE INDEX "PointLedger_termesterKey_idx" ON "PointLedger"("termesterKey");

-- CreateIndex
CREATE INDEX "PointLedger_yearKey_idx" ON "PointLedger"("yearKey");

-- CreateIndex
CREATE INDEX "PointLedger_createdAt_idx" ON "PointLedger"("createdAt");

-- CreateIndex
CREATE INDEX "PointLedger_profileId_createdAt_idx" ON "PointLedger"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "PointLedger_monthKey_profileId_idx" ON "PointLedger"("monthKey", "profileId");

-- CreateIndex
CREATE INDEX "PointLedger_yearKey_profileId_idx" ON "PointLedger"("yearKey", "profileId");

-- CreateIndex
CREATE INDEX "RatingSnapshot_profileId_idx" ON "RatingSnapshot"("profileId");

-- CreateIndex
CREATE INDEX "RatingSnapshot_period_idx" ON "RatingSnapshot"("period");

-- CreateIndex
CREATE INDEX "RatingSnapshot_stars_idx" ON "RatingSnapshot"("stars");

-- CreateIndex
CREATE INDEX "RatingSnapshot_computedAt_idx" ON "RatingSnapshot"("computedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RatingBandingConfig_name_key" ON "RatingBandingConfig"("name");

-- CreateIndex
CREATE INDEX "CallLog_profileId_idx" ON "CallLog"("profileId");

-- CreateIndex
CREATE INDEX "CallLog_callerAdminId_idx" ON "CallLog"("callerAdminId");

-- CreateIndex
CREATE INDEX "CallLog_createdAt_idx" ON "CallLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "IslamicCalendarSetting_hijriYear_hijriMonth_key" ON "IslamicCalendarSetting"("hijriYear", "hijriMonth");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationJob_name_key" ON "AutomationJob"("name");

-- CreateIndex
CREATE INDEX "AutomationJob_scheduleType_idx" ON "AutomationJob"("scheduleType");

-- CreateIndex
CREATE INDEX "AutomationJob_enabled_idx" ON "AutomationJob"("enabled");

-- CreateIndex
CREATE INDEX "AutomationJob_nextRunAt_idx" ON "AutomationJob"("nextRunAt");

-- CreateIndex
CREATE INDEX "AutomationJobRun_jobId_idx" ON "AutomationJobRun"("jobId");

-- CreateIndex
CREATE INDEX "AutomationJobRun_status_idx" ON "AutomationJobRun"("status");

-- CreateIndex
CREATE INDEX "AutomationJobRun_period_idx" ON "AutomationJobRun"("period");

-- CreateIndex
CREATE INDEX "AutomationJobRun_createdAt_idx" ON "AutomationJobRun"("createdAt");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_runId_idx" ON "AutomationExecutionLog"("runId");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_profileId_idx" ON "AutomationExecutionLog"("profileId");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_status_idx" ON "AutomationExecutionLog"("status");

-- CreateIndex
CREATE INDEX "AutomationExecutionLog_createdAt_idx" ON "AutomationExecutionLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecutionLog_jobId_profileId_period_key" ON "AutomationExecutionLog"("jobId", "profileId", "period");

-- CreateIndex
CREATE INDEX "AutomationAlert_jobId_idx" ON "AutomationAlert"("jobId");

-- CreateIndex
CREATE INDEX "AutomationAlert_runId_idx" ON "AutomationAlert"("runId");

-- CreateIndex
CREATE INDEX "AutomationAlert_resolved_idx" ON "AutomationAlert"("resolved");

-- CreateIndex
CREATE INDEX "AutomationAlert_createdAt_idx" ON "AutomationAlert"("createdAt");

-- CreateIndex
CREATE INDEX "ReviewPack_termesterKey_idx" ON "ReviewPack"("termesterKey");

-- CreateIndex
CREATE INDEX "ReviewPack_generatedAt_idx" ON "ReviewPack"("generatedAt");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_divisionId_idx" ON "RegionalBroadcast"("divisionId");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_districtId_idx" ON "RegionalBroadcast"("districtId");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_upazilaId_idx" ON "RegionalBroadcast"("upazilaId");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_unionId_idx" ON "RegionalBroadcast"("unionId");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_type_idx" ON "RegionalBroadcast"("type");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_status_idx" ON "RegionalBroadcast"("status");

-- CreateIndex
CREATE INDEX "RegionalBroadcast_createdAt_idx" ON "RegionalBroadcast"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BroadcastRecipient_magicToken_key" ON "BroadcastRecipient"("magicToken");

-- CreateIndex
CREATE INDEX "BroadcastRecipient_broadcastId_status_idx" ON "BroadcastRecipient"("broadcastId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BroadcastRecipient_broadcastId_profileId_key" ON "BroadcastRecipient"("broadcastId", "profileId");

-- CreateIndex
CREATE INDEX "EmergencyCampaign_status_idx" ON "EmergencyCampaign"("status");

-- CreateIndex
CREATE INDEX "EmergencyCampaign_districtId_idx" ON "EmergencyCampaign"("districtId");

-- CreateIndex
CREATE INDEX "EmergencyCampaign_upazilaId_idx" ON "EmergencyCampaign"("upazilaId");

-- CreateIndex
CREATE INDEX "EmergencyCampaign_createdAt_idx" ON "EmergencyCampaign"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyRecipient_magicToken_key" ON "EmergencyRecipient"("magicToken");

-- CreateIndex
CREATE INDEX "EmergencyRecipient_campaignId_status_idx" ON "EmergencyRecipient"("campaignId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LocalReliefTeam_recipientId_key" ON "LocalReliefTeam"("recipientId");

-- CreateIndex
CREATE INDEX "LocalReliefTeam_campaignId_idx" ON "LocalReliefTeam"("campaignId");

-- CreateIndex
CREATE INDEX "EmergencyFollowUp_campaignId_idx" ON "EmergencyFollowUp"("campaignId");

-- CreateIndex
CREATE INDEX "SocialPromotionCard_profileId_idx" ON "SocialPromotionCard"("profileId");

-- CreateIndex
CREATE INDEX "SocialPromotionCard_createdAt_idx" ON "SocialPromotionCard"("createdAt");

-- CreateIndex
CREATE INDEX "AwardCycle_year_cycleNumber_idx" ON "AwardCycle"("year", "cycleNumber");

-- CreateIndex
CREATE INDEX "AwardCycle_status_idx" ON "AwardCycle"("status");

-- CreateIndex
CREATE INDEX "AwardWinner_cycleId_rank_idx" ON "AwardWinner"("cycleId", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "AwardWinner_cycleId_profileId_key" ON "AwardWinner"("cycleId", "profileId");

-- CreateIndex
CREATE INDEX "ReunionEvent_year_idx" ON "ReunionEvent"("year");

-- CreateIndex
CREATE INDEX "ReunionEvent_status_idx" ON "ReunionEvent"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ReunionInvitation_magicToken_key" ON "ReunionInvitation"("magicToken");

-- CreateIndex
CREATE UNIQUE INDEX "ReunionInvitation_qrToken_key" ON "ReunionInvitation"("qrToken");

-- CreateIndex
CREATE INDEX "ReunionInvitation_reunionId_idx" ON "ReunionInvitation"("reunionId");

-- CreateIndex
CREATE UNIQUE INDEX "ReunionInvitation_reunionId_profileId_key" ON "ReunionInvitation"("reunionId", "profileId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_transactionId_key" ON "PaymentTransaction"("transactionId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_submissionId_idx" ON "PaymentTransaction"("submissionId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_eventId_idx" ON "PaymentTransaction"("eventId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_profileId_idx" ON "PaymentTransaction"("profileId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_status_idx" ON "PaymentTransaction"("status");

-- CreateIndex
CREATE INDEX "PaymentTransaction_gateway_idx" ON "PaymentTransaction"("gateway");

-- CreateIndex
CREATE INDEX "PaymentTransaction_createdAt_idx" ON "PaymentTransaction"("createdAt");

-- CreateIndex
CREATE INDEX "_PermissionToRole_B_index" ON "_PermissionToRole"("B");

-- CreateIndex
CREATE INDEX "_EventTrainers_B_index" ON "_EventTrainers"("B");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_upazilaId_fkey" FOREIGN KEY ("upazilaId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_unionId_fkey" FOREIGN KEY ("unionId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_mergedIntoId_fkey" FOREIGN KEY ("mergedIntoId") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminUser" ADD CONSTRAINT "AdminUser_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormDefinition" ADD CONSTRAINT "FormDefinition_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormVersion" ADD CONSTRAINT "FormVersion_formDefinitionId_fkey" FOREIGN KEY ("formDefinitionId") REFERENCES "FormDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormSubmission" ADD CONSTRAINT "FormSubmission_formVersionId_fkey" FOREIGN KEY ("formVersionId") REFERENCES "FormVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormSubmission" ADD CONSTRAINT "FormSubmission_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningCriteria" ADD CONSTRAINT "ScreeningCriteria_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreeningResult" ADD CONSTRAINT "ScreeningResult_formSubmissionId_fkey" FOREIGN KEY ("formSubmissionId") REFERENCES "FormSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoUnit" ADD CONSTRAINT "GeoUnit_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Album" ADD CONSTRAINT "Album_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "Album"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventVideo" ADD CONSTRAINT "EventVideo_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceSession" ADD CONSTRAINT "DeviceSession_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicLink" ADD CONSTRAINT "MagicLink_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MobileChangeRequest" ADD CONSTRAINT "MobileChangeRequest_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventInvitation" ADD CONSTRAINT "EventInvitation_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "FormSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventInvitation" ADD CONSTRAINT "EventInvitation_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicantNote" ADD CONSTRAINT "ApplicantNote_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "FormSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAccess" ADD CONSTRAINT "ResourceAccess_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAccess" ADD CONSTRAINT "ResourceAccess_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KhutbaSchedule" ADD CONSTRAINT "KhutbaSchedule_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CertificateTemplate" ADD CONSTRAINT "CertificateTemplate_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CertificateTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Trainer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivitySubmission" ADD CONSTRAINT "ActivitySubmission_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionPhoto" ADD CONSTRAINT "SubmissionPhoto_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ActivitySubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ActivitySubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_activityTypeConfigId_fkey" FOREIGN KEY ("activityTypeConfigId") REFERENCES "ActivityTypeConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "PointLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingSnapshot" ADD CONSTRAINT "RatingSnapshot_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_callerAdminId_fkey" FOREIGN KEY ("callerAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationJobRun" ADD CONSTRAINT "AutomationJobRun_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionLog" ADD CONSTRAINT "AutomationExecutionLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionLog" ADD CONSTRAINT "AutomationExecutionLog_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AutomationJobRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionLog" ADD CONSTRAINT "AutomationExecutionLog_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationAlert" ADD CONSTRAINT "AutomationAlert_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationAlert" ADD CONSTRAINT "AutomationAlert_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AutomationJobRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BroadcastRecipient" ADD CONSTRAINT "BroadcastRecipient_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "RegionalBroadcast"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyRecipient" ADD CONSTRAINT "EmergencyRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmergencyCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalReliefTeam" ADD CONSTRAINT "LocalReliefTeam_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmergencyCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalReliefTeam" ADD CONSTRAINT "LocalReliefTeam_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "EmergencyRecipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyFollowUp" ADD CONSTRAINT "EmergencyFollowUp_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmergencyCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPromotionCard" ADD CONSTRAINT "SocialPromotionCard_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AwardWinner" ADD CONSTRAINT "AwardWinner_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "AwardCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AwardWinner" ADD CONSTRAINT "AwardWinner_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReunionInvitation" ADD CONSTRAINT "ReunionInvitation_reunionId_fkey" FOREIGN KEY ("reunionId") REFERENCES "ReunionEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReunionInvitation" ADD CONSTRAINT "ReunionInvitation_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "FormSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PermissionToRole" ADD CONSTRAINT "_PermissionToRole_A_fkey" FOREIGN KEY ("A") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PermissionToRole" ADD CONSTRAINT "_PermissionToRole_B_fkey" FOREIGN KEY ("B") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventTrainers" ADD CONSTRAINT "_EventTrainers_A_fkey" FOREIGN KEY ("A") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventTrainers" ADD CONSTRAINT "_EventTrainers_B_fkey" FOREIGN KEY ("B") REFERENCES "Trainer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

