-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('LOGIN', 'LOGIN_FAILED', 'RECORDING_STARTED', 'RECORDING_FINISHED', 'NOTE_GENERATED', 'NOTE_EDITED', 'CONSULTATION_EXPORTED', 'CONSULTATION_DELETED', 'CONSENT_RECORDED', 'PRIVACY_SETTINGS_UPDATED', 'RETENTION_APPLIED');

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "audioRetentionUntil" TIMESTAMP(3),
ADD COLUMN     "audioStored" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "transcriptRetentionUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PatientConsent" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientName" TEXT,
    "accepted" BOOLEAN NOT NULL DEFAULT true,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "termsVersion" TEXT NOT NULL DEFAULT '2026-04-30',
    "consentText" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivacySettings" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "transcriptRetentionDays" INTEGER NOT NULL DEFAULT 90,
    "audioRetentionDays" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrivacySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT,
    "consultationId" TEXT,
    "action" "AuditAction" NOT NULL,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientConsent_consultationId_key" ON "PatientConsent"("consultationId");

-- CreateIndex
CREATE INDEX "PatientConsent_doctorId_acceptedAt_idx" ON "PatientConsent"("doctorId", "acceptedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PrivacySettings_doctorId_key" ON "PrivacySettings"("doctorId");

-- CreateIndex
CREATE INDEX "AuditLog_doctorId_createdAt_idx" ON "AuditLog"("doctorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_consultationId_createdAt_idx" ON "AuditLog"("consultationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE INDEX "Consultation_doctorId_transcriptRetentionUntil_idx" ON "Consultation"("doctorId", "transcriptRetentionUntil");

-- AddForeignKey
ALTER TABLE "PatientConsent" ADD CONSTRAINT "PatientConsent_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientConsent" ADD CONSTRAINT "PatientConsent_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivacySettings" ADD CONSTRAINT "PrivacySettings_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
