-- CreateEnum
CREATE TYPE "CircularStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DistrictAllocationStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "CircularApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'NEEDS_CORRECTION', 'SELECTED', 'WAITLISTED', 'NOT_SELECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "TrainingCircular" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "noticeId" TEXT,
    "slug" TEXT NOT NULL,
    "circularNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "pdfUrl" TEXT,
    "generatedPdfUrl" TEXT,
    "status" "CircularStatus" NOT NULL DEFAULT 'DRAFT',
    "showInTicker" BOOLEAN NOT NULL DEFAULT false,
    "tickerText" TEXT,
    "tickerPriority" INTEGER NOT NULL DEFAULT 0,
    "allowMultipleSubjects" BOOLEAN NOT NULL DEFAULT false,
    "requireProfileDistrictMatch" BOOLEAN NOT NULL DEFAULT true,
    "allowCrossDistrictWithReview" BOOLEAN NOT NULL DEFAULT false,
    "allowWaitlist" BOOLEAN NOT NULL DEFAULT true,
    "showCounts" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingCircular_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularSubject" (
    "id" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "titleBn" TEXT NOT NULL,
    "titleEn" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CircularSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularDistrictAllocation" (
    "id" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "waitlistSeats" INTEGER NOT NULL DEFAULT 0,
    "maxApplicationsCap" INTEGER,
    "venue" TEXT,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "coordinatorName" TEXT,
    "coordinatorMobile" TEXT,
    "deadlineOverride" TIMESTAMP(3),
    "status" "DistrictAllocationStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CircularDistrictAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularSubjectQuota" (
    "id" TEXT NOT NULL,
    "allocationId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,

    CONSTRAINT "CircularSubjectQuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularApplication" (
    "id" TEXT NOT NULL,
    "applicationNo" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "formSubmissionId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "profileDistrictId" TEXT,
    "districtMismatch" BOOLEAN NOT NULL DEFAULT false,
    "subjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "CircularApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "statusReason" TEXT,
    "correctionMessage" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CircularApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularApplicationEdit" (
    "id" TEXT NOT NULL,
    "circularApplicationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "previousData" JSONB NOT NULL,
    "newData" JSONB NOT NULL,
    "editedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CircularApplicationEdit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircularApplicationNote" (
    "id" TEXT NOT NULL,
    "circularApplicationId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CircularApplicationNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrainingCircular_eventId_key" ON "TrainingCircular"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingCircular_slug_key" ON "TrainingCircular"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingCircular_circularNo_key" ON "TrainingCircular"("circularNo");

-- CreateIndex
CREATE INDEX "TrainingCircular_status_idx" ON "TrainingCircular"("status");

-- CreateIndex
CREATE INDEX "TrainingCircular_slug_idx" ON "TrainingCircular"("slug");

-- CreateIndex
CREATE INDEX "TrainingCircular_showInTicker_tickerPriority_idx" ON "TrainingCircular"("showInTicker", "tickerPriority");

-- CreateIndex
CREATE INDEX "CircularSubject_circularId_sortOrder_idx" ON "CircularSubject"("circularId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "CircularSubject_circularId_code_key" ON "CircularSubject"("circularId", "code");

-- CreateIndex
CREATE INDEX "CircularDistrictAllocation_circularId_status_idx" ON "CircularDistrictAllocation"("circularId", "status");

-- CreateIndex
CREATE INDEX "CircularDistrictAllocation_districtId_idx" ON "CircularDistrictAllocation"("districtId");

-- CreateIndex
CREATE UNIQUE INDEX "CircularDistrictAllocation_circularId_districtId_key" ON "CircularDistrictAllocation"("circularId", "districtId");

-- CreateIndex
CREATE UNIQUE INDEX "CircularSubjectQuota_allocationId_subjectId_key" ON "CircularSubjectQuota"("allocationId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "CircularApplication_applicationNo_key" ON "CircularApplication"("applicationNo");

-- CreateIndex
CREATE UNIQUE INDEX "CircularApplication_formSubmissionId_key" ON "CircularApplication"("formSubmissionId");

-- CreateIndex
CREATE INDEX "CircularApplication_circularId_districtId_idx" ON "CircularApplication"("circularId", "districtId");

-- CreateIndex
CREATE INDEX "CircularApplication_circularId_status_idx" ON "CircularApplication"("circularId", "status");

-- CreateIndex
CREATE INDEX "CircularApplication_status_idx" ON "CircularApplication"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CircularApplication_circularId_profileId_key" ON "CircularApplication"("circularId", "profileId");

-- CreateIndex
CREATE INDEX "CircularApplicationEdit_circularApplicationId_idx" ON "CircularApplicationEdit"("circularApplicationId");

-- CreateIndex
CREATE UNIQUE INDEX "CircularApplicationEdit_circularApplicationId_version_key" ON "CircularApplicationEdit"("circularApplicationId", "version");

-- CreateIndex
CREATE INDEX "CircularApplicationNote_circularApplicationId_createdAt_idx" ON "CircularApplicationNote"("circularApplicationId", "createdAt");

-- AddForeignKey
ALTER TABLE "TrainingCircular" ADD CONSTRAINT "TrainingCircular_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingCircular" ADD CONSTRAINT "TrainingCircular_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "Notice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularSubject" ADD CONSTRAINT "CircularSubject_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "TrainingCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularDistrictAllocation" ADD CONSTRAINT "CircularDistrictAllocation_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "TrainingCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularDistrictAllocation" ADD CONSTRAINT "CircularDistrictAllocation_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "GeoUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularSubjectQuota" ADD CONSTRAINT "CircularSubjectQuota_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "CircularDistrictAllocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularSubjectQuota" ADD CONSTRAINT "CircularSubjectQuota_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "CircularSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplication" ADD CONSTRAINT "CircularApplication_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "TrainingCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplication" ADD CONSTRAINT "CircularApplication_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "GeoUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplication" ADD CONSTRAINT "CircularApplication_formSubmissionId_fkey" FOREIGN KEY ("formSubmissionId") REFERENCES "FormSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplication" ADD CONSTRAINT "CircularApplication_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplication" ADD CONSTRAINT "CircularApplication_profileDistrictId_fkey" FOREIGN KEY ("profileDistrictId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplicationEdit" ADD CONSTRAINT "CircularApplicationEdit_circularApplicationId_fkey" FOREIGN KEY ("circularApplicationId") REFERENCES "CircularApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplicationNote" ADD CONSTRAINT "CircularApplicationNote_circularApplicationId_fkey" FOREIGN KEY ("circularApplicationId") REFERENCES "CircularApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CircularApplicationNote" ADD CONSTRAINT "CircularApplicationNote_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

