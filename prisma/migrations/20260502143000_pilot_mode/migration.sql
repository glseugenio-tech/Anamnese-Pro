ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PILOT_ONBOARDING_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PILOT_FEEDBACK_SUBMITTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PILOT_REPORT_GENERATED';

CREATE TABLE "PilotOnboarding" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "doctorId" TEXT NOT NULL,
  "crm" TEXT NOT NULL,
  "specialty" TEXT NOT NULL,
  "careType" TEXT NOT NULL,
  "averageConsultationsPerWeek" INTEGER,
  "documentationPain" TEXT NOT NULL,
  "preferredNoteModel" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PilotOnboarding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConsultationFeedback" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "consultationId" TEXT NOT NULL,
  "doctorId" TEXT NOT NULL,
  "transcriptionUseful" BOOLEAN NOT NULL,
  "soapFaithful" BOOLEAN NOT NULL,
  "hadHallucination" BOOLEAN NOT NULL,
  "savedTime" BOOLEAN NOT NULL,
  "missingFields" TEXT,
  "technicalLanguageAdequate" BOOLEAN NOT NULL,
  "usefulnessScore" INTEGER NOT NULL,
  "comments" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ConsultationFeedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PilotOnboarding_doctorId_key" ON "PilotOnboarding"("doctorId");
CREATE INDEX "PilotOnboarding_organizationId_updatedAt_idx" ON "PilotOnboarding"("organizationId", "updatedAt");
CREATE INDEX "PilotOnboarding_specialty_idx" ON "PilotOnboarding"("specialty");

CREATE UNIQUE INDEX "ConsultationFeedback_consultationId_key" ON "ConsultationFeedback"("consultationId");
CREATE INDEX "ConsultationFeedback_organizationId_createdAt_idx" ON "ConsultationFeedback"("organizationId", "createdAt");
CREATE INDEX "ConsultationFeedback_doctorId_createdAt_idx" ON "ConsultationFeedback"("doctorId", "createdAt");
CREATE INDEX "ConsultationFeedback_usefulnessScore_idx" ON "ConsultationFeedback"("usefulnessScore");

ALTER TABLE "PilotOnboarding"
  ADD CONSTRAINT "PilotOnboarding_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PilotOnboarding"
  ADD CONSTRAINT "PilotOnboarding_doctorId_fkey"
  FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationFeedback"
  ADD CONSTRAINT "ConsultationFeedback_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationFeedback"
  ADD CONSTRAINT "ConsultationFeedback_consultationId_fkey"
  FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationFeedback"
  ADD CONSTRAINT "ConsultationFeedback_doctorId_fkey"
  FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
