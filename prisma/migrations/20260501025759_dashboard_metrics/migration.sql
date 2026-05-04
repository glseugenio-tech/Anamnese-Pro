-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConsultationStatus" ADD VALUE 'REVIEWED';
ALTER TYPE "ConsultationStatus" ADD VALUE 'EXPORTED';

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "exportedAt" TIMESTAMP(3),
ADD COLUMN     "recordingDurationSeconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reviewedAt" TIMESTAMP(3);
