-- CreateEnum
CREATE TYPE "StructuredDataValidationStatus" AS ENUM ('DRAFT', 'VALID', 'NEEDS_REVIEW', 'INVALID');

-- CreateEnum
CREATE TYPE "StructuredDataReviewStatus" AS ENUM ('AI_GENERATED', 'PHYSICIAN_REVIEW_REQUIRED', 'PHYSICIAN_REVIEWED');

-- CreateEnum
CREATE TYPE "ClinicalExportType" AS ENUM ('COPY_TEXT', 'TXT', 'PDF', 'JSON', 'ESUS_PREVIEW', 'FHIR_PREVIEW');

-- CreateEnum
CREATE TYPE "ClinicalExportStatus" AS ENUM ('DRAFT', 'EXPORTED', 'BLOCKED_REQUIRES_REVIEW', 'FAILED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_COPY_TEXT';
ALTER TYPE "AuditAction" ADD VALUE 'ESUS_PREVIEW_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'STRUCTURED_DATA_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'STRUCTURED_DATA_REGENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'STRUCTURED_DATA_EDITED';
ALTER TYPE "AuditAction" ADD VALUE 'STRUCTURED_DATA_REVIEWED';

-- CreateTable
CREATE TABLE "ClinicalStructuredData" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "patientId" TEXT,
    "doctorId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "schemaVersion" TEXT NOT NULL DEFAULT 'clinical_structured_v1',
    "sourceTranscriptId" TEXT,
    "sourceClinicalNoteId" TEXT,
    "dataJson" JSONB NOT NULL,
    "esusPreviewJson" JSONB,
    "fhirPreviewJson" JSONB,
    "validationStatus" "StructuredDataValidationStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewStatus" "StructuredDataReviewStatus" NOT NULL DEFAULT 'PHYSICIAN_REVIEW_REQUIRED',
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicalStructuredData_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalStructuredDataVersion" (
    "id" TEXT NOT NULL,
    "structuredDataId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "dataJson" JSONB NOT NULL,
    "changedById" TEXT NOT NULL,
    "changeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalStructuredDataVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalExport" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "structuredDataId" TEXT,
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "exportType" "ClinicalExportType" NOT NULL,
    "status" "ClinicalExportStatus" NOT NULL DEFAULT 'DRAFT',
    "fileUrl" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalExport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalStructuredData_consultationId_key" ON "ClinicalStructuredData"("consultationId");

-- CreateIndex
CREATE INDEX "ClinicalStructuredData_organizationId_updatedAt_idx" ON "ClinicalStructuredData"("organizationId", "updatedAt");

-- CreateIndex
CREATE INDEX "ClinicalStructuredData_doctorId_updatedAt_idx" ON "ClinicalStructuredData"("doctorId", "updatedAt");

-- CreateIndex
CREATE INDEX "ClinicalStructuredData_patientId_idx" ON "ClinicalStructuredData"("patientId");

-- CreateIndex
CREATE INDEX "ClinicalStructuredData_schemaVersion_idx" ON "ClinicalStructuredData"("schemaVersion");

-- CreateIndex
CREATE INDEX "ClinicalStructuredData_reviewStatus_idx" ON "ClinicalStructuredData"("reviewStatus");

-- CreateIndex
CREATE INDEX "ClinicalStructuredDataVersion_changedById_createdAt_idx" ON "ClinicalStructuredDataVersion"("changedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalStructuredDataVersion_structuredDataId_versionNumbe_key" ON "ClinicalStructuredDataVersion"("structuredDataId", "versionNumber");

-- CreateIndex
CREATE INDEX "ClinicalExport_organizationId_createdAt_idx" ON "ClinicalExport"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalExport_userId_createdAt_idx" ON "ClinicalExport"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalExport_consultationId_createdAt_idx" ON "ClinicalExport"("consultationId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalExport_structuredDataId_createdAt_idx" ON "ClinicalExport"("structuredDataId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalExport_exportType_createdAt_idx" ON "ClinicalExport"("exportType", "createdAt");

-- AddForeignKey
ALTER TABLE "ClinicalStructuredData" ADD CONSTRAINT "ClinicalStructuredData_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalStructuredData" ADD CONSTRAINT "ClinicalStructuredData_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalStructuredData" ADD CONSTRAINT "ClinicalStructuredData_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalStructuredDataVersion" ADD CONSTRAINT "ClinicalStructuredDataVersion_structuredDataId_fkey" FOREIGN KEY ("structuredDataId") REFERENCES "ClinicalStructuredData"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalExport" ADD CONSTRAINT "ClinicalExport_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalExport" ADD CONSTRAINT "ClinicalExport_structuredDataId_fkey" FOREIGN KEY ("structuredDataId") REFERENCES "ClinicalStructuredData"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalExport" ADD CONSTRAINT "ClinicalExport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalExport" ADD CONSTRAINT "ClinicalExport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
