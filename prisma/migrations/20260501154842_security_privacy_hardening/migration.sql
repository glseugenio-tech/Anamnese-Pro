-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'LOGOUT';
ALTER TYPE "AuditAction" ADD VALUE 'PATIENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSULTATION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'AUDIO_UPLOADED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSCRIPTION_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'NOTE_REVIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSULTATION_SOFT_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSULTATION_HARD_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'AUDIO_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'CONSENT_DECLINED';

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'CLINIC_ADMIN';

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "deletedById" TEXT,
ADD COLUMN     "entityId" TEXT,
ADD COLUMN     "entityType" TEXT,
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Consent" ADD COLUMN     "consentTextVersion" TEXT NOT NULL DEFAULT '2026-05-01',
ADD COLUMN     "patientCpf" TEXT,
ADD COLUMN     "patientName" TEXT,
ADD COLUMN     "responsibleName" TEXT,
ADD COLUMN     "responsibleRelation" TEXT;

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "audioDeletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedById" TEXT;

-- AlterTable
ALTER TABLE "PrivacySettings" ADD COLUMN     "deleteAudioAfterTranscription" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Consultation_organizationId_deletedAt_idx" ON "Consultation"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "Consultation_doctorId_deletedAt_idx" ON "Consultation"("doctorId", "deletedAt");

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
